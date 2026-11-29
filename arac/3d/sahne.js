/* BİLMAT 3D — "Dijital dizgi fabrikası". Bütün sayfanın arkasında tek sahne; kaydırdıkça ilerler.
   T (sahne zamanı) sayfadaki [data-sahne] çapalarından hesaplanır: 0 giriş, 1 çekirdek açılır,
   2 veri hattı ve öğretmen kabinleri, 3 kesin kurallar (lazer ve kilitler), 4–5 CP-SAT araması
   (8 taşıyıcı kafa = 8 çekirdek), 6 çözüm (sınıf tepsileri), 7+ sayfanın geri kalanı (sakin yörünge).
   Performans kuralları: piksel oranı kademeleri, EffectComposer yok, gölge yok (sahte, pişmiş temas gölgesi),
   tek yönlü ışık + IBL (RoomEnvironment, dosya indirmez), hareket yokken seyrek çizim, sekme gizliyken durur. */
import {
  WebGLRenderer, Scene, PerspectiveCamera, Fog, DirectionalLight, PMREMGenerator, InstancedMesh, Mesh,
  MeshStandardMaterial, MeshBasicMaterial, BoxGeometry, PlaneGeometry, RingGeometry, CylinderGeometry, SphereGeometry,
  TubeGeometry, CatmullRomCurve3, ConeGeometry, BufferGeometry, Float32BufferAttribute, Points, PointsMaterial, CanvasTexture,
  Object3D, Vector3, Quaternion, Euler, Color, DynamicDrawUsage, ACESFilmicToneMapping, AdditiveBlending,
  RepeatWrapping, SRGBColorSpace, DoubleSide, BackSide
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
const GERCEK_DERS = 983 // gösterilen okul: gerçek bir MTAL'nin 1,5 katı (77 öğretmen, 42 şube, 983 haftalık saat)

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
  // 7. sahne: kilitlenen dersler yerinde kalır, ötekiler satırda yer değiştirir (yeni sürüm)
  for (let r = 0; r < SINIF; r++) {
    const acik = moduller.filter((m) => m.r === r && !(m.kilitli = rnd() < 0.35)).sort((x, y) => x.c - y.c)
    acik.forEach((m, j) => { m.yeniC = acik[(j + 1) % acik.length].c })
  }
  moduller.forEach((m) => { if (m.yeniC === undefined) m.yeniC = m.c })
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
  // Modüller arama boyunca öğretmen kabininde (rafta) bekler; kafalar dersi doğrudan raftan alır
  const besKonum = (m, h) => kabinKonum(m, h)
  const yuva = (r, c, h) => h.set(kolX(c), MOD_Y, satZ(r))

  /* ---------- Açılış: logo renklerinde 3D küp; açılınca içinden hacimli, neon haleli "BM" çıkar ---------- */
  const lMor = new Color('#7C3AED'), lCivit = new Color('#4F46E5'), lMavi = new Color('#2563EB'), lTurkuaz = new Color('#14B8A6')
  const logoRenk = (k, h) => { if (k < 0.33) h.copy(lMor).lerp(lCivit, k / 0.33); else if (k < 0.66) h.copy(lCivit).lerp(lMavi, (k - 0.33) / 0.33); else h.copy(lMavi).lerp(lTurkuaz, (k - 0.66) / 0.34); return h }
  const CK = 4, karoVeri = []
  for (let x = 0; x < CK; x++) for (let y = 0; y < CK; y++) for (let z = 0; z < CK; z++) {
    const pp = new Vector3(x - 1.5, y - 1.5, z - 1.5)
    karoVeri.push({ p: pp, k: (x + (CK - 1 - y) + (CK - 1 - z)) / (3 * (CK - 1)), yon: pp.clone().normalize().add(new Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(0.7)).normalize(), r: new Euler(rnd() * 4, rnd() * 4, rnd() * 4) })
  }
  const karoMat = new MeshStandardMaterial({ metalness: 0.7, roughness: 0.22 })
  const karo = new InstancedMesh(new RoundedBoxGeometry(0.93, 0.93, 0.93, 2, 0.09), karoMat, karoVeri.length)
  karoVeri.forEach((d, i) => karo.setColorAt(i, logoRenk(d.k, renk).multiplyScalar(1.1)))
  karo.instanceColor.needsUpdate = true; karo.instanceMatrix.setUsage(DynamicDrawUsage); karo.frustumCulled = false; sahne.add(karo)
  const ckIc = new Mesh(new SphereGeometry(1.3, 32, 16), new MeshBasicMaterial({ color: 0xc4b5fd, transparent: true, opacity: 0.95, toneMapped: false }))
  sahne.add(ckIc)
  // "BM": iki katmanlı (önü logo renklerinde, arkası lacivert) voksel harfler + neon hale
  const HARF = {
    B: ['111110', '110011', '110011', '111110', '110011', '110011', '111110'],
    M: ['1100011', '1110111', '1111111', '1101011', '1100011', '1100011', '1100011']
  }
  const HP = 0.42, voksel = [], vokselOn = []
  ;[['B', -2.86], ['M', -0.12]].forEach(([hh, x0]) => HARF[hh].forEach((satir, ry) => [...satir].forEach((b, rx) => {
    if (b !== '1') return
    const x = x0 + rx * HP + HP / 2, y = (3 - ry) * HP
    vokselOn.push(voksel.length); voksel.push(new Vector3(x, y, HP / 2)); voksel.push(new Vector3(x, y, -HP / 2))
  })))
  const harfMat = new MeshStandardMaterial({ metalness: 0.45, roughness: 0.22 })
  const harf = new InstancedMesh(new RoundedBoxGeometry(0.4, 0.4, 0.4, 2, 0.06), harfMat, voksel.length)
  const lacivert = new Color('#1E1B4B')
  voksel.forEach((vv, i) => harf.setColorAt(i, i % 2 === 0 ? logoRenk(sinirla((vv.x + 2.9) / 5.8), renk).multiplyScalar(1.25) : lacivert))
  harf.instanceColor.needsUpdate = true; harf.instanceMatrix.setUsage(DynamicDrawUsage); harf.frustumCulled = false; sahne.add(harf)
  const haleMat = new MeshBasicMaterial({ transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, side: BackSide, toneMapped: false })
  const hale = new InstancedMesh(new BoxGeometry(0.62, 0.62, 0.9), haleMat, vokselOn.length)
  vokselOn.forEach((vi, j) => hale.setColorAt(j, logoRenk(sinirla((voksel[vi].x + 2.9) / 5.8), renk).multiplyScalar(0.9)))
  hale.instanceColor.needsUpdate = true; hale.instanceMatrix.setUsage(DynamicDrawUsage); hale.frustumCulled = false; sahne.add(hale)
  const logoQ = new Quaternion(), logoE = new Euler(), harfE = new Euler(), harfQ = new Quaternion(), vokselDunya = vokselOn.map(() => new Vector3())
  const vokselFaz = voksel.map(() => rnd())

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

  /* ---------- Bölüm şekilleri: modüller LED piksel olur ---------- */
  const SEKIL_Y = 5.3, SEKIL_Z = 1.0, PX = 0.52, PY = 0.56
  const SW = 26, SH = 18
  function hucre(ciz) {
    const c = tuvalYap(SW, SH, (g) => { g.fillStyle = g.strokeStyle = '#fff'; ciz(g) })
    const d = c.getContext('2d').getImageData(0, 0, SW, SH).data, h = []
    for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) if (d[(y * SW + x) * 4 + 3] > 110) h.push([x, y])
    for (let i = h.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [h[i], h[j]] = [h[j], h[i]] }
    return h
  }
  const yol = (g, nk, kapali_) => { g.beginPath(); nk.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); if (kapali_) g.closePath() }
  const SEKILLER = [
    hucre((g) => { // Özellikler: işlemci yongası
      g.fillRect(7, 3, 12, 12); g.clearRect(9, 5, 8, 8); g.fillRect(10.5, 6.5, 5, 5)
      for (let k = 0; k < 4; k++) { const t = 7.6 + k * 3; g.fillRect(t, 0.2, 1.5, 2.6); g.fillRect(t, 15.2, 1.5, 2.6); g.fillRect(3.8, 3.6 + k * 3, 3, 1.5); g.fillRect(19.2, 3.6 + k * 3, 3, 1.5) }
    }),
    hucre((g) => { // Ekranlar: monitör ve çizelge
      g.lineWidth = 1.4; g.strokeRect(2.5, 1.5, 21, 11.5)
      for (let y = 4; y < 12; y += 3) for (let x = 5; x < 22; x += 3) g.fillRect(x, y, 2, 1.6)
      g.fillRect(11.5, 13.5, 3, 2); g.fillRect(8, 15.6, 10, 1.6)
    }),
    hucre((g) => { // Videolar: oynat
      g.lineWidth = 1.5; g.beginPath(); g.arc(13, 9, 7.6, 0, 6.3); g.stroke()
      yol(g, [[10.2, 4.6], [10.2, 13.4], [17.6, 9]], true); g.fill()
    }),
    hucre((g) => { // Kurulum: indir
      g.fillRect(11.2, 0.5, 3.6, 8); yol(g, [[6.5, 7.5], [19.5, 7.5], [13, 14]], true); g.fill()
      g.fillRect(3, 15.6, 20, 1.6); g.fillRect(3, 11.5, 1.6, 5.7); g.fillRect(21.4, 11.5, 1.6, 5.7)
    }),
    hucre((g) => { g.font = '900 19px "Segoe UI", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', 13, 9.8) }), // SSS
    hucre((g) => { // İletişim: kapanış, piksel harflerle BM (harfler arası açık, kenarlar keskin)
      g.fillRect(1, 2, 3, 14); g.fillRect(1, 2, 8, 3); g.fillRect(1, 8, 8, 2); g.fillRect(1, 13, 9, 3)
      g.fillRect(8, 3, 3, 5); g.fillRect(9, 10, 3, 5)
      g.fillRect(14, 2, 3, 14); g.fillRect(22, 2, 3, 14)
      for (let k = 0; k < 3; k++) { g.fillRect(17 + k, 3 + k * 2, 1, 3); g.fillRect(21 - k, 3 + k * 2, 1, 3) }
    })
  ]
  const sira = Array.from({ length: N }, (_, i) => i)
  for (let i = N - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [sira[i], sira[j]] = [sira[j], sira[i]] }
  const derece = new Array(N); sira.forEach((mi, k) => { derece[mi] = k })
  function sekilPoz(sI, i, out, zaman) {
    const S = SEKILLER[sI], rk = derece[i]
    if (rk >= S.length) return false
    const [cx, cy] = S[rk], sc = (K ? 0.66 : 1) * (sI === SEKILLER.length - 1 ? (K ? 0.8 : 0.84) : 1)
    const x = (cx - SW / 2 + 0.5) * PX * sc, y = (SH / 2 - cy - 0.5) * PY * sc
    const son_ = sI === SEKILLER.length - 1 ? 0.3 : 1
    const z = Math.sin(zaman * 1.8 + cx * 0.45 + cy * 0.3) * 0.07 * son_
    const a = Math.sin(zaman * 0.3 + sI) * 0.28 * son_, ca = Math.cos(a), sa = Math.sin(a)
    out.set(x * ca + z * sa, SEKIL_Y + y, -x * sa + z * ca + SEKIL_Z)
    return true
  }
  const parkPoz = (m, out) => yuva(m.r, m.yeniC, out)
  let sekilOdak = 0
  let sonBm = 0
  const renk2 = new Color(), renk3 = new Color()
  // BM'nin arkasında yumuşak logo ışığı
  const bmIsik = new Mesh(new PlaneGeometry(K ? 13 : 17, K ? 9 : 11.5), new MeshBasicMaterial({
    map: new CanvasTexture(tuvalYap(128, 128, (g, w_, h_) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(139,92,246,0.9)'); gr.addColorStop(0.45, 'rgba(99,102,241,0.35)'); gr.addColorStop(1, 'rgba(34,211,238,0)'); g.fillStyle = gr; g.fillRect(0, 0, w_, h_) })),
    transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, toneMapped: false }))
  bmIsik.position.set(0, SEKIL_Y, SEKIL_Z - 1.4); bmIsik.visible = false; sahne.add(bmIsik)


  /* ---------- Neon şeritler ve ışık hüzmeleri ---------- */
  const neonMat = new MeshBasicMaterial({ toneMapped: false })
  const neonGeo = [new BoxGeometry(Wb + 0.08, 0.05, 0.05), new BoxGeometry(0.05, 0.05, Db + 0.08)]
  ;[[0, Db / 2, 0], [0, -Db / 2, 0], [Wb / 2, 0, 1], [-Wb / 2, 0, 1]].forEach(([x, z, g]) => { const n = new Mesh(neonGeo[g], neonMat); n.position.set(x, 0.01, z); sahne.add(n) })
  const huzmeDoku = new CanvasTexture(tuvalYap(4, 128, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.75, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0.9)'); g.fillStyle = gr; g.fillRect(0, 0, w, h) }))
  const huzmeler = (K ? ['#8B5CF6', '#22D3EE'] : ['#8B5CF6', '#22D3EE', '#EC4899']).map((hx, i, dizi) => {
    const m = new Mesh(new ConeGeometry(3.2, 26, 32, 1, true).translate(0, -13, 0), new MeshBasicMaterial({ color: hx, map: huzmeDoku, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, toneMapped: false }))
    m.position.set((i - (dizi.length - 1) / 2) * 14, ZEMIN, -9); sahne.add(m); return m
  })

  /* ---------- Patlamalar: kaydırırken eşik geçilince, gerçek zamanlı kıvılcım + parlama ---------- */
  const PN = K ? 110 : 190, PH = 3
  const patPoz = new Float32Array(PN * PH * 3).fill(-999), patRenk = new Float32Array(PN * PH * 3)
  const patGeo = new BufferGeometry(); patGeo.setAttribute('position', new Float32BufferAttribute(patPoz, 3)); patGeo.setAttribute('color', new Float32BufferAttribute(patRenk, 3))
  const patNokta = new Points(patGeo, new PointsMaterial({ size: 0.13, vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false }))
  patNokta.frustumCulled = false; sahne.add(patNokta)
  const patYon = Array.from({ length: PN }, () => { const u = rnd() * 2 - 1, th = rnd() * 6.283, s_ = Math.sqrt(1 - u * u); return new Vector3(s_ * Math.cos(th), u, s_ * Math.sin(th)).multiplyScalar(0.5 + rnd()) })
  const parlamalar = Array.from({ length: PH }, () => { const m = new Mesh(new SphereGeometry(1, 24, 12), new MeshBasicMaterial({ transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, toneMapped: false })); sahne.add(m); return m })
  const patlar = Array.from({ length: PH }, () => ({ bas: -99, poz: new Vector3(), renk: new Color(), guc: 1 }))
  let patSira = 0
  const NEON = ['#22D3EE', '#A78BFA', '#F472B6', '#34D399', '#60A5FA', '#E879F9']
  const TETIK = [
    { t: 0.3, poz: [0, CEK_Y, 0], renk: '#C4B5FD', guc: 1.8 },
    { t: 3.05, poz: [-tahtaX0, 0.6, 0], renk: '#FB7185', guc: 0.9 },
    { t: 5.88, poz: [0, 0.6, 0], renk: '#6EE7B7', guc: 1.6 },
    { t: 6.9, poz: [0, 2.6, 0], renk: '#FBBF24', guc: 1.3 },
    ...[7.95, 8.86, 9.86, 10.86, 11.86, 12.86].map((t, i) => ({ t, poz: [0, SEKIL_Y, SEKIL_Z], renk: NEON[i % NEON.length], guc: 1.5 }))
  ]
  let oncekiT = null
  function patlat(tk, simdi) {
    const p_ = patlar[patSira]; parlamalar[patSira].material.color.set(tk.renk)
    p_.bas = simdi; p_.poz.set(...tk.poz); p_.renk.set(tk.renk); p_.guc = tk.guc; patSira = (patSira + 1) % PH
  }
  function patlamaGuncelle(T, simdi) {
    if (oncekiT !== null && T > oncekiT) for (const tk of TETIK) if (oncekiT < tk.t && T >= tk.t && T - tk.t < 0.4) patlat(tk, simdi)
    oncekiT = T
    for (let b = 0; b < PH; b++) {
      const p_ = patlar[b], yas = (simdi - p_.bas) / 1400
      const fl = parlamalar[b]
      if (yas < 0 || yas > 1) { fl.visible = false; for (let j = 0; j < PN; j++) patPoz[(b * PN + j) * 3 + 1] = -999; continue }
      const yr = 1 - Math.exp(-yas * 4)
      for (let j = 0; j < PN; j++) {
        const d = patYon[j], k = (b * PN + j) * 3
        patPoz[k] = p_.poz.x + d.x * yr * 6 * p_.guc; patPoz[k + 1] = p_.poz.y + d.y * yr * 6 * p_.guc - yas * yas * 2.5; patPoz[k + 2] = p_.poz.z + d.z * yr * 6 * p_.guc
        const sn = (1 - yas) * (1 - yas) * 1.6
        patRenk[k] = p_.renk.r * sn; patRenk[k + 1] = p_.renk.g * sn; patRenk[k + 2] = p_.renk.b * sn
      }
      const fy = yas / 0.35
      fl.visible = fy < 1; fl.position.copy(p_.poz); fl.scale.setScalar(0.3 + fy * 2.6 * p_.guc); fl.material.opacity = (1 - fy) * 0.55
    }
    patGeo.attributes.position.needsUpdate = true; patGeo.attributes.color.needsUpdate = true
  }

  /* ---------- Kamera ---------- */
  const DURAK = [
    { p: [1.4, 5.6, 16.5], h: [0, CEK_Y - 0.2, 0] },
    { p: [5.5, 8, 18], h: [0, 3.4, 0] },
    { p: [-9.5, 5.2, 7.5], h: [-1.5, ZEMIN + 1.6, kabinZ] },
    { p: [12, 8.5, 12], h: [0, 0, 0] },
    { p: [-8.5, 7.5, 9.5], h: [-3, 0.4, -1.5] },
    { p: [5, 13, 9.5], h: [1, 0, -0.6] },
    { p: [-13, 11, 15], h: [0, 2.6, -1] },
    { p: [10, 8, 14], h: [0, 2.8, -1] }
  ]
  const kp = new Vector3(), kh = new Vector3(), fare = { x: 0, y: 0, hx: 0, hy: 0 }
  function kameraYolu(T, zaman, en) {
    if (T < DURAK.length - 1) {
      const i = Math.max(0, Math.floor(T)), f = yumusak(0, 1, T - i), a = DURAK[i], b = DURAK[Math.min(DURAK.length - 1, i + 1)]
      kp.set(karis(a.p[0], b.p[0], f), karis(a.p[1], b.p[1], f), karis(a.p[2], b.p[2], f))
      kh.set(karis(a.h[0], b.h[0], f), karis(a.h[1], b.h[1], f), karis(a.h[2], b.h[2], f))
    } else { // bölüm başları: şekle bakan kamera
      const son = DURAK[DURAK.length - 1], g = yumusak(DURAK.length - 1, DURAK.length - 0.05, T)
      const salin = Math.sin(zaman * 0.12) * 2.2
      const sd = K ? 21 : 24
      kp.set(karis(son.p[0], salin, g), karis(son.p[1], SEKIL_Y + 0.4, g), karis(son.p[2], SEKIL_Z + sd, g))
      kh.set(karis(son.h[0], 0, g), karis(son.h[1], SEKIL_Y - (K ? 1.2 : 2.6), g), karis(son.h[2], SEKIL_Z, g))
    }
    sekilOdak = yumusak(DURAK.length - 1, DURAK.length - 0.05, T)
    const uzak = karis(en < 0.75 ? 1.55 : en < 1.2 ? 1.2 : 1, 1, yumusak(DURAK.length - 1, DURAK.length - 0.05, T))
    kp.sub(kh).multiplyScalar(uzak).add(kh)
    kp.x += Math.sin(zaman * 0.21) * 0.18 + fare.x * 0.8
    kp.y += Math.cos(zaman * 0.17) * 0.12 - fare.y * 0.5
    kamera.position.copy(kp); kamera.lookAt(kh)
    if (w && !K && w / h >= 0.9) { const ox = -w * 0.16 * (1 - sekilOdak); if (Math.abs(ox - sonOx) > 0.5) { sonOx = ox; kamera.setViewOffset(w, h, ox, 0, w, h) } }
  }
  let sonOx = 0
  // Sürpriz efektler: sayfa 'bilmat-surpriz' olayı gönderir (menü, video, büyütme, indirme, kılavuz).
  // İçeriğin ve pencerelerin ÜSTÜNDE görünsün diye ayrı, şeffaf, küçük bir efekt tuvali; yalnız efekt sürerken çizilir.
  let warpBas = -99, warpAktif = false
  const EF = { r: null, sahne: null, kam: null, nokta: null, halkalar: [], parlamalar: [], patlar: [], sira: 0, calisiyor: false }
  const EN = K ? 90 : 160, EB = 6
  const efPoz = new Float32Array(EN * EB * 3).fill(-999), efRenk = new Float32Array(EN * EB * 3)
  const efYon = Array.from({ length: EN }, () => { const u = rnd() * 2 - 1, th = rnd() * 6.283, s_ = Math.sqrt(1 - u * u); return new Vector3(s_ * Math.cos(th), u, s_ * Math.sin(th)).multiplyScalar(0.45 + rnd()) })
  function efKur() {
    const tv = document.createElement('canvas'); tv.className = 'efekt-tuval'; tv.setAttribute('aria-hidden', 'true'); document.body.appendChild(tv)
    EF.r = new WebGLRenderer({ canvas: tv, alpha: true, antialias: false, powerPreference: 'low-power', premultipliedAlpha: true })
    EF.r.setPixelRatio(Math.min(devicePixelRatio || 1, K ? 1 : 1.5)); EF.r.setClearColor(0x000000, 0)
    EF.sahne = new Scene(); EF.kam = new PerspectiveCamera(50, 1, 0.1, 100); EF.kam.position.set(0, 0, 10)
    const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(efPoz, 3)); g.setAttribute('color', new Float32BufferAttribute(efRenk, 3))
    EF.nokta = new Points(g, new PointsMaterial({ size: 0.075, vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false }))
    EF.nokta.frustumCulled = false; EF.sahne.add(EF.nokta)
    const parDoku = new CanvasTexture(tuvalYap(64, 64, (c, w_, h_) => { const gr = c.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, w_, h_) }))
    for (let b = 0; b < EB; b++) {
      const h_ = new Mesh(new RingGeometry(0.92, 1, 64), new MeshBasicMaterial({ transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, toneMapped: false }))
      const f_ = new Mesh(new PlaneGeometry(2, 2), new MeshBasicMaterial({ map: parDoku, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, toneMapped: false }))
      h_.visible = f_.visible = false; EF.sahne.add(h_, f_); EF.halkalar.push(h_); EF.parlamalar.push(f_)
      EF.patlar.push({ bas: -99, x: 0, y: 0, renk: new Color(), guc: 1 })
    }
    efBoyut(); addEventListener('resize', efBoyut, { passive: true })
  }
  function efBoyut() { if (!EF.r) return; EF.r.setSize(innerWidth, innerHeight, false); EF.kam.aspect = innerWidth / innerHeight; EF.kam.updateProjectionMatrix() }
  function efPatlat(x, y, renk_, guc) {
    if (!EF.r) efKur()
    const yy = Math.tan(25 * Math.PI / 180) * 10
    const p_ = EF.patlar[EF.sira]; EF.sira = (EF.sira + 1) % EB
    p_.bas = performance.now(); p_.x = (x / innerWidth * 2 - 1) * yy * EF.kam.aspect; p_.y = -(y / innerHeight * 2 - 1) * yy; p_.renk.set(renk_); p_.guc = guc
    if (!EF.calisiyor) { EF.calisiyor = true; requestAnimationFrame(efKare) }
  }
  function efKare(simdi) {
    let canli_ = false
    for (let b = 0; b < EB; b++) {
      const p_ = EF.patlar[b], yas = (performance.now() - p_.bas) / 1300, hl = EF.halkalar[b], fl = EF.parlamalar[b]
      if (yas < 0 || yas > 1) { hl.visible = fl.visible = false; for (let j = 0; j < EN; j++) efPoz[(b * EN + j) * 3 + 1] = -999; continue }
      canli_ = true
      const yr = 1 - Math.exp(-yas * 4.5), sn = (1 - yas) * (1 - yas) * 1.7
      for (let j = 0; j < EN; j++) {
        const dy = efYon[j], k = (b * EN + j) * 3
        efPoz[k] = p_.x + dy.x * yr * 2.6 * p_.guc; efPoz[k + 1] = p_.y + dy.y * yr * 2.6 * p_.guc - yas * yas * 1.2; efPoz[k + 2] = dy.z * yr * 2.6 * p_.guc
        efRenk[k] = p_.renk.r * sn; efRenk[k + 1] = p_.renk.g * sn; efRenk[k + 2] = p_.renk.b * sn
      }
      hl.visible = true; hl.position.set(p_.x, p_.y, 0); hl.scale.setScalar(0.1 + yr * 3.2 * p_.guc); hl.material.color.copy(p_.renk); hl.material.opacity = (1 - yas) * 0.85
      const fy = yas / 0.3; fl.visible = fy < 1; fl.position.set(p_.x, p_.y, 0.1); fl.scale.setScalar(0.4 + fy * 1.6 * p_.guc); fl.material.color.copy(p_.renk); fl.material.opacity = (1 - fy) * 0.9
    }
    EF.nokta.geometry.attributes.position.needsUpdate = true; EF.nokta.geometry.attributes.color.needsUpdate = true
    EF.r.render(EF.sahne, EF.kam)
    if (canli_) requestAnimationFrame(efKare); else { EF.calisiyor = false; EF.r.clear() }
  }
  addEventListener('bilmat-surpriz', (e) => {
    const d_ = e.detail || {}, x = d_.x ?? innerWidth / 2, y = d_.y ?? innerHeight / 2
    sonKaydirma = performance.now()
    if (d_.tur === 'menu') { efPatlat(x, y, NEON[(Math.random() * NEON.length) | 0], 0.7); warpBas = performance.now() }
    else if (d_.tur === 'video') {
      warpBas = performance.now()
      setTimeout(() => {
        const v_ = document.getElementById('video'), r = v_ && v_.getBoundingClientRect()
        const kose = r && r.width ? [[r.left, r.top], [r.right, r.top], [r.right, r.bottom], [r.left, r.bottom]] : [[innerWidth * 0.3, innerHeight * 0.3], [innerWidth * 0.7, innerHeight * 0.3], [innerWidth * 0.7, innerHeight * 0.7], [innerWidth * 0.3, innerHeight * 0.7]]
        const renkler = ['#22D3EE', '#E879F9', '#A78BFA', '#34D399']
        kose.forEach(([kx, ky], i) => setTimeout(() => efPatlat(kx, ky, renkler[i], 0.55), i * 110))
      }, 260)
    }
    else if (d_.tur === 'resim') { efPatlat(x, y, '#67E8F9', 0.8); setTimeout(() => efPatlat(innerWidth / 2, innerHeight / 2, '#A78BFA', 1.1), 280) }
    else if (d_.tur === 'indir') { efPatlat(x, y, '#FBBF24', 0.8); setTimeout(() => efPatlat(x, y, '#34D399', 0.5), 160) }
  })
  function warpUygula() {
    const wy = (performance.now() - warpBas) / 950, taban = K || w / h < 0.9 ? 52 : 38
    if (wy >= 0 && wy < 1) { kamera.fov = taban + 16 * Math.sin(wy * Math.PI) * (1 - wy * 0.5); kamera.updateProjectionMatrix(); warpAktif = true }
    else if (warpAktif) { kamera.fov = taban; kamera.updateProjectionMatrix(); warpAktif = false }
  }
  if (matchMedia('(hover: hover)').matches) addEventListener('pointermove', (e) => { fare.hx = e.clientX / innerWidth - 0.5; fare.hy = e.clientY / innerHeight - 0.5 }, { passive: true })
  else if (window.DeviceOrientationEvent) addEventListener('deviceorientation', (e) => { if (e.gamma != null) { fare.hx = Math.max(-0.5, Math.min(0.5, e.gamma / 60)); fare.hy = Math.max(-0.5, Math.min(0.5, (e.beta - 45) / 90)) } }, { passive: true })

  /* ---------- Kare güncelleme ---------- */
  const tamam = new Color(0x6ee7b7), kirmizi = new Color(0xff2d55)
  let ledKirli = false, sonKilit = false
  const altin = new Color(0xfbbf24)
  function guncelle(T, zaman, dt) {
    const eKabin = (i) => yumusak(1.35 + faz[i] * 0.5, 1.95 + faz[i] * 0.5, T) // alan → kabin
    const eKabinGor = yumusak(1.3, 1.8, T) * (1 - yumusak(5.9, 6.3, T))
    const eLazer = sinirla((T - 2.45) / 0.65)          // 2.45 → 3.1
    const eKafa = yumusak(3.3, 3.8, T) * (1 - yumusak(5.95, 6.35, T))
    const tau = sinirla((T - 3.85) / 2.0)               // arama 3.85 → 5.85
    const eSup = sinirla((T - 5.85) / 0.35)             // onay süpürmesi
    const eTepsi = (r) => yumusak(6.0 + r * 0.025, 6.45 + r * 0.025, T)
    let yerlesen = 0
    const yerSay = []

    for (let i = 0; i < N; i++) {
      const m = moduller[i]
      let olcek = 1, don = 0
      if (T < 1.4) { // "BM" harflerinden alana
        const k = yumusak(0.52 + faz[i] * 0.2, 0.92 + faz[i] * 0.2, T)
        const a = alan[i]
        A.set(a.x + Math.sin(zaman * 0.4 + faz[i] * 9) * 0.25, a.y + Math.cos(zaman * 0.33 + faz[i] * 7) * 0.25, a.z)
        v.copy(vokselDunya[i % vokselDunya.length]).lerp(A, k); olcek = Math.max(0.001, Math.min(1, k * 1.6)); don = 1
        A.copy(v)
      } else if (T < 3.15) { // alan → kabin
        const k = eKabin(i), a = alan[i]
        A.set(a.x + Math.sin(zaman * 0.4 + faz[i] * 9) * 0.25 * (1 - k), a.y, a.z)
        kabinKonum(m, B); A.lerp(B, k); A.y += Math.sin(k * Math.PI) * 1.2; don = 1 - k
      } else if (tau <= 0 || zaman < 0) { // kabin → besleyici
        kabinKonum(m, A)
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
      // 7: kilitle ve yeniden dağıt
      if (T > 6.55 && !m.kilitli && m.yeniC !== m.c) {
        const f = yumusak(6.62 + faz[i] * 0.18, 6.88 + faz[i] * 0.18, T)
        A.x = karis(kolX(m.c), kolX(m.yeniC), f); A.y += Math.sin(f * Math.PI) * 1.1
      }
      // 8+: bölüm başlarında LED piksel şekilleri
      let dik = 0, yaw = 0
      if (T > 7.4) {
        let sA, sB, wS
        if (T < 8) { sA = -1; sB = 0; wS = yumusak(7.42 + faz[i] * 0.2, 7.78 + faz[i] * 0.2, T) }
        else { const k = Math.min(SEKILLER.length - 1, Math.floor(T) - 8), f = T - Math.floor(T); sA = k; sB = Math.min(SEKILLER.length - 1, k + 1); wS = sA === sB ? 0 : yumusak(0.5 + faz[i] * 0.15, 0.82 + faz[i] * 0.15, f) }
        let dA = 0
        if (sA >= 0) { if (sekilPoz(sA, i, B, zaman)) dA = 1; else parkPoz(m, B) } else B.copy(A)
        const dB = sekilPoz(sB, i, v, zaman) ? 1 : 0
        if (!dB) parkPoz(m, v)
        A.lerpVectors(B, v, wS); A.z += Math.sin(wS * Math.PI) * 1.6 * (faz[i] - 0.35)
        dik = karis(dA, dB, wS); yaw = Math.sin(zaman * 0.3 + Math.floor(T)) * 0.28 * (1 - 0.7 * yumusak(12.45, 12.9, T))
      }
      if (don > 0) {
        const r = donus[i], h = hiz[i]
        e3.set(r.x + zaman * h.x * 0.8, r.y + zaman * h.y * 0.8, r.z)
        q.setFromEuler(e3).slerp(birim, 1 - don)
      } else if (dik > 0) { e3.set(Math.PI / 2, yaw, 0, 'YXZ'); q.setFromEuler(e3); q.slerp(birim, 1 - dik) }
      else q.copy(birim)
      o.position.copy(A); o.quaternion.copy(q); o.scale.set(olcek, olcek, olcek * karis(1, 0.7, dik)); o.updateMatrix()
      modlar.setMatrixAt(i, o.matrix); ledler.setMatrixAt(i, o.matrix)
    }
    modlar.instanceMatrix.needsUpdate = true; ledler.instanceMatrix.needsUpdate = true

    // LED renkleri: reddedilen kırmızı yanıp söner, çözümde yeşil onay dalgası
    const kilitAn = T > 6.5 && T < 7.6
    if (kilitAn !== sonKilit) { sonKilit = kilitAn; ledKirli = true }
    if (eSup > 0 && eSup < 1 || ledKirli) {
      const on = karis(tahtaX0 - 2, -tahtaX0 + 2, eSup)
      moduller.forEach((m, i) => {
        const d = Math.abs(kolX(m.c) - on)
        renk.copy(ogrRenk[m.ogr]).multiplyScalar(1.6)
        if (eSup > 0 && eSup < 1 && d < 2.2) renk.lerp(tamam, 1 - d / 2.2).multiplyScalar(1 + (1 - d / 2.2) * 0.8)
        if (kilitAn && m.kilitli) renk.copy(altin).multiplyScalar(1.9)
        ledler.setColorAt(i, renk)
      })
      ledler.instanceColor.needsUpdate = true
      ledKirli = eSup > 0 && eSup < 1
      sonBm = -1
    }
    // Kapanış: BM'yi oluşturan modüller logonun renk geçişini alır, ötekiler söner
    const bmG = yumusak(12.45, 12.9, T)
    if (Math.abs(bmG - sonBm) > 0.025 || (bmG === 0 && sonBm > 0) || (bmG === 1 && sonBm < 1)) {
      sonBm = bmG
      const S = SEKILLER[SEKILLER.length - 1]
      moduller.forEach((m, i) => {
        renk.copy(ogrRenk[m.ogr]).multiplyScalar(1.6); renk2.copy(govdeRenk).lerp(ogrRenk[m.ogr], 0.18)
        if (bmG > 0) {
          const rk = derece[i]
          if (rk < S.length) { logoRenk(S[rk][0] / SW, renk3); renk.lerp(renk3.clone().multiplyScalar(2.3), bmG); renk2.lerp(renk3.multiplyScalar(0.55), bmG) }
          else { renk.multiplyScalar(1 - 0.8 * bmG); renk2.multiplyScalar(1 - 0.6 * bmG) }
        }
        ledler.setColorAt(i, renk); modlar.setColorAt(i, renk2)
      })
      ledler.instanceColor.needsUpdate = true; modlar.instanceColor.needsUpdate = true
    }
    bmIsik.visible = bmG > 0.01; bmIsik.material.opacity = bmG * (0.42 + Math.sin(zaman * 1.6) * 0.06)

    // Küp döner; kaydırınca patlar, içinden BM dönerek öne çıkar, parlar ve derslere ayrışır
    logoE.set(zaman * 0.22 - fare.y * 0.2, zaman * 0.3 + fare.x * 0.4, 0); logoQ.setFromEuler(logoE)
    const eKaro = yumusak(0.1, 0.55, T), karoGor = 1 - yumusak(0.38, 0.68, T)
    for (let j = 0; j < karoVeri.length; j++) {
      const d = karoVeri[j]
      const nefes = 0.04 + Math.sin(zaman * 1.6) * 0.03
      v.copy(d.p).multiplyScalar(1 + nefes).addScaledVector(d.yon, eKaro * eKaro * 11).applyQuaternion(logoQ); v.y += CEK_Y
      e3.set(d.r.x * eKaro, d.r.y * eKaro, d.r.z * eKaro); o.quaternion.setFromEuler(e3).premultiply(logoQ)
      o.position.copy(v); o.scale.setScalar(Math.max(0.001, karoGor)); o.updateMatrix(); karo.setMatrixAt(j, o.matrix)
    }
    karo.instanceMatrix.needsUpdate = true
    ckIc.position.set(0, CEK_Y, 0)
    ckIc.scale.setScalar(Math.max(0.001, (1 - yumusak(0.18, 0.42, T)) * (0.95 + Math.sin(zaman * 3) * 0.05) + yumusak(0.08, 0.2, T) * (1 - yumusak(0.2, 0.42, T)) * 0.8))
    const eCik = yumusak(0.14, 0.46, T)
    harfE.set(Math.sin(zaman * 0.5) * 0.06 - fare.y * 0.15, (1 - eCik) * Math.PI * 1.25 + Math.sin(zaman * 0.4) * 0.18 + fare.x * 0.3, 0); harfQ.setFromEuler(harfE)
    const hOlcek = 0.12 + 0.88 * eCik, hIleri = eCik * 1.4
    let oi = 0
    for (let j = 0; j < voksel.length; j++) {
      v.copy(voksel[j]).multiplyScalar(hOlcek).applyQuaternion(harfQ); v.z += hIleri; v.y += CEK_Y
      const sk = eCik < 0.01 ? 0.001 : hOlcek * (1 - yumusak(0.58 + vokselFaz[j] * 0.2, 0.82 + vokselFaz[j] * 0.2, T))
      o.position.copy(v); o.quaternion.copy(harfQ); o.scale.setScalar(Math.max(0.001, sk)); o.updateMatrix(); harf.setMatrixAt(j, o.matrix)
      if (j % 2 === 0) { vokselDunya[oi].copy(v); hale.setMatrixAt(oi, o.matrix); oi++ }
    }
    harf.instanceMatrix.needsUpdate = true; hale.instanceMatrix.needsUpdate = true
    haleMat.opacity = eCik * (1 - yumusak(0.6, 0.85, T)) * (0.32 + Math.sin(zaman * 3.2) * 0.08)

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
      if (T > 7.6) o.scale.setScalar(0.001)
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
      o.scale.setScalar(0.001); o.position.set(BX[h], 0.0, besleyiciZ); o.updateMatrix(); besTepsi.setMatrixAt(h, o.matrix)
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
      const e = T > 5.95 ? eTepsi(r) * (1 - yumusak(7.5, 7.85, T)) : 0
      o.position.set(izgaraOrtaX, e * tepsiY(r) - 0.03, satZ(r)); o.quaternion.copy(birim); o.scale.setScalar(e > 0.02 ? 1 : 0.001); o.updateMatrix(); tepsi.setMatrixAt(r, o.matrix)
    }
    tepsi.instanceMatrix.needsUpdate = true

    toz.rotation.y = zaman * 0.01


    // Neon şerit ve ışık hüzmeleri
    neonMat.color.setHSL((0.55 + Math.sin(zaman * 0.45) * 0.2 + 1) % 1, 1, 0.55).multiplyScalar(1.4)
    const huzmeGuc = Math.max(1 - yumusak(0.6, 1.4, T), yumusak(7.3, 8, T)) * 0.75 + 0.25
    huzmeler.forEach((m, i) => {
      m.rotation.z = Math.sin(zaman * 0.35 + i * 2.1) * 0.45; m.rotation.x = Math.cos(zaman * 0.28 + i) * 0.25
      m.material.opacity = huzmeGuc * (0.14 + Math.sin(zaman * 1.3 + i) * 0.04)
    })

    // HUD
    const hudG = yumusak(3.65, 3.9, T) * (1 - yumusak(6.2, 6.5, T))
    hud.style.opacity = hudG.toFixed(3)
    hud.style.visibility = hudG > 0.01 ? 'visible' : 'hidden'
    if (hudG > 0.01) hudCiz(tau, tau >= 1 ? GERCEK_DERS : Math.round(yerlesen / N * GERCEK_DERS))
    // Sayfanın geri kalanında sahne geri plana çekilir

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
    if (w / h >= 0.9 && !K) { sonOx = -w * 0.16 * (1 - sekilOdak); kamera.setViewOffset(w, h, sonOx, 0, w, h) }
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
    const sakin = Math.abs(fark) < 0.0015 && simdi - sonKaydirma > 1600 && T > 6.6
    if (sakin && (sayac++ % 3)) return // geri planda ~20 kare/sn yeter
    const zaman = (simdi - baslangic) / 1000
    const t0 = performance.now()
    guncelle(T, zaman, dt)
    patlamaGuncelle(T, simdi)
    kameraYolu(T, zaman, w / h)
    warpUygula()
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
