// Copie les fichiers du lecteur de bons pour la version web (PDF.js + Tesseract.js, 100 % local)
// dans public/ocr/ : servis tels quels par l'export web, chargés à la demande.
// PDF.js « legacy » : la version moderne utilise des fonctions JavaScript absentes de
// Safari sur iPhone (Map.getOrInsertComputed, Math.sumPrecise…) et n'y lit aucun PDF.
const fs = require('fs');
const path = require('path');

const nm = path.join(__dirname, '..', 'node_modules');
const out = path.join(__dirname, '..', 'public', 'ocr');
fs.mkdirSync(path.join(out, 'lang'), { recursive: true });
const files = [
  ['pdfjs-dist/legacy/build/pdf.min.mjs', 'pdf.min.js'],
  ['pdfjs-dist/legacy/build/pdf.worker.min.mjs', 'pdf.worker.min.js'],
  ['tesseract.js/dist/tesseract.min.js', 'tesseract.min.js'],
  ['tesseract.js/dist/worker.min.js', 'worker.min.js'],
  ['tesseract.js-core/tesseract-core-lstm.wasm.js', 'tesseract-core-lstm.wasm.js'],
  ['tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js'],
  ['tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js', 'tesseract-core-relaxedsimd-lstm.wasm.js'],
];
for (const [from, to] of files) fs.copyFileSync(path.join(nm, from), path.join(out, to));
// Données du français, gzip encodé en base64 dans un .txt : servi par tous les hébergeurs
// (le lecteur les décode puis tesseract.js les décompresse)
fs.writeFileSync(
  path.join(out, 'lang', 'fra.traineddata.gz.b64.txt'),
  fs.readFileSync(path.join(nm, '@tesseract.js-data/fra/4.0.0_best_int/fra.traineddata.gz')).toString('base64'),
);
console.log(`ocr: ${files.length + 1} fichiers copiés dans public/ocr`);
