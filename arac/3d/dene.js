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
  { tur: 'yakinda' }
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
  function gurultu(sure, { frek = 2200, q = 1.2, ses: s = 0.12, gec = 0, tip = 'bandpass' } = {}) {
    const c = hazirla(); if (!c) return
    const t = c.currentTime + gec, n = Math.floor(c.sampleRate * sure), b = c.createBuffer(1, n, c.sampleRate), v = b.getChannelData(0)
    for (let i = 0; i < n; i++) v[i] = (Math.random() * 2 - 1) * (1 - i / n)
    const k = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain()
    k.buffer = b; f.type = tip; f.frequency.value = frek; f.Q.value = q; g.gain.value = s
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
    sak: (i = 0) => { ton(900 + i * 25, 0.05, { tip: 'square', ses: 0.035 }); gurultu(0.03, { frek: 3000, ses: 0.08 }) }
  }
})()

/* ---------------- Düz tablo (sade mod) ---------------- */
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
  return {
    hucre(k, durum) { const b = hucreEl.get(k); if (!b) return; b.dataset.durum = durum ? durum.firca : ''; b.textContent = durum ? FIRCA[durum.firca].simge : '' },
    hata(ks) { ks.forEach((k) => { const b = hucreEl.get(k); if (b) { b.classList.remove('titre'); void b.offsetWidth; b.classList.add('titre') } }) },
    ogretmen() {}, kutla() {}, temizle() { hucreEl.forEach((b) => { b.dataset.durum = ''; b.textContent = '' }) }
  }
}

/* ---------------- Durum ---------------- */
const durum = {
  adim: 0, firca: null, onem: 'orta',
  boyalar: OGRETMENLER.map(() => new Map()), // öğretmen → (hücre → {firca, onem})
  ekstra: OGRETMENLER.map(() => ({})),
  bitti: new Set()
}
let tahta = null
const panelIc = $('[data-panel-ic]'), noktalar = $('[data-noktalar]')
const geriD = $('[data-geri]'), devamD = $('[data-devam]'), gosterD = $('[data-otomatik]')
const uyariEl = $('[data-uyari]')

let uyariZaman = 0
function uyar(metin, tur = 'hata') {
  uyariEl.textContent = metin; uyariEl.dataset.tur = tur
  uyariEl.classList.remove('gorun'); void uyariEl.offsetWidth; uyariEl.classList.add('gorun')
  clearTimeout(uyariZaman); uyariZaman = setTimeout(() => uyariEl.classList.remove('gorun'), tur === 'hata' ? 2600 : 2200)
}

let sonHata = '', sonHataT = 0
function hataVer(metin, ks) { // sürüklerken aynı uyarı her hücrede tekrar çalmasın
  tahta.hata(ks)
  const t = performance.now()
  if (metin === sonHata && t - sonHataT < 900) return
  sonHata = metin; sonHataT = t; uyar(metin); ses.hata()
}
const A = () => ADIMLAR[durum.adim]
function boyaHarita() { const a = A(); return a.ogr != null ? durum.boyalar[a.ogr] : null }

function gorevDurumu() {
  const a = A(); if (a.tur !== 'boya') return {}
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
  const a = A(); if (a.tur !== 'boya') return true
  const g = gorevDurumu(); return a.gorev.every((x) => g[x.id])
}

/* Bir hücre listesini seçili fırçayla boyamayı dener; kurala uymazsa reddeder */
function boyamayaCalis(ks, kaynak) {
  const a = A(); if (a.tur !== 'boya') return
  const h = a.hedef, m = boyaHarita(), ogr = OGRETMENLER[a.ogr]
  if (!durum.firca) { hataVer('Önce soldaki fırçalardan birini seçin.', ks); return }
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
  if (A().tur !== 'boya') return
  if (tur === 'hucre') boyamayaCalis([anahtar(v.d, v.p)], 'hucre')
  else if (tur === 'gun') boyamayaCalis(Array.from({ length: SAAT }, (_, p) => anahtar(v.d, p)), 'gun')
  else if (tur === 'saat') boyamayaCalis([0, 1, 2, 3, 4].map((d) => anahtar(d, v.p)), 'saat')
}

/* ---------------- Panel ---------------- */
function avatar(o) { return `<span class="avatar" style="--r:${o.renk}">${o.ad[0]}</span>` }
function panelCiz() {
  const a = A()
  kok.dataset.adim = a.tur
  if (a.tur === 'giris') {
    panelIc.innerHTML = `
      <p class="adim-no">Dene · Programı siz kurun</p>
      <h1>Müdür yardımcısısınız.<br><span class="parlak">Masanızda 5 öğretmenin isteği var.</span></h1>
      <p>Her isteği BİLMAT'taki fırçalarla tabloya işleyeceksiniz; sonra tek düğmeyle dağıtacaksınız. Fırçalar, önem dereceleri ve hazır kalıplar programdakinin aynısı.</p>
      <ul class="ogr-liste">${OGRETMENLER.map((o) => `<li>${avatar(o)}<span><b>${o.ad}</b><small>${o.brans}</small></span></li>`).join('')}</ul>
      <p class="kucuk-not">Okul ve öğretmenler hayalîdir. Sesler açık; sağ üstten kapatabilirsiniz.</p>`
    devamD.textContent = 'Başla'; devamD.disabled = false; gosterD.hidden = true; geriD.hidden = true
  } else if (a.tur === 'yakinda') {
    panelIc.innerHTML = `
      <p class="adim-no">Önizleme</p>
      <h2>Devamı geliyor</h2>
      <p>Sıradakiler: Can Hoca'nın "haftada en çok 3 gün" kuralı, Zeynep Hoca'nın boş gün tercihi, ön kontrol, <b>Dağıt</b> ve otomatik nöbet.</p>
      <p class="kucuk-not">Bu sayfa yapım aşamasında bir önizlemedir.</p>
      <a class="dugme dugme-cam dugme-kucuk" href="index.html">Ana sayfaya dön</a>`
    devamD.textContent = 'Baştan'; devamD.disabled = false; gosterD.hidden = true; geriD.hidden = false
  } else {
    const o = OGRETMENLER[a.ogr]
    const fircalar = Object.entries(FIRCA).map(([id, f]) => `<button type="button" class="firca f-${id} ${durum.firca === id ? 'on' : ''}" data-firca="${id}" title="${f.ipucu}"><span>${f.simge}</span> ${f.ad}</button>`).join('')
    const onemGoster = durum.firca === 'istemiyor' || durum.firca === 'tercih'
    panelIc.innerHTML = `
      <div class="ogr-bas">${avatar(o)}<div><p class="adim-no">İstek ${a.ogr + 1} / 5</p><h2>${o.ad} <small>${o.brans}</small></h2></div></div>
      <blockquote class="soz" style="--r:${o.renk}">“${a.soz}”</blockquote>
      <ol class="gorevler">${a.gorev.map((g) => `<li data-gorev="${g.id}"><span class="tik"></span><span>${g.yazi}</span><em data-say="${g.id}"></em></li>`).join('')}</ol>
      <div class="arac-kutu">
        <p class="alan-ad">Fırça</p>
        <div class="fircalar">${fircalar}</div>
        <div class="onem-sec" ${onemGoster ? '' : 'hidden'}>${Object.entries(ONEM).map(([id, ad]) => `<button type="button" data-onem="${id}" class="${durum.onem === id ? 'on' : ''}">${ad}</button>`).join('')}</div>
        <p class="alan-ad">Hazır kalıplar <span class="soluk">· seçili fırçayla</span></p>
        <div class="kaliplar">${KALIPLAR.map((k, i) => `<button type="button" data-kalip="${i}">${k.ad}</button>`).join('')}</div>
        ${a.ekstra ? `<label class="ekstra"><input type="checkbox" data-ekstra ${durum.ekstra[a.ogr].muaf ? 'checked' : ''}> <b>${a.ekstra.yazi}</b> <span class="soluk">${a.ekstra.not}</span></label>` : ''}
      </div>
      <details class="bilgi"><summary>Neden böyle?</summary><p>${a.bilgi}</p></details>
      <p class="tamam-not" data-tamam hidden>✓ ${a.tamam}</p>`
    devamD.textContent = 'Devam'; gosterD.hidden = false; geriD.hidden = false
  }
  noktalar.innerHTML = ADIMLAR.map((_, i) => `<span class="${i === durum.adim ? 'on' : i < durum.adim ? 'gecti' : ''}"></span>`).join('')
  guncelle(true)
}

function guncelle(ilk) {
  const a = A(); if (a.tur !== 'boya') return
  const g = gorevDurumu()
  a.gorev.forEach((x) => {
    const li = panelIc.querySelector(`[data-gorev="${x.id}"]`); if (!li) return
    li.classList.toggle('ok', !!g[x.id])
    const s = li.querySelector('[data-say]'); if (s && x.id === 'boya') s.textContent = `${g.boyaSay}/${g.boyaTop}`
  })
  const tamam = adimTamam()
  devamD.disabled = !tamam
  const not = panelIc.querySelector('[data-tamam]')
  if (tamam && !durum.bitti.has(durum.adim)) {
    durum.bitti.add(durum.adim)
    if (!ilk) { ses.basari(); tahta.kutla(a.hedef.hucreler) }
  }
  if (not) { const once = not.hidden; not.hidden = !tamam; if (once && tamam && !ilk) setTimeout(() => not.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 120) }
  devamD.classList.toggle('dugme-nabiz', tamam)
}

panelIc.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return
  ses.uyandir()
  if (b.dataset.firca) { durum.firca = b.dataset.firca; ses.tik(); panelCiz(); return }
  if (b.dataset.onem) { durum.onem = b.dataset.onem; ses.tik(); panelCiz(); return }
  if (b.dataset.kalip) {
    const k = KALIPLAR[+b.dataset.kalip], ks = []
    for (let d = 0; d < 5; d++) k.p.forEach((p) => ks.push(anahtar(d, p)))
    boyamayaCalis(ks, 'kalip')
  }
})
panelIc.addEventListener('change', (e) => {
  if (e.target.matches('[data-ekstra]')) { durum.ekstra[A().ogr].muaf = e.target.checked; ses.tik(); guncelle() }
})

function adimaGit(i) {
  durum.adim = (i + ADIMLAR.length) % ADIMLAR.length
  const a = A()
  if (a.tur === 'boya') {
    durum.firca = null; durum.onem = 'orta'
    tahta.ogretmen(a.ogr, OGRETMENLER[a.ogr].renk)
    tahta.temizle()
    const m = durum.boyalar[a.ogr]
    m.forEach((v, k) => tahta.hucre(k, v, false))
    ses.gecis()
  } else { tahta.ogretmen(-1); tahta.temizle() }
  panelCiz()
}
devamD.addEventListener('click', () => {
  ses.uyandir()
  if (A().tur === 'yakinda') { durum.boyalar.forEach((m) => m.clear()); durum.ekstra.forEach((x) => { delete x.muaf }); durum.bitti.clear(); adimaGit(0); return }
  adimaGit(durum.adim + 1)
})
geriD.addEventListener('click', () => { ses.tik(); if (durum.adim > 0) adimaGit(durum.adim - 1) })
gosterD.addEventListener('click', () => {
  // Doğru adımları sırayla yap: fırça, önem, boyama, ekstra
  const a = A(); if (a.tur !== 'boya') return
  ses.uyandir()
  durum.firca = a.hedef.firca; if (a.hedef.onem) durum.onem = a.hedef.onem
  panelCiz()
  setTimeout(() => {
    boyamayaCalis(a.hedef.hucreler, 'goster')
    if (a.ekstra) { durum.ekstra[a.ogr].muaf = true; const c = panelIc.querySelector('[data-ekstra]'); if (c) c.checked = true; guncelle() }
  }, 350)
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
      tahta = await m.baslat({ tuval: $('#dene-tuval'), kucuk, olay, sabitler: { GUNLER, KISA, SAAT, OGLE, OGRETMENLER }, sadeyeGec: () => {} })
    } catch (e) { tahta = null }
  }
  if (!tahta) { kok.classList.remove('canli'); kok.classList.add('sade'); tahta = duzTahta($('[data-duz-tahta]'), olay) }
  adimaGit(0)
}
kur()

export { ses, anahtar, tumHucreler }
