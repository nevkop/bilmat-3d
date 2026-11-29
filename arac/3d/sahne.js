/* BİLMAT 3D — "Dijital dizgi fabrikası". Bütün sayfanın arkasında tek sahne; kaydırdıkça ilerler.
   T (sahne zamanı) sayfadaki [data-sahne] çapalarından hesaplanır: 0 giriş, 1 çekirdek açılır,
   2 veri hattı ve öğretmen kabinleri, 3 kesin kurallar (lazer ve kilitler), 4–5 CP-SAT araması
   (8 taşıyıcı kafa = 8 çekirdek), 6 çözüm (sınıf tepsileri), 7+ sayfanın geri kalanı (sakin yörünge).
   Performans kuralları: piksel oranı kademeleri, EffectComposer yok, gölge yok (sahte, pişmiş temas gölgesi),
   tek yönlü ışık + IBL (RoomEnvironment, dosya indirmez), hareket yokken seyrek çizim, sekme gizliyken durur. */
import {
  WebGLRenderer, Scene, PerspectiveCamera, Fog, DirectionalLight, PMREMGenerator, InstancedMesh, Mesh,
  MeshStandardMaterial, MeshBasicMaterial, BoxGeometry, PlaneGeometry, RingGeometry, CylinderGeometry, SphereGeometry,
  TubeGeometry, CatmullRomCurve3, BufferGeometry, Float32BufferAttribute, Points, PointsMaterial, CanvasTexture,
  Object3D, Vector3, Quaternion, Euler, Color, DynamicDrawUsage, ACESFilmicToneMapping, AdditiveBlending,
  RepeatWrapping, SRGBColorSpace, DoubleSide
} from 'three'
import { RoundedBoxGeometry } from '../vendor/three/addons/geometries/RoundedBoxGeometry.js'
import { RoomEnvironment } from '../vendor/three/addons/environments/RoomEnvironment.js'

const sinirla = (x) => (x < 0 ? 0 : x > 1 ? 1 : x)
const yumusak = (a, b, x) => { const t = sinirla((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const karis = (a, b, t) => a + (b - a) * t
const yayli = (t) => { const s = 1.70158 * 1.3; t -= 1; return t * t * ((s + 1) * t + s) + 1 } // hafif taşma
function tohumlu(tohum) {
  let s = tohum >>> 0
  return () => {
    s = (s + 0x6D2B79F5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const OGR_RENK = ['#6366F1', '#8B5CF6', '#06B6D4', '#EC4899', '#10B981', '#3B82F6', '#D946EF', '#14B8A6', '#A855F7', '#0EA5E9', '#22C55E', '#818CF8']
const CEKIRDEK_RENK = ['#22D3EE', '#A78BFA', '#34D399', '#F472B6', '#60A5FA', '#C084FC', '#2DD4BF', '#E879F9']
const GUNLER = ['PZT', 'SAL', 'ÇAR', 'PER', 'CUM']
const SINIF_AD = ['9/A', '9/B', '9/C', '10/A', '10/B', '10/C', '11/A', '11/B', '11/C', '12/A', '12/B', '12/C']
const GERCEK_DERS = 864 // gösterilen okul: 24 şube × 36 saat

export async function baslat({ tuval, hud, kucuk, sadeyeGec, kaliteSabit, fpsGoster }) {
  const K = kucuk
  const GUN = 5, SAAT = K ? 7 : 8, SINIF = K ? 8 : 12, KOL = GUN * SAAT, OG = SINIF, BAS = 8
  const CW = 0.56, RW = 0.95, GAP = 0.3
  const rnd = tohumlu(20261129)
  const kokEl = document.documentElement

  /* ---------- Yerleşim (anonim, üretilmiş okul) ---------- */
  const izgaraGen = KOL * CW + (GUN - 1) * GAP
  const izgaraDer = SINIF * RW
  const SOL = 1.3, UST = 0.9, KENAR = 0.35
  const Wb = izgaraGen + SOL + KENAR, Db = izgaraDer + UST + KENAR
  const tahtaX0 = -Wb / 2, tahtaZ0 = -Db / 2 // sol-arka köşe
  const kolX = (c) => tahtaX0 + SOL + c * CW + Math.floor(c / SAAT) * GAP + CW / 2
  const satZ = (r) => tahtaZ0 + UST + r * RW + RW / 2
  const MOD_Y = 0.09

  const kapali = new Set()
  for (let r = 0; r < SINIF; r++) for (let c = 0; c < KOL; c++) if (rnd() < 0.06) kapali.add(r * KOL + c)
  const moduller = []
  for (let r = 0; r < SINIF; r++) for (let c = 0; c < KOL; c++) {
    if (kapali.has(r * KOL + c) || rnd() < 0.03) continue
    const gun = Math.floor(c / SAAT)
    moduller.push({ r, c, ogr: ((c * 5 + gun * 3) % OG + r) % OG }) // aynı sütunda aynı öğretmen yok
  }
  const N = moduller.length
  const kapaliListe = Array.from(kapali).map((k) => ({ r: Math.floor(k / KOL), c: k % KOL }))

  // Kabinler (öğretmen başına) ve besleyiciler (taşıyıcı kafa başına)
  const ZEMIN = -1.45
  const kabinZ = tahtaZ0 - 2.4
  const kabinX = (k) => (k - (OG - 1) / 2) * (Wb / OG)
  const besleyiciZ = tahtaZ0 - 0.75
  const bolge = (c) => Math.min(BAS - 1, Math.floor(c * BAS / KOL))
  const bolgeX = (h) => { let a = 1e9, b = -1e9; for (let c = 0; c < KOL; c++) if (bolge(c) === h) { a = Math.min(a, kolX(c)); b = Math.max(b, kolX(c)) } return (a + b) / 2 }
  const BX = Array.from({ length: BAS }, (_, h) => bolgeX(h))
  const ogrSayac = new Array(OG).fill(0), bolgeSira = Array.from({ length: BAS }, () => [])
  moduller.forEach((m, i) => {
    m.kabinSira = ogrSayac[m.ogr]++
    m.bas = bolge(m.c)
    bolgeSira[m.bas].push(i)
  })
  // Her kafanın sırası: karışık (arama hissi); %12'si önce yanlış yuvaya gider, kıvılcımla geri atılır
  bolgeSira.forEach((liste) => {
    for (let i = liste.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [liste[i], liste[j]] = [liste[j], liste[i]] }
    liste.forEach((mi, j) => {
      const m = moduller[mi]
      m.besSira = j; m.pencere = [j / liste.length, (j + 1) / liste.length]
      if (rnd() < 0.12) {
        const bk = []; for (let c = 0; c < KOL; c++) if (bolge(c) === m.bas) bk.push(c)
        m.yanlis = { r: Math.floor(rnd() * SINIF), c: bk[Math.floor(rnd() * bk.length)] }
      }
    })
  })

  /* ---------- Three.js temel ---------- */
  const DPR = window.devicePixelRatio || 1
  const KADEME = [Math.min(DPR, 1.5), 1, 0.75]
  let kademe = kaliteSabit === 'yuksek' ? 0 : kaliteSabit === 'orta' ? 1 : kaliteSabit === 'dusuk' ? 2 : (K ? 1 : 0)
  let renderer
  try {
    renderer = new WebGLRenderer({ canvas: tuval, antialias: true, alpha: true, powerPreference: 'high-performance' })
  } catch (e) { sadeyeGec(); return }
  renderer.setPixelRatio(KADEME[kademe])
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.0
  renderer.setClearColor(0x000000, 0)

  const sahne = new Scene()
  sahne.fog = new Fog(0x070a16, 26, 70)
  const pmrem = new PMREMGenerator(renderer)
  sahne.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
  sahne.environmentIntensity = 0.45
  pmrem.dispose()
  const kamera = new PerspectiveCamera(K ? 52 : 38, 1, 0.1, 140)
  const anahtar = new DirectionalLight(0xffffff, 2.2); anahtar.position.set(8, 14, 10); sahne.add(anahtar)

  const o = new Object3D(), q = new Quaternion(), birim = new Quaternion(), v = new Vector3(), A = new Vector3(), B = new Vector3(), e3 = new Euler(), renk = new Color()

  /* ---------- Zemin, tahta (makine yatağı), sahte gölge ---------- */
  function tuvalYap(w, h, ciz) { const c = document.createElement('canvas'); c.width = w; c.height = h; ciz(c.getContext('2d'), w, h); return c }
  const zeminDoku = new CanvasTexture(tuvalYap(512, 512, (g, w, h) => {
    g.fillStyle = '#0a0d18'; g.fillRect(0, 0, w, h)
    g.strokeStyle = 'rgba(120,140,255,0.10)'; g.lineWidth = 2
    for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * w / 8, 0); g.lineTo(i * w / 8, h); g.stroke(); g.beginPath(); g.moveTo(0, i * h / 8); g.lineTo(w, i * h / 8); g.stroke() }
  }))
  zeminDoku.wrapS = zeminDoku.wrapT = RepeatWrapping; zeminDoku.repeat.set(14, 14); zeminDoku.colorSpace = SRGBColorSpace
  const zemin = new Mesh(new PlaneGeometry(140, 140), new MeshStandardMaterial({ map: zeminDoku, roughness: 0.85, metalness: 0.2 }))
  zemin.rotation.x = -Math.PI / 2; zemin.position.y = ZEMIN; sahne.add(zemin)
  // pişmiş temas gölgesi: açılışta bir kez çizilen bulanık doku
  const golgeDoku = new CanvasTexture(tuvalYap(256, 256, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, w * 0.18, w / 2, h / 2, w / 2)
    gr.addColorStop(0, 'rgba(0,0,0,0.75)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h)
  }))
  const golge = new Mesh(new PlaneGeometry(Wb * 1.7, (Db + 6) * 1.6), new MeshBasicMaterial({ map: golgeDoku, transparent: true, depthWrite: false }))
  golge.rotation.x = -Math.PI / 2; golge.position.set(0, ZEMIN + 0.01, -1.4); sahne.add(golge)

  const govdeMat = new MeshStandardMaterial({ color: 0x151a2a, metalness: 0.75, roughness: 0.38 })
  const govde = new Mesh(new BoxGeometry(Wb + 0.6, -ZEMIN - 0.3, Db + 0.6), govdeMat)
  govde.position.set(0, (ZEMIN - 0.3) / 2, 0); sahne.add(govde)
  const slab = new Mesh(new BoxGeometry(Wb, 0.3, Db), new MeshStandardMaterial({ color: 0x10131f, metalness: 0.7, roughness: 0.42 }))
  slab.position.y = -0.15; sahne.add(slab)

  // Tahta yüzeyi: yuvalar, gün ayraçları, kazınmış gün ve sınıf adları (tek seferlik doku)
  const TX = 2048, TY = Math.round(2048 * Db / Wb)
  const px = (x) => (x - tahtaX0) / Wb * TX, pz = (z) => (z - tahtaZ0) / Db * TY
  const yuzeyCiz = (isik) => (g) => {
    g.fillStyle = isik ? '#000' : '#141827'; g.fillRect(0, 0, TX, TY)
    const sw = CW * 0.86 / Wb * TX, sh = RW * 0.86 / Db * TY
    for (let r = 0; r < SINIF; r++) for (let c = 0; c < KOL; c++) {
      const x = px(kolX(c)) - sw / 2, y = pz(satZ(r)) - sh / 2
      if (isik) { g.strokeStyle = 'rgba(120,200,255,0.55)'; g.lineWidth = 1.5; g.strokeRect(x, y, sw, sh) }
      else { g.fillStyle = '#0b0e19'; g.fillRect(x, y, sw, sh); g.strokeStyle = '#262c44'; g.lineWidth = 2; g.strokeRect(x, y, sw, sh) }
    }
    g.strokeStyle = isik ? 'rgba(170,140,255,0.9)' : '#2c3352'; g.lineWidth = isik ? 3 : 4
    for (let d = 1; d < GUN; d++) { const x = px(kolX(d * SAAT) - CW / 2 - GAP / 2); g.beginPath(); g.moveTo(x, pz(tahtaZ0 + UST * 0.4)); g.lineTo(x, TY - 10); g.stroke() }
    g.fillStyle = isik ? 'rgba(190,200,255,0.9)' : '#3a4266'
    g.font = `700 ${Math.round(TY * 0.045)}px "Segoe UI", system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'
    for (let d = 0; d < GUN; d++) g.fillText(GUNLER[d], px((kolX(d * SAAT) + kolX(d * SAAT + SAAT - 1)) / 2), pz(tahtaZ0 + UST * 0.5))
    g.font = `600 ${Math.round(TY * 0.032)}px "Segoe UI", system-ui, sans-serif`
    for (let r = 0; r < SINIF; r++) g.fillText(SINIF_AD[r], px(tahtaX0 + SOL * 0.5), pz(satZ(r)))
  }
  const yuzeyRenk = new CanvasTexture(tuvalYap(TX, TY, yuzeyCiz(false))); yuzeyRenk.colorSpace = SRGBColorSpace; yuzeyRenk.anisotropy = 4
  const yuzeyIsik = new CanvasTexture(tuvalYap(TX, TY, yuzeyCiz(true))); yuzeyIsik.colorSpace = SRGBColorSpace
  const yuzeyMat = new MeshStandardMaterial({ map: yuzeyRenk, emissiveMap: yuzeyIsik, emissive: 0xffffff, emissiveIntensity: 0.12, metalness: 0.55, roughness: 0.5 })
  const yuzey = new Mesh(new PlaneGeometry(Wb, Db), yuzeyMat)
  yuzey.rotation.x = -Math.PI / 2; yuzey.position.y = 0.002; sahne.add(yuzey)

  /* ---------- Ders modülleri: metal gövde + öğretmen renginde LED ---------- */
  const modGeo = new RoundedBoxGeometry(0.44, 0.16, 0.72, 2, 0.035)
  const ledGeo = new BoxGeometry(0.07, 0.02, 0.54); ledGeo.translate(0, 0.083, 0)
  const modMat = new MeshStandardMaterial({ metalness: 0.8, roughness: 0.3 })
  const ledMat = new MeshBasicMaterial({ toneMapped: false })
  const modlar = new InstancedMesh(modGeo, modMat, N), ledler = new InstancedMesh(ledGeo, ledMat, N)
  for (const im of [modlar, ledler]) { im.instanceMatrix.setUsage(DynamicDrawUsage); im.frustumCulled = false; sahne.add(im) }
  const ogrRenk = OGR_RENK.map((h) => new Color(h))
  const govdeRenk = new Color(0x2a3045)
  moduller.forEach((m, i) => {
    modlar.setColorAt(i, renk.copy(govdeRenk).lerp(ogrRenk[m.ogr], 0.18))
    ledler.setColorAt(i, renk.copy(ogrRenk[m.ogr]).multiplyScalar(1.6))
  })
  modlar.instanceColor.needsUpdate = true; ledler.instanceColor.needsUpdate = true

  // Konum kaynakları
  const CEK_Y = 4.2
  const alan = [], donus = [], hiz = [], faz = []
  for (let i = 0; i < N; i++) {
    const u = rnd() * 2 - 1, th = rnd() * Math.PI * 2, rr = (K ? 6.5 : 9) * Math.cbrt(0.2 + rnd() * 0.8), s = Math.sqrt(1 - u * u)
    alan.push(new Vector3(rr * s * Math.cos(th) * 1.15, CEK_Y + rr * u * 0.5, rr * s * Math.sin(th) * 0.8))
    donus.push(new Euler(rnd() * 6.28, rnd() * 6.28, rnd() * 6.28))
    hiz.push(new Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5))
    faz.push(rnd())
  }
  const kabinKonum = (m, h) => h.set(kabinX(m.ogr) + ((m.kabinSira % 3) - 1) * 0.5, ZEMIN + 0.2 + Math.floor(m.kabinSira / 3) * 0.22, kabinZ)
  const besKonum = (m, h) => h.set(BX[m.bas] + ((m.besSira % 5) - 2) * 0.47 * (K ? 0.8 : 1), MOD_Y + Math.floor(m.besSira / 5) * 0.18, besleyiciZ)
  const yuva = (r, c, h) => h.set(kolX(c), MOD_Y, satZ(r))

  /* ---------- Çekirdek (giriş): logo karolarından metal küp ---------- */
  const CK = 4, ckSay = CK * CK * CK
  const ckMat = new MeshStandardMaterial({ metalness: 0.85, roughness: 0.25 })
  const ckKaro = new InstancedMesh(new RoundedBoxGeometry(0.92, 0.92, 0.92, 2, 0.08), ckMat, ckSay)
  ckKaro.instanceMatrix.setUsage(DynamicDrawUsage); ckKaro.frustumCulled = false; sahne.add(ckKaro)
  const ckVeri = []
  const logoA = new Color('#5B21B6'), logoB = new Color('#4338CA'), logoC = new Color('#0D9488')
  for (let x = 0; x < CK; x++) for (let y = 0; y < CK; y++) for (let z = 0; z < CK; z++) {
    const p = new Vector3(x - 1.5, y - 1.5, z - 1.5)
    const k = (x + y + (CK - 1 - z)) / (3 * (CK - 1))
    ckKaro.setColorAt(ckVeri.length, renk.copy(logoA).lerp(logoB, Math.min(1, k * 2)).lerp(logoC, Math.max(0, k * 2 - 1)))
    ckVeri.push({ p, yon: p.clone().normalize().add(new Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(0.6)).normalize(), r: new Euler(rnd() * 3, rnd() * 3, rnd() * 3) })
  }
  ckKaro.instanceColor.needsUpdate = true
  const ckIc = new Mesh(new SphereGeometry(1.25, 32, 16), new MeshBasicMaterial({ color: 0xa78bfa, transparent: true, opacity: 0.9, toneMapped: false }))
  ckIc.position.y = CEK_Y; sahne.add(ckIc)

  /* ---------- Kabinler, veri portu ve kablolar ---------- */
  const kabinYuk = Math.ceil(Math.max(...ogrSayac) / 3) * 0.22 + 0.35
  const direk = new InstancedMesh(new BoxGeometry(0.07, kabinYuk, 0.07), govdeMat, OG * 4)
  direk.frustumCulled = false; sahne.add(direk)
  const kabinTaban = new InstancedMesh(new BoxGeometry(1.7, 0.08, 0.95), govdeMat, OG * 2); kabinTaban.frustumCulled = false; sahne.add(kabinTaban)
  const port = new Mesh(new BoxGeometry(1.6, 2.2, 0.5), new MeshStandardMaterial({ color: 0x111528, metalness: 0.8, roughness: 0.3, emissive: 0x22d3ee, emissiveIntensity: 0.0 }))
  const portX = -Wb / 2 - 2.6
  port.position.set(portX, ZEMIN + 1.1, kabinZ + 0.2); sahne.add(port)
  const cizgiDoku = new CanvasTexture(tuvalYap(256, 8, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, 0)
    gr.addColorStop(0, 'rgba(34,211,238,0)'); gr.addColorStop(0.7, 'rgba(34,211,238,0.25)'); gr.addColorStop(0.92, 'rgba(200,250,255,1)'); gr.addColorStop(1, 'rgba(34,211,238,0)')
    g.fillStyle = gr; g.fillRect(0, 0, w, h)
  }))
  cizgiDoku.wrapS = RepeatWrapping; cizgiDoku.repeat.set(5, 1)
  const kabloMat = new MeshBasicMaterial({ map: cizgiDoku, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, toneMapped: false })
  for (let k = 0; k < OG; k++) {
    const ust = new Vector3(kabinX(k), ZEMIN + kabinYuk + 0.1, kabinZ)
    const egri = new CatmullRomCurve3([new Vector3(portX, ZEMIN + 2.2, kabinZ + 0.2), new Vector3((portX + ust.x) / 2, ZEMIN + kabinYuk + 2.6 + rnd(), kabinZ - 0.6 - rnd()), ust])
    sahne.add(new Mesh(new TubeGeometry(egri, 48, 0.025, 5, false), kabloMat))
  }

  /* ---------- Kesin kurallar: lazer ve kilit kapakları ---------- */
  const lazerMat = new MeshBasicMaterial({ color: 0xff3355, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, toneMapped: false })
  const lazer = new Mesh(new PlaneGeometry(Db, 1.6), lazerMat); lazer.rotation.y = Math.PI / 2; sahne.add(lazer)
  const lazerCizgi = new Mesh(new BoxGeometry(0.04, 0.03, Db), new MeshBasicMaterial({ color: 0xff6680, toneMapped: false })); sahne.add(lazerCizgi)
  const kilitMat = new MeshStandardMaterial({ color: 0x7f1d2d, metalness: 0.7, roughness: 0.35, emissive: 0xf43f5e, emissiveIntensity: 0.55 })
  const kilit = new InstancedMesh(new RoundedBoxGeometry(0.46, 0.1, 0.74, 2, 0.03), kilitMat, Math.max(1, kapaliListe.length))
  kilit.instanceMatrix.setUsage(DynamicDrawUsage); kilit.frustumCulled = false; sahne.add(kilit)

  /* ---------- Taşıyıcı kafalar (8 çekirdek), besleyiciler, raylar ---------- */
  const rayMat = new MeshStandardMaterial({ color: 0x252b40, metalness: 0.9, roughness: 0.25 })
  const RAY_Y = 3.1
  const raylar = []
  for (const z of [tahtaZ0 - 1.4, -tahtaZ0 + 0.5]) { const r = new Mesh(new BoxGeometry(Wb + 1.2, 0.16, 0.22), rayMat); r.position.set(0, RAY_Y + 0.2, z); sahne.add(r); raylar.push(r) }
  const kopru = new InstancedMesh(new BoxGeometry(0.16, 0.16, Db + 2.0), rayMat, BAS)
  const araba = new InstancedMesh(new RoundedBoxGeometry(0.42, 0.34, 0.42, 2, 0.05), rayMat, BAS)
  const nozul = new InstancedMesh(new CylinderGeometry(0.035, 0.05, 1, 10).translate(0, -0.5, 0), new MeshStandardMaterial({ color: 0x9aa3c0, metalness: 1, roughness: 0.2 }), BAS)
  const halka = new InstancedMesh(new CylinderGeometry(0.23, 0.23, 0.05, 20), new MeshBasicMaterial({ toneMapped: false }), BAS)
  CEKIRDEK_RENK.forEach((h, i) => halka.setColorAt(i, renk.set(h).multiplyScalar(1.8)))
  halka.instanceColor.needsUpdate = true
  const besTepsi = new InstancedMesh(new BoxGeometry(K ? 2.1 : 2.5, 0.06, 0.9), govdeMat, BAS)
  for (const im of [kopru, araba, nozul, halka, besTepsi]) { im.instanceMatrix.setUsage(DynamicDrawUsage); im.frustumCulled = false; sahne.add(im) }

  // Daha iyi çözüm dalgası ve kıvılcımlar
  const dalgaMat = new MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, toneMapped: false })
  const dalga = new Mesh(new RingGeometry(0.92, 1, 96), dalgaMat); dalga.rotation.x = -Math.PI / 2; dalga.position.y = 0.3; sahne.add(dalga)
  const OLAY = [0.18, 0.34, 0.5, 0.63, 0.76, 0.88].map((t, i) => ({ t, bas: (i * 3 + 2) % BAS, ceza: 0 }))
  const yanlislar = moduller.map((m, i) => m.yanlis ? i : -1).filter((i) => i >= 0)
  const KIV = 18, kivSay = Math.min(yanlislar.length, 40) * KIV
  const kivPoz = new Float32Array(Math.max(3, kivSay * 3)).fill(999)
  const kivGeo = new BufferGeometry(); kivGeo.setAttribute('position', new Float32BufferAttribute(kivPoz, 3))
  const kivilcim = new Points(kivGeo, new PointsMaterial({ color: 0xffb347, size: 0.07, transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false }))
  kivilcim.frustumCulled = false; sahne.add(kivilcim)
  const kivYon = Array.from({ length: KIV }, () => new Vector3(rnd() - 0.5, rnd() * 0.9 + 0.3, rnd() - 0.5).normalize().multiplyScalar(1.4 + rnd()))

  // Çözüm: sınıf tepsileri
  const tepsi = new InstancedMesh(new BoxGeometry(izgaraGen + 0.3, 0.05, RW * 0.9), new MeshStandardMaterial({ color: 0x1a1f33, metalness: 0.8, roughness: 0.3, emissive: 0x6366f1, emissiveIntensity: 0.15 }), SINIF)
  tepsi.instanceMatrix.setUsage(DynamicDrawUsage); tepsi.frustumCulled = false; sahne.add(tepsi)
  const izgaraOrtaX = (kolX(0) + kolX(KOL - 1)) / 2
  const tepsiY = (r) => 0.7 + (SINIF - 1 - r) * (K ? 0.55 : 0.48)

  // Toz
  const tozN = K ? 200 : 500, tozA = new Float32Array(tozN * 3)
  for (let i = 0; i < tozN; i++) { tozA[i * 3] = (rnd() - 0.5) * 60; tozA[i * 3 + 1] = ZEMIN + rnd() * 16; tozA[i * 3 + 2] = (rnd() - 0.5) * 50 }
  const tozGeo = new BufferGeometry(); tozGeo.setAttribute('position', new Float32BufferAttribute(tozA, 3))
  const toz = new Points(tozGeo, new PointsMaterial({ color: 0x8ea2ff, size: 0.05, transparent: true, opacity: 0.55, blending: AdditiveBlending, depthWrite: false }))
  sahne.add(toz)

  /* ---------- HUD ---------- */
  const H = {
    yerlesen: hud.querySelector('[data-hud-yerlesen]'), ceza: hud.querySelector('[data-hud-ceza]'), alt: hud.querySelector('[data-hud-alt]'),
    kayit: hud.querySelector('[data-hud-kayit]'), grafik: hud.querySelector('[data-hud-grafik]'), cubuk: hud.querySelector('[data-hud-cubuk]')
  }
  hud.querySelector('[data-hud-toplam]').textContent = GERCEK_DERS
  const gx = H.grafik.getContext('2d')
  const cezaF = (t) => Math.round(36 + 2444 * Math.pow(1 - t, 2.4))
  const altF = (t) => Math.round(31 * (1 - Math.pow(1 - t, 1.7)))
  OLAY.forEach((e) => { e.ceza = cezaF(e.t) })
  let sonHud = ''
  function hudCiz(tau, yerlesen) {
    const anah = yerlesen + '|' + Math.round(tau * 400)
    if (anah === sonHud) return
    sonHud = anah
    H.yerlesen.textContent = yerlesen
    H.ceza.textContent = cezaF(tau).toLocaleString('tr-TR')
    H.alt.textContent = altF(tau)
    H.cubuk.style.transform = `scaleX(${(yerlesen / GERCEK_DERS).toFixed(3)})`
    let olay = null; for (const e of OLAY) if (tau >= e.t) olay = e
    H.kayit.textContent = tau <= 0 ? 'Arama başlıyor: 8 çekirdek aynı anda…' : tau >= 1 ? 'Arama bitti · kesin kural ihlali yok' : olay ? `Çekirdek ${olay.bas + 1} daha iyi çözüm buldu · ceza ${olay.ceza.toLocaleString('tr-TR')} · ötekiler buradan devam ediyor` : 'Adaylar deneniyor…'
    const w = H.grafik.width, h = H.grafik.height
    gx.clearRect(0, 0, w, h)
    gx.strokeStyle = 'rgba(255,255,255,0.07)'; gx.lineWidth = 1
    for (let i = 1; i < 4; i++) { gx.beginPath(); gx.moveTo(0, i * h / 4); gx.lineTo(w, i * h / 4); gx.stroke() }
    const yy = (val) => h - 6 - (Math.log10(val + 10) - 1) / (Math.log10(2500) - 1) * (h - 12)
    const ciz = (f, c) => {
      gx.strokeStyle = c; gx.lineWidth = 2; gx.beginPath()
      const n = Math.max(2, Math.round(tau * 80))
      for (let i = 0; i <= n; i++) { const t = (i / n) * tau, x = (i / n) * tau * w; i ? gx.lineTo(x, yy(f(t))) : gx.moveTo(x, yy(f(t))) }
      gx.stroke()
    }
    ciz(cezaF, '#f472b6'); ciz(altF, '#34d399')
    for (const e of OLAY) if (tau >= e.t) { gx.fillStyle = '#67e8f9'; gx.beginPath(); gx.arc(e.t * w, yy(e.ceza), 3, 0, 6.3); gx.fill() }
  }

  /* ---------- Kamera ---------- */
  const DURAK = [
    { p: [1.2, 5.8, 13.5], h: [0, CEK_Y - 0.3, 0] },
    { p: [5.5, 8, 18], h: [0, 3.4, 0] },
    { p: [-9.5, 5.2, 7.5], h: [-1.5, ZEMIN + 1.6, kabinZ] },
    { p: [12, 8.5, 12], h: [0, 0, 0] },
    { p: [-8.5, 7.5, 9.5], h: [-3, 0.4, -1.5] },
    { p: [5, 13, 9.5], h: [1, 0, -0.6] },
    { p: [-13, 11, 15], h: [0, 2.6, -1] }
  ]
  const kp = new Vector3(), kh = new Vector3(), fare = { x: 0, y: 0, hx: 0, hy: 0 }
  function kameraYolu(T, zaman, en) {
    if (T < DURAK.length - 1) {
      const i = Math.max(0, Math.floor(T)), f = yumusak(0, 1, T - i), a = DURAK[i], b = DURAK[Math.min(DURAK.length - 1, i + 1)]
      kp.set(karis(a.p[0], b.p[0], f), karis(a.p[1], b.p[1], f), karis(a.p[2], b.p[2], f))
      kh.set(karis(a.h[0], b.h[0], f), karis(a.h[1], b.h[1], f), karis(a.h[2], b.h[2], f))
    } else { // sayfanın geri kalanı: yavaş yörünge
      const s = DURAK[DURAK.length - 1], g = yumusak(6, 7, T)
      const aci = (T - 6) * 0.32 + zaman * 0.015
      kp.set(karis(s.p[0], Math.sin(aci) * 21, g), karis(s.p[1], 9.5, g), karis(s.p[2], Math.cos(aci) * 21, g))
      kh.set(s.h[0], karis(s.h[1], 1.8, g), karis(s.h[2], 0, g))
    }
    const uzak = en < 0.75 ? 1.55 : en < 1.2 ? 1.2 : 1
    kp.sub(kh).multiplyScalar(uzak).add(kh)
    kp.x += Math.sin(zaman * 0.21) * 0.18 + fare.x * 0.8
    kp.y += Math.cos(zaman * 0.17) * 0.12 - fare.y * 0.5
    kamera.position.copy(kp); kamera.lookAt(kh)
  }
  if (matchMedia('(hover: hover)').matches) addEventListener('pointermove', (e) => { fare.hx = e.clientX / innerWidth - 0.5; fare.hy = e.clientY / innerHeight - 0.5 }, { passive: true })
  else if (window.DeviceOrientationEvent) addEventListener('deviceorientation', (e) => { if (e.gamma != null) { fare.hx = Math.max(-0.5, Math.min(0.5, e.gamma / 60)); fare.hy = Math.max(-0.5, Math.min(0.5, (e.beta - 45) / 90)) } }, { passive: true })

  /* ---------- Kare güncelleme ---------- */
  const tamam = new Color(0x6ee7b7), kirmizi = new Color(0xff2d55)
  let ledKirli = false
  function guncelle(T, zaman, dt) {
    const eAc = yumusak(0.15, 0.95, T)                 // çekirdek açılır
    const eKabin = (i) => yumusak(1.35 + faz[i] * 0.5, 1.95 + faz[i] * 0.5, T) // alan → kabin
    const eKabinGor = yumusak(1.3, 1.8, T) * (1 - yumusak(5.9, 6.3, T))
    const eLazer = sinirla((T - 2.45) / 0.65)          // 2.45 → 3.1
    const eBes = (i) => yumusak(3.2 + faz[i] * 0.35, 3.55 + faz[i] * 0.35, T) // kabin → besleyici
    const eKafa = yumusak(3.3, 3.8, T) * (1 - yumusak(5.95, 6.35, T))
    const tau = sinirla((T - 3.85) / 2.0)               // arama 3.85 → 5.85
    const eSup = sinirla((T - 5.85) / 0.35)             // onay süpürmesi
    const eTepsi = (r) => yumusak(6.0 + r * 0.025, 6.45 + r * 0.025, T)
    let yerlesen = 0
    const yerSay = []

    for (let i = 0; i < N; i++) {
      const m = moduller[i]
      let olcek = 1, don = 0
      if (T < 1.4) { // çekirdekten alana
        const k = yumusak(0.25 + faz[i] * 0.25, 0.85 + faz[i] * 0.15, T)
        const a = alan[i]
        A.set(a.x + Math.sin(zaman * 0.4 + faz[i] * 9) * 0.25, a.y + Math.cos(zaman * 0.33 + faz[i] * 7) * 0.25, a.z)
        v.set(0, CEK_Y, 0).lerp(A, k); olcek = Math.max(0.001, k); don = 1
        A.copy(v)
      } else if (T < 3.15) { // alan → kabin
        const k = eKabin(i), a = alan[i]
        A.set(a.x + Math.sin(zaman * 0.4 + faz[i] * 9) * 0.25 * (1 - k), a.y, a.z)
        kabinKonum(m, B); A.lerp(B, k); A.y += Math.sin(k * Math.PI) * 1.2; don = 1 - k
      } else if (tau <= 0 || zaman < 0) { // kabin → besleyici
        const k = eBes(i)
        kabinKonum(m, A); besKonum(m, B); A.lerp(B, k); A.y += Math.sin(k * Math.PI) * 1.6
      } else { // arama: taşıyıcı kafalar
        const [w0, w1] = m.pencere
        const u = sinirla((tau - w0) / (w1 - w0))
        if (u <= 0.3) besKonum(m, A)
        else if (u >= 1 || tau >= 1) { yuva(m.r, m.c, A); yerlesen++ }
        else {
          const hedefler = m.yanlis ? [m.yanlis, m] : [m]
          const s = (u - 0.3) / 0.7, n = hedefler.length, k = Math.min(n - 1, Math.floor(s * n)), f = s * n - k
          if (k === 0) besKonum(m, A); else yuva(hedefler[k - 1].r, hedefler[k - 1].c, A)
          yuva(hedefler[k].r, hedefler[k].c, B)
          const kalk = yumusak(0, 0.2, f), in_ = yumusak(0.8, 1, f), yol = yumusak(0.2, 0.8, f)
          const ux = karis(A.x, B.x, yol), uz = karis(A.z, B.z, yol)
          const ust = 2.2
          A.set(ux, karis(karis(A.y, ust, kalk), B.y, in_), uz)
          if (m.yanlis && k === 0 && f > 0.92) { ledler.setColorAt(i, kirmizi); ledKirli = true }
        }
      }
      // çözüm: tepsiler yükselir
      if (T > 5.95) { const e = eTepsi(m.r); if (A.y < 0.5) { yuva(m.r, m.c, A); A.y += e * tepsiY(m.r) } }
      if (don > 0) {
        const r = donus[i], h = hiz[i]
        e3.set(r.x + zaman * h.x * 0.8, r.y + zaman * h.y * 0.8, r.z)
        q.setFromEuler(e3).slerp(birim, 1 - don)
      } else q.copy(birim)
      o.position.copy(A); o.quaternion.copy(q); o.scale.setScalar(olcek); o.updateMatrix()
      modlar.setMatrixAt(i, o.matrix); ledler.setMatrixAt(i, o.matrix)
    }
    modlar.instanceMatrix.needsUpdate = true; ledler.instanceMatrix.needsUpdate = true

    // LED renkleri: reddedilen kırmızı yanıp söner, çözümde yeşil onay dalgası
    if (eSup > 0 && eSup < 1 || ledKirli) {
      const on = karis(tahtaX0 - 2, -tahtaX0 + 2, eSup)
      moduller.forEach((m, i) => {
        const d = Math.abs(kolX(m.c) - on)
        renk.copy(ogrRenk[m.ogr]).multiplyScalar(1.6)
        if (eSup > 0 && eSup < 1 && d < 2.2) renk.lerp(tamam, 1 - d / 2.2).multiplyScalar(1 + (1 - d / 2.2) * 0.8)
        ledler.setColorAt(i, renk)
      })
      ledler.instanceColor.needsUpdate = true
      ledKirli = eSup > 0 && eSup < 1
    }

    // Çekirdek karoları
    const ckGor = 1 - yumusak(0.7, 1.15, T)
    for (let j = 0; j < ckSay; j++) {
      const d = ckVeri[j]
      const nefes = 0.04 + Math.sin(zaman * 1.6) * 0.03
      v.copy(d.p).multiplyScalar(1 + nefes).addScaledVector(d.yon, eAc * eAc * 9)
      e3.set(zaman * 0.25, zaman * 0.35, 0); q.setFromEuler(e3)
      v.applyQuaternion(q); v.y += CEK_Y
      e3.set(d.r.x * eAc, d.r.y * eAc, d.r.z * eAc); o.quaternion.setFromEuler(e3).premultiply(q)
      o.position.copy(v); o.scale.setScalar(Math.max(0.001, ckGor)); o.updateMatrix(); ckKaro.setMatrixAt(j, o.matrix)
    }
    ckKaro.instanceMatrix.needsUpdate = true
    ckIc.scale.setScalar(Math.max(0.001, (1 - yumusak(0.2, 0.9, T)) * (0.95 + Math.sin(zaman * 3) * 0.05)))

    // Kabinler, port, kablolar
    for (let k = 0; k < OG; k++) {
      const y = ZEMIN + kabinYuk / 2 - (1 - eKabinGor) * (kabinYuk + 0.2)
      const x = kabinX(k)
      const kos = [[-0.8, -0.42], [0.8, -0.42], [-0.8, 0.42], [0.8, 0.42]]
      kos.forEach(([dx, dz], j) => { o.position.set(x + dx, y, kabinZ + dz); o.quaternion.copy(birim); o.scale.set(1, Math.max(0.001, eKabinGor), 1); o.updateMatrix(); direk.setMatrixAt(k * 4 + j, o.matrix) })
      for (let j = 0; j < 2; j++) { o.position.set(x, ZEMIN + 0.05 + j * (kabinYuk - 0.05) * eKabinGor, kabinZ); o.scale.setScalar(Math.max(0.001, eKabinGor)); o.updateMatrix(); kabinTaban.setMatrixAt(k * 2 + j, o.matrix) }
    }
    direk.instanceMatrix.needsUpdate = true; kabinTaban.instanceMatrix.needsUpdate = true
    const eKablo = yumusak(1.4, 1.9, T) * (1 - yumusak(3.0, 3.4, T))
    kabloMat.opacity = eKablo; cizgiDoku.offset.x -= dt * 0.9
    port.material.emissiveIntensity = 0.15 + eKablo * 0.9
    port.scale.setScalar(Math.max(0.001, eKabinGor))

    // Lazer ve kilitler
    const lx = karis(tahtaX0 - 0.5, -tahtaX0 + 0.5, eLazer)
    const lg = eLazer > 0 && eLazer < 1 ? 1 : 0
    lazerMat.opacity = lg * (0.28 + Math.sin(zaman * 40) * 0.05)
    lazer.position.set(lx, 0.8, 0); lazerCizgi.position.set(lx, 0.02, 0); lazerCizgi.visible = lg > 0
    yuzeyMat.emissiveIntensity = 0.12 + yumusak(2.4, 2.9, T) * 0.4 - yumusak(5.9, 6.4, T) * 0.25
    kapaliListe.forEach((kp_, j) => {
      const x = kolX(kp_.c), gecti = sinirla((lx - x) / 1.4)
      const y = 0.06 + (1 - yayli(gecti)) * 1.6
      o.position.set(x, T > 3.1 ? 0.06 : y, satZ(kp_.r)); o.quaternion.copy(birim)
      o.scale.setScalar(T > 3.1 || gecti > 0 ? 1 : 0.001)
      if (T > 5.95) o.position.y += eTepsi(kp_.r) * tepsiY(kp_.r)
      o.updateMatrix(); kilit.setMatrixAt(j, o.matrix)
    })
    kilit.instanceMatrix.needsUpdate = true
    kilitMat.emissiveIntensity = 0.45 + Math.sin(zaman * 4) * 0.15

    // Kafalar
    const kafaY = RAY_Y + (1 - eKafa) * 6
    for (const r of raylar) { r.position.y = kafaY + 0.2; r.scale.x = Math.max(0.001, eKafa) }
    for (let h = 0; h < BAS; h++) {
      let hx = BX[h], hz = besleyiciZ - 0.2, hy = MOD_Y + 0.6
      if (tau > 0 && tau < 1) {
        const liste = bolgeSira[h], n = liste.length, j = Math.min(n - 1, Math.floor(tau * n))
        const m = moduller[liste[j]], u = tau * n - j
        if (u < 0.3) { // önceki yuvadan besleyiciye dönüş
          const onceki = j > 0 ? moduller[liste[j - 1]] : null
          if (onceki) yuva(onceki.r, onceki.c, A); else besKonum(m, A)
          besKonum(m, B); const f = yumusak(0, 1, u / 0.3)
          hx = karis(A.x, B.x, f); hz = karis(A.z, B.z, f); hy = 1.6 + Math.sin(f * Math.PI) * 0.4 - yumusak(0.8, 1, f) * (1.6 - B.y - 0.25)
        } else { modlar.getMatrixAt(liste[j], o.matrix); v.setFromMatrixPosition(o.matrix); hx = v.x; hz = v.z; hy = v.y + 0.16 }
      } else if (tau >= 1) { hx = BX[h]; hz = 0; hy = 1.8 }
      const kg = eKafa > 0.01 ? 1 : 0.001
      o.quaternion.copy(birim); o.scale.set(kg, kg, kg)
      o.position.set(hx, kafaY, 0); o.updateMatrix(); kopru.setMatrixAt(h, o.matrix)
      o.position.set(hx, kafaY - 0.22, hz); o.updateMatrix(); araba.setMatrixAt(h, o.matrix)
      o.position.set(hx, kafaY - 0.4, hz); o.updateMatrix(); halka.setMatrixAt(h, o.matrix)
      o.position.set(hx, kafaY - 0.38, hz); o.scale.set(kg, kg * Math.max(0.05, kafaY - 0.38 - hy), kg); o.updateMatrix(); nozul.setMatrixAt(h, o.matrix)
      o.scale.setScalar(Math.max(0.001, yumusak(3.1, 3.4, T) * (1 - yumusak(5.9, 6.2, T)))); o.position.set(BX[h], 0.0, besleyiciZ); o.updateMatrix(); besTepsi.setMatrixAt(h, o.matrix)
    }
    for (const im of [kopru, araba, halka, nozul, besTepsi]) im.instanceMatrix.needsUpdate = true

    // Dalga
    let dalgaGor = 0
    for (const e of OLAY) {
      const s = (tau - e.t) / 0.07
      if (s > 0 && s < 1) { dalga.position.set(BX[e.bas], 0.25, 0); dalga.scale.setScalar(0.5 + s * (Wb * 0.75)); dalgaGor = (1 - s) * 0.9 }
    }
    dalgaMat.opacity = dalgaGor

    // Kıvılcımlar
    let ki = 0
    for (let n = 0; n < yanlislar.length && ki < kivSay; n++) {
      const m = moduller[yanlislar[n]], [w0, w1] = m.pencere
      const tr = w0 + (w1 - w0) * (0.3 + 0.7 * 0.5 * 0.96)
      const s = (tau - tr) / ((w1 - w0) * 0.45)
      for (let j = 0; j < KIV; j++, ki++) {
        if (s > 0 && s < 1 && tau < 1) {
          yuva(m.yanlis.r, m.yanlis.c, v); const d = kivYon[j]
          kivPoz[ki * 3] = v.x + d.x * s * 0.9; kivPoz[ki * 3 + 1] = v.y + 0.1 + d.y * s * 0.9 - s * s * 1.2; kivPoz[ki * 3 + 2] = v.z + d.z * s * 0.9
        } else kivPoz[ki * 3 + 1] = -99
      }
    }
    kivGeo.attributes.position.needsUpdate = true

    // Tepsiler
    for (let r = 0; r < SINIF; r++) {
      const e = T > 5.95 ? eTepsi(r) : 0
      o.position.set(izgaraOrtaX, e * tepsiY(r) - 0.03, satZ(r)); o.quaternion.copy(birim); o.scale.setScalar(e > 0.02 ? 1 : 0.001); o.updateMatrix(); tepsi.setMatrixAt(r, o.matrix)
    }
    tepsi.instanceMatrix.needsUpdate = true

    toz.rotation.y = zaman * 0.01

    // HUD
    const hudG = yumusak(3.65, 3.9, T) * (1 - yumusak(6.2, 6.5, T))
    hud.style.opacity = hudG.toFixed(3)
    hud.style.visibility = hudG > 0.01 ? 'visible' : 'hidden'
    if (hudG > 0.01) hudCiz(tau, tau >= 1 ? GERCEK_DERS : Math.round(yerlesen / N * GERCEK_DERS))
    // Sayfanın geri kalanında sahne geri plana çekilir
    kokEl.style.setProperty('--sahne-opak', (1 - yumusak(6.6, 7.3, T) * 0.6).toFixed(3))
  }

  /* ---------- Sahne zamanı: sayfadaki çapalardan ---------- */
  const capalar = Array.from(document.querySelectorAll('[data-sahne]'))
  function sahneZamani() {
    const orta = innerHeight / 2
    let onceki = null
    for (let i = 0; i < capalar.length; i++) {
      const r = capalar[i].getBoundingClientRect()
      const m = Math.min(r.top + r.height / 2, r.top + innerHeight * 0.5) // uzun bölümlerde başlık hizası
      if (m > orta) {
        if (!onceki) return i
        return onceki.i + sinirla((orta - onceki.m) / (m - onceki.m))
      }
      onceki = { i, m }
    }
    return capalar.length - 1
  }

  /* ---------- Boyut: adres çubuğu açılıp kapanınca yeniden boyutlama yok (titreme düzeltmesi) ---------- */
  let w = 0, h = 0
  function boyutla(zorla) {
    const nw = tuval.clientWidth, nh = tuval.clientHeight
    if (!nw || !nh) return
    if (!zorla && nw === w && Math.abs(nh - h) < h * 0.25 && matchMedia('(pointer: coarse)').matches) return
    if (!zorla && nw === w && nh === h) return
    w = nw; h = nh
    renderer.setSize(w, h, false)
    kamera.aspect = w / h
    kamera.fov = K || w / h < 0.9 ? 52 : 38
    kamera.updateProjectionMatrix()
    // Masaüstünde metin solda: sahne sağa; telefonda metin altta: sahne yukarı
    if (w / h >= 0.9 && !K) kamera.setViewOffset(w, h, -w * 0.16, 0, w, h)
    else kamera.setViewOffset(w, h, 0, h * 0.17, w, h)
  }
  let boyutZaman
  addEventListener('resize', () => { clearTimeout(boyutZaman); boyutZaman = setTimeout(() => boyutla(false), 150) }, { passive: true })
  boyutla(true)

  /* ---------- FPS ölçer ve kalite kademeleri (histerezisli) ---------- */
  const fpsEl = fpsGoster ? Object.assign(document.createElement('div'), { className: 'fps-sayac' }) : null
  if (fpsEl) document.body.appendChild(fpsEl)
  const sure = { g: 0, r: 0, n: 0 }
  const basarisiz = new Set()
  let pencere = [], pencereBas = 0, iyiSeri = 0, kotuSeri = 0
  function olc(simdi, dt) {
    if (kaliteSabit) return
    if (!pencereBas) { pencereBas = simdi; pencere = []; return }
    pencere.push(dt)
    if (simdi - pencereBas < 2000) return
    const sirali = pencere.slice().sort((a, b) => a - b), medyan = sirali[sirali.length >> 1]
    const fps = pencere.length / ((simdi - pencereBas) / 1000)
    pencereBas = simdi; pencere = []
    if (fpsEl) { fpsEl.textContent = Math.round(fps) + ' FPS · kademe ' + kademe + ' · js ' + (sure.g / Math.max(1, sure.n)).toFixed(1) + ' ms · çizim ' + (sure.r / Math.max(1, sure.n)).toFixed(1) + ' ms · T ' + T.toFixed(2); sure.g = sure.r = sure.n = 0 }
    if (medyan > 400) return // kısılmış sekme: yok say
    if (fps < 30 && kademe < KADEME.length - 1) { basarisiz.add(kademe); kademe++; iyiSeri = 0; renderer.setPixelRatio(KADEME[kademe]); boyutla(true); kokEl.classList.toggle('kalite-dusuk', kademe === 2); return }
    if (kademe === KADEME.length - 1 && fps < 20) { if (++kotuSeri >= 3) { dur(); sadeyeGec() } return } else kotuSeri = 0
    if (fps > 55 && kademe > 0 && !basarisiz.has(kademe - 1)) { if (++iyiSeri >= 3) { kademe--; iyiSeri = 0; renderer.setPixelRatio(KADEME[kademe]); boyutla(true); kokEl.classList.toggle('kalite-dusuk', kademe === 2) } } else iyiSeri = 0
  }

  /* ---------- Döngü: kaydırma yokken ve sahne sakinken seyrek çiz ---------- */
  let T = sahneZamani(), hedefT = T, calisiyor = false, raf = 0, onceki = 0, sayac = 0, sonKaydirma = performance.now()
  const baslangic = performance.now()
  addEventListener('scroll', () => { sonKaydirma = performance.now() }, { passive: true })
  function kare(simdi) {
    raf = requestAnimationFrame(kare)
    const dt = Math.min(0.1, (simdi - (onceki || simdi)) / 1000); onceki = simdi
    olc(simdi, dt * 1000)
    hedefT = sahneZamani()
    const fark = hedefT - T
    T += fark * (1 - Math.exp(-dt * 7))
    fare.x += (fare.hx - fare.x) * (1 - Math.exp(-dt * 3)); fare.y += (fare.hy - fare.y) * (1 - Math.exp(-dt * 3))
    const sakin = Math.abs(fark) < 0.0015 && simdi - sonKaydirma > 1200 && T > 6.6
    if (sakin && (sayac++ % 3)) return // geri planda ~20 kare/sn yeter
    const zaman = (simdi - baslangic) / 1000
    const t0 = performance.now()
    guncelle(T, zaman, dt)
    kameraYolu(T, zaman, w / h)
    const t1 = performance.now()
    renderer.render(sahne, kamera)
    if (fpsEl) { sure.g += t1 - t0; sure.r += performance.now() - t1; sure.n++ }
  }
  function basla() { if (!calisiyor) { calisiyor = true; onceki = 0; pencereBas = 0; raf = requestAnimationFrame(kare) } }
  function dur() { if (calisiyor) { calisiyor = false; cancelAnimationFrame(raf) } }
  document.addEventListener('visibilitychange', () => { document.hidden ? dur() : basla() })
  tuval.addEventListener('webglcontextlost', (e) => { e.preventDefault(); dur(); sadeyeGec() })

  // Gölgelendiricileri ilk kareden önce derle, sonra görünür yap
  guncelle(T, 0, 0); kameraYolu(T, 0, w / h)
  try { await renderer.compileAsync(sahne, kamera) } catch (e) { /* eski tarayıcı: ilk karede derlenir */ }
  renderer.render(sahne, kamera)
  basla()
  requestAnimationFrame(() => requestAnimationFrame(() => kokEl.classList.add('sahne-hazir')))
}
