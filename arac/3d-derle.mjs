// BİLMAT web — 3D sayfanın betiklerini derler: arac/3d/*.js → assets/js/3d/ (küçültülmüş, Three.js ağaç sarsıntılı).
// Three.js resmî npm paketinden (three@0.187.0, MIT) arac/vendor/three/ altına kopyalanmıştır; CDN kullanılmaz.
// Kullanım (bilmat-web klasöründe):  node arac\3d-derle.mjs
// Derleyici olarak ders-dagitim projesindeki rolldown kullanılır (ek indirme yok).
import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'
import fs from 'node:fs'
import crypto from 'node:crypto'

const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ROLLDOWN = path.resolve(KOK, '..', 'ders-dagitim', 'node_modules', 'rolldown', 'dist', 'index.mjs')
const { rolldown } = await import(pathToFileURL(ROLLDOWN).href)

const CIKTI = path.join(KOK, 'assets', 'js', '3d')
fs.rmSync(CIKTI, { recursive: true, force: true })

const paket = await rolldown({
  input: { deneyim: path.join(KOK, 'arac', '3d', 'deneyim.js'), dene: path.join(KOK, 'arac', '3d', 'dene.js') },
  resolve: { alias: { three: path.join(KOK, 'arac', 'vendor', 'three', 'build', 'three.module.js') } },
  treeshake: true
})
const { output } = await paket.write({
  dir: CIKTI,
  format: 'esm',
  minify: true,
  entryFileNames: '[name].js',
  chunkFileNames: '[name]-[hash].js',
  banner: (parca) => parca.isEntry
    ? '/*! BİLMAT · ' + parca.name + '.js */'
    : '/*! BİLMAT · three.js r187 içerir · MIT Lisansı · Copyright © 2010-2026 three.js authors · https://github.com/mrdoob/three.js */'
})
await paket.close()
for (const o of output) if (o.type === 'chunk') console.log(o.fileName.padEnd(16), (o.code.length / 1024).toFixed(1) + ' KB')

// Önbellek: sayfalardaki ?v= değerlerini içeriğe göre yenile (parça adları zaten özetli)
const ozetle = (metin) => crypto.createHash('sha256').update(metin).digest('hex').slice(0, 10)
const girisOzet = Object.fromEntries(output.filter((o) => o.type === 'chunk' && o.isEntry).map((o) => [o.name, ozetle(o.code)]))
const cssOzet = Object.fromEntries(['deneyim', 'dene'].map((a) => [a, ozetle(fs.readFileSync(path.join(KOK, 'assets', 'css', a + '.css')))]))
for (const ad of ['index.html', 'dene.html']) {
  const sayfa = path.join(KOK, ad)
  let html = fs.readFileSync(sayfa, 'utf8')
  for (const [a, oz] of Object.entries(cssOzet)) html = html.replace(new RegExp('assets/css/' + a + '[.]css[?]v=[A-Za-z0-9_-]+', 'g'), 'assets/css/' + a + '.css?v=' + oz)
  for (const [a, oz] of Object.entries(girisOzet)) html = html.replace(new RegExp('assets/js/3d/' + a + '[.]js[?]v=[A-Za-z0-9_-]+', 'g'), 'assets/js/3d/' + a + '.js?v=' + oz)
  fs.writeFileSync(sayfa, html)
}
console.log('sayfalar →', JSON.stringify(girisOzet))
