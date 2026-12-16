// Rend un guide HTML en PDF A4 : node render.js <guide.html absolu> <sortie.pdf> "<titre du pied de page>"
const { chromium } = require('playwright');
(async () => {
  const titre = process.argv[4] || 'SPM · Mise en place de l\'application SPM';
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto('file://' + process.argv[2]); await p.waitForTimeout(300);
  await p.pdf({ path: process.argv[3], format: 'A4', printBackground: true, displayHeaderFooter: true,
    headerTemplate: '<span></span>', footerTemplate: '<div style="font:8px Inter,sans-serif;color:#8a8f98;width:100%;padding:0 15mm;display:flex;justify-content:space-between"><span>' + titre + '</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>',
    margin: { top: '14mm', bottom: '16mm', left: '15mm', right: '15mm' } });
  await b.close();
})();
