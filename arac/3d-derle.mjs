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
  input: { deneyim: path.join(KOK, 'arac', '3d', 'deneyim.js') },
  resolve: { alias: { three: path.join(KOK, 'arac', 'vendor', 'three', 'build', 'three.module.js') } },
  treeshake: true
})
const { output } = await paket.write({
  dir: CIKTI,
  format: 'esm',
  minify: true,
  entryFileNames: '[name].js',
  chunkFileNames: '[name]-[hash].js',
  banner: (parca) => parca.name === 'sahne'
    ? '/*! three.js r187 · MIT Lisansı · Copyright © 2010-2026 three.js authors · https://github.com/mrdoob/three.js */'
    : '/*! BİLMAT · deneyim.js */'
})
await paket.close()
for (const o of output) if (o.type === 'chunk') console.log(o.fileName.padEnd(16), (o.code.length / 1024).toFixed(1) + ' KB')

// Önbellek: index.html'deki ?v= değerini betiğin içeriğine göre yenile (parça adları zaten özetli)
const giris = output.find((o) => o.type === 'chunk' && o.isEntry)
const ozet = crypto.createHash('sha256').update(giris.code).digest('hex').slice(0, 10)
const sayfa = path.join(KOK, 'index.html')
const cssOzet = crypto.createHash('sha256').update(fs.readFileSync(path.join(KOK, 'assets', 'css', 'deneyim.css'))).digest('hex').slice(0, 10)
const html = fs.readFileSync(sayfa, 'utf8').replace(/assets\/css\/deneyim\.css\?v=[\w-]+/g, 'assets/css/deneyim.css?v=' + cssOzet).replace(/assets\/js\/3d\/deneyim\.js\?v=[\w-]+/g, 'assets/js/3d/deneyim.js?v=' + ozet)
fs.writeFileSync(sayfa, html)
console.log('deneyim.html → v=' + ozet)
