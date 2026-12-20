#!/usr/bin/env node
/**
 * Déchiffre une copie locale dans un dossier lisible (en cas de panne ou de fichier abîmé).
 *
 * Usage :
 *   node restaurer.mjs <dossier-de-la-copie> <dossier-de-sortie> [--date AAAA-MM-JJ] [--verifier]
 *   - fichiers : la dernière version de chaque fichier copiée avant la date (par défaut : la plus récente) ;
 *   - base : l'export de la base le plus proche avant la date, à réimporter avec gcloud (README.md).
 *   --verifier : relit tout sans rien écrire et liste les fichiers abîmés.
 * Le mot de passe est demandé (ou lu dans SPM_SAUVEGARDE_MOT_DE_PASSE).
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

/** Nom d'un fichier de base lu dans l'index : seulement un nom opaque (jamais « ../… »). */
const cheminCopieNom = (nom) => {
  if (!/^[0-9a-f]{64}$/.test(String(nom))) throw new Error(`Nom refusé : ${nom}`);
  return nom;
};
import { createInterface } from "node:readline/promises";

import { dechiffrer } from "./src/chiffrement.mjs";
import { cheminCopie, cheminRestaure, dossierBase, ouvrirDestination, verifierDestination } from "./src/copie.mjs";

const args = process.argv.slice(2);
const [source, sortie] = args.filter((a, i) => !a.startsWith("--") && args[i - 1] !== "--date");
const iDate = args.indexOf("--date");
const limite = iDate >= 0 ? `${args[iDate + 1]}T23:59:59.999Z` : "9999";
const verifier = args.includes("--verifier");
if (!source || (!sortie && !verifier)) {
  console.error("Usage : node restaurer.mjs <dossier-de-la-copie> <dossier-de-sortie> [--date AAAA-MM-JJ] [--verifier]");
  process.exit(2);
}

let motDePasse = process.env.SPM_SAUVEGARDE_MOT_DE_PASSE;
if (!motDePasse) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  motDePasse = await rl.question("Mot de passe de la sauvegarde : ");
  rl.close();
}
const dest = await ouvrirDestination(source, motDePasse.trim());

if (verifier) {
  const abimes = await verifierDestination(dest);
  console.log(abimes.length === 0 ? "Copie intacte." : `${abimes.length} fichier(s) abîmé(s) :\n${abimes.join("\n")}`);
  process.exit(abimes.length === 0 ? 0 : 1);
}

let nbFichiers = 0;
let nbAbimes = 0;
for (const [chemin, versions] of Object.entries(dest.index.fichiers)) {
  const version = versions.filter((v) => v.copie <= limite).at(-1);
  if (!version) continue;
  try {
    const donnees = dechiffrer(dest.cle, await readFile(cheminCopie(dest, version.f)), version.f);
    const fichier = cheminRestaure(sortie, "fichiers", chemin);
    await mkdir(dirname(fichier), { recursive: true });
    await writeFile(fichier, donnees);
    nbFichiers += 1;
  } catch {
    nbAbimes += 1;
    console.error(`Abîmé : ${chemin} (prendre la même copie sur l'autre disque)`);
  }
}

const base = dest.index.bases.filter((b) => b.id <= limite).at(-1) ?? null;
if (base) {
  for (const [relatif, nom] of Object.entries(base.fichiers)) {
    const donnees = dechiffrer(dest.cle, await readFile(join(dossierBase(dest, base.dossier), `${cheminCopieNom(nom)}.spm`)), nom);
    const fichier = cheminRestaure(sortie, "base", String(base.id), relatif);
    await mkdir(dirname(fichier), { recursive: true });
    await writeFile(fichier, donnees);
  }
}
console.log(`${nbFichiers} fichier(s) restauré(s), ${nbAbimes} abîmé(s). Base : ${base?.id ?? "aucune"}.`);
process.exitCode = nbAbimes === 0 ? 0 : 1;
