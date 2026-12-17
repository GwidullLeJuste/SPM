/**
 * Rendu réel avec Chromium : seulement si un Chrome / Chromium est installé ici
 * (SPM_CHROMIUM, google-chrome ou chromium), sinon le test est sauté.
 * Vérifie aussi qu'aucune requête réseau ne part (serveur local qui compte les appels).
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";

import { htmlDuDocument } from "./contenu";
import { optionsChromium, requeteAutorisee } from "./rendu";
import type { Report } from "../partage/models";

describe("garde-fous du rendu", () => {
  it("seuls data: et about:blank passent", () => {
    expect(requeteAutorisee("data:image/png;base64,AA")).toBe(true);
    expect(requeteAutorisee("about:blank")).toBe(true);
    for (const u of ["http://169.254.169.254/", "https://x.fr", "file:///etc/passwd", "about:srcdoc", "blob:x", "ws://x"])
      expect(requeteAutorisee(u)).toBe(false);
  });
  it("options sûres", () => {
    const o = optionsChromium(["--no-sandbox", "--disable-web-security", "--allow-running-insecure-content"]);
    expect(o).not.toContain("--disable-web-security");
    expect(o).not.toContain("--allow-running-insecure-content");
    expect(o).toContain("--disable-javascript");
  });
});

const chrome =
  process.env.SPM_CHROMIUM ||
  ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find((p) => existsSync(p));
const siChrome = chrome ? it : it.skip;

describe("rendu réel", () => {
  siChrome(
    "attestation → PDF, sans aucune requête réseau ni JavaScript",
    async () => {
      let appels = 0;
      const serveur = createServer((_q, r) => {
        appels++;
        r.end("x");
      });
      await new Promise<void>((ok) => serveur.listen(0, "127.0.0.1", ok));
      const url = `http://127.0.0.1:${(serveur.address() as AddressInfo).port}`;
      const dossier = mkdtempSync(join(__dirname, "../../node_modules/.cache-essai-pdf-"));
      try {
        const r = {
          type: "attestation",
          status: "finalise",
          numeroBon: "1",
          bailleur: "B",
          residence: "R",
          adresse: {},
          lignes: [],
          constat: "Constat éàç",
          travauxRealises: "",
          objet: "",
          dateIntervention: "2026-12-17",
          signature: { signataire: "locataire", nom: "X", image: `${url}/sig.png` },
          intervenant: { nom: "Y", image: `${url}/inter.png` },
        } as unknown as Report;
        const html =
          (await htmlDuDocument("a1", r, {
            image: async () => null,
            entreprise: async () => null,
            nomUtilisateur: async () => null,
          })) +
          `<link rel="stylesheet" href="${url}/css"><iframe src="${url}/f"></iframe><script>document.title="JS"</script>`;
        // puppeteer-core est un module ESM : rendu dans un processus node à part (code compilé)
        execFileSync(
          "npx",
          ["tsc", join(__dirname, "rendu.ts"), "--outDir", dossier, "--module", "commonjs", "--target", "es2022", "--esModuleInterop", "--skipLibCheck", "--types", "node"],
          { cwd: join(__dirname, "../.."), stdio: "pipe" },
        );
        writeFileSync(join(dossier, "page.html"), html);
        const script = `require(${JSON.stringify(join(dossier, "rendu.js"))}).htmlVersPdf(require("fs").readFileSync(${JSON.stringify(join(dossier, "page.html"))},"utf8")).then(b=>require("fs").writeFileSync(${JSON.stringify(join(dossier, "sortie.pdf"))},b))`;
        await new Promise<void>((ok, ko) => {
          const { execFile } = require("node:child_process") as typeof import("node:child_process");
          execFile("node", ["-e", script], { env: { ...process.env, SPM_CHROMIUM: chrome }, timeout: 90_000 }, (e) => (e ? ko(e) : ok()));
        });
        const pdf = readFileSync(join(dossier, "sortie.pdf"));
        expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
        expect(appels).toBe(0);
      } finally {
        serveur.closeAllConnections();
        await new Promise((ok) => serveur.close(ok));
        rmSync(dossier, { recursive: true, force: true });
      }
    },
    120_000,
  );
});
