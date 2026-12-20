// Rend un rapport HTML en PDF A4 (Playwright) : node rendre-pdf.js <rapport.html> <sortie.pdf>
const path = require('path');
const { chromium } = require('playwright');
(async () => {
  // Le rapport peut citer un signalement : ni script ni réseau (seulement les fichiers locaux)
  const b = await chromium.launch(); const p = await b.newPage({ javaScriptEnabled: false });
  await p.route('**', (r) => (r.request().url().startsWith('file:') ? r.continue() : r.abort()));
  await p.goto('file://' + path.resolve(process.argv[2])); await p.waitForTimeout(300);
  await p.pdf({ path: process.argv[3], format: 'A4', printBackground: true, displayHeaderFooter: true,
    headerTemplate: '<span></span>', footerTemplate: '<div style="font:8px Inter,sans-serif;color:#8a8f98;width:100%;padding:0 15mm;display:flex;justify-content:space-between"><span>SPM · Rapport de correction</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>',
    margin: { top: '14mm', bottom: '16mm', left: '15mm', right: '15mm' } });
  await b.close();
})();
