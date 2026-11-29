/* BİLMAT "Dene" — etkileşimli öğretici. Kullanıcı öğretmen isteklerini programdaki fırçalarla işler.
   Bu dosya hafif katmandır (Three.js içermez): adımlar, doğrulama, sesler ve sade moddaki düz tablo.
   3D tahta ayrı parça olarak (dene-sahne.js) yüklenir; ikisi aynı küçük arayüzle konuşur:
     tahta.hucre(anahtar, durum|null, animasyon) · tahta.hata(anahtarlar) · tahta.ogretmen(i) · tahta.kutla(anahtarlar) · tahta.temizle()
   Fırçalar, önem dereceleri ve hazır kalıplar programdaki "Saat tablosu" ekranıyla birebir aynıdır. */
const kok = document.documentElement
const sade = kok.classList.contains('sade')
const kucuk = matchMedia('(max-width: 899px)').matches
const $ = (s, k = document) => k.querySelector(s)

/* ---------------- Veri ---------------- */
export const GUNLER = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma']
export const KISA = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum']
export const SAAT = 7, OGLE = 4 // 1–4 sabah, öğle arası, 5–7 öğleden sonra
const anahtar = (d, p) => d * 10 + p
const tumHucreler = () => { const a = []; for (let d = 0; d < 5; d++) for (let p = 0; p < SAAT; p++) a.push(anahtar(d, p)); return a }

const FIRCA = {
  kapali: { ad: 'Kapalı', simge: '⛔', ipucu: 'Bu saate kesinlikle ders konmaz' },
  istemiyor: { ad: 'İstemiyor', simge: '🔴', ipucu: 'Mümkünse ders konmasın' },
  tercih: { ad: 'Tercih', simge: '🟢', ipucu: 'Mümkünse ders bu saatlere konsun' },
  sil: { ad: 'Fark etmez', simge: '⚪', ipucu: 'Temizle' }
}
const ONEM = { yuksek: 'Yüksek', orta: 'Orta', dusuk: 'Düşük' }
const KALIPLAR = [
  { ad: 'İlk saat', p: [0] }, { ad: 'İlk 2 saat', p: [0, 1] }, { ad: 'Son saat', p: [SAAT - 1] }, { ad: 'Son 2 saat', p: [SAAT - 2, SAAT - 1] },
  { ad: 'Öğleden önce', p: [0, 1, 2, 3] }, { ad: 'Öğleden sonra', p: [4, 5, 6] }, { ad: 'Bütün gün', p: [0, 1, 2, 3, 4, 5, 6] }
]

export const OGRETMENLER = [
  { ad: 'Ayşe Hoca', brans: 'Matematik', renk: '#A78BFA' },
  { ad: 'Mehmet Hoca', brans: 'Fizik', renk: '#22D3EE' },
  { ad: 'Elif Hoca', brans: 'Biyoloji', renk: '#34D399' },
  { ad: 'Can Hoca', brans: 'Beden Eğitimi', renk: '#FBBF24' },
  { ad: 'Zeynep Hoca', brans: 'Türkçe', renk: '#F472B6' }
]

/* Adımlar. hedef: boyanması gereken hücreler + fırça + önem; disari: hedef dışına boyanınca söylenecek söz */
const ADIMLAR = [
  { tur: 'giris' },
  {
    tur: 'boya', ogr: 0,
    soz: 'Sabahları çocuğumu okula bırakıyorum. İlk saatlere ders konmasın, olur mu?',
    hedef: { firca: 'istemiyor', onem: 'orta', hucreler: [0, 1, 2, 3, 4].flatMap((d) => [anahtar(d, 0), anahtar(d, 1)]) },
    gorev: [
      { id: 'firca', yazi: '🔴 <b>İstemiyor</b> fırçasını alın' },
      { id: 'onem', yazi: 'Önemi <b>Orta</b> yapın' },
      { id: 'boya', yazi: 'Her günün <b>ilk 2 saatini</b> boyayın (hazır kalıp: <b>İlk 2 saat</b>)' }
    ],
    disari: 'Ayşe Hoca yalnız her günün ilk 2 saatini istedi.',
    bilgi: 'Kişisel istekler <b>Orta</b> ya da <b>Düşük</b> girilir: formdaki "1. öncelik" Orta, ötekiler Düşük. <b>Yüksek</b> yalnız idarenin kabul ettiği özel mazeret içindir. "İstemiyor" bir rica sayılır: program mümkünse uyar, uyamazsa nedenini söyler.',
    tamam: 'Harika! Ayşe Hoca\'nın sabahları "mümkünse boş" olarak işlendi.'
  },
  {
    tur: 'boya', ogr: 1,
    soz: 'Perşembe öğleden sonra fizik tedavim var, raporum ekte.',
    hedef: { firca: 'kapali', hucreler: [anahtar(3, 4), anahtar(3, 5), anahtar(3, 6)] },
    ekstra: { id: 'muaf', yazi: 'Nöbet muafiyeti var', not: '(öğretmenin "nöbet görevi verilmesin" alanına işlenir; otomatik nöbet önerisi atlar)' },
    gorev: [
      { id: 'firca', yazi: '⛔ <b>Kapalı</b> fırçasını alın' },
      { id: 'boya', yazi: '<b>Perşembe öğleden sonrasını</b> (5, 6, 7. saat) boyayın' },
      { id: 'muaf', yazi: '<b>Nöbet muafiyeti</b> kutusunu işaretleyin' }
    ],
    disari: 'Mehmet Hoca\'nın tedavisi yalnız Perşembe öğleden sonra.',
    bilgi: 'Belgeli engel (rapor, görevlendirme, süt izni…) <b>Kesin</b> kuraldır: program o saate hiçbir koşulda ders koymaz. Kapalı fırçada önem seçilmez, çünkü zaten en üst derecedir.',
    tamam: 'Kilitlendi. Perşembe öğleden sonra Mehmet Hoca\'ya asla ders gelmez, nöbet de yazılmaz.'
  },
  {
    tur: 'boya', ogr: 2,
    soz: 'Cuma günleri okulda olmak istiyorum, derslerim mümkünse Cuma\'ya gelsin.',
    hedef: { firca: 'tercih', onem: 'dusuk', hucreler: [0, 1, 2, 3, 4, 5, 6].map((p) => anahtar(4, p)) },
    gorev: [
      { id: 'firca', yazi: '🟢 <b>Tercih</b> fırçasını alın' },
      { id: 'onem', yazi: 'Önemi <b>Düşük</b> yapın' },
      { id: 'boya', yazi: '<b>Cuma</b> başlığına dokunun: bütün gün boyanır' }
    ],
    disari: 'Elif Hoca yalnız Cuma gününü istedi.',
    bilgi: '"Tercih" fırçası dersi o saatlere çeker; "İstemiyor"un tersidir. Gün ya da saat başlığına dokunmak bütün satırı / sütunu tek seferde boyar, tıpkı programdaki gibi.',
    tamam: 'Cuma yeşile döndü. Program Elif Hoca\'nın derslerini mümkün olduğunca Cuma\'ya toplar.'
  },
  {
    tur: 'kural', ogr: 3,
    soz: 'Haftada en fazla 3 gün gelebilir miyim? Kalan günlerde antrenörlük yapıyorum.',
    gorev: [
      { id: 'gun', yazi: '"Haftada en çok <b>3</b> gün gelmek istiyor" seçin' },
      { id: 'onem', yazi: 'Önemi <b>Orta</b> yapın (1. öncelik)' }
    ],
    bilgi: 'Gün sınırı bir kuraldır, tabloya boyanmaz. Hangi 3 gün olacağına program karar verir: Can Hoca\'nın 6 saatini en iyi oturan günlere toplar. Kendi seçtiği günler varsa onlar ayrıca "Tercih" fırçasıyla boyanır.',
    tamam: 'Kural eklendi: Can Hoca haftada en çok 3 gün gelecek.'
  },
  {
    tur: 'bosgun', ogr: 4,
    soz: 'Mümkünse Salı günüm boş olsun, o gün annemi hastaneye götürüyorum.',
    gorev: [
      { id: 'onem', yazi: 'Önemi <b>Düşük</b> yapın (1. öncelik değil)' },
      { id: 'gun', yazi: 'Boş gün tercihinde <b>Salı</b>\'yı seçin' }
    ],
    bilgi: 'Program, istek formundaki boş gün tercihini tabloya kendisi işler: o günün bütün saatleri "İstemiyor" olur. Belge yoksa bu kişisel bir istektir; Zeynep Hoca\'nın 1. önceliği başka olduğu için Düşük girilir.',
    tamam: 'Salı işlendi. Program mümkünse Zeynep Hoca\'yı Salı okula çağırmaz.'
  },
  { tur: 'kontrol' },
  { tur: 'dagit' },
  { tur: 'sonuc' },
  { tur: 'nobet' },
  { tur: 'son' }
]

/* Küçük okulun çözümü: [öğretmen, gün, saat, şube]. Önceden hesaplandı ve bütün isteklere uyduğu denetlendi:
   Ayşe ilk 2 saat boş · Mehmet Perşembe öğleden sonra boş · Elif 8 dersin 6'sı Cuma · Can 3 gün · Zeynep Salı yok ·
   öğretmen ve şube çakışması yok · pencere (boş saat) yok · her şube 10 saat. */
const SUBELER = ['9/A', '9/B', '10/A', '10/B']
const OI = { A: 0, M: 1, E: 2, C: 3, Z: 4 }
const COZUM = [['M',0,0,1],['Z',0,0,0],['M',0,1,2],['Z',0,1,3],['A',0,2,1],['C',0,2,2],['A',0,3,3],['C',0,3,0],['E',1,0,0],['M',1,0,2],['E',1,1,1],['M',1,1,3],['A',1,2,1],['A',1,3,0],['A',1,4,2],['C',2,0,3],['C',2,1,1],['A',2,2,2],['Z',2,2,3],['A',2,3,0],['Z',2,3,2],['M',2,4,3],['M',2,5,0],['M',3,0,1],['M',3,1,1],['A',3,2,3],['Z',3,2,2],['A',3,3,0],['Z',3,3,1],['C',3,4,0],['C',3,5,3],['E',4,0,2],['Z',4,0,0],['E',4,1,3],['Z',4,1,1],['A',4,2,2],['E',4,2,3],['E',4,3,2],['E',4,4,0],['E',4,5,1]]
  .map(([o, d, p, s]) => ({ o: OI[o], d, p, s }))
/* Nöbet: yalnız dersi olan günlerde; Mehmet muaf; Can yalnız geldiği 3 gün; Zeynep Salı yok. Herkese adil pay. */
const NOBET_YER = ['Bahçe', 'Koridor']
const NOBET = [[4, 3], [0, 2], [3, 0], [4, 0], [2, 4]] // gün → [Bahçe, Koridor] öğretmen sırası
const SONUC = [
  'Sabah 1. ve 2. saatlerde hiç dersi yok.',
  'Perşembe öğleden sonra boş; nöbet de yazılmadı.',
  '8 dersinin 6\'sı Cuma günü.',
  'Yalnız Pazartesi, Çarşamba ve Perşembe geliyor.',
  'Salı günü okula gelmiyor.'
]
const KONTROL = [
  '40 ders saati, 4 şubenin haftalık 35 saatine sığıyor.',
  'Mehmet Hoca: Perşembe öğleden sonra kapalı; 8 saati kalan 32 saate sığıyor.',
  'Can Hoca: 6 saat ders en çok 3 güne sığıyor (günde 2 saat).',
  'Zeynep Hoca: Salı boş olunca 8 saat 4 güne iner (günde 2 saat).',
  'Kurallar birbiriyle çelişmiyor.'
]

/* ---------------- Sesler: tarayıcıda üretilir, dosya indirilmez ---------------- */
const ses = (() => {
  let ctx = null, acik = true
  try { acik = localStorage.getItem('bilmat-ses') !== '0' } catch (e) { /* özel gezinme */ }
  const hazirla = () => {
    if (!acik) return null
    if (!ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; ctx = new AC() }
    if (ctx.state === 'suspended') ctx.resume()
    return ctx
  }
  function ton(f, sure, { tip = 'sine', ses: s = 0.12, gec = 0, kay = 0, atak = 0.004 } = {}) {
    const c = hazirla(); if (!c) return
    const t = c.currentTime + gec, o = c.createOscillator(), g = c.createGain()
    o.type = tip; o.frequency.setValueAtTime(f, t); if (kay) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + kay), t + sure)
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(s, t + atak); g.gain.exponentialRampToValueAtTime(0.0001, t + sure)
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + sure + 0.02)
  }
  function gurultu(sure, { frek = 2200, q = 1.2, ses: s = 0.12, gec = 0, tip = 'bandpass', kay = 0 } = {}) {
    const c = hazirla(); if (!c) return
    const t = c.currentTime + gec, n = Math.floor(c.sampleRate * sure), b = c.createBuffer(1, n, c.sampleRate), v = b.getChannelData(0)
    for (let i = 0; i < n; i++) v[i] = (Math.random() * 2 - 1) * (1 - i / n)
    const k = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain()
    k.buffer = b; f.type = tip; f.frequency.setValueAtTime(frek, t); if (kay) f.frequency.exponentialRampToValueAtTime(Math.max(60, frek + kay), t + sure); f.Q.value = q; g.gain.value = s
    k.connect(f).connect(g).connect(c.destination); k.start(t)
  }
  return {
    get acik() { return acik },
    ac(v) { acik = v; try { localStorage.setItem('bilmat-ses', v ? '1' : '0') } catch (e) { /* */ } if (v) hazirla() },
    uyandir: hazirla,
    tik: () => ton(1400, 0.05, { tip: 'triangle', ses: 0.06 }),
    firca: (i = 0) => gurultu(0.07, { frek: 2600 + (i % 5) * 180, q: 0.9, ses: 0.09 }),
    kilit: (gec = 0) => { ton(1800, 0.025, { tip: 'square', ses: 0.05, gec }); ton(140, 0.12, { tip: 'sine', ses: 0.22, gec: gec + 0.03, kay: -60 }); gurultu(0.04, { frek: 4200, ses: 0.07, gec: gec + 0.03 }) },
    hata: () => { ton(220, 0.11, { tip: 'sawtooth', ses: 0.07 }); ton(196, 0.14, { tip: 'sawtooth', ses: 0.07, gec: 0.12 }) },
    basari: () => [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => ton(f, 0.5 - i * 0.05, { tip: 'triangle', ses: 0.09, gec: i * 0.085 })),
    gecis: () => { gurultu(0.35, { frek: 900, q: 0.6, ses: 0.08, tip: 'lowpass' }); ton(320, 0.3, { tip: 'sine', ses: 0.05, kay: 380 }) },
    sak: (i = 0) => { ton(520 + i * 22, 0.06, { tip: 'square', ses: 0.03 }); ton(90, 0.07, { tip: 'sine', ses: 0.16, kay: -30 }); gurultu(0.035, { frek: 3400, ses: 0.09 }) },
    kalkis: () => { gurultu(1.2, { frek: 300, q: 0.7, ses: 0.12, tip: 'bandpass', kay: 2600 }); ton(110, 1.1, { tip: 'sawtooth', ses: 0.03, kay: 330 }) },
    kivilcim: () => { gurultu(0.25, { frek: 6000, q: 0.5, ses: 0.1, tip: 'highpass' }); ton(880, 0.18, { tip: 'sawtooth', ses: 0.05, kay: -700 }) },
    tarama: () => ton(300, 0.9, { tip: 'sine', ses: 0.05, kay: 900 }),
    final: () => {
      ;[261.63, 329.63, 392, 523.25].forEach((f) => ton(f, 1.6, { tip: 'triangle', ses: 0.06, atak: 0.02 }))
      ;[523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => ton(f, 0.6, { tip: 'triangle', ses: 0.07, gec: 0.05 + i * 0.07 }))
    }
  }
})()

/* ---------------- Düz tablo (sade mod): aynı adımlar, 3D olmadan ---------------- */
function duzTahta(kap, olay) {
  kap.hidden = false
  const izgara = document.createElement('div'); izgara.className = 'duz-izgara'
  const hucreEl = new Map()
  izgara.appendChild(Object.assign(document.createElement('div'), { className: 'duz-kose' }))
  KISA.forEach((g, d) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'duz-gun'; b.textContent = g; b.title = GUNLER[d] + ': bütün günü boya'; b.onclick = () => olay('gun', { d }); izgara.appendChild(b) })
  for (let p = 0; p < SAAT; p++) {
    if (p === OGLE) { const o = document.createElement('div'); o.className = 'duz-ogle'; o.textContent = 'Öğle arası'; izgara.appendChild(o) }
    const s = document.createElement('button'); s.type = 'button'; s.className = 'duz-saat'; s.textContent = (p + 1) + '.'; s.title = 'Bu saati her gün boya'; s.onclick = () => olay('saat', { p }); izgara.appendChild(s)
    for (let d = 0; d < 5; d++) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'duz-hucre'; b.setAttribute('aria-label', GUNLER[d] + ' ' + (p + 1) + '. saat')
      b.onclick = () => olay('hucre', { d, p, ilk: true }); hucreEl.set(anahtar(d, p), b); izgara.appendChild(b)
    }
  }
  kap.appendChild(izgara)
  const yaz = (ler) => { hucreEl.forEach((b) => { b.dataset.durum = ''; b.textContent = '' }); ler.forEach((c) => { const b = hucreEl.get(anahtar(c.d, c.p)); if (b) b.textContent += OGRETMENLER[c.o].ad[0] }) }
  let zaman = []
  return {
    hucre(k, durum) { const b = hucreEl.get(k); if (!b) return; b.dataset.durum = durum ? durum.firca : ''; b.textContent = durum ? FIRCA[durum.firca].simge : '' },
    hata(ks) { ks.forEach((k) => { const b = hucreEl.get(k); if (b) { b.classList.remove('titre'); void b.offsetWidth; b.classList.add('titre') } }) },
    ogretmen() {}, kutla() {}, vurgula() {}, tara() {},
    temizle() { zaman.forEach(clearTimeout); zaman = []; hucreEl.forEach((b) => { b.dataset.durum = ''; b.textContent = '' }) },
    okul() {},
    moduller(durumu, cozum) { zaman.forEach(clearTimeout); zaman = []; yaz(durumu === 'yerinde' ? cozum : []) },
    dagit(cozum, cb) {
      yaz([]); const sira = []
      cozum.forEach((c, i) => zaman.push(setTimeout(() => { sira.push(c); yaz(sira); cb.yerlesti(i + 1, c) }, 300 + i * 70)))
      zaman.push(setTimeout(() => cb.bitti(), 400 + cozum.length * 70))
    }
  }
}

/* ---------------- Durum ---------------- */
const durum = {
  adim: 0, firca: null, onem: 'orta',
  boyalar: OGRETMENLER.map(() => new Map()), // öğretmen → (hücre → {firca, onem})
  ekstra: OGRETMENLER.map(() => ({})),
  kural: { gun: null, onem: null }, bosgun: { gun: null, onem: null },
  kontrol: 0, dagitildi: false, nobet: 0,
  bitti: new Set()
}
let tahta = null
const panelIc = $('[data-panel-ic]'), noktalar = $('[data-noktalar]')
const geriD = $('[data-geri]'), devamD = $('[data-devam]'), gosterD = $('[data-otomatik]')
const uyariEl = $('[data-uyari]')
const zamanlar = new Set()
const sonra = (ms, f) => { const z = setTimeout(() => { zamanlar.delete(z); f() }, ms); zamanlar.add(z); return z }
const zamanlariSil = () => { zamanlar.forEach(clearTimeout); zamanlar.clear() }

let uyariZaman = 0
function uyar(metin, tur = 'hata') {
  uyariEl.textContent = metin; uyariEl.dataset.tur = tur
  uyariEl.classList.remove('gorun'); void uyariEl.offsetWidth; uyariEl.classList.add('gorun')
  clearTimeout(uyariZaman); uyariZaman = setTimeout(() => uyariEl.classList.remove('gorun'), tur === 'hata' ? 2600 : 2200)
}
let sonHata = '', sonHataT = 0
function hataVer(metin, ks = []) { // sürüklerken aynı uyarı her hücrede tekrar çalmasın
  tahta.hata(ks)
  const t = performance.now()
  if (metin === sonHata && t - sonHataT < 900) return
  sonHata = metin; sonHataT = t; uyar(metin); ses.hata()
}
const A = () => ADIMLAR[durum.adim]
function boyaHarita() { const a = A(); return a.ogr != null ? durum.boyalar[a.ogr] : null }
const istekModu = (a) => a.tur === 'boya' || a.tur === 'kural' || a.tur === 'bosgun'
const sinifliGun = (d) => Array.from({ length: SAAT }, (_, p) => anahtar(d, p))
const SALI = sinifliGun(1)

function gorevDurumu() {
  const a = A()
  if (a.tur === 'kural') return { gun: durum.kural.gun === 3, onem: durum.kural.onem === 'orta' }
  if (a.tur === 'bosgun') return { onem: durum.bosgun.onem === 'dusuk', gun: durum.bosgun.gun === 1 }
  if (a.tur !== 'boya') return {}
  const h = a.hedef, m = boyaHarita()
  const hedefSet = new Set(h.hucreler)
  const dogru = h.hucreler.filter((k) => { const v = m.get(k); return v && v.firca === h.firca && (h.firca === 'kapali' || v.onem === h.onem) }).length
  const fazla = [...m.keys()].some((k) => !hedefSet.has(k))
  return {
    firca: durum.firca === h.firca || dogru === h.hucreler.length,
    onem: !h.onem || (durum.onem === h.onem && durum.firca === h.firca) || dogru === h.hucreler.length,
    boya: dogru === h.hucreler.length && !fazla,
    boyaSay: dogru, boyaTop: h.hucreler.length,
    muaf: !!durum.ekstra[a.ogr].muaf
  }
}
function adimTamam() {
  const a = A()
  if (istekModu(a)) { const g = gorevDurumu(); return a.gorev.every((x) => g[x.id]) }
  if (a.tur === 'kontrol') return durum.kontrol >= KONTROL.length
  if (a.tur === 'dagit') return durum.dagitildi
  if (a.tur === 'nobet') return durum.nobet >= 10
  return true
}

/* Bir hücre listesini seçili fırçayla boyamayı dener; kurala uymazsa reddeder */
function boyamayaCalis(ks, kaynak) {
  const a = A(); if (a.tur !== 'boya') return
  const h = a.hedef, m = boyaHarita(), ogr = OGRETMENLER[a.ogr]
  if (!durum.firca) { hataVer('Önce fırçalardan birini seçin.', ks); return }
  if (durum.firca === 'sil') { // yalnız temizler
    let n = 0
    ks.forEach((k) => { if (m.has(k)) { m.delete(k); tahta.hucre(k, null, true); n++ } })
    if (n) ses.firca(n); guncelle(); return
  }
  if (durum.firca !== h.firca) { hataVer(`${ogr.ad}'nın isteği için ${FIRCA[h.firca].simge} ${FIRCA[h.firca].ad} fırçası gerekiyor.`, ks); return }
  if (h.onem && durum.onem !== h.onem) { hataVer(`Önem ${ONEM[h.onem]} olmalı. ${h.onem === 'orta' ? 'Bu, Ayşe Hoca\'nın 1. öncelikli kişisel isteği.' : 'Bu kişisel bir tercih.'}`, ks); return }
  const hedefSet = new Set(h.hucreler), disari = ks.filter((k) => !hedefSet.has(k))
  if (disari.length) { hataVer((kaynak === 'kalip' ? 'Bu kalıp fazla hücre boyar. ' : '') + a.disari, disari); return }
  let yeni = 0
  ks.forEach((k, i) => {
    const v = m.get(k); if (v && v.firca === h.firca && v.onem === (h.onem || null)) return
    m.set(k, { firca: h.firca, onem: h.onem || null }); tahta.hucre(k, m.get(k), true, i); yeni++
    if (h.firca === 'kapali') ses.kilit(i * 0.07)
  })
  if (yeni && h.firca !== 'kapali') ses.firca(yeni)
  guncelle()
}

function olay(tur, v) {
  ses.uyandir()
  const a = A()
  if (a.tur === 'kural') { hataVer('Gün sınırı tabloya boyanmaz; soldaki kural kartından seçin.', tur === 'hucre' ? [anahtar(v.d, v.p)] : []); return }
  if (a.tur === 'bosgun') { if (tur === 'gun') bosGunSec(v.d); else hataVer('Boş gün tercihini kart üzerinden ya da gün başlığından seçin.', tur === 'hucre' ? [anahtar(v.d, v.p)] : []); return }
  if (a.tur !== 'boya') return
  if (tur === 'hucre') boyamayaCalis([anahtar(v.d, v.p)], 'hucre')
  else if (tur === 'gun') boyamayaCalis(sinifliGun(v.d), 'gun')
  else if (tur === 'saat') boyamayaCalis([0, 1, 2, 3, 4].map((d) => anahtar(d, v.p)), 'saat')
}

function kuralGun(n) {
  if (n !== 3) { hataVer(`Can Hoca "en fazla 3 gün" dedi${n < 3 ? '; daha azı ona fazladan yük olur' : ''}.`); return }
  durum.kural.gun = 3; ses.kilit(); panelCiz()
}
function kuralOnem(o) {
  if (o !== 'orta') { hataVer(o === 'yuksek' ? 'Yüksek yalnız idarenin kabul ettiği özel mazeret içindir. Bu kişisel bir istek: Orta.' : 'Bu, Can Hoca\'nın 1. öncelikli isteği: Orta.'); return }
  durum.kural.onem = 'orta'; ses.tik(); panelCiz()
}
function bosGunOnem(o) {
  if (o !== 'dusuk') { hataVer(o === 'yuksek' ? 'Belgesiz kişisel istek Yüksek girilmez.' : 'Zeynep Hoca\'nın 1. önceliği başka; bu istek Düşük.'); return }
  durum.bosgun.onem = 'dusuk'; ses.tik(); panelCiz()
}
function bosGunSec(d) {
  if (durum.bosgun.onem !== 'dusuk') { hataVer('Önce önemi Düşük yapın.', sinifliGun(d)); return }
  if (d !== 1) { hataVer('Zeynep Hoca Salı gününü istedi.', sinifliGun(d)); return }
  const m = durum.boyalar[4]
  SALI.forEach((k, i) => { m.set(k, { firca: 'istemiyor', onem: 'dusuk' }); tahta.hucre(k, m.get(k), true, i) })
  durum.bosgun.gun = 1; ses.firca(7); panelCiz()
}

/* ---------------- Panel ---------------- */
function avatar(o) { return `<span class="avatar" style="--r:${o.renk}">${o.ad[0]}</span>` }
const onemSec = (secili, veri) => `<div class="onem-sec">${Object.entries(ONEM).map(([id, ad]) => `<button type="button" data-${veri}="${id}" class="${secili === id ? 'on' : ''}">${ad}</button>`).join('')}</div>`
function istekBasi(a) {
  const o = OGRETMENLER[a.ogr]
  return `<div class="ogr-bas">${avatar(o)}<div><p class="adim-no">İstek ${a.ogr + 1} / 5</p><h2>${o.ad} <small>${o.brans}</small></h2></div></div>
      <blockquote class="soz" style="--r:${o.renk}">“${a.soz}”</blockquote>
      <ol class="gorevler">${a.gorev.map((g) => `<li data-gorev="${g.id}"><span class="tik"></span><span>${g.yazi}</span><em data-say="${g.id}"></em></li>`).join('')}</ol>`
}
const istekSonu = (a) => `<details class="bilgi"><summary>Neden böyle?</summary><p>${a.bilgi}</p></details>
      <p class="tamam-not" data-tamam hidden>✓ ${a.tamam}</p>`
const hudHtml = () => `<div class="dene-hud">
        <p class="hud-baslik"><span class="hud-nokta"></span>CP-SAT çözücüsü</p>
        <dl>
          <div><dt>Yerleşen ders</dt><dd><b data-h-yer>${durum.dagitildi ? 40 : 0}</b> / 40</dd></div>
          <div><dt>Ceza puanı</dt><dd><b class="pembe" data-h-ceza>${durum.dagitildi ? 0 : 120}</b></dd></div>
          <div><dt>Kesin kural ihlali</dt><dd><b class="yesil">0</b></dd></div>
          <div><dt>Şube çakışması</dt><dd><b class="yesil">0</b></dd></div>
        </dl>
        <div class="hud-cubuk"><span data-h-cubuk style="width:${durum.dagitildi ? 100 : 0}%"></span></div>
        <p class="hud-kayit" data-h-kayit>${durum.dagitildi ? 'En iyi program bulundu · ceza 0' : 'Hazır. Dağıt düğmesine basın.'}</p>
      </div>`

function panelCiz() {
  const a = A()
  kok.dataset.adim = a.tur
  gosterD.hidden = false; geriD.hidden = durum.adim === 0; devamD.hidden = false; devamD.textContent = 'Devam'
  if (a.tur === 'giris') {
    panelIc.innerHTML = `
      <p class="adim-no">Dene · Programı siz kurun</p>
      <h1>Müdür yardımcısısınız.<br><span class="parlak">Masanızda 5 öğretmenin isteği var.</span></h1>
      <p>Her isteği BİLMAT'taki fırçalarla tabloya işleyeceksiniz; sonra tek düğmeyle dağıtıp nöbeti de hazırlayacaksınız. Fırçalar, önem dereceleri ve hazır kalıplar programdakinin aynısı.</p>
      <ul class="ogr-liste">${OGRETMENLER.map((o) => `<li>${avatar(o)}<span><b>${o.ad}</b><small>${o.brans}</small></span></li>`).join('')}</ul>
      <p class="kucuk-not">Okul ve öğretmenler hayalîdir: 5 öğretmen, 4 şube (${SUBELER.join(', ')}), haftada 40 ders saati. Sesler açık; sağ üstten kapatabilirsiniz.</p>`
    devamD.textContent = 'Başla'; gosterD.hidden = true
  } else if (a.tur === 'boya') {
    const fircalar = Object.entries(FIRCA).map(([id, f]) => `<button type="button" class="firca f-${id} ${durum.firca === id ? 'on' : ''}" data-firca="${id}" title="${f.ipucu}"><span>${f.simge}</span> ${f.ad}</button>`).join('')
    const onemGoster = durum.firca === 'istemiyor' || durum.firca === 'tercih'
    panelIc.innerHTML = `${istekBasi(a)}
      <div class="arac-kutu">
        <p class="alan-ad">Fırça</p>
        <div class="fircalar">${fircalar}</div>
        ${onemGoster ? onemSec(durum.onem, 'onem') : ''}
        <p class="alan-ad">Hazır kalıplar <span class="soluk">· seçili fırçayla</span></p>
        <div class="kaliplar">${KALIPLAR.map((k, i) => `<button type="button" data-kalip="${i}">${k.ad}</button>`).join('')}</div>
        ${a.ekstra ? `<label class="ekstra"><input type="checkbox" data-ekstra ${durum.ekstra[a.ogr].muaf ? 'checked' : ''}> <b>${a.ekstra.yazi}</b> <span class="soluk">${a.ekstra.not}</span></label>` : ''}
      </div>${istekSonu(a)}`
  } else if (a.tur === 'kural') {
    panelIc.innerHTML = `${istekBasi(a)}
      <div class="arac-kutu">
        <p class="alan-ad">Kurallar ve İstekler · Can Hoca</p>
        <p class="kural-cumle">Haftada en çok</p>
        <div class="sayi-sec">${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-kgun="${n}" class="${durum.kural.gun === n ? 'on' : ''}">${n}</button>`).join('')}</div>
        <p class="kural-cumle">gün gelmek istiyor.</p>
        <p class="alan-ad">Önem</p>
        ${onemSec(durum.kural.onem, 'konem')}
      </div>${istekSonu(a)}`
  } else if (a.tur === 'bosgun') {
    panelIc.innerHTML = `${istekBasi(a)}
      <div class="arac-kutu">
        <p class="alan-ad">İstek formu · Kişisel istekler</p>
        <p class="alan-ad">Önem</p>
        ${onemSec(durum.bosgun.onem, 'bonem')}
        <p class="kural-cumle">a) Boş gün tercihi: 1.</p>
        <div class="sayi-sec gun-sec">${KISA.map((g, d) => `<button type="button" data-bgun="${d}" class="${durum.bosgun.gun === d ? 'on' : ''}">${g}</button>`).join('')}</div>
        <p class="soluk kucuk-not">Gün başlığına tahtadan da dokunabilirsiniz.</p>
      </div>${istekSonu(a)}`
  } else if (a.tur === 'kontrol') {
    panelIc.innerHTML = `
      <p class="adim-no">Ön kontrol</p>
      <h2>Dağıtmadan önce: sığıyor mu?</h2>
      <p>Tahtada artık beş öğretmenin isteği birlikte: her saatte beş şerit, her şerit bir öğretmen. Kırmızı "istemiyor", yeşil "tercih", koyu kırmızı "kapalı".</p>
      <ul class="kontrol-liste">${KONTROL.map((k, i) => `<li class="${i < durum.kontrol ? 'ok' : ''}"><span class="tik"></span>${k}</li>`).join('')}</ul>
      <button type="button" class="dugme dugme-ana dugme-tam" data-kontrol ${durum.kontrol ? 'disabled' : ''}>${durum.kontrol >= KONTROL.length ? '✓ Ön kontrol temiz' : 'Ön kontrolü çalıştır'}</button>
      <p class="kucuk-not">Programda da öyledir: sığmayan ders ya da çelişen kural varsa, dağıtımdan önce saniyeler içinde Türkçe söylenir.</p>`
  } else if (a.tur === 'dagit') {
    panelIc.innerHTML = `
      <p class="adim-no">Dağıtım</p>
      <h2>Her şey hazır. Dağıtın.</h2>
      <p>40 ders saati raflardan kalkar; çözücü bütün kuralları birlikte tartar ve her dersi yerine oturtur. Kesin kurala uymayan aday anında geri atılır.</p>
      <button type="button" class="dugme dugme-ana dugme-buyuk" data-dagit ${durum.dagitildi ? 'disabled' : ''}>${durum.dagitildi ? '✓ Dağıtıldı' : 'DAĞIT'}</button>
      ${hudHtml()}`
  } else if (a.tur === 'sonuc') {
    panelIc.innerHTML = `
      <p class="adim-no">Sonuç</p>
      <h2>Mükemmel bir program</h2>
      <div class="ozet-cipler"><span><b>5/5</b> istek</span><span><b>0</b> pencere</span><span><b>0</b> kesin ihlal</span><span><b>0</b> çakışma</span></div>
      <ul class="sonuc-liste">${OGRETMENLER.map((o, i) => `<li data-vurgu="${i}" tabindex="0">${avatar(o)}<span><b>${o.ad}</b><small>${SONUC[i]}</small></span><span class="tik"></span></li>`).join('')}</ul>
      <p class="kucuk-not">Bir öğretmene dokunun: tahtada yalnız onun dersleri parlar.</p>`
  } else if (a.tur === 'nobet') {
    panelIc.innerHTML = `
      <p class="adim-no">Nöbet</p>
      <h2>Nöbeti de otomatik dağıtın</h2>
      <p>İki nöbet yeri, beş gün. Program nöbeti yalnız öğretmenin dersi olan güne yazar, muaf olanı atlar, yükü adil böler.</p>
      <div class="nobet-tablo">
        <span></span>${KISA.map((g) => `<b>${g}</b>`).join('')}
        ${NOBET_YER.map((y, yi) => `<b class="yer">${y}</b>${NOBET.map((g, d) => `<span class="nobet-hucre" data-n="${d * 2 + yi}">${durum.nobet > d * 2 + yi ? nobetCip(g[yi]) : ''}</span>`).join('')}`).join('')}
      </div>
      <button type="button" class="dugme dugme-ana dugme-tam" data-nobet ${durum.nobet ? 'disabled' : ''}>${durum.nobet >= 10 ? '✓ Nöbet çizelgesi hazır' : 'Otomatik öner'}</button>
      <ul class="kontrol-liste nobet-not" ${durum.nobet >= 10 ? '' : 'hidden'}>
        <li class="ok"><span class="tik"></span>Mehmet Hoca atlandı: nöbet muafiyeti var.</li>
        <li class="ok"><span class="tik"></span>Can Hoca yalnız geldiği günlerde (Pzt, Çar).</li>
        <li class="ok"><span class="tik"></span>Zeynep Hoca Salı yok: o gün okulda değil.</li>
        <li class="ok"><span class="tik"></span>Herkese 2–3 nöbet; aynı gün iki nöbet yok.</li>
      </ul>`
  } else if (a.tur === 'son') {
    panelIc.innerHTML = `
      <p class="adim-no">Bitti</p>
      <h1>Bu 40 dersti.<br><span class="parlak">Bir meslek lisesinde 983 saat var.</span></h1>
      <p>Onlarca öğretmen, yüzlerce istek, atölyeler, blok dersler… BİLMAT orada da aynı işi yapar: siz istekleri fırçayla işlersiniz, gerisini CP-SAT çözücüsü kurar. Beğenmediğiniz yeri kilitleyip yeniden dağıtırsınız.</p>
      <div class="son-dugmeler">
        <a class="dugme dugme-ana" href="index.html#indir">30 gün ücretsiz dene</a>
        <a class="dugme dugme-cam" href="assets/kilavuz/BILMAT-kullanim-kilavuzu.pdf" target="_blank" rel="noopener">Kullanım kılavuzu</a>
        <button type="button" class="dugme dugme-cam" data-bastan>Baştan oyna</button>
      </div>`
    devamD.hidden = true; gosterD.hidden = true
  }
  noktalar.innerHTML = ADIMLAR.map((_, i) => `<span class="${i === durum.adim ? 'on' : i < durum.adim ? 'gecti' : ''}"></span>`).join('')
  panelIc.scrollTop = 0
  guncelle(true)
}
const nobetCip = (o) => `<span class="nobet-cip" style="--r:${OGRETMENLER[o].renk}">${OGRETMENLER[o].ad.replace(' Hoca', '')}</span>`

function guncelle(ilk) {
  const a = A()
  if (istekModu(a)) {
    const g = gorevDurumu()
    a.gorev.forEach((x) => {
      const li = panelIc.querySelector(`[data-gorev="${x.id}"]`); if (!li) return
      li.classList.toggle('ok', !!g[x.id])
      const s = li.querySelector('[data-say]'); if (s && x.id === 'boya') s.textContent = `${g.boyaSay}/${g.boyaTop}`
    })
  }
  const tamam = adimTamam()
  devamD.disabled = !tamam
  if (istekModu(a)) {
    const not = panelIc.querySelector('[data-tamam]')
    if (tamam && !durum.bitti.has(durum.adim)) {
      durum.bitti.add(durum.adim)
      if (!ilk) { ses.basari(); tahta.kutla(a.hedef ? a.hedef.hucreler : a.tur === 'bosgun' ? SALI : []) }
    }
    if (not) { const once = not.hidden; not.hidden = !tamam; if (once && tamam && !ilk) sonra(120, () => not.scrollIntoView({ block: 'nearest', behavior: 'smooth' })) }
  }
  devamD.classList.toggle('dugme-nabiz', tamam && a.tur !== 'giris')
}

/* ---------------- Ön kontrol, dağıtım, sonuç, nöbet ---------------- */
function kontrolCalistir() {
  if (durum.kontrol) return
  durum.kontrol = 0.5; tahta.tara(); ses.tarama()
  const b = panelIc.querySelector('[data-kontrol]'); if (b) { b.disabled = true; b.textContent = 'Denetleniyor…' }
  KONTROL.forEach((_, i) => sonra(500 + i * 420, () => {
    durum.kontrol = i + 1
    const li = panelIc.querySelectorAll('.kontrol-liste li')[i]; if (li) li.classList.add('ok')
    ses.tik()
    if (i === KONTROL.length - 1) { ses.basari(); if (b) b.textContent = '✓ Ön kontrol temiz'; guncelle() }
  }))
}
function dagitCalistir() {
  if (durum.dagitildi || durum.dagitiliyor) return
  durum.dagitiliyor = true
  const b = panelIc.querySelector('[data-dagit]'); if (b) { b.disabled = true; b.textContent = 'Dağıtılıyor…' }
  const yer = $('[data-h-yer]', panelIc), ceza = $('[data-h-ceza]', panelIc), cubuk = $('[data-h-cubuk]', panelIc), kayit = $('[data-h-kayit]', panelIc)
  kok.classList.add('hud-canli')
  ses.kalkis()
  if (kayit) kayit.textContent = 'Arama başladı: 8 çekirdek aynı anda deniyor…'
  tahta.dagit(COZUM, {
    red() { ses.kivilcim(); if (kayit) kayit.textContent = 'Aday geri atıldı: Mehmet Hoca Perşembe 5. saat KAPALI (Kesin).' },
    yerlesti(n) {
      ses.sak(n)
      if (yer) yer.textContent = n
      if (ceza) ceza.textContent = Math.round(120 * Math.pow(1 - n / COZUM.length, 1.5))
      if (cubuk) cubuk.style.width = (n / COZUM.length * 100) + '%'
      if (kayit && n === 12) kayit.textContent = 'Daha iyi çözüm bulundu · pencereler kapanıyor…'
      if (kayit && n === 28) kayit.textContent = 'Tercihler yerleşiyor: Elif Hoca Cuma, Can Hoca 3 gün…'
    },
    bitti() {
      durum.dagitiliyor = false; durum.dagitildi = true; kok.classList.remove('hud-canli')
      ses.final()
      if (kayit) kayit.textContent = 'En iyi program bulundu · ceza 0 · bütün istekler karşılandı.'
      if (b) b.textContent = '✓ Dağıtıldı'
      guncelle()
    }
  })
}
function sonucGezin() {
  OGRETMENLER.forEach((_, i) => sonra(700 + i * 1100, () => {
    tahta.vurgula(i); ses.tik()
    panelIc.querySelectorAll('.sonuc-liste li').forEach((li, j) => { li.classList.toggle('on', j === i); if (j === i) li.classList.add('ok') })
  }))
  sonra(700 + OGRETMENLER.length * 1100, () => { tahta.vurgula(-1); panelIc.querySelectorAll('.sonuc-liste li').forEach((li) => li.classList.remove('on')); ses.basari() })
}
function nobetCalistir() {
  if (durum.nobet) return
  const b = panelIc.querySelector('[data-nobet]'); if (b) { b.disabled = true; b.textContent = 'Öneriliyor…' }
  const sira = []
  NOBET.forEach((g, d) => g.forEach((o, yi) => sira.push({ n: d * 2 + yi, o })))
  sira.forEach((s, i) => sonra(300 + i * 260, () => {
    const h = panelIc.querySelector(`[data-n="${s.n}"]`); if (h) h.innerHTML = nobetCip(s.o)
    tahta.vurgula(s.o); ses.sak(i * 2)
    durum.nobet = i + 1
    if (i === sira.length - 1) sonra(500, () => {
      tahta.vurgula(-1); ses.final()
      if (b) b.textContent = '✓ Nöbet çizelgesi hazır'
      const n = panelIc.querySelector('.nobet-not'); if (n) n.hidden = false
      guncelle()
    })
  }))
}

panelIc.addEventListener('click', (e) => {
  const b = e.target.closest('button, [data-vurgu]'); if (!b) return
  ses.uyandir()
  const d = b.dataset
  if (d.firca) { durum.firca = d.firca; ses.tik(); panelCiz(); return }
  if (d.onem) { durum.onem = d.onem; ses.tik(); panelCiz(); return }
  if (d.kgun) return kuralGun(+d.kgun)
  if (d.konem) return kuralOnem(d.konem)
  if (d.bonem) return bosGunOnem(d.bonem)
  if (d.bgun) return bosGunSec(+d.bgun)
  if (d.kontrol !== undefined) return kontrolCalistir()
  if (d.dagit !== undefined) return dagitCalistir()
  if (d.nobet !== undefined) return nobetCalistir()
  if (d.bastan !== undefined) return bastan()
  if (d.vurgu !== undefined) { zamanlariSil(); tahta.vurgula(+d.vurgu); ses.tik(); panelIc.querySelectorAll('.sonuc-liste li').forEach((li, j) => li.classList.toggle('on', j === +d.vurgu)); return }
  if (d.kalip) {
    const k = KALIPLAR[+d.kalip], ks = []
    for (let g = 0; g < 5; g++) k.p.forEach((p) => ks.push(anahtar(g, p)))
    boyamayaCalis(ks, 'kalip')
  }
})
panelIc.addEventListener('change', (e) => {
  if (e.target.matches('[data-ekstra]')) { durum.ekstra[A().ogr].muaf = e.target.checked; ses.tik(); guncelle() }
})

const KILITLER = () => [...durum.boyalar[1]].filter(([, v]) => v.firca === 'kapali').map(([k]) => k)
function adimaGit(i) {
  zamanlariSil()
  durum.adim = Math.max(0, Math.min(ADIMLAR.length - 1, i))
  const a = A()
  if (istekModu(a)) {
    durum.firca = null; durum.onem = 'orta'
    tahta.okul(false); tahta.moduller('raf', COZUM)
    tahta.ogretmen(a.ogr, OGRETMENLER[a.ogr].renk)
    tahta.temizle()
    durum.boyalar[a.ogr].forEach((v, k) => tahta.hucre(k, v, false))
    ses.gecis()
  } else if (a.tur === 'giris') {
    tahta.okul(false); tahta.moduller('raf', COZUM); tahta.ogretmen(-1); tahta.temizle()
  } else {
    tahta.ogretmen(-1); tahta.temizle()
    tahta.okul(true, durum.boyalar, KILITLER())
    tahta.moduller(durum.dagitildi && a.tur !== 'kontrol' ? 'yerinde' : 'raf', COZUM)
    tahta.vurgula(-1)
    ses.gecis()
  }
  panelCiz()
  if (a.tur === 'sonuc') sonucGezin()
  if (a.tur === 'son') { tahta.kutla(tumHucreler()); ses.final() }
}
function bastan() {
  zamanlariSil()
  durum.boyalar.forEach((m) => m.clear()); durum.ekstra.forEach((x) => { delete x.muaf })
  Object.assign(durum, { kural: { gun: null, onem: null }, bosgun: { gun: null, onem: null }, kontrol: 0, dagitildi: false, dagitiliyor: false, nobet: 0 })
  durum.bitti.clear()
  adimaGit(0)
}
devamD.addEventListener('click', () => { ses.uyandir(); if (durum.dagitiliyor) return; adimaGit(durum.adim + 1) })
geriD.addEventListener('click', () => { ses.tik(); if (durum.dagitiliyor) return; if (durum.adim > 0) adimaGit(durum.adim - 1) })
gosterD.addEventListener('click', () => {
  // Doğru adımları kullanıcının yerine yap
  const a = A(); ses.uyandir()
  if (a.tur === 'boya') {
    durum.firca = a.hedef.firca; if (a.hedef.onem) durum.onem = a.hedef.onem
    panelCiz()
    sonra(350, () => {
      boyamayaCalis(a.hedef.hucreler, 'goster')
      if (a.ekstra) { durum.ekstra[a.ogr].muaf = true; const c = panelIc.querySelector('[data-ekstra]'); if (c) c.checked = true; guncelle() }
    })
  } else if (a.tur === 'kural') { durum.kural = { gun: 3, onem: 'orta' }; ses.kilit(); panelCiz(); guncelle() }
  else if (a.tur === 'bosgun') { durum.bosgun.onem = 'dusuk'; panelCiz(); sonra(250, () => bosGunSec(1)) }
  else if (a.tur === 'kontrol') kontrolCalistir()
  else if (a.tur === 'dagit') dagitCalistir()
  else if (a.tur === 'sonuc') { zamanlariSil(); sonucGezin() }
  else if (a.tur === 'nobet') nobetCalistir()
})

/* ---------------- Ses düğmesi ---------------- */
const sesD = $('[data-ses]')
function sesCiz() {
  sesD.setAttribute('aria-pressed', String(ses.acik))
  $('[data-ses-acik]', sesD).hidden = !ses.acik; $('[data-ses-kapali]', sesD).hidden = ses.acik
  $('[data-ses-yazi]', sesD).textContent = ses.acik ? 'Ses açık' : 'Ses kapalı'
}
sesD.addEventListener('click', () => { ses.ac(!ses.acik); sesCiz(); ses.tik() })
sesCiz()

/* ---------------- Başlat ---------------- */
async function kur() {
  if (!sade) {
    try {
      const m = await import('./dene-sahne.js')
      tahta = await m.baslat({ tuval: $('#dene-tuval'), kucuk, olay, sabitler: { GUNLER, KISA, SAAT, OGLE, OGRETMENLER } })
    } catch (e) { tahta = null }
  }
  if (!tahta) { kok.classList.remove('canli'); kok.classList.add('sade'); tahta = duzTahta($('[data-duz-tahta]'), olay) }
  adimaGit(0)
}
kur()
