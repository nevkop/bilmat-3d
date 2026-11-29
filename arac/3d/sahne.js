/* BİLMAT 3D sahnesi — kaydırdıkça çözücünün ders programını nasıl kurduğunu anlatır.
   Küp = bir ders saati, renk = öğretmen. Izgara: x gün, y ders saati, z sınıf.
   Aşamalar (t: 0 → 1, bölümün kaydırma ilerlemesi):
     0    dağınık dersler          0.2  öğretmenlere göre kümeler
     0.4  ızgara ve kesin kurallar  0.6  CP-SAT araması (adaylar denenir)
     0.8  çözüm, sınıflar açılır    1.0  "Neden?" karşılanamayan istek  */
import {
  WebGLRenderer, Scene, PerspectiveCamera, Fog, HemisphereLight, DirectionalLight, InstancedMesh, Mesh,
  MeshStandardMaterial, MeshBasicMaterial, LineBasicMaterial, LineSegments, BufferGeometry, Float32BufferAttribute,
  BoxGeometry, PlaneGeometry, Points, PointsMaterial, Object3D, Vector3, Quaternion, Euler, Color,
  DynamicDrawUsage, ACESFilmicToneMapping, AdditiveBlending
} from 'three'
import { RoundedBoxGeometry } from '../vendor/three/addons/geometries/RoundedBoxGeometry.js'

const sinirla = (x) => (x < 0 ? 0 : x > 1 ? 1 : x)
const yumusak = (a, b, x) => { const t = sinirla((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const karis = (a, b, t) => a + (b - a) * t
function tohumlu(tohum) { // mulberry32: her açılışta aynı "okul"
  let s = tohum >>> 0
  return () => {
    s = (s + 0x6D2B79F5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const RENKLER = ['#6366F1', '#8B5CF6', '#EC4899', '#22D3EE', '#10B981', '#3B82F6', '#A855F7', '#2DD4BF']
const GUNLER = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum']
const SINIFLAR = ['9/A', '9/B', '10/A', '10/B', '11/A', '12/A']

export function baslat({ bolum, tuval, etiketKap, hud, nedenKart, kucuk, sadeyeGec }) {
  const G = 5, P = kucuk ? 7 : 8, C = kucuk ? 4 : 6, T = RENKLER.length
  const SX = 1.14, SY = 0.66
  const rnd = tohumlu(20261129)

  /* ---------- Okul verisi (anonim, üretilmiş) ---------- */
  const anahtar = (c, d, p) => (c * G + d) * P + p
  const neden = { c: C - 1, d: 3, p: 0 } // Perşembe 1. saat, öndeki sınıf
  const kapali = new Set([anahtar(neden.c, neden.d, neden.p)])
  for (let c = 0; c < C; c++) for (let d = 0; d < G; d++) for (let p = 0; p < P; p++) if (rnd() < 0.07) kapali.add(anahtar(c, d, p))
  const dersler = []
  const tumYuvalar = []
  for (let c = 0; c < C; c++) for (let d = 0; d < G; d++) for (let p = 0; p < P; p++) {
    tumYuvalar.push({ c, d, p })
    if (kapali.has(anahtar(c, d, p)) || rnd() < 0.04) continue
    // Aynı saatte aynı öğretmen iki sınıfta olmasın: (taban + sınıf) mod T, C ≤ T
    dersler.push({ c, d, p, ogr: ((d * 5 + p * 3) % T + c) % T })
  }
  const N = dersler.length

  /* ---------- Three.js temel ---------- */
  const dpr = Math.min(window.devicePixelRatio || 1, kucuk ? 1.5 : 2)
  let renderer
  try {
    renderer = new WebGLRenderer({ canvas: tuval, antialias: !kucuk && dpr < 2, alpha: true, powerPreference: 'high-performance' })
  } catch (e) { sadeyeGec(); return }
  renderer.setPixelRatio(dpr)
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  renderer.setClearColor(0x000000, 0)

  const sahne = new Scene()
  sahne.fog = new Fog(0x070a16, 16, 46)
  const kamera = new PerspectiveCamera(kucuk ? 50 : 40, 1, 0.1, 120)
  sahne.add(new HemisphereLight(0xc7d2fe, 0x0b1020, 1.25))
  const gunes = new DirectionalLight(0xffffff, 1.7); gunes.position.set(6, 10, 9); sahne.add(gunes)
  const kenar = new DirectionalLight(0xa78bfa, 1.1); kenar.position.set(-9, -3, -7); sahne.add(kenar)

  /* ---------- Ders küpleri ---------- */
  const kupGeo = new RoundedBoxGeometry(1, 0.54, 0.36, 2, 0.09)
  const kupMat = new MeshStandardMaterial({ roughness: 0.32, metalness: 0.12 })
  const kupler = new InstancedMesh(kupGeo, kupMat, N)
  kupler.instanceMatrix.setUsage(DynamicDrawUsage)
  const renk = new Color()
  dersler.forEach((ders, i) => kupler.setColorAt(i, renk.set(RENKLER[ders.ogr])))
  kupler.instanceColor.needsUpdate = true
  kupler.frustumCulled = false
  sahne.add(kupler)

  // Her ders için: dağınık konum, küme konumu, iki aday yuva, gecikme, dönüş
  const dagin = [], kume = [], aday = [], gecikme = [], donus = [], hiz = [], faz = []
  const R = kucuk ? 7.5 : 10
  const kumeMerkez = RENKLER.map((_, k) => {
    const a = (k / T) * Math.PI * 2
    return new Vector3(Math.cos(a) * 5.2, Math.sin(a * 2) * 0.9, Math.sin(a) * 3.2)
  })
  for (let i = 0; i < N; i++) {
    const u = rnd() * 2 - 1, th = rnd() * Math.PI * 2, r = R * Math.cbrt(0.25 + rnd() * 0.75)
    const s = Math.sqrt(1 - u * u)
    dagin.push(new Vector3(r * s * Math.cos(th) * (kucuk ? 1.1 : 0.8) + (kucuk ? 0 : 4.2), r * u * 0.75, r * s * Math.sin(th)))
    const m = kumeMerkez[dersler[i].ogr]
    const kr = 1.35 * Math.cbrt(rnd())
    const ku = rnd() * 2 - 1, kth = rnd() * Math.PI * 2, ks = Math.sqrt(1 - ku * ku)
    kume.push(new Vector3(m.x + kr * ks * Math.cos(kth), m.y + kr * ku * 0.8, m.z + kr * ks * Math.sin(kth)))
    aday.push([tumYuvalar[Math.floor(rnd() * tumYuvalar.length)], tumYuvalar[Math.floor(rnd() * tumYuvalar.length)]])
    // Yukarıdan aşağı, soldan sağa yerleşme hissi + biraz rastgelelik
    gecikme.push(sinirla(0.55 * rnd() + 0.45 * ((dersler[i].d * P + dersler[i].p) / (G * P))))
    donus.push(new Euler(rnd() * 6.28, rnd() * 6.28, rnd() * 6.28))
    hiz.push(new Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(1.2))
    faz.push(rnd() * 6.28)
  }

  /* ---------- Izgara: sınıf katmanları ve kapalı saatler ---------- */
  const genis = G * SX + 0.3, yuksek = P * SY + 0.3
  const katmanlar = []
  const camMat = new MeshBasicMaterial({ color: 0x6366f1, transparent: true, opacity: 0, depthWrite: false })
  const cizgiMat = new LineBasicMaterial({ color: 0xa5b4fc, transparent: true, opacity: 0, depthWrite: false })
  const cizgiNokta = []
  const x0 = -genis / 2, y0 = -yuksek / 2
  cizgiNokta.push(x0, y0, 0, -x0, y0, 0, -x0, y0, 0, -x0, -y0, 0, -x0, -y0, 0, x0, -y0, 0, x0, -y0, 0, x0, y0, 0)
  for (let d = 1; d < G; d++) { const x = x0 + 0.15 + d * SX; cizgiNokta.push(x, y0 + 0.1, 0, x, -y0 - 0.1, 0) }
  const cizgiGeo = new BufferGeometry(); cizgiGeo.setAttribute('position', new Float32BufferAttribute(cizgiNokta, 3))
  const camGeo = new PlaneGeometry(genis, yuksek)
  for (let c = 0; c < C; c++) {
    const cam = new Mesh(camGeo, camMat); const cz = new LineSegments(cizgiGeo, cizgiMat)
    sahne.add(cam); sahne.add(cz); katmanlar.push([cam, cz])
  }
  const kapaliListe = Array.from(kapali).map((k) => ({ c: Math.floor(k / (G * P)), d: Math.floor(k / P) % G, p: k % P }))
  const kapaliMat = new MeshStandardMaterial({ color: 0xf43f5e, emissive: 0x9f1239, emissiveIntensity: 0.9, transparent: true, opacity: 0.8, roughness: 0.5 })
  const kapaliKup = new InstancedMesh(new BoxGeometry(1, 0.54, 0.05), kapaliMat, kapaliListe.length)
  kapaliKup.instanceMatrix.setUsage(DynamicDrawUsage); kapaliKup.frustumCulled = false
  sahne.add(kapaliKup)

  /* ---------- "Neden?" küpü ---------- */
  const nedenMat = new MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xb45309, emissiveIntensity: 0.8, roughness: 0.3, metalness: 0.1 })
  const nedenKup = new Mesh(kupGeo, nedenMat); nedenKup.scale.setScalar(0.001); sahne.add(nedenKup)

  /* ---------- Yıldız tozu ---------- */
  let toz = null
  {
    const n = kucuk ? 260 : 600, a = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      const u = rnd() * 2 - 1, th = rnd() * 6.283, r = 18 + rnd() * 30, s = Math.sqrt(1 - u * u)
      a[i * 3] = r * s * Math.cos(th); a[i * 3 + 1] = r * u * 0.6; a[i * 3 + 2] = r * s * Math.sin(th)
    }
    const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(a, 3))
    toz = new Points(g, new PointsMaterial({ color: 0x9fa8ff, size: 0.09, transparent: true, opacity: 0.7, depthWrite: false, blending: AdditiveBlending }))
    sahne.add(toz)
  }

  /* ---------- HTML etiketleri ---------- */
  const etiket = (metin, sinif) => { const e = document.createElement('span'); e.className = 'etiket ' + sinif; e.textContent = metin; etiketKap.appendChild(e); return e }
  const gunEtiket = GUNLER.map((g) => etiket(g, 'gun'))
  const sinifEtiket = SINIFLAR.slice(0, C).map((s) => etiket(s, 'sinif'))
  const hudAlan = {
    yerlesen: hud.querySelector('[data-hud-yerlesen]'), toplam: hud.querySelector('[data-hud-toplam]'),
    ceza: hud.querySelector('[data-hud-ceza]'), cekirdek: hud.querySelector('[data-hud-cekirdek]'), cubuk: hud.querySelector('[data-hud-cubuk]')
  }
  hudAlan.toplam.textContent = N
  hudAlan.cekirdek.textContent = Math.max(4, Math.min(16, navigator.hardwareConcurrency || 8))

  /* ---------- Kamera yolu ---------- */
  const DURAK = [
    { t: 0.0, p: [1.5, 2.2, 19], h: [0, 0, 0] },
    { t: 0.2, p: [6.5, 6.5, 13.5], h: [0, 0, 0] },
    { t: 0.4, p: [-5.5, 3.5, 12.5], h: [0, 0, 0] },
    { t: 0.6, p: [-6.5, 2.5, 10.5], h: [0, -0.2, 0] },
    { t: 0.8, p: [10.5, 4.5, 11], h: [0, 0, -0.5] },
    { t: 1.0, p: [5.5, 3.6, 18.5], h: [0.9, 1.1, 4.2] }
  ]
  const kp = new Vector3(), kh = new Vector3(), ofset = new Vector3(), fare = { x: 0, y: 0, hx: 0, hy: 0 }
  function kameraYolu(t, zaman, en) {
    let i = 0
    while (i < DURAK.length - 2 && t > DURAK[i + 1].t) i++
    const a = DURAK[i], b = DURAK[i + 1]
    const f = yumusak(0, 1, (t - a.t) / (b.t - a.t))
    kp.set(karis(a.p[0], b.p[0], f), karis(a.p[1], b.p[1], f), karis(a.p[2], b.p[2], f))
    kh.set(karis(a.h[0], b.h[0], f), karis(a.h[1], b.h[1], f), karis(a.h[2], b.h[2], f))
    // Dikey ekranda geri çekil; metin kartları için sahneyi kaydır
    const uzak = en < 0.75 ? 1.45 : en < 1.2 ? 1.2 : 1
    kp.sub(kh).multiplyScalar(uzak).add(kh)
    if (kucuk || en < 0.9) ofset.set(0, -1.45 * uzak, 0)   // sahne üst yarıda, kart altta
    else ofset.set(-3.1, 0, 0)                            // sahne sağda, kart solda
    kh.add(ofset); kp.add(ofset)
    kp.x += Math.sin(zaman * 0.17) * 0.35 + fare.x * 0.9
    kp.y += Math.cos(zaman * 0.13) * 0.25 - fare.y * 0.6
    kamera.position.copy(kp); kamera.lookAt(kh)
    const mesafe = kp.distanceTo(kh)
    sahne.fog.near = mesafe * 0.75; sahne.fog.far = mesafe * 2.6
  }
  if (matchMedia('(hover: hover)').matches) {
    addEventListener('pointermove', (e) => { fare.hx = e.clientX / innerWidth - 0.5; fare.hy = e.clientY / innerHeight - 0.5 }, { passive: true })
  }

  /* ---------- Kare güncelleme ---------- */
  const o = new Object3D(), q = new Quaternion(), birim = new Quaternion(), A = new Vector3(), B = new Vector3(), v = new Vector3(), e3 = new Euler()
  let SZ = 1
  const yuva = (y, hedef) => hedef.set((y.d - (G - 1) / 2) * SX, ((P - 1) / 2 - y.p) * SY, (y.c - (C - 1) / 2) * SZ)
  let sonYerlesen = -1, sonCeza = -1

  function guncelle(t, zaman) {
    const e1 = yumusak(0.03, 0.2, t)          // kümelenme
    const eIz = yumusak(0.24, 0.4, t)         // ızgara + kesin kurallar
    const eAra = sinirla((t - 0.42) / 0.3)    // arama 0.42 → 0.72
    const eAc = yumusak(0.72, 0.85, t)        // sınıflar açılır
    const eNeden = yumusak(0.87, 0.97, t)
    SZ = karis(1.0, kucuk ? 1.9 : 2.35, eAc)
    const kumeAci = zaman * 0.12 * (1 - eAra)
    const genisle = 1 + 0.55 * eIz // ızgara gelirken kümeler kenara açılır
    const ca = Math.cos(kumeAci) * genisle, sa = Math.sin(kumeAci) * genisle
    let yerlesen = 0

    for (let i = 0; i < N; i++) {
      const ph = faz[i]
      // dağınık → küme (küme halkası yavaşça döner)
      const dg = dagin[i], km = kume[i]
      const kx = km.x * ca - km.z * sa, kz = km.x * sa + km.z * ca
      A.set(
        karis(dg.x + Math.sin(zaman * 0.3 + ph) * 0.35, kx, e1),
        karis(dg.y + Math.cos(zaman * 0.27 + ph) * 0.35, km.y + Math.sin(zaman * 0.8 + ph) * 0.08, e1),
        karis(dg.z, kz, e1)
      )
      // arama: iki aday yuvayı dene, sonra gerçek yerine otur
      const yerel = sinirla((eAra - gecikme[i] * 0.55) / 0.45)
      let olcek = 1
      if (yerel > 0) {
        const k = yerel * 3, seg = Math.min(2, Math.floor(k)), f = yumusak(0, 1, k - seg)
        if (seg > 0) yuva(aday[i][seg - 1], A)
        if (seg < 2) yuva(aday[i][seg], B); else yuva(dersler[i], B)
        v.lerpVectors(A, B, f)
        v.z += Math.sin(f * Math.PI) * 0.9
        A.copy(v)
        if (yerel < 1) olcek = 1 + Math.sin(f * Math.PI) * 0.14
        else yerlesen++
      }
      // dönüş: dağınıkken döner, yerleştikçe düzleşir
      const don = 1 - Math.max(e1 * 0.65, yerel)
      const r = donus[i], h = hiz[i]
      e3.set(r.x + zaman * h.x, r.y + zaman * h.y, r.z + zaman * h.z)
      q.setFromEuler(e3).slerp(birim, 1 - don)
      o.position.copy(A); o.quaternion.copy(q); o.scale.setScalar(olcek)
      o.updateMatrix(); kupler.setMatrixAt(i, o.matrix)
    }
    kupler.instanceMatrix.needsUpdate = true

    // ızgara katmanları
    camMat.opacity = eIz * 0.06 + eAc * 0.03
    cizgiMat.opacity = eIz * 0.42
    for (let c = 0; c < C; c++) { const z = (c - (C - 1) / 2) * SZ - 0.22; katmanlar[c][0].position.z = z; katmanlar[c][1].position.z = z }
    // kapalı saatler: kırmızı plakalar
    const ks = Math.max(0.001, eIz)
    for (let j = 0; j < kapaliListe.length; j++) {
      yuva(kapaliListe[j], v); o.position.set(v.x, v.y, v.z - 0.12)
      o.quaternion.copy(birim); o.scale.set(ks, ks, ks); o.updateMatrix(); kapaliKup.setMatrixAt(j, o.matrix)
    }
    kapaliKup.instanceMatrix.needsUpdate = true
    kapaliMat.emissiveIntensity = 0.7 + Math.sin(zaman * 3) * 0.25 * eIz

    // Neden küpü: kapalı saatin önünde süzülür
    yuva(neden, v)
    nedenKup.position.set(v.x + Math.sin(zaman * 2.1) * 0.06, v.y + 0.12 + Math.sin(zaman * 1.6) * 0.1, v.z + 1.1 - (1 - eNeden) * 1.5)
    nedenKup.rotation.set(Math.sin(zaman) * 0.15, Math.sin(zaman * 0.7) * 0.3, 0)
    nedenKup.scale.setScalar(Math.max(0.001, eNeden * 1.12))
    nedenMat.emissiveIntensity = 0.6 + Math.sin(zaman * 4) * 0.35

    if (toz) toz.rotation.y = zaman * 0.012

    // HUD
    const hudG = yumusak(0.4, 0.46, t) * (1 - yumusak(0.84, 0.9, t))
    hud.style.opacity = hudG.toFixed(3)
    hud.style.transform = `translateY(${((1 - hudG) * -8).toFixed(1)}px)`
    if (hudG > 0) {
      if (yerlesen !== sonYerlesen) { hudAlan.yerlesen.textContent = yerlesen; sonYerlesen = yerlesen }
      const ceza = Math.round(karis(1240, 38, Math.pow(eAra, 0.55)))
      if (ceza !== sonCeza) { hudAlan.ceza.textContent = ceza.toLocaleString('tr-TR'); sonCeza = ceza }
      hudAlan.cubuk.style.transform = `scaleX(${(yerlesen / N).toFixed(3)})`
    }
  }

  /* ---------- Etiketlerin ekran konumu ---------- */
  const yansit = (x, y, z, el, opak, w, h) => {
    v.set(x, y, z).project(kamera)
    if (v.z > 1 || opak <= 0.01) { el.style.opacity = '0'; return }
    el.style.opacity = opak.toFixed(3)
    el.style.transform = `translate3d(${((v.x * 0.5 + 0.5) * w).toFixed(1)}px, ${((-v.y * 0.5 + 0.5) * h).toFixed(1)}px, 0) translate(-50%, -50%)`
  }
  function etiketler(t, w, h) {
    const gOp = yumusak(0.64, 0.74, t) * (1 - yumusak(0.95, 1, t) * 0.4)
    const zOn = ((C - 1) / 2) * SZ + 0.3
    for (let d = 0; d < G; d++) yansit((d - (G - 1) / 2) * SX, (P / 2) * SY + 0.35, zOn, gunEtiket[d], gOp, w, h)
    const sOp = yumusak(0.76, 0.84, t)
    for (let c = 0; c < C; c++) yansit(-(G / 2) * SX - 0.75, (P / 2) * SY - 0.2, (c - (C - 1) / 2) * SZ, sinifEtiket[c], sOp, w, h)
    // Neden kartı: masaüstünde küpün yanında, telefonda üstte sabit
    const nOp = yumusak(0.9, 0.98, t)
    nedenKart.style.opacity = nOp.toFixed(3)
    if (!kucuk && nOp > 0) {
      v.copy(nedenKup.position).project(kamera)
      const x = Math.min(w - 320, (v.x * 0.5 + 0.5) * w + 40), y = Math.max(80, (-v.y * 0.5 + 0.5) * h - 150)
      nedenKart.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`
    }
  }

  /* ---------- Boyut, döngü, görünürlük ---------- */
  let w = 0, h = 0
  function boyutla() {
    w = tuval.clientWidth; h = tuval.clientHeight
    if (!w || !h) return
    renderer.setSize(w, h, false)
    kamera.aspect = w / h; kamera.updateProjectionMatrix()
  }
  let boyutZaman
  addEventListener('resize', () => { clearTimeout(boyutZaman); boyutZaman = setTimeout(boyutla, 120) }, { passive: true })
  boyutla()

  const ilerleme = () => {
    const r = bolum.getBoundingClientRect()
    const yol = r.height - innerHeight
    return yol > 0 ? sinirla(-r.top / yol) : 0
  }
  let tY = ilerleme(), calisiyor = false, raf = 0, onceki = 0, baslangic = performance.now()
  // Performans bekçisi: yavaşsa çözünürlüğü düşür, yine yavaşsa tozu kaldır
  let olcumKare = 0, olcumSure = 0, kademe = 0

  function kare(simdi) {
    raf = requestAnimationFrame(kare)
    const dt = Math.min(0.1, (simdi - (onceki || simdi)) / 1000); onceki = simdi
    const zaman = (simdi - baslangic) / 1000
    tY += (ilerleme() - tY) * (1 - Math.exp(-dt * 6.5))
    fare.x += (fare.hx - fare.x) * (1 - Math.exp(-dt * 3)); fare.y += (fare.hy - fare.y) * (1 - Math.exp(-dt * 3))
    guncelle(tY, zaman)
    kameraYolu(tY, zaman, w / h)
    renderer.render(sahne, kamera)
    etiketler(tY, w, h)
    if (kademe < 2 && zaman > 1.5) {
      olcumKare++; olcumSure += dt
      if (olcumKare >= 90) {
        const ort = olcumSure / olcumKare
        if (ort > 0.034) {
          kademe++
          if (kademe === 1) { renderer.setPixelRatio(Math.min(dpr, 1)); boyutla() }
          else if (toz) { sahne.remove(toz); toz = null }
        } else kademe = 2
        olcumKare = 0; olcumSure = 0
      }
    }
  }
  function basla() { if (!calisiyor) { calisiyor = true; onceki = 0; raf = requestAnimationFrame(kare) } }
  function dur() { if (calisiyor) { calisiyor = false; cancelAnimationFrame(raf) } }
  let gorunur = true
  new IntersectionObserver((g) => { gorunur = g[0].isIntersecting; gorunur && !document.hidden ? basla() : dur() }).observe(bolum)
  document.addEventListener('visibilitychange', () => { document.hidden || !gorunur ? dur() : basla() })

  tuval.addEventListener('webglcontextlost', (e) => { e.preventDefault(); dur(); sadeyeGec() })

  // İlk kare: hazır olunca görünür yap
  guncelle(tY, 0); kameraYolu(tY, 0, w / h); renderer.render(sahne, kamera)
  basla()
  requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.add('sahne-hazir')))
}
