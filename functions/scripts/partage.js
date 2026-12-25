/**
 * Copie dans functions/src/partage/ le code pur de l'appli dont le serveur a besoin
 * (données de l'Apple Watch : rendez-vous, matériel, codes d'accès ; décompte Excel des heures ;
 * libellés des bons pour les notifications ; mises en page des PDF d'attestation et de devis,
 * refaites par le serveur, functions/src/pdf).
 * Une seule source : app/src. Le test partage.test.ts échoue si la copie est périmée.
 *
 *   node scripts/partage.js      (depuis functions/)
 */
const fs = require("node:fs");
const path = require("node:path");

const APP = path.resolve(__dirname, "../../app/src");
const DEST = path.resolve(__dirname, "../src/partage");
const POINT_DE_DEPART = [
  "lib/montre.ts",
  "lib/montre-recherche.ts",
  "lib/heures-excel.ts",
  "lib/bonLabels.ts",
  "lib/attestation-pdf.ts",
  "lib/devis-pdf.ts",
  "lib/numero-devis.ts",
  "lib/prix.ts",
  "lib/attestation-prefill.ts",
  "lib/compte-rendu-auto.ts",
  "lib/batiment-logement.ts",
  "lib/bpu.ts",
  "lib/historique-attestation.ts",
  "lib/version-technicien.ts",
  "lib/urgence-annuaire.ts",
  "lib/documents-envoi.ts",
];
const ENTETE =
  "// Copie générée depuis app/src par functions/scripts/partage.js : ne pas modifier ici.\n";

/** Fichier de l'appli -> nom dans partage/ */
const nomCopie = (rel) => path.basename(rel);

function resoudre(depuis, spec) {
  let p;
  if (spec.startsWith("@/")) p = spec.slice(2);
  else if (spec.startsWith(".")) p = path.normalize(path.join(path.dirname(depuis), spec));
  else return null; // paquet npm
  for (const ext of [".ts", "/index.ts"]) {
    if (fs.existsSync(path.join(APP, p + ext))) return p + ext;
  }
  throw new Error(`Import introuvable : ${spec} dans ${depuis}`);
}

/** { "montre.ts": "contenu", ... } */
function genererPartage() {
  const vus = new Map();
  const aFaire = [...POINT_DE_DEPART];
  while (aFaire.length) {
    const rel = aFaire.pop();
    if (vus.has(rel)) continue;
    let src = fs.readFileSync(path.join(APP, rel), "utf8");
    src = src.replace(/(from\s+")([^"]+)(")/g, (tout, a, spec, b) => {
      const cible = resoudre(rel, spec);
      if (!cible) return tout;
      aFaire.push(cible);
      return `${a}./${nomCopie(cible).replace(/\.ts$/, "")}${b}`;
    });
    vus.set(rel, ENTETE + src);
  }
  const sortie = {};
  for (const [rel, contenu] of vus) {
    const nom = nomCopie(rel);
    if (sortie[nom]) throw new Error(`Deux fichiers ${nom}`);
    sortie[nom] = contenu;
  }
  return sortie;
}

function ecrire() {
  fs.rmSync(DEST, { recursive: true, force: true });
  fs.mkdirSync(DEST, { recursive: true });
  for (const [nom, contenu] of Object.entries(genererPartage())) {
    fs.writeFileSync(path.join(DEST, nom), contenu);
  }
}

module.exports = { genererPartage, DEST };
if (require.main === module) ecrire();
