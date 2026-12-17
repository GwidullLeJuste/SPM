/**
 * HTML → PDF A4 avec Chromium sans écran (@sparticuz/chromium + puppeteer-core).
 * Le HTML est toujours construit par le serveur (attestationHtml / devisHtml), images
 * en data: ; par prudence : JavaScript coupé, toute requête réseau refusée (seuls
 * data: et about:blank passent), délais bornés.
 */

/** Requête autorisée pendant le rendu : uniquement data: et about:blank */
export function requeteAutorisee(url: string): boolean {
  return url.startsWith("data:") || url === "about:blank";
}

const DELAI_MS = 45_000;

/** Options de @sparticuz/chromium retirées (inutiles ici et moins sûres) */
const RETIREES = new Set(["--disable-web-security", "--allow-running-insecure-content"]);

export function optionsChromium(base: string[]): string[] {
  return [
    ...base.filter((a) => !RETIREES.has(a)),
    "--disable-javascript",
    "--dns-prefetch-disable",
    "--disable-background-networking",
    "--no-first-run",
  ];
}

export async function htmlVersPdf(html: string): Promise<Buffer> {
  // Chargés seulement ici : les autres fonctions ne paient pas leur poids au démarrage
  const { default: chromium } = await import("@sparticuz/chromium");
  const puppeteer = (await import("puppeteer-core")).default;
  const navigateur = await puppeteer.launch({
    args: optionsChromium(chromium.args),
    executablePath: process.env.SPM_CHROMIUM || (await chromium.executablePath()),
    headless: "shell",
    timeout: DELAI_MS,
  });
  try {
    const page = await navigateur.newPage();
    page.setDefaultTimeout(DELAI_MS);
    await page.setJavaScriptEnabled(false);
    await page.setRequestInterception(true);
    page.on("request", (req) => {
      if (req.isInterceptResolutionHandled()) return;
      if (requeteAutorisee(req.url())) void req.continue();
      else void req.abort("blockedbyclient");
    });
    await page.setContent(html, { waitUntil: "load", timeout: DELAI_MS });
    const pdf = await page.pdf({
      format: "A4",
      printBackground: true,
      preferCSSPageSize: true,
      timeout: DELAI_MS,
    });
    return Buffer.from(pdf);
  } finally {
    await navigateur.close().catch(() => undefined);
  }
}
