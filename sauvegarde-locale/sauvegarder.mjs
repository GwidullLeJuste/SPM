#!/usr/bin/env node
/**
 * Copie de nuit chiffrée des données SPM sur l'ordinateur du bureau (et le disque externe).
 * Usage : node sauvegarder.mjs [chemin/config.json]   (voir README.md)
 */
import { existsSync, readFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { copierBase, copierFichiers, ouvrirDestination, sourceDossier } from "./src/copie.mjs";
import { etatGlobal, texteCompteRendu } from "./src/compte-rendu.mjs";
import { deposerCompteRendu, sourceBucket, stockage } from "./src/gcs.mjs";

const cheminConfig = process.argv[2] ?? fileURLToPath(new URL("./config.json", import.meta.url));
const config = JSON.parse(readFileSync(cheminConfig, "utf8"));
const motDePasse = (
  process.env.SPM_SAUVEGARDE_MOT_DE_PASSE ?? readFileSync(config.fichierMotDePasse, "utf8")
).trim();

const debut = new Date();
const storage = stockage(config.cleCompteService);
const etats = [];
const ouvertes = [];
for (const racine of config.destinations) {
  if (!existsSync(racine)) {
    etats.push({ etat: "absente", message: "disque non branché ?" });
    continue;
  }
  try {
    ouvertes.push(await ouvrirDestination(racine, motDePasse));
    etats.push({ etat: "ok" });
  } catch (err) {
    etats.push({ etat: "erreur", message: err.message });
  }
}

let fichiers = { total: 0, copies: 0, erreurs: [] };
let base = { export: null, copie: false, erreurs: [] };
if (ouvertes.length > 0) {
  try {
    fichiers = await copierFichiers(sourceBucket(storage, config.bucketFichiers), ouvertes, debut);
  } catch (err) {
    fichiers.erreurs.push(`liste des fichiers impossible : ${err.message}`);
  }
  try {
    base = await copierBase(sourceBucket(storage, config.bucketBase), ouvertes, config.garderBases ?? 30);
  } catch (err) {
    base.erreurs.push(`base impossible : ${err.message}`);
  }
  // Comptes de connexion (Firebase Auth), déposés chaque nuit par la fonction exportComptes
  try {
    const comptes = await copierFichiers(
      sourceDossier(sourceBucket(storage, config.bucketBase), "comptes/"),
      ouvertes,
      debut,
    );
    if (comptes.total === 0) base.erreurs.push("aucune copie des comptes de connexion trouvée");
    base.erreurs.push(...comptes.erreurs.map((e) => `comptes : ${e}`));
  } catch (err) {
    base.erreurs.push(`comptes impossibles : ${err.message}`);
  }
}

const compteRendu = {
  debut: debut.toISOString(),
  fin: new Date().toISOString(),
  etat: etatGlobal(etats, fichiers, base),
  fichiers,
  base,
  destinations: etats,
};
const texte = texteCompteRendu(compteRendu);
process.stdout.write(texte);
for (const dest of ouvertes) {
  await writeFile(join(dest.dossier, "dernier-compte-rendu.txt"), texte);
}
try {
  await deposerCompteRendu(storage, config.bucketFichiers, compteRendu);
} catch (err) {
  process.stderr.write(`Compte rendu non envoyé à l'appli : ${err.message}\n`);
}
process.exitCode = compteRendu.etat === "ok" ? 0 : 1;
