/**
 * Copie de nuit : télécharge les nouveautés (fichiers + dernier export de la base) une seule
 * fois, puis les écrit chiffrées dans chaque destination (disque de l'ordinateur, disque externe).
 *
 * Rien n'est jamais effacé côté fichiers : un fichier supprimé ou remplacé en ligne reste dans
 * la copie locale (ses versions, au plus MAX_VERSIONS). Pour la base, on garde les N derniers exports.
 * Jamais recopiés : envois temporaires (uploads/, effacés en ligne après 7 jours) et comptes rendus.
 * Volume d'une nuit plafonné et place libre vérifiée : un compte ne peut pas remplir les disques.
 *
 * Les sources sont injectées (voir gcs.mjs) : { lister(): [{nom, md5, taille, maj}], telecharger(nom) }.
 */
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, rename, rm, statfs, writeFile } from "node:fs/promises";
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
/** Jamais recopiés : comptes rendus, et envois temporaires que tout compte peut écrire. */
export const PREFIXES_EXCLUS = [PREFIXE_INTERNE, "uploads/"];
export const MAX_VERSIONS = 20;
/** Volume téléchargé par nuit au plus ; la suite est copiée les nuits suivantes. */
export const MAX_OCTETS_NUIT = 20 * 1024 ** 3;
/** Place à laisser libre sur chaque disque. */
export const MARGE_OCTETS = 5 * 1024 ** 3;
/** Nombre de fichiers copiés par nuit au plus (des milliers de petits fichiers ne bloquent pas la nuit). */
export const MAX_COPIES_NUIT = 20000;
/** Index réenregistré au plus toutes les 2 minutes pendant la copie. */
const SAUVER_INDEX_MS = 2 * 60 * 1000;
/** Nom de dossier ou de fichier produit par nomOpaque : rien d'autre n'est accepté depuis l'index. */
const OPAQUE = /^[0-9a-f]{64}$/;

/** Erreur de ce programme : message sans nom de fichier, montrable tel quel. */
class ErreurCopie extends Error {
  sansNom = true;
}

/**
 * Raison d'un échec, montrable en clair : le compte rendu est lisible sur le disque externe, et le
 * message d'une erreur (Google, disque) peut citer un nom de fichier, donc un locataire (F32).
 */
export function raison(err) {
  if (err?.sansNom === true) return err.message;
  const code = err?.code;
  if (code === 404) return "introuvable";
  if (code === 401 || code === 403) return "accès refusé";
  if (typeof code === "number" || /^[A-Z][A-Z0-9_]{1,39}$/.test(String(code ?? ""))) return String(code);
  return /^[A-Za-z]{1,40}$/.test(String(err?.name ?? "")) ? `erreur ${err.name}` : "erreur inconnue";
}

async function ecrireAtomique(chemin, donnees) {
  await mkdir(dirname(chemin), { recursive: true });
  const temp = `${chemin}.tmp-${process.pid}`;
  await rm(temp, { force: true });
  // « wx » : ne suit jamais un lien posé à l'avance sous ce nom
  await writeFile(temp, donnees, { flag: "wx" });
  await rename(temp, chemin);
}

/**
 * Ouvre (ou crée) la copie chiffrée dans une destination. Vérifie le mot de passe avec le
 * fichier témoin avant toute écriture : un mauvais mot de passe ne mélange jamais deux clés.
 */
export { ecrireAtomique };

export async function ouvrirDestination(racine, motDePasse) {
  const dossier = join(racine, DOSSIER);
  const cheminSel = join(dossier, "sel.bin");
  const cheminTemoin = join(dossier, "temoin.spm");
  let sel;
  let cle;
  if (existsSync(cheminSel)) {
    sel = await readFile(cheminSel);
    cle = cleDepuisMotDePasse(motDePasse, sel);
    const temoin = dechiffrer(cle, await readFile(cheminTemoin), "temoin").toString("utf8");
    if (temoin !== TEXTE_TEMOIN) throw new ErreurCopie("Fichier témoin inattendu");
  } else {
    sel = nouveauSel();
    cle = cleDepuisMotDePasse(motDePasse, sel);
    await ecrireAtomique(cheminSel, sel);
    await ecrireAtomique(cheminTemoin, chiffrer(cle, Buffer.from(TEXTE_TEMOIN), "temoin"));
  }
  const cheminIndex = join(dossier, "index.spm");
  const index = existsSync(cheminIndex)
    ? JSON.parse(dechiffrer(cle, await readFile(cheminIndex), "index").toString("utf8"))
    : { version: 1, fichiers: {}, bases: [] };
  return { racine, dossier, cle, index, cheminIndex };
}

/** Index de chaque disque ; un disque en panne est signalé sans arrêter l'autre. */
async function sauverIndexes(destinations, bilan) {
  for (const d of destinations) {
    try {
      await sauverIndex(d);
    } catch (err) {
      bilan.erreurs.push(`index non enregistré (${d.racine}) : ${raison(err)}`);
    }
  }
}

export async function sauverIndex(dest) {
  await ecrireAtomique(dest.cheminIndex, chiffrer(dest.cle, Buffer.from(JSON.stringify(dest.index)), "index"));
}

function md5Base64(donnees) {
  return createHash("md5").update(donnees).digest("base64");
}

function cheminCopie(dest, nom) {
  if (!OPAQUE.test(String(nom))) throw new ErreurCopie("Nom de copie refusé");
  return join(dest.dossier, "fichiers", nom.slice(0, 2), `${nom}.spm`);
}

/** Dossier d'un export de la base, toujours sous base/ de la copie. */
export function dossierBase(dest, nom) {
  if (!OPAQUE.test(String(nom))) throw new ErreurCopie("Dossier de base refusé");
  return join(dest.dossier, "base", nom);
}

async function placeLibre(dossier) {
  const s = await statfs(dossier);
  return s.bavail * s.bsize;
}

function aJour(dest, obj) {
  const v = dest.index.fichiers[obj.nom]?.at(-1);
  if (!v) return false;
  // Sans md5 (objet composé…) : la date de modification dit si l'objet a changé
  return obj.md5 ? v.md5 === obj.md5 : v.md5 === null && v.maj === (obj.maj ?? null);
}

/**
 * Copie les fichiers nouveaux ou modifiés. Retourne { total, copies, erreurs: [message] }.
 * options : maxVersions, maxOctets (volume de la nuit), margeOctets, espaceLibre(dossier) → octets.
 */
export async function copierFichiers(source, destinations, maintenant = new Date(), options = {}) {
  const maxVersions = options.maxVersions ?? MAX_VERSIONS;
  const maxOctets = options.maxOctets ?? MAX_OCTETS_NUIT;
  const marge = options.margeOctets ?? MARGE_OCTETS;
  const espaceLibre = options.espaceLibre ?? placeLibre;
  const maxCopies = options.maxCopies ?? MAX_COPIES_NUIT;
  const objets = (await source.lister()).filter((o) => !PREFIXES_EXCLUS.some((p) => o.nom.startsWith(p)));
  const bilan = { total: objets.length, copies: 0, erreurs: [] };
  let derniereSauvegarde = Date.now();
  let volume = 0;
  let tropDeVersions = 0;
  for (const obj of objets) {
    const manquantes = destinations.filter(
      (d) => !aJour(d, obj) && (d.index.fichiers[obj.nom]?.length ?? 0) < maxVersions,
    );
    if (manquantes.length < destinations.filter((d) => !aJour(d, obj)).length) tropDeVersions += 1;
    if (manquantes.length === 0) continue;
    const taille = Number(obj.taille) || 0;
    if (bilan.copies >= maxCopies) {
      bilan.erreurs.push("nombre de fichiers de la nuit atteint : la suite sera copiée la nuit prochaine");
      break;
    }
    if (volume + taille > maxOctets) {
      bilan.erreurs.push("volume de la nuit atteint : la suite sera copiée la nuit prochaine");
      break;
    }
    let place = Infinity;
    let erreurPlace = "";
    for (const d of manquantes)
      place = Math.min(place, await espaceLibre(d.dossier).catch((e) => ((erreurPlace = raison(e)), 0)));
    if (place < taille + marge) {
      bilan.erreurs.push(
        erreurPlace ? `place libre illisible (${erreurPlace}) : copie arrêtée` : "plus assez de place sur un disque : copie arrêtée",
      );
      break;
    }
    let donnees;
    try {
      donnees = await source.telecharger(obj.nom);
      if (obj.md5 && md5Base64(donnees) !== obj.md5) {
        throw new ErreurCopie("contenu reçu différent de l'original (md5)");
      }
    } catch (err) {
      bilan.erreurs.push(`fichier non copié : ${raison(err)}`);
      continue;
    }
    volume += donnees.length;
    let copie = false;
    for (const dest of manquantes) {
      const nom = nomOpaque(dest.cle, "fichier", obj.nom, obj.md5 ?? "");
      try {
        // Contexte = nom de la copie : deux copies échangées sur le disque ne se déchiffrent plus
        await ecrireAtomique(cheminCopie(dest, nom), chiffrer(dest.cle, donnees, nom));
      } catch (err) {
        bilan.erreurs.push(`écriture impossible : ${raison(err)}`);
        continue;
      }
      (dest.index.fichiers[obj.nom] ??= []).push({
        f: nom,
        md5: obj.md5 ?? null,
        taille: donnees.length,
        maj: obj.maj ?? null,
        copie: maintenant.toISOString(),
      });
      copie = true;
    }
    if (copie) bilan.copies += 1;
    if (Date.now() - derniereSauvegarde >= SAUVER_INDEX_MS) {
      await sauverIndexes(destinations, bilan);
      derniereSauvegarde = Date.now();
    }
  }
  if (tropDeVersions)
    bilan.erreurs.push(`${tropDeVersions} fichier(s) changé(s) plus de ${maxVersions} fois : nouvelles versions plus copiées (à vérifier)`);
  await sauverIndexes(destinations, bilan);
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
        if (obj.md5 && md5Base64(donnees) !== obj.md5) throw new ErreurCopie("export reçu abîmé (md5)");
        const relatif = obj.nom.slice(id.length + 1);
        for (const dest of manquantes) {
          const entree = entrees.get(dest);
          const nom = nomOpaque(dest.cle, "base", id, relatif);
          await ecrireAtomique(join(dossierBase(dest, entree.dossier), `${nom}.spm`), chiffrer(dest.cle, donnees, nom));
          entree.fichiers[relatif] = nom;
        }
      }
    } catch (err) {
      bilan.erreurs.push(`base non copiée : ${raison(err)}`);
      return bilan;
    }
    for (const dest of manquantes) dest.index.bases.push(entrees.get(dest));
    bilan.copie = true;
  }
  for (const dest of destinations) {
    dest.index.bases.sort((a, b) => a.id.localeCompare(b.id));
    while (dest.index.bases.length > garder) {
      const ancienne = dest.index.bases.shift();
      try {
        await rm(dossierBase(dest, ancienne.dossier), { recursive: true, force: true });
      } catch (err) {
        bilan.erreurs.push(`ancienne base non effacée : ${raison(err)}`);
      }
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
        dechiffrer(dest.cle, await readFile(cheminCopie(dest, v.f)), v.f);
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
