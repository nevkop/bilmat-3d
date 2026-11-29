# BİLMAT — 3D tanıtım sayfası (deneme)

Kaydırdıkça CP-SAT çözücüsünün ders programını nasıl kurduğunu 3D olarak anlatan sayfa. Asıl site: https://nevkop.github.io/bilmat-web/

- `index.html`, `assets/css/deneyim.css`: sayfa ve stil (elle yazılmış, derleme gerekmez).
- `assets/js/main.js`: asıl sitedekiyle aynı (sürüm/indirme bağlantısı GitHub'dan otomatik).
- `arac/3d/*.js`: 3D kaynak kodu. Değiştirince `node arac\3d-derle.mjs` ile `assets/js/3d/` yeniden üretilir.
- `arac/vendor/three/`: Three.js r187, resmî npm paketinden (MIT Lisansı); CDN kullanılmaz.
- Sade mod: hareket azaltma tercihi, zayıf cihaz, veri tasarrufu ya da WebGL yoksa 3D yüklenmez; üstteki düğmeyle elle de seçilir.

Önizleme: bu klasörde `python -m http.server 8766` → http://localhost:8766
