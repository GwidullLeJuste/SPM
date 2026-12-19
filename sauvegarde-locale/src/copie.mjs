/**
 * Copie de nuit : télécharge les nouveautés (fichiers + dernier export de la base) une seule
 * fois, puis les écrit chiffrées dans chaque destination (disque de l'ordinateur, disque externe).
 *
 * Rien n'est jamais effacé côté fichiers : un fichier supprimé ou remplacé en ligne reste dans
 * la copie locale (toutes ses versions). Pour la base, on garde les N derniers exports.
 *
 * Les sources sont injectées (voir gcs.mjs) : { lister(): [{nom, md5, taille, maj}], telecharger(nom) }.
 */
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";

import {
  TEXTE_TEMOIN,
  chiffrer,
  cleDepuisMotDePasse,
  dechiffrer,
  nomOpaque,
  nouveauSel,
} from "./chiffrement.mjs";

export const DOSSIER = "SPM-sauvegarde";
/** Dossier des comptes rendus et essais dans le bucket : jamais recopié. */
export const PREFIXE_INTERNE = "sauvegardes/";
const SAUVER_INDEX_TOUS_LES = 50;

async function ecrireAtomique(chemin, donnees) {
  await mkdir(dirname(chemin), { recursive: true });
  const temp = `${chemin}.tmp-${process.pid}`;
  await writeFile(temp, donnees);
  await rename(temp, chemin);
}

/**
 * Ouvre (ou crée) la copie chiffrée dans une destination. Vérifie le mot de passe avec le
 * fichier témoin avant toute écriture : un mauvais mot de passe ne mélange jamais deux clés.
 */
export async function ouvrirDestination(racine, motDePasse) {
  const dossier = join(racine, DOSSIER);
  const cheminSel = join(dossier, "sel.bin");
  const cheminTemoin = join(dossier, "temoin.spm");
  let sel;
  let cle;
  if (existsSync(cheminSel)) {
    sel = await readFile(cheminSel);
    cle = cleDepuisMotDePasse(motDePasse, sel);
    const temoin = dechiffrer(cle, await readFile(cheminTemoin)).toString("utf8");
    if (temoin !== TEXTE_TEMOIN) throw new Error("Fichier témoin inattendu");
  } else {
    sel = nouveauSel();
    cle = cleDepuisMotDePasse(motDePasse, sel);
    await ecrireAtomique(cheminSel, sel);
    await ecrireAtomique(cheminTemoin, chiffrer(cle, Buffer.from(TEXTE_TEMOIN)));
  }
  const cheminIndex = join(dossier, "index.spm");
  const index = existsSync(cheminIndex)
    ? JSON.parse(dechiffrer(cle, await readFile(cheminIndex)).toString("utf8"))
    : { version: 1, fichiers: {}, bases: [] };
  return { racine, dossier, cle, index, cheminIndex };
}

export async function sauverIndex(dest) {
  await ecrireAtomique(dest.cheminIndex, chiffrer(dest.cle, Buffer.from(JSON.stringify(dest.index))));
}

function md5Base64(donnees) {
  return createHash("md5").update(donnees).digest("base64");
}

function cheminCopie(dest, nom) {
  return join(dest.dossier, "fichiers", nom.slice(0, 2), `${nom}.spm`);
}

function aJour(dest, obj) {
  const versions = dest.index.fichiers[obj.nom];
  return Boolean(versions?.length && versions[versions.length - 1].md5 === obj.md5);
}

/** Copie les fichiers nouveaux ou modifiés. Retourne { total, copies, erreurs: [message] }. */
export async function copierFichiers(source, destinations, maintenant = new Date()) {
  const objets = (await source.lister()).filter((o) => !o.nom.startsWith(PREFIXE_INTERNE));
  const bilan = { total: objets.length, copies: 0, erreurs: [] };
  let depuisSauvegarde = 0;
  for (const obj of objets) {
    const manquantes = destinations.filter((d) => !aJour(d, obj));
    if (manquantes.length === 0) continue;
    let donnees;
    try {
      donnees = await source.telecharger(obj.nom);
      if (obj.md5 && md5Base64(donnees) !== obj.md5) {
        throw new Error("contenu reçu différent de l'original (md5)");
      }
    } catch (err) {
      bilan.erreurs.push(`fichier non copié : ${err.message}`);
      continue;
    }
    for (const dest of manquantes) {
      const nom = nomOpaque(dest.cle, "fichier", obj.nom, obj.md5 ?? "");
      await ecrireAtomique(cheminCopie(dest, nom), chiffrer(dest.cle, donnees));
      (dest.index.fichiers[obj.nom] ??= []).push({
        f: nom,
        md5: obj.md5 ?? null,
        taille: donnees.length,
        maj: obj.maj ?? null,
        copie: maintenant.toISOString(),
      });
    }
    bilan.copies += 1;
    depuisSauvegarde += 1;
    if (depuisSauvegarde >= SAUVER_INDEX_TOUS_LES) {
      await Promise.all(destinations.map(sauverIndex));
      depuisSauvegarde = 0;
    }
  }
  await Promise.all(destinations.map(sauverIndex));
  return bilan;
}

/**
 * Source limitée à un dossier : copies des comptes de connexion (comptes/…, déposées chaque
 * nuit par la fonction exportComptes dans le bucket de la base), recopiées comme des fichiers.
 */
export function sourceDossier(source, prefixe) {
  return {
    async lister() {
      return (await source.lister()).filter((o) => o.nom.startsWith(prefixe));
    },
    telecharger: (nom) => source.telecharger(nom),
  };
}

/** Dernier export complet de la base (dossier qui contient son fichier « overall_export_metadata »). */
export function dernierExportComplet(objets) {
  const complets = objets
    .filter((o) => o.nom.endsWith(".overall_export_metadata"))
    .map((o) => o.nom.split("/")[0])
    .sort();
  return complets.at(-1) ?? null;
}

/**
 * Copie le dernier export de la base s'il n'est pas déjà là, puis ne garde que les `garder`
 * plus récents. Retourne { export, copie: bool, erreurs }.
 */
export async function copierBase(source, destinations, garder = 30) {
  const objets = await source.lister();
  const id = dernierExportComplet(objets);
  const bilan = { export: id, copie: false, erreurs: [] };
  if (!id) {
    bilan.erreurs.push("aucun export complet de la base trouvé");
    return bilan;
  }
  const manquantes = destinations.filter((d) => !d.index.bases.some((b) => b.id === id));
  if (manquantes.length > 0) {
    const fichiers = objets.filter((o) => o.nom.startsWith(`${id}/`));
    const entrees = new Map(manquantes.map((d) => [d, { id, dossier: nomOpaque(d.cle, "base", id), fichiers: {} }]));
    try {
      for (const obj of fichiers) {
        const donnees = await source.telecharger(obj.nom);
        if (obj.md5 && md5Base64(donnees) !== obj.md5) throw new Error("export reçu abîmé (md5)");
        const relatif = obj.nom.slice(id.length + 1);
        for (const dest of manquantes) {
          const entree = entrees.get(dest);
          const nom = nomOpaque(dest.cle, "base", id, relatif);
          await ecrireAtomique(join(dest.dossier, "base", entree.dossier, `${nom}.spm`), chiffrer(dest.cle, donnees));
          entree.fichiers[relatif] = nom;
        }
      }
    } catch (err) {
      bilan.erreurs.push(`base non copiée : ${err.message}`);
      return bilan;
    }
    for (const dest of manquantes) dest.index.bases.push(entrees.get(dest));
    bilan.copie = true;
  }
  for (const dest of destinations) {
    dest.index.bases.sort((a, b) => a.id.localeCompare(b.id));
    while (dest.index.bases.length > garder) {
      const ancienne = dest.index.bases.shift();
      await rm(join(dest.dossier, "base", ancienne.dossier), { recursive: true, force: true });
    }
    await sauverIndex(dest);
  }
  return bilan;
}

/** Relit une copie : retourne la liste des fichiers abîmés (contrôle de l'étiquette GCM). */
export async function verifierDestination(dest) {
  const abimes = [];
  for (const [chemin, versions] of Object.entries(dest.index.fichiers)) {
    for (const v of versions) {
      try {
        dechiffrer(dest.cle, await readFile(cheminCopie(dest, v.f)));
      } catch {
        abimes.push(chemin);
      }
    }
  }
  return abimes;
}

export { cheminCopie };

/**
 * Chemin d'un fichier restauré, toujours sous `sortie/dossier` : un nom d'objet piégé
 * (« x/../../comptes/a.json », chemin absolu) est refusé au lieu d'écrire ailleurs.
 */
export function cheminRestaure(sortie, dossier, ...relatif) {
  // Aucun segment vide, « . » ou « .. », ni « \\ » (séparateur sous Windows) : le fichier garde
  // exactement le nom de l'objet, il ne remonte jamais vers comptes/ ou le fichier d'un autre
  if (relatif.some((r) => String(r).split("/").some((x) => x === "" || x === "." || x === ".." || x.includes("\\"))))
    throw new Error(`Chemin refusé : ${relatif.join("/")}`);
  const racine = resolve(sortie, dossier);
  const chemin = resolve(racine, ...relatif);
  if (!chemin.startsWith(racine + sep)) throw new Error(`Chemin refusé : ${relatif.join("/")}`);
  return chemin;
}
