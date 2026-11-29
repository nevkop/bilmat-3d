/* BİLMAT "Dene" — 3D saat tablosu. Öğretmenin haftası (5 gün × 7 saat) metal karolardan bir tahta;
   kullanıcı karolara dokunup sürükleyerek boyar. Fırça durumu karonun üstündeki ışıktan okunur,
   "Kapalı" karoya kilit iner. Arkada beş öğretmenin rafı; sıradaki öğretmenin rafı parlar.
   Performans: yalnız bir şey değişirken çizilir (boşta hiç kare çizilmez), piksel oranı en çok 1,5,
   gölge ve son işlem yok, tek yönlü ışık + IBL (RoomEnvironment, dosya indirmez). */
import {
  WebGLRenderer, Scene, PerspectiveCamera, Fog, DirectionalLight, PMREMGenerator, InstancedMesh, Mesh,
  MeshStandardMaterial, MeshBasicMaterial, BoxGeometry, PlaneGeometry, TorusGeometry, CanvasTexture,
  Object3D, Vector2, Vector3, Color, Raycaster, ACESFilmicToneMapping, SRGBColorSpace, DynamicDrawUsage, RepeatWrapping,
  BufferGeometry, Float32BufferAttribute, Points, PointsMaterial, AdditiveBlending, CylinderGeometry, RingGeometry, SphereGeometry
} from 'three'
import { RoundedBoxGeometry } from '../vendor/three/addons/geometries/RoundedBoxGeometry.js'
import { RoomEnvironment } from '../vendor/three/addons/environments/RoomEnvironment.js'

const sinirla = (x) => (x < 0 ? 0 : x > 1 ? 1 : x)
const karis = (a, b, t) => a + (b - a) * t
const sekme = (t) => { // yere çarpıp hafif seken iniş
  const n = 7.5625, d = 2.75
  if (t < 1 / d) return n * t * t
  if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75
  if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375
  return n * (t -= 2.625 / d) * t + 0.984375
}
function tuvalYap(w, h, ciz) { const c = document.createElement('canvas'); c.width = w; c.height = h; ciz(c.getContext('2d'), w, h); return c }
function yaziDoku(metin, { w = 256, h = 96, boyut = 54, renk = '#E8EBF7', zemin = null } = {}) {
  const t = new CanvasTexture(tuvalYap(w, h, (g) => {
    if (zemin) { g.fillStyle = zemin; g.fillRect(0, 0, w, h) }
    g.fillStyle = renk; g.font = `800 ${boyut}px "Segoe UI", system-ui, Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'
    g.fillText(metin, w / 2, h / 2 + 2)
  }))
  t.colorSpace = SRGBColorSpace; t.anisotropy = 4
  return t
}

export async function baslat({ tuval, kucuk, olay, sabitler }) {
  const { KISA, SAAT, OGLE, OGRETMENLER } = sabitler
  const K = kucuk
  let renderer
  try { renderer = new WebGLRenderer({ canvas: tuval, antialias: true, alpha: true }) } catch (e) { return null }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, K ? 1.25 : 1.5))
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.setClearColor(0x000000, 0)

  const sahne = new Scene()
  sahne.fog = new Fog(0x070a16, 22, 48)
  const pmrem = new PMREMGenerator(renderer)
  sahne.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
  sahne.environmentIntensity = 0.5
  pmrem.dispose()
  const kamera = new PerspectiveCamera(K ? 50 : 36, 1, 0.1, 120)
  const isik = new DirectionalLight(0xffffff, 2.0); isik.position.set(-6, 14, 9); sahne.add(isik)
  const o = new Object3D(), renk = new Color(), v = new Vector3()

  /* ---------- Yerleşim ---------- */
  const KX = 1.66, KZ = 1.0, OGLE_ARA = 0.62
  const kolX = (d) => (d - 2) * KX
  const satZ = (p) => p * KZ + (p >= OGLE ? OGLE_ARA : 0)
  const zOrta = (satZ(SAAT - 1) + -1.25) / 2
  const anahtar = (d, p) => d * 10 + p

  /* ---------- Zemin ---------- */
  const zeminDoku = new CanvasTexture(tuvalYap(512, 512, (g, w, h) => {
    g.fillStyle = '#0a0d18'; g.fillRect(0, 0, w, h)
    g.strokeStyle = 'rgba(120,140,255,0.10)'; g.lineWidth = 2
    for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * w / 8, 0); g.lineTo(i * w / 8, h); g.stroke(); g.beginPath(); g.moveTo(0, i * h / 8); g.lineTo(w, i * h / 8); g.stroke() }
  }))
  zeminDoku.wrapS = zeminDoku.wrapT = RepeatWrapping; zeminDoku.repeat.set(10, 10); zeminDoku.colorSpace = SRGBColorSpace
  const zemin = new Mesh(new PlaneGeometry(90, 90), new MeshStandardMaterial({ map: zeminDoku, roughness: 0.9, metalness: 0.1 }))
  zemin.rotation.x = -Math.PI / 2; zemin.position.set(0, -0.62, zOrta); sahne.add(zemin)
  // Tahta gövdesi ve neon kenar
  const genis = 5 * KX + 1.9, derin = satZ(SAAT - 1) + 2.6
  const govde = new Mesh(new RoundedBoxGeometry(genis, 0.5, derin, 3, 0.12), new MeshStandardMaterial({ color: 0x141a2c, metalness: 0.7, roughness: 0.35 }))
  govde.position.set(-0.45, -0.36, zOrta - 0.05); sahne.add(govde)
  const neonMat = new MeshBasicMaterial({ color: 0x8b5cf6, toneMapped: false })
  ;[[0, -derin / 2, genis, 0.05], [0, derin / 2, genis, 0.05]].forEach(([x, z, w]) => { const n = new Mesh(new BoxGeometry(w, 0.05, 0.05), neonMat); n.position.set(-0.45 + x, -0.1, zOrta - 0.05 + z); sahne.add(n) })
  ;[[-genis / 2], [genis / 2]].forEach(([x]) => { const n = new Mesh(new BoxGeometry(0.05, 0.05, derin), neonMat); n.position.set(-0.45 + x, -0.1, zOrta - 0.05); sahne.add(n) })

  /* ---------- Karolar (35) ---------- */
  const N = 5 * SAAT
  const karoGeo = new RoundedBoxGeometry(1.46, 0.2, 0.82, 3, 0.07)
  const karoMat = new MeshStandardMaterial({ color: 0xffffff, metalness: 0.65, roughness: 0.32 })
  const karolar = new InstancedMesh(karoGeo, karoMat, N)
  const isikGeo = new PlaneGeometry(1.22, 0.58).rotateX(-Math.PI / 2)
  const isiklar = new InstancedMesh(isikGeo, new MeshBasicMaterial({ color: 0xffffff, toneMapped: false, transparent: true, opacity: 0.95 }), N)
  const kilitGovde = new InstancedMesh(new RoundedBoxGeometry(0.42, 0.32, 0.16, 2, 0.04), new MeshStandardMaterial({ color: 0xd8dbe6, metalness: 0.9, roughness: 0.25, emissive: 0x7f1d1d, emissiveIntensity: 0.35 }), N)
  const kilitKol = new InstancedMesh(new TorusGeometry(0.13, 0.04, 8, 18, Math.PI), new MeshStandardMaterial({ color: 0xe5e7ef, metalness: 0.95, roughness: 0.2 }), N)
  for (const im of [karolar, isiklar, kilitGovde, kilitKol]) { im.instanceMatrix.setUsage(DynamicDrawUsage); sahne.add(im) }

  const RENK = { bos: new Color('#1a2033'), kapali: new Color('#3a0d16'), istemiyor: new Color('#4a1020'), tercih: new Color('#0b3527') }
  const ISIK = { bos: new Color('#232b48'), kapali: new Color('#7a1424'), istemiyor: new Color('#ff3b5c'), tercih: new Color('#2ff0a6') }
  const hucreler = []
  for (let d = 0; d < 5; d++) for (let p = 0; p < SAAT; p++) {
    hucreler.push({ d, p, k: anahtar(d, p), x: kolX(d), z: satZ(p), durum: 'bos', govde: RENK.bos.clone(), isik: ISIK.bos.clone(), popT: -1e9, titT: -1e9, hataT: -1e9, kutT: -1e9, kilit: false, kilitT: -1e9 })
  }
  const hucreK = new Map(hucreler.map((h, i) => [h.k, i]))

  /* ---------- Gün ve saat başlıkları (tıklanabilir) ---------- */
  const tiklanir = []
  const basMat = (metin) => new MeshBasicMaterial({ map: yaziDoku(metin), transparent: true, toneMapped: false })
  const basGeo = new RoundedBoxGeometry(1.46, 0.24, 0.66, 3, 0.08)
  const basGovdeMat = new MeshStandardMaterial({ color: 0x23284a, metalness: 0.6, roughness: 0.3, emissive: 0x312e81, emissiveIntensity: 0.25 })
  for (let d = 0; d < 5; d++) {
    const m = new Mesh(basGeo, basGovdeMat.clone()); m.position.set(kolX(d), 0, -1.15); sahne.add(m)
    const y = new Mesh(new PlaneGeometry(1.3, 0.5).rotateX(-Math.PI / 2), basMat(KISA[d].toLocaleUpperCase('tr'))); y.position.set(kolX(d), 0.125, -1.15); sahne.add(y)
    m.userData = { tur: 'gun', d }; tiklanir.push(m)
  }
  const saatGeo = new RoundedBoxGeometry(0.72, 0.24, 0.82, 3, 0.08)
  for (let p = 0; p < SAAT; p++) {
    const m = new Mesh(saatGeo, basGovdeMat.clone()); m.position.set(kolX(0) - 1.25, 0, satZ(p)); sahne.add(m)
    const y = new Mesh(new PlaneGeometry(0.66, 0.66).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: yaziDoku(String(p + 1), { w: 128, h: 128, boyut: 72 }), transparent: true, toneMapped: false })); y.position.set(kolX(0) - 1.25, 0.125, satZ(p)); sahne.add(y)
    m.userData = { tur: 'saat', p }; tiklanir.push(m)
  }
  const ogleY = new Mesh(new PlaneGeometry(5 * KX, 0.4).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: yaziDoku('ÖĞLE ARASI', { w: 1024, h: 80, boyut: 46, renk: 'rgba(196,181,253,0.85)' }), transparent: true, toneMapped: false }))
  ogleY.position.set(0, -0.05, (satZ(OGLE - 1) + satZ(OGLE)) / 2); sahne.add(ogleY)

  /* ---------- Öğretmen rafları ---------- */
  const RAF_Z = -3.6
  const raflar = OGRETMENLER.map((og, i) => {
    const x = (i - 2) * 2.25
    const g = new Mesh(new RoundedBoxGeometry(1.7, 2.3, 0.7, 3, 0.06), new MeshStandardMaterial({ color: 0x10152a, metalness: 0.7, roughness: 0.35 }))
    g.position.set(x, 0.55, RAF_Z); sahne.add(g)
    const modGeo = new RoundedBoxGeometry(0.62, 0.14, 0.5, 2, 0.03)
    const mods = new InstancedMesh(modGeo, new MeshStandardMaterial({ color: new Color(og.renk).multiplyScalar(0.35), metalness: 0.6, roughness: 0.3, emissive: new Color(og.renk), emissiveIntensity: 0.35 }), 12)
    for (let j = 0; j < 12; j++) { o.position.set(x + (j % 2 ? 0.36 : -0.36), -0.35 + Math.floor(j / 2) * 0.33, RAF_Z + 0.18); o.updateMatrix(); mods.setMatrixAt(j, o.matrix) }
    sahne.add(mods)
    const levha = new Mesh(new PlaneGeometry(1.9, 0.42), new MeshBasicMaterial({ map: yaziDoku(og.ad, { w: 512, h: 112, boyut: 52, renk: og.renk }), transparent: true, toneMapped: false }))
    levha.position.set(x, 2.05, RAF_Z + 0.42); sahne.add(levha)
    return { g, mods, levha, x }
  })
  let etkinRaf = -1, rafT = 0

  /* ---------- Okul görünümü: her saatte 5 şerit, her şerit bir öğretmen ---------- */
  const SERIT = 0.272, seritX = (og) => (og - 2) * SERIT
  const seritler = new InstancedMesh(new PlaneGeometry(0.22, 0.64).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), N * 5)
  seritler.instanceMatrix.setUsage(DynamicDrawUsage); seritler.visible = false; sahne.add(seritler)
  const seritTaban = Array.from({ length: N * 5 }, () => new Color())
  const OGR_R = OGRETMENLER.map((og) => new Color(og.renk))
  const ISTEK_R = { istemiyor: new Color('#6e1630'), tercih: new Color('#0f5a3d'), kapali: new Color('#3d0a14') }, SERIT_BOS = new Color('#161c30')
  let okulAcik = false, okKilit = new Set(), vurguO = -1, taramaT = -1e9
  const vurguF = OGRETMENLER.map(() => 1)
  for (let i = 0; i < N; i++) for (let og = 0; og < 5; og++) { o.position.set(hucreler[i].x + seritX(og), 0.106, hucreler[i].z); o.updateMatrix(); seritler.setMatrixAt(i * 5 + og, o.matrix) }
  const taramaCubuk = new Mesh(new PlaneGeometry(5 * KX + 0.6, 0.5).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, toneMapped: false }))
  taramaCubuk.position.y = 0.2; sahne.add(taramaCubuk)

  /* ---------- Ders modülleri (40): raftan kalkar, girdapta döner, şeridine oturur ---------- */
  const MN = 40
  const modGovde = new InstancedMesh(new RoundedBoxGeometry(0.22, 0.17, 0.62, 2, 0.035), new MeshStandardMaterial({ color: 0xffffff, metalness: 0.7, roughness: 0.28 }), MN)
  const modLed = new InstancedMesh(new BoxGeometry(0.06, 0.02, 0.46), new MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), MN)
  for (const im of [modGovde, modLed]) { im.instanceMatrix.setUsage(DynamicDrawUsage); im.visible = false; im.frustumCulled = false; sahne.add(im) }
  let modlar = [], modKip = 'yok', dagitBas = -1e9, dagitCb = null, redModul = -1, sonYerlesen = 0, dagitBitti = true
  const GIRDAP_Z = (satZ(0) + satZ(SAAT - 1)) / 2
  function modulleriKur(cozum) {
    if (modlar.length === cozum.length) return
    const sayac = [0, 0, 0, 0, 0]
    modlar = cozum.map((c, k) => {
      const r = sayac[c.o]++
      return { ...c, k, r, faz: (k * 0.61803) % 1, yerlesti: false,
        raf: new Vector3((c.o - 2) * 2.25 + (r % 2 ? 0.36 : -0.36), -0.35 + Math.floor(r / 2) * 0.33, RAF_Z + 0.3),
        hedef: new Vector3(kolX(c.d) + seritX(c.o), 0.19, satZ(c.p)) }
    })
    modlar.forEach((m, j) => { modGovde.setColorAt(j, renk.copy(OGR_R[m.o]).multiplyScalar(0.5)); modLed.setColorAt(j, renk.copy(OGR_R[m.o]).multiplyScalar(1.7)) })
    modGovde.instanceColor.needsUpdate = true; modLed.instanceColor.needsUpdate = true
    redModul = modlar.findIndex((m) => m.o === 1 && m.d === 2) // Mehmet'in bir dersi önce kapalı saati dener
  }
  const girdapPoz = (m, t, out) => {
    const a = m.faz * 6.283 + t * 2.3, R = 2.3 + (m.k % 5) * 0.34
    return out.set(Math.cos(a) * R, 3.2 + (m.k % 4) * 0.32 + Math.sin(t * 3 + m.k) * 0.18, GIRDAP_Z + Math.sin(a) * R * 0.75)
  }
  const P1 = new Vector3(), P2 = new Vector3(), RED = new Vector3(kolX(3) + seritX(1), 0.62, satZ(4))
  const ease = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
  const KALK = 750, IN_BAS = 1900, ARA = 560, UCUS = 400, CEK = 8
  const inZaman = (m) => IN_BAS + (m.k % 5) * ARA + Math.floor(m.k / 5) * 55
  const DAGIT_SON = IN_BAS + 4 * ARA + 7 * 55 + UCUS + 300
  const IYI = [2350, 3150, 3950, 4650] // "daha iyi çözüm" dalgaları

  /* ---------- 8 çekirdek: kafa + ışın + iz; dalga halkası ---------- */
  const CEK_R = ['#22D3EE', '#A78BFA', '#34D399', '#F472B6', '#60A5FA', '#C084FC', '#2DD4BF', '#E879F9'].map((h) => new Color(h))
  const izDoku = new CanvasTexture(tuvalYap(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64) }))
  const isinGeo = new CylinderGeometry(0.025, 0.36, 1, 20, 1, true).translate(0, -0.5, 0)
  const halkaGeo = new TorusGeometry(0.2, 0.035, 8, 28), cekGeo = new SphereGeometry(0.08, 12, 8), izGeo = new PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2)
  const kafalar = CEK_R.map((r, c) => {
    const ek = { transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false }
    const halka = new Mesh(halkaGeo, new MeshBasicMaterial({ color: r.clone().multiplyScalar(1.6), toneMapped: false }))
    const cekirdek = new Mesh(cekGeo, new MeshBasicMaterial({ color: 0xffffff, toneMapped: false }))
    const isin = new Mesh(isinGeo, new MeshBasicMaterial({ color: r, opacity: 0, side: 2, ...ek }))
    const iz = new Mesh(izGeo, new MeshBasicMaterial({ color: r, map: izDoku, opacity: 0, ...ek }))
    ;[halka, cekirdek, isin, iz].forEach((m_) => { m_.visible = false; sahne.add(m_) })
    return { halka, cekirdek, isin, iz, poz: new Vector3(kolX(c % 5) , 6, satZ(3)) }
  })
  const dalga = new Mesh(new RingGeometry(0.92, 1, 72).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, toneMapped: false }))
  dalga.position.set(-0.2, 0.16, GIRDAP_Z); sahne.add(dalga)
  let iyiSay = 0

  /* ---------- Kıvılcım ---------- */
  const KN = 70, kivPoz = new Float32Array(KN * 3).fill(-99), kivYon = Array.from({ length: KN }, () => new Vector3(Math.random() * 2 - 1, Math.random() * 1.4 + 0.2, Math.random() * 2 - 1).normalize().multiplyScalar(0.6 + Math.random() * 1.6))
  const kivGeo = new BufferGeometry(); kivGeo.setAttribute('position', new Float32BufferAttribute(kivPoz, 3))
  const kivilcim = new Points(kivGeo, new PointsMaterial({ color: 0xffb347, size: 0.09, transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false }))
  kivilcim.frustumCulled = false; sahne.add(kivilcim)
  let kivT = -1e9, kivMerkez = new Vector3()

  /* ---------- Kamera: panelin kapladığı yeri hesaba katarak tahtayı ortala ---------- */
  const panelEl = document.querySelector('[data-panel]')
  const kam = { uzak: 16, ox: 0, oy: 0, hUzak: 16, hOx: 0, hOy: 0 }
  let w = 0, h = 0
  function kameraHedef() {
    const r = panelEl ? panelEl.getBoundingClientRect() : { width: 0, height: 0, right: 0, top: h }
    const ustH = 64
    let alanW = w, alanH = h - ustH, merkX = w / 2, merkY = ustH + (h - ustH) / 2
    if (w >= 900) { alanW = w - r.right - 24; merkX = r.right + alanW / 2 } else { alanH = Math.max(160, r.top - ustH); merkY = ustH + alanH / 2 }
    const tanY = Math.tan(kamera.fov * Math.PI / 360), tanX = tanY * kamera.aspect
    const yariW = 6.1, yariH = 6.0
    kam.hUzak = Math.max(yariW / (tanX * (alanW / w)), yariH / (tanY * (alanH / h))) * 1.02
    kam.hOx = -(merkX - w / 2); kam.hOy = -(merkY - h / 2)
  }
  const HEDEF = new Vector3(-0.2, 0, zOrta - 0.9), ACI = 56 * Math.PI / 180
  function kameraUygula() {
    kamera.position.set(HEDEF.x, HEDEF.y + Math.sin(ACI) * kam.uzak, HEDEF.z + Math.cos(ACI) * kam.uzak)
    kamera.lookAt(HEDEF)
    kamera.setViewOffset(w, h, kam.ox, kam.oy, w, h)
  }
  function boyutla() {
    const nw = tuval.clientWidth, nh = tuval.clientHeight
    if (!nw || !nh) return
    w = nw; h = nh
    renderer.setSize(w, h, false)
    kamera.aspect = w / h; kamera.updateProjectionMatrix()
    kameraHedef()
    if (!kamIlk) { kam.uzak = kam.hUzak; kam.ox = kam.hOx; kam.oy = kam.hOy; kamIlk = true }
    iste(600)
  }
  let kamIlk = false
  addEventListener('resize', boyutla, { passive: true })
  if (panelEl && 'ResizeObserver' in window) new ResizeObserver(() => { kameraHedef(); iste(900) }).observe(panelEl)

  /* ---------- Dokunma / fare ---------- */
  const ray = new Raycaster(), fp = new Vector2()
  let suruk = false, sonK = -1, uzerK = -1, uzerBas = null, ipucuSet = new Set()
  const sonXY = new Vector2()
  function vur(e) {
    const r = tuval.getBoundingClientRect()
    fp.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
    ray.setFromCamera(fp, kamera)
    const a = ray.intersectObject(karolar, false)[0]
    const b = ray.intersectObjects(tiklanir, false)[0]
    if (a && (!b || a.distance <= b.distance)) return { tur: 'hucre', i: a.instanceId }
    if (b) return { tur: 'bas', m: b.object }
    return null
  }
  tuval.addEventListener('pointerdown', (e) => {
    const h_ = vur(e); if (!h_) return
    e.preventDefault()
    if (h_.tur === 'hucre') {
      suruk = true; sonK = h_.i; sonXY.set(e.clientX, e.clientY); try { tuval.setPointerCapture(e.pointerId) } catch (er) { /* bazı tarayıcılar */ }
      const c = hucreler[h_.i]; olay('hucre', { d: c.d, p: c.p, ilk: true })
    } else { const u = h_.m.userData; olay(u.tur, u); basBas(h_.m) }
  })
  tuval.addEventListener('pointermove', (e) => {
    if (suruk && e.pointerType === 'mouse' && !(e.buttons & 1)) { suruk = false; sonK = -1 }
    const h_ = suruk ? null : vur(e)
    if (suruk) {
      // Hızlı sürüklemede hücre atlanmasın: önceki noktadan bu noktaya kadar ara noktaları da yokla
      const dx = e.clientX - sonXY.x, dy = e.clientY - sonXY.y, adim = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 8))
      for (let s_ = 1; s_ <= adim; s_++) {
        const r_ = vur({ clientX: sonXY.x + dx * s_ / adim, clientY: sonXY.y + dy * s_ / adim })
        if (r_ && r_.tur === 'hucre' && r_.i !== sonK) { sonK = r_.i; const c = hucreler[r_.i]; olay('hucre', { d: c.d, p: c.p, ilk: false }) }
      }
      sonXY.set(e.clientX, e.clientY)
      return
    }
    if (e.pointerType !== 'mouse') return
    const yeniK = h_ && h_.tur === 'hucre' ? h_.i : -1, yeniB = h_ && h_.tur === 'bas' ? h_.m : null
    if (yeniK !== uzerK || yeniB !== uzerBas) {
      if (uzerBas) uzerBas.material.emissiveIntensity = 0.25
      uzerK = yeniK; uzerBas = yeniB
      if (uzerBas) uzerBas.material.emissiveIntensity = 0.9
      tuval.style.cursor = h_ ? 'pointer' : ''
      iste(250)
    }
  })
  const birak = () => { suruk = false; sonK = -1 }
  tuval.addEventListener('pointerup', birak); tuval.addEventListener('pointercancel', birak); tuval.addEventListener('lostpointercapture', birak)
  addEventListener('pointerup', birak); addEventListener('pointercancel', birak); addEventListener('blur', birak)
  tuval.addEventListener('pointerleave', () => { if (uzerK !== -1 || uzerBas) { if (uzerBas) uzerBas.material.emissiveIntensity = 0.25; uzerK = -1; uzerBas = null; tuval.style.cursor = ''; iste(250) } })
  function basBas(m) { m.userData.basT = performance.now(); iste(500) }

  /* ---------- Kare döngüsü: yalnız gerektiğinde ---------- */
  let calisiyor = false, bitis = 0, onceki = 0
  function iste(ms) { bitis = Math.max(bitis, performance.now() + ms); if (!calisiyor) { calisiyor = true; onceki = 0; requestAnimationFrame(kare) } }
  function kare(simdi) {
    let devam = false
    try { devam = kareCiz(simdi) } catch (e) { console.error('BİLMAT sahne', e); devam = true }
    if (devam) requestAnimationFrame(kare); else calisiyor = false
  }
  function kareCiz(simdi) {
    const dt = Math.min(0.05, (simdi - (onceki || simdi)) / 1000); onceki = simdi
    const sn = performance.now()
    let hareket = false
    const yumus = 1 - Math.exp(-dt * 14)
    for (let i = 0; i < N; i++) {
      const c = hucreler[i]
      c.govde.lerp(RENK[c.durum], yumus); c.isik.lerp(ISIK[c.durum], yumus)
      if (Math.abs(c.isik.r - ISIK[c.durum].r) + Math.abs(c.isik.g - ISIK[c.durum].g) > 0.01) hareket = true
      const tp = (sn - c.popT) / 380, tt = (sn - c.titT) / 420, th = (sn - c.hataT) / 500, tk = (sn - c.kutT) / 900
      let y = 0, x = 0, parla = i === uzerK ? 0.45 : 0
      if (tp >= 0 && tp < 1) { y += Math.sin(tp * Math.PI) * (okulAcik ? 0.06 : 0.28); hareket = true } else if (tp < 0) hareket = true
      if (tt >= 0 && tt < 1) { x += Math.sin(tt * 55) * 0.09 * (1 - tt); hareket = true }
      if (tk >= 0 && tk < 1) { parla += Math.sin(tk * Math.PI) * 2.2; if (!okulAcik) y += Math.sin(tk * Math.PI) * 0.12; hareket = true } else if (tk < 0) hareket = true
      if (i === uzerK) y += 0.05
      if (ipucuSet.has(i) && c.durum === 'bos') { parla += 0.55 + Math.sin(sn / 240) * 0.45; hareket = true }
      o.position.set(c.x + x, y, c.z); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); o.updateMatrix()
      karolar.setMatrixAt(i, o.matrix); karolar.setColorAt(i, c.govde)
      o.position.y = y + 0.104; o.updateMatrix(); isiklar.setMatrixAt(i, o.matrix)
      renk.copy(c.isik).multiplyScalar(1 + parla)
      if (th >= 0 && th < 1) { renk.lerp(ISIK.istemiyor, (1 - th) * 0.9); hareket = true }
      isiklar.setColorAt(i, renk)
      // Kilit: yukarıdan düşüp karoya oturur
      let ks = 0.001, ky = y + 0.27, kx = c.x + x
      if (okulAcik) { if (okKilit.has(c.k)) { ks = 0.42; ky = y + 0.2; kx = c.x + seritX(1) } }
      else if (c.kilit) {
        const u = (sn - c.kilitT) / 420
        if (u < 0) { ks = 0.001; hareket = true } else { ks = 1; ky += (1 - sekme(sinirla(u))) * 2.6; if (u < 1) hareket = true }
      }
      o.position.set(kx, ky, c.z + 0.05); o.scale.setScalar(ks); o.updateMatrix(); kilitGovde.setMatrixAt(i, o.matrix)
      o.position.y = ky + 0.15 * (okulAcik ? 0.42 : 1); o.updateMatrix(); kilitKol.setMatrixAt(i, o.matrix)
    }
    for (const im of [karolar, isiklar, kilitGovde, kilitKol]) im.instanceMatrix.needsUpdate = true
    karolar.instanceColor.needsUpdate = true; isiklar.instanceColor.needsUpdate = true
    // Başlıklar basılınca hafifçe çöker
    for (const m of tiklanir) { const t = (sn - (m.userData.basT || -1e9)) / 300; m.position.y = t >= 0 && t < 1 ? -Math.sin(t * Math.PI) * 0.1 : 0; if (t >= 0 && t < 1) hareket = true }
    // Raflar: etkin öğretmenin rafı öne çıkar ve parlar
    const tr = sinirla((sn - rafT) / 600)
    raflar.forEach((r, i) => {
      const hedef = i === etkinRaf ? 1 : 0
      const s = r.g.userData.s ?? 0, ns = karis(s, hedef, 1 - Math.exp(-dt * 6)); r.g.userData.s = ns
      if (Math.abs(ns - hedef) > 0.002) hareket = true
      r.g.position.y = 0.55 + ns * 0.35; r.mods.position.y = ns * 0.35; r.levha.position.y = 2.05 + ns * 0.35
      r.mods.material.emissiveIntensity = 0.25 + ns * 1.5; r.levha.material.opacity = 0.45 + ns * 0.55
    })
    if (tr < 1) hareket = true
    // Okul görünümü: şeritler, vurgu, tarama
    isiklar.visible = !okulAcik; seritler.visible = okulAcik
    raflar.forEach((r) => { r.mods.visible = !okulAcik })
    if (okulAcik) {
      for (let og = 0; og < 5; og++) {
        const h_ = vurguO === -1 ? 1 : og === vurguO ? 1.35 : 0.12
        const nf = karis(vurguF[og], h_, 1 - Math.exp(-dt * 8)); if (Math.abs(nf - h_) > 0.005) hareket = true; vurguF[og] = nf
      }
      const tz = (sn - taramaT) / 2200, tarZ = karis(-1.6, satZ(SAAT - 1) + 1.2, tz)
      taramaCubuk.material.opacity = tz >= 0 && tz < 1 ? Math.sin(tz * Math.PI) * 0.55 : 0; taramaCubuk.position.z = tarZ
      if (tz >= 0 && tz < 1) hareket = true
      for (let i = 0; i < N; i++) {
        const c = hucreler[i], tk = (sn - c.kutT) / 900, kut = tk >= 0 && tk < 1 ? Math.sin(tk * Math.PI) * 1.6 : 0
        const tb = tz >= 0 && tz < 1 ? Math.max(0, 1 - Math.abs(c.z - tarZ) / 0.9) * 1.4 : 0
        for (let og = 0; og < 5; og++) { renk.copy(seritTaban[i * 5 + og]).multiplyScalar(vurguF[og] * (1 + kut + tb)); seritler.setColorAt(i * 5 + og, renk) }
      }
      seritler.instanceColor.needsUpdate = true
    } else taramaCubuk.material.opacity = 0
    // Modüller
    modGovde.visible = modLed.visible = okulAcik && modKip !== 'yok'
    if (modGovde.visible) {
      const t = (sn - dagitBas) / 1000
      for (let j = 0; j < modlar.length; j++) {
        const m = modlar[j]
        let rx = 0, ry = 0, sc = 1
        if (modKip === 'raf') { P1.copy(m.raf); ry = Math.PI / 2 }
        else if (modKip === 'yerinde') P1.copy(m.hedef)
        else { // dağıtılıyor
          const ms = t * 1000
          const kalk = Math.min(1, Math.max(0, (ms - m.faz * 500) / KALK))
          const inBas = inZaman(m), u = (ms - inBas) / UCUS
          girdapPoz(m, t, P2)
          if (u >= 1) { P1.copy(m.hedef); if (!m.yerlesti) { m.yerlesti = true; sonYerlesen++; const ci = hucreK.get(m.d * 10 + m.p); if (ci != null) hucreler[ci].kutT = sn - 250; if (dagitCb) dagitCb.yerlesti(sonYerlesen, m) } }
          else if (u > 0) { const e = ease(u); P1.lerpVectors(P2, m.hedef, e); P1.y += Math.sin(e * Math.PI) * 0.8; ry = (1 - e) * (t * 4 + m.k) }
          else {
            P1.lerpVectors(m.raf, P2, ease(kalk)); P1.y += Math.sin(kalk * Math.PI) * 1.2; ry = kalk < 1 ? Math.PI / 2 * (1 - kalk) + kalk * (t * 4 + m.k) : t * 4 + m.k; rx = Math.sin(t * 3 + m.k) * 0.5 * kalk
            if (j === redModul) { // önce kapalı saate dener, kilide çarpıp geri atılır
              const r1 = (ms - 1050) / 380, r2 = (ms - 1430) / 360
              if (r1 >= 0 && r1 < 1) P1.lerp(RED, ease(r1))
              else if (r2 >= 0 && r2 < 1) { P1.lerpVectors(RED, P2, ease(r2)); P1.y += Math.sin(r2 * Math.PI) * 0.6 }
              if (r1 >= 1 && m.redOldu !== true) { m.redOldu = true; kivT = sn; kivMerkez.copy(RED); if (dagitCb) dagitCb.red() }
            }
          }
        }
        o.position.copy(P1); o.rotation.set(rx, ry, 0); o.scale.setScalar(sc); o.updateMatrix()
        modGovde.setMatrixAt(j, o.matrix)
        o.position.y += 0.095; o.updateMatrix(); modLed.setMatrixAt(j, o.matrix)
        const vf = vurguF[m.o]; modLed.setColorAt(j, renk.copy(OGR_R[m.o]).multiplyScalar(1.7 * Math.max(0.15, vf))); modGovde.setColorAt(j, renk.copy(OGR_R[m.o]).multiplyScalar(0.5 * Math.max(0.25, Math.min(1.2, vf))))
      }
      modGovde.instanceMatrix.needsUpdate = true; modLed.instanceMatrix.needsUpdate = true
      modGovde.instanceColor.needsUpdate = true; modLed.instanceColor.needsUpdate = true
      if (modKip === 'dagit') {
        hareket = true
        if (!dagitBitti && sonYerlesen >= modlar.length && (sn - dagitBas) > DAGIT_SON) {
          dagitBitti = true; modKip = 'yerinde'
          hucreler.forEach((c, i) => { c.kutT = sn + (c.x + 5) * 70 })
          if (dagitCb) dagitCb.bitti()
          iste(2200)
        }
      }
    }
    // Çekirdek kafaları: inip bölgelerini tarar, sıradaki dersin hedefine ışın tutar
    {
      const ms = sn - dagitBas, aktif = ms >= 0 && ms < DAGIT_SON + 1400 && okulAcik
      const gir = Math.min(1, Math.max(0, (ms - 150) / 700)), cik = 1 - Math.min(1, Math.max(0, (ms - DAGIT_SON - 200) / 900))
      const g = aktif ? gir * cik : 0
      const t = ms / 1000
      kafalar.forEach((k, c) => {
        const gor = g > 0.01
        k.halka.visible = k.cekirdek.visible = k.isin.visible = k.iz.visible = gor
        if (!gor) return
        hareket = true
        let tx, tz
        const sonraki = modlar.slice(c * 5, c * 5 + 5).find((m) => !m.yerlesti)
        if (ms > IN_BAS - 350 && sonraki) { tx = sonraki.hedef.x; tz = sonraki.hedef.z }
        else { const bx = kolX(Math.min(4, Math.floor(c * 5 / 8))); tx = bx + Math.sin(t * 3.1 + c * 1.3) * 1.1; tz = GIRDAP_Z + Math.cos(t * 2.2 + c * 0.9) * 3 }
        const yuk = 2.5 + Math.sin(t * 2 + c) * 0.15 + (1 - g) * 4
        const kk2 = 1 - Math.exp(-dt * (ms > IN_BAS - 350 ? 11 : 5))
        k.poz.x = karis(k.poz.x, tx, kk2); k.poz.z = karis(k.poz.z, tz, kk2); k.poz.y = karis(k.poz.y, yuk, kk2)
        k.halka.position.copy(k.poz); k.halka.rotation.set(Math.PI / 2, 0, t * 5 + c)
        k.cekirdek.position.copy(k.poz); k.cekirdek.scale.setScalar(0.8 + Math.sin(t * 18 + c) * 0.25)
        k.isin.position.copy(k.poz); k.isin.scale.y = Math.max(0.05, k.poz.y - 0.12)
        k.isin.material.opacity = 0.22 * g * (0.75 + Math.sin(t * 23 + c * 2) * 0.25)
        k.iz.position.set(k.poz.x, 0.13, k.poz.z); k.iz.material.opacity = 0.75 * g
      })
      // "Daha iyi çözüm": tahtadan dalga geçer
      let dg = 0
      for (let j = 0; j < IYI.length; j++) {
        const u = (ms - IYI[j]) / 900
        if (u >= 0 && u < 1 && modKip === 'dagit') { dg = 1; dalga.scale.setScalar(0.4 + u * 9); dalga.material.opacity = (1 - u) * 0.8; dalga.material.color.copy(CEK_R[(j * 3) % 8]) }
        if (modKip === 'dagit' && ms >= IYI[j] && iyiSay <= j) { iyiSay = j + 1; if (dagitCb && dagitCb.iyi) dagitCb.iyi(j) }
      }
      if (!dg) dalga.material.opacity = 0; else hareket = true
    }
    // Kıvılcım
    const kt = (sn - kivT) / 750
    if (kt >= 0 && kt < 1) {
      hareket = true
      for (let j = 0; j < KN; j++) { const dv = kivYon[j]; kivPoz[j * 3] = kivMerkez.x + dv.x * kt * 1.6; kivPoz[j * 3 + 1] = kivMerkez.y + dv.y * kt * 1.6 - kt * kt * 1.5; kivPoz[j * 3 + 2] = kivMerkez.z + dv.z * kt * 1.6 }
      kivilcim.material.opacity = 1 - kt; kivGeo.attributes.position.needsUpdate = true
    } else if (kivilcim.material.opacity !== 0) { kivilcim.material.opacity = 0 }
    // Kamera yumuşak geçiş
    const kk = 1 - Math.exp(-dt * 5)
    kam.uzak = karis(kam.uzak, kam.hUzak, kk); kam.ox = karis(kam.ox, kam.hOx, kk); kam.oy = karis(kam.oy, kam.hOy, kk)
    if (Math.abs(kam.uzak - kam.hUzak) > 0.01 || Math.abs(kam.ox - kam.hOx) > 0.5 || Math.abs(kam.oy - kam.hOy) > 0.5) hareket = true
    kameraUygula()
    renderer.render(sahne, kamera)
    return hareket || sn < bitis
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) iste(300) })

  boyutla()
  kameraUygula()
  try { await renderer.compileAsync(sahne, kamera) } catch (e) { /* eski tarayıcı */ }
  iste(800)
  requestAnimationFrame(() => document.documentElement.classList.add('sahne-hazir'))

  /* ---------- Dışarıya açılan arayüz ---------- */
  return {
    hucre(k, durum, anim, sira = 0) {
      const i = hucreK.get(k); if (i == null) return
      const c = hucreler[i], sn = performance.now()
      c.durum = durum ? durum.firca : 'bos'
      if (!anim) { c.govde.copy(RENK[c.durum]); c.isik.copy(ISIK[c.durum]) } else c.popT = sn + sira * 38
      const kilit = c.durum === 'kapali'
      if (kilit && !c.kilit) c.kilitT = anim ? sn + sira * 70 : -1e9
      c.kilit = kilit
      iste(anim ? 900 + sira * 70 : 200)
    },
    hata(ks) { const sn = performance.now(); ks.forEach((k) => { const i = hucreK.get(k); if (i != null) { hucreler[i].titT = sn; hucreler[i].hataT = sn } }); iste(600) },
    kutla(ks) {
      const sn = performance.now()
      ks.forEach((k, j) => { const i = hucreK.get(k); if (i != null) hucreler[i].kutT = sn + j * 45 })
      iste(1200 + ks.length * 45)
    },
    ogretmen(i) { etkinRaf = i; rafT = performance.now(); iste(900) },
    temizle() { hucreler.forEach((c) => { c.durum = 'bos'; c.kilit = false }); iste(500) },
    okul(acik, boyalar, kilitler) {
      okulAcik = !!acik
      if (okulAcik) {
        okKilit = new Set(kilitler || [])
        for (let i = 0; i < N; i++) for (let og = 0; og < 5; og++) {
          const v_ = boyalar && boyalar[og] && boyalar[og].get(hucreler[i].k)
          seritTaban[i * 5 + og].copy(v_ ? ISTEK_R[v_.firca] : SERIT_BOS)
        }
      }
      iste(600)
    },
    moduller(kip, cozum) { modulleriKur(cozum); modKip = kip; if (kip !== 'dagit') { dagitCb = null; dagitBitti = true; dagitBas = -1e9 } ; iste(600) },
    ipucu(ks) { ipucuSet = new Set((ks || []).map((k) => hucreK.get(k)).filter((i) => i != null)); iste(400) },
    dagit(cozum, cb) {
      modulleriKur(cozum); modlar.forEach((m) => { m.yerlesti = false; m.redOldu = false })
      modKip = 'dagit'; dagitBas = performance.now(); dagitCb = cb; sonYerlesen = 0; dagitBitti = false; iyiSay = 0
      kafalar.forEach((k, c) => k.poz.set(kolX(c % 5), 7, GIRDAP_Z))
      iste(1000)
    },
    vurgula(og) { vurguO = og; iste(900) },
    tara() { taramaT = performance.now(); iste(2400) }
  }
}
