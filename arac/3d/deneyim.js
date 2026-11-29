/* BİLMAT 3D tanıtım sayfası — hafif katman (Three.js içermez). ?kalite=yuksek|orta|dusuk kaliteyi sabitler, ?fps=1 sayaç gösterir.
   Kaydırmaya bağlı görünürlük, ekran görüntüsü eğimi, video önizlemesi ve sade mod düğmesi.
   3D sahne yalnız "canlı" modda, ayrı bir parça olarak (sahne.js) yüklenir. */
const kok = document.documentElement
const sade = kok.classList.contains('sade')
const hareketAz = kok.classList.contains('hareket-az')
const kucuk = matchMedia('(max-width: 767px)').matches
const $ = (s, k = document) => k.querySelector(s)
const $$ = (s, k = document) => Array.from(k.querySelectorAll(s))
const sinirla = (x) => (x < 0 ? 0 : x > 1 ? 1 : x)

/* ---- Sade görünüm düğmesi ---- */
const sadeDugme = $('[data-sade-dugme]')
if (sadeDugme) {
  sadeDugme.setAttribute('aria-pressed', String(sade))
  const yazi = $('[data-sade-yazi]', sadeDugme)
  if (yazi) yazi.textContent = sade ? '3D görünüm' : 'Sade görünüm'
  sadeDugme.title = sade ? '3D animasyonları aç' : 'Animasyonları kapat (pil ve veri tasarrufu)'
  sadeDugme.addEventListener('click', () => {
    try { localStorage.setItem('bilmat-sade', sade ? '0' : '1') } catch (e) { /* özel gezinme */ }
    location.reload()
  })
}

/* ---- Görünüme girince belirme ---- */
const gosterilecek = $$('[data-goster]')
if (!sade && 'IntersectionObserver' in window) {
  // aynı satırdaki kartlar sırayla gelsin
  $$('.ozellik-izgara, .video-serit, .kurulum-izgara').forEach((k) => {
    $$('[data-goster]', k).forEach((e, i) => e.style.setProperty('--gecikme', (i % 4) * 0.08 + 's'))
  })
  const io = new IntersectionObserver((girdiler) => {
    girdiler.forEach((g) => { if (g.isIntersecting) { g.target.classList.add('gorundu'); io.unobserve(g.target) } })
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 })
  gosterilecek.forEach((e) => io.observe(e))
} else gosterilecek.forEach((e) => e.classList.add('gorundu'))

/* ---- Cam kartlarda imleci izleyen ışık ---- */
if (!sade && matchMedia('(hover: hover)').matches) {
  $$('[data-isik]').forEach((k) => k.addEventListener('pointermove', (e) => {
    const r = k.getBoundingClientRect()
    k.style.setProperty('--mx', (e.clientX - r.left) + 'px')
    k.style.setProperty('--my', (e.clientY - r.top) + 'px')
  }))
}

/* ---- Kaydırma döngüsü: ilerleme çubuğu, adım kartları, ekran eğimi ---- */
const cubuk = $('.ilerleme-cubugu')
const kartlar = $$('.adim .adim-kart')
const egimler = $$('[data-egim]')
let bekliyor = false
function kaydirmaIsle() {
  bekliyor = false
  const vh = innerHeight
  const top = document.documentElement.scrollHeight - vh
  if (cubuk) cubuk.style.setProperty('--ilerleme', top > 0 ? (scrollY / top).toFixed(4) : '0')
  if (sade) return
  // Adım kartları: ekranın ortasına yaklaştıkça belirir, uzaklaştıkça söner
  for (const k of kartlar) {
    const r = k.closest('.adim').getBoundingClientRect()
    if (r.bottom < -vh * 0.2 || r.top > vh * 1.2) continue
    let g
    if (k.closest('.adim-giris')) g = sinirla(1.25 + r.top / (vh * 0.55))
    else g = sinirla(Math.min((vh * 0.8 - r.top) / (vh * 0.3), (r.bottom - vh * (kucuk ? 0.55 : 0.35)) / (vh * 0.3)))
    k.style.setProperty('--g', g.toFixed(3))
  }
  // Ekran görüntüleri: aşağıdan gelirken eğik, ekranın üst yarısına varınca düz
  for (const e of egimler) {
    const r = e.getBoundingClientRect()
    if (r.bottom < 0 || r.top > vh) continue
    const p = sinirla((vh - r.top) / (vh * 0.75))
    e.style.setProperty('--p', p.toFixed(3))
  }
}
function istek() { if (!bekliyor) { bekliyor = true; requestAnimationFrame(kaydirmaIsle) } }
addEventListener('scroll', istek, { passive: true })
addEventListener('resize', istek, { passive: true })
kaydirmaIsle()

/* ---- Vitrin videosu: görünürken sessiz önizleme (yalnız canlı modda, büyük ekranda, veri tasarrufu kapalıyken) ---- */
const onizleme = $('[data-onizleme]')
const veriAz = (navigator.connection && navigator.connection.saveData) === true
if (onizleme && !sade && !kucuk && !veriAz && !hareketAz && 'IntersectionObserver' in window) {
  let yuklendi = false
  new IntersectionObserver((g) => {
    const gorunur = g[0].isIntersecting
    if (gorunur && !yuklendi) {
      const k = $('source', onizleme)
      k.src = k.getAttribute('data-src'); onizleme.load(); yuklendi = true
    }
    if (gorunur) { const p = onizleme.play(); if (p && p.catch) p.catch(() => {}) } else onizleme.pause()
  }, { threshold: 0.35 }).observe(onizleme)
}

/* ---- Sürprizler: tıklanan yerlerde 3D efekt (sahne.js dinler) ---- */
if (!sade && !hareketAz) {
  const gonder = (tur, e) => dispatchEvent(new CustomEvent('bilmat-surpriz', { detail: { tur, x: e.clientX || undefined, y: e.clientY || undefined } }))
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a, button')
    if (!a) return
    const href = a.getAttribute('href') || ''
    if (a.matches('[data-video-ac], [data-video]')) gonder('video', e)
    else if (a.matches('[data-buyut]')) gonder('resim', e)
    else if (a.matches('[data-indir]') || /\.pdf$/i.test(href)) gonder('indir', e)
    else if (href.startsWith('#') && href.length > 1) gonder('menu', e)
  }, true)
}

/* ---- 3D sahne ---- */
if (!sade) {
  import('./sahne.js')
    .then((m) => m.baslat({
      tuval: $('#sahne'),
      hud: $('[data-hud]'),
      kucuk,
      kaliteSabit: (new URLSearchParams(location.search).get('kalite') || '').replace(/[^a-z]/g, '') || null,
      fpsGoster: new URLSearchParams(location.search).get('fps') === '1',
      sadeyeGec: () => { kok.classList.remove('canli'); kok.classList.add('sade'); gosterilecek.forEach((e) => e.classList.add('gorundu')) }
    }))
    .catch(() => { kok.classList.remove('canli'); kok.classList.add('sade') })
}
