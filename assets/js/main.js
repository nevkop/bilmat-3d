/* BİLMAT tanıtım sayfası — hafif etkileşimler (bağımlılık yok). */
(function () {
  'use strict';

  /* ---- Sürüm bilgisi ve "Neler yeni?" ----
     Sayfa açılınca son sürümler GitHub'dan (nevkop/bilmat-surumler) okunur: indirme bağlantısı,
     sürüm numarası, boyut ve sürüm notları kendiliğinden güncellenir. GitHub'a ulaşılamazsa
     assets/surumler.json yedeği (arac/surum-yedek.py ile yenilenir), o da yoksa aşağıdaki sabitler kullanılır;
     not bulunamazsa "Neler yeni?" bölümü gizli kalır. */
  var SURUM = '0.2.10';
  var BOYUT = '163 MB';
  var DEPO = 'https://github.com/nevkop/bilmat-surumler/releases';
  var API = 'https://api.github.com/repos/nevkop/bilmat-surumler/releases?per_page=8';
  var YEDEK = 'assets/surumler.json';
  var GOSTERILEN = 4; // "Neler yeni?" bölümündeki sürüm sayısı

  var $ = function (s, k) { return (k || document).querySelector(s); };
  var $$ = function (s, k) { return Array.prototype.slice.call((k || document).querySelectorAll(s)); };
  var surumBicimi = /^\d+(\.\d+)+$/;

  function surumYaz(surum, boyut, dosya) {
    $$('[data-surum]').forEach(function (e) { e.textContent = surum; });
    $$('[data-boyut]').forEach(function (e) { e.textContent = boyut; });
    $$('[data-indir-dosya]').forEach(function (a) { a.href = dosya; });
  }
  surumYaz(SURUM, BOYUT, DEPO + '/download/v' + SURUM + '/BILMAT-Kurulum-' + SURUM + '.exe');

  function sadelestir(d) {
    if (!Array.isArray(d)) return [];
    return d.filter(function (r) { return r && !r.draft && !r.prerelease && surumBicimi.test(String(r.tag_name || '').replace(/^v/, '')); })
      .slice(0, 6)
      .map(function (r) {
        return {
          tag_name: r.tag_name, published_at: r.published_at, body: String(r.body || '').slice(0, 20000),
          assets: (r.assets || []).map(function (a) { return { name: a.name, size: a.size, browser_download_url: a.browser_download_url }; })
        };
      });
  }

  function indirmeIsle(r) {
    var exe = (r.assets || []).filter(function (a) { return /^BILMAT-Kurulum-[\d.]+\.exe$/.test(a.name); })[0];
    var surum = String(r.tag_name || '').replace(/^v/, '');
    if (!exe || !/^https:\/\/github\.com\//.test(exe.browser_download_url)) return;
    surumYaz(surum, Math.round(exe.size / 1048576) + ' MB', exe.browser_download_url);
  }

  /* Sürüm notu: "## Yeni / İyileştirme / Düzeltme" başlıkları ve "- " maddeleri; **kalın** desteklenir.
     Metin hiçbir zaman HTML olarak yorumlanmaz (textContent). */
  function notCoz(metin) {
    var gruplar = [], g = null;
    String(metin || '').split(/\r?\n/).forEach(function (satir) {
      var m = satir.match(/^#{1,4}\s+(.+)/);
      if (m) { g = { baslik: m[1].trim(), maddeler: [] }; gruplar.push(g); return; }
      m = satir.match(/^\s*[-*]\s+(.+)/);
      if (m && g) g.maddeler.push(m[1].trim());
    });
    return gruplar.filter(function (x) { return x.maddeler.length; });
  }
  function yaziEkle(el, metin) {
    metin.split(/(\*\*[^*]+\*\*)/).forEach(function (p) {
      if (!p) return;
      if (/^\*\*[^*]+\*\*$/.test(p)) { var b = document.createElement('strong'); b.textContent = p.slice(2, -2); el.appendChild(b); }
      else el.appendChild(document.createTextNode(p));
    });
  }
  function ogeYap(etiket, sinif, metin) {
    var e = document.createElement(etiket);
    if (sinif) e.className = sinif;
    if (metin != null) e.textContent = metin;
    return e;
  }
  function tur(baslik) {
    var k = baslik.toLocaleLowerCase('tr');
    return k.indexOf('yeni') === 0 ? 'yeni' : k.indexOf('iyile') === 0 ? 'iyilestirme' : k.indexOf('düzel') === 0 ? 'duzeltme' : 'diger';
  }
  function yenilikCiz(liste) {
    var kutu = $('[data-yenilik-liste]'), bolum = $('[data-yenilikler]');
    if (!kutu || !bolum) return;
    var parca = document.createDocumentFragment(), adet = 0;
    liste.slice(0, GOSTERILEN).forEach(function (r, i) {
      var gruplar = notCoz(r.body);
      if (!gruplar.length) return;
      var surum = String(r.tag_name).replace(/^v/, '');
      var d = ogeYap('details', 'surum');
      if (adet === 0) d.open = true;
      var s = ogeYap('summary');
      var sol = ogeYap('span', 'surum-no', 'Sürüm ' + surum);
      if (i === 0) sol.appendChild(ogeYap('span', 'surum-rozet', 'Son sürüm'));
      s.appendChild(sol);
      var t = new Date(r.published_at);
      if (!isNaN(t)) s.appendChild(ogeYap('span', 'surum-tarih', t.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })));
      d.appendChild(s);
      var govde = ogeYap('div', 'surum-govde');
      gruplar.forEach(function (g) {
        var grup = ogeYap('div', 'surum-grup');
        var et = ogeYap('p', 'surum-etiket', g.baslik); et.setAttribute('data-tur', tur(g.baslik));
        grup.appendChild(et);
        var ul = ogeYap('ul');
        g.maddeler.forEach(function (m) { var li = ogeYap('li'); yaziEkle(li, m); ul.appendChild(li); });
        grup.appendChild(ul);
        govde.appendChild(grup);
      });
      d.appendChild(govde);
      parca.appendChild(d);
      adet++;
    });
    if (!adet) return;
    kutu.textContent = '';
    kutu.appendChild(parca);
    bolum.hidden = false;
  }

  function surumlerIsle(liste) {
    if (!liste.length) return false;
    indirmeIsle(liste[0]);
    yenilikCiz(liste);
    return true;
  }
  function yedektenOku() {
    if (!window.fetch) return;
    fetch(YEDEK, { cache: 'no-cache' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { surumlerIsle(sadelestir(d)); })['catch'](function () {});
  }
  try {
    var onbellek = sadelestir(JSON.parse(sessionStorage.getItem('bilmat-surumler') || 'null'));
    if (onbellek.length) surumlerIsle(onbellek);
    else if (window.fetch) {
      fetch(API, { headers: { Accept: 'application/vnd.github+json' } })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (d) {
          var liste = sadelestir(d);
          if (!liste.length) { yedektenOku(); return; }
          try { sessionStorage.setItem('bilmat-surumler', JSON.stringify(liste)); } catch (e) {}
          surumlerIsle(liste);
        })['catch'](yedektenOku);
    }
  } catch (e) { yedektenOku(); }
  $$('[data-yil]').forEach(function (e) { e.textContent = String(Math.max(2026, new Date().getFullYear())); });

  /* Telefon / tablet: kurulum dosyası yerine bağlantıyı kopyalama notu */
  var dokunmatik = (window.matchMedia('(pointer: coarse)').matches || window.matchMedia('(max-width: 767px)').matches) && !/Windows NT/i.test(navigator.userAgent);
  if (dokunmatik) $$('[data-mobil-not]').forEach(function (e) { e.classList.remove('hidden'); });

  /* ---- Bildirim ---- */
  var bildirim = $('#bildirim'), bTimer;
  function bildir(metin) {
    bildirim.textContent = metin;
    bildirim.classList.remove('opacity-0', 'translate-y-4');
    clearTimeout(bTimer);
    bTimer = setTimeout(function () { bildirim.classList.add('opacity-0', 'translate-y-4'); }, 2200);
  }

  /* ---- Panoya kopyala ---- */
  function kopyala(metin) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(metin);
    return new Promise(function (ok, hata) {
      var t = document.createElement('textarea');
      t.value = metin; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.appendChild(t); t.select();
      try { document.execCommand('copy') ? ok() : hata(); } catch (e) { hata(e); }
      document.body.removeChild(t);
    });
  }
  $$('[data-kopyala]').forEach(function (b) {
    b.addEventListener('click', function () {
      var m = b.getAttribute('data-kopyala');
      kopyala(m).then(function () { bildir('Kopyalandı: ' + m); }, function () { bildir(m); });
    });
  });

  /* ---- Üst menü: kaydırınca alt çizgi, mobil menü ---- */
  var ust = $('#ust');
  function golge() { ust.classList.toggle('border-slate-200', window.scrollY > 8); ust.classList.toggle('shadow-sm', window.scrollY > 8); }
  window.addEventListener('scroll', golge, { passive: true }); golge();

  var menuBtn = $('#menu-ac'), menu = $('#mobil-menu');
  function menuKapat() { menu.classList.add('hidden'); menuBtn.setAttribute('aria-expanded', 'false'); }
  menuBtn.addEventListener('click', function () {
    var acik = menu.classList.toggle('hidden') === false;
    menuBtn.setAttribute('aria-expanded', String(acik));
  });
  $$('a', menu).forEach(function (a) { a.addEventListener('click', menuKapat); });

  /* ---- Ekran sekmeleri ---- */
  $$('[data-galeri]').forEach(function (g) {
    var sekmeler = $$('[data-sekme]', g), paneller = $$('[data-panel]', g);
    function sec(i, odak) {
      sekmeler.forEach(function (s, k) {
        var on = k === i;
        s.setAttribute('aria-selected', String(on));
        s.tabIndex = on ? 0 : -1;
        if (on && odak) { s.focus(); }
        if (on) s.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      });
      paneller.forEach(function (p, k) { p.hidden = k !== i; });
    }
    sekmeler.forEach(function (s, k) {
      s.id = 'sekme-' + k; paneller[k].setAttribute('aria-labelledby', s.id);
      s.addEventListener('click', function () { sec(k); });
      s.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowRight') sec((k + 1) % sekmeler.length, true);
        if (e.key === 'ArrowLeft') sec((k - 1 + sekmeler.length) % sekmeler.length, true);
      });
    });
    sekmeler.forEach(function (s) { s.setAttribute('aria-selected', 'false'); });
    sekmeler[0].setAttribute('aria-selected', 'true');
    paneller.forEach(function (p, k) { p.hidden = k !== 0; });
    sekmeler.forEach(function (s, k) { s.tabIndex = k === 0 ? 0 : -1; });
  });

  /* ---- Pencere (modal) yardımcıları ---- */
  var sonOdak = null;
  function pencereAc(el) {
    sonOdak = document.activeElement;
    el.classList.remove('hidden'); el.classList.add('flex');
    document.documentElement.style.overflow = 'hidden';
    var k = $('[data-kapat]', el); if (k) k.focus();
  }
  function pencereKapat(el) {
    el.classList.add('hidden'); el.classList.remove('flex');
    document.documentElement.style.overflow = '';
    if (sonOdak && sonOdak.focus) sonOdak.focus();
  }

  /* ---- Büyütme (lightbox) ---- */
  var lb = $('#buyutme'), lbResim = $('#buyutme-resim'), lbBaslik = $('#buyutme-baslik'), lbAlan = $('#buyutme-alan');
  var tamBoyut = false;
  function lbSigdir() {
    // Varsayılan: genişliğe sığdır (telefonda kaydırarak okunur). Dokununca tam boyut / sığdır.
    lbResim.style.width = tamBoyut ? (lbResim.naturalWidth + 'px') : '100%';
    lbResim.style.maxWidth = tamBoyut ? 'none' : (lbResim.naturalWidth + 'px');
    lbResim.style.cursor = tamBoyut ? 'zoom-out' : 'zoom-in';
  }
  $$('[data-buyut]').forEach(function (b) {
    b.addEventListener('click', function () {
      tamBoyut = false;
      lbResim.src = b.getAttribute('data-buyut');
      lbResim.alt = (b.querySelector('img') || {}).alt || '';
      lbBaslik.textContent = b.getAttribute('data-baslik') || '';
      lbResim.style.width = '100%';
      pencereAc(lb);
      lbAlan.scrollTop = 0; lbAlan.scrollLeft = 0;
      if (lbResim.complete) lbSigdir(); else lbResim.onload = lbSigdir;
    });
  });
  lbResim.addEventListener('click', function (e) {
    e.stopPropagation();
    var r = lbResim.getBoundingClientRect();
    var oranX = (e.clientX - r.left) / r.width, oranY = (e.clientY - r.top) / r.height;
    tamBoyut = !tamBoyut; lbSigdir();
    if (tamBoyut) { // tıklanan noktayı ortala
      lbAlan.scrollLeft = oranX * lbResim.offsetWidth - lbAlan.clientWidth / 2;
      lbAlan.scrollTop = oranY * lbResim.offsetHeight - lbAlan.clientHeight / 2;
    }
  });
  lbAlan.addEventListener('click', function (e) { if (e.target === lbAlan) pencereKapat(lb); });
  $('[data-kapat]', lb).addEventListener('click', function () { pencereKapat(lb); });

  /* ---- Video ---- */
  var vp = $('#video-pencere'), video = $('#video'), vBaslik = $('#video-baslik');
  function videoKapat() { video.pause(); pencereKapat(vp); }
  function videoAc(src, baslik) {
    if (video.getAttribute('src') !== src) { video.src = src; }
    vBaslik.textContent = baslik || '';
    pencereAc(vp);
    var p = video.play(); if (p && p.catch) p.catch(function () {});
  }
  $$('[data-video-ac]').forEach(function (b) {
    b.addEventListener('click', function () { videoAc(video.getAttribute('data-src'), 'Bir dakikada BİLMAT'); });
  });
  $$('[data-video]').forEach(function (b) {
    b.addEventListener('click', function () { videoAc(b.getAttribute('data-video'), b.getAttribute('data-baslik')); });
  });
  vp.addEventListener('click', function (e) { if (e.target === vp) videoKapat(); });
  $('[data-kapat]', vp).addEventListener('click', videoKapat);

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (!lb.classList.contains('hidden')) pencereKapat(lb);
    if (!vp.classList.contains('hidden')) videoKapat();
    if (!menu.classList.contains('hidden')) menuKapat();
  });
})();
