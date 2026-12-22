/**
 * Données gardées sur le téléphone pour travailler sans réseau (iPhone, Android) :
 * fichiers JSON dans le dossier privé de l'application (chiffré par le téléphone,
 * inaccessible aux autres applis), effacés à la déconnexion.
 */
import { Directory, File, Paths } from "expo-file-system";

import { showToast } from "@/lib/toast";

import {
  cleAutreCompte,
  cleDuCompte,
  fichierAEffacer,
  prefixeFichiersCompte,
} from "./compte";
import { ecrireSur, lireSur, type FsSimple } from "./fichier-sur";
import { candidatsFichier, cheminRelatif } from "./logique";

const nomFichier = (cle: string) =>
  `${cle.replace(/[^\w.-]+/g, "_").slice(0, 150)}.json`;

/** Compte du dernier `effacerAutresComptes` (une seule fois par compte et par lancement) */
let rangePour: string | null = null;

/**
 * Compte `uid` connecté : efface les données gardées des autres comptes et celles d'avant
 * le rangement par compte (rechargées au retour du réseau). La file d'envoi, la session et
 * les photos en attente restent.
 */
export function effacerAutresComptes(uid: string): void {
  if (rangePour === uid) return;
  rangePour = uid;
  try {
    const d = new Directory(Paths.document, "hors-ligne");
    if (!d.exists) return;
    const prefixe = prefixeFichiersCompte(uid, nomFichier);
    for (const x of d.list())
      if (x instanceof File && fichierAEffacer(x.name, prefixe)) {
        try {
          x.delete();
        } catch (e) {
          console.warn(`[hors-ligne] ${x.name} : effacement impossible`, e);
        }
      }
  } catch (e) {
    console.warn("[hors-ligne] rangement des données par compte", e);
  }
}

function dossier(): Directory {
  const d = new Directory(Paths.document, "hors-ligne");
  if (!d.exists) d.create({ intermediates: true, idempotent: true });
  return d;
}

/** Dossier des photos et fichiers en attente d'envoi */
function dossierFichiers(): Directory {
  const d = new Directory(Paths.document, "hors-ligne", "fichiers");
  if (!d.exists) d.create({ intermediates: true, idempotent: true });
  return d;
}

export const stockageDisponible = true;

/** Fichiers du dossier « hors-ligne » (écriture sûre : voir fichier-sur). */
const fsHorsLigne: FsSimple = {
  existe: (nom) => new File(dossier(), nom).exists,
  lireTexte: (nom) => new File(dossier(), nom).text(),
  ecrireTexte: async (nom, texte) => {
    const f = new File(dossier(), nom);
    if (!f.exists) f.create({ intermediates: true, overwrite: true });
    await f.write(texte);
  },
  deplacer: (de, vers) =>
    new File(dossier(), de).moveSync(new File(dossier(), vers), {
      overwrite: true,
    }),
};

let dernierAvis = 0;
/** Prévient la personne (au plus une fois par minute) et garde une trace. */
function avertir(message: string, e?: unknown) {
  console.warn(`[hors-ligne] ${message}`, e ?? "");
  if (Date.now() - dernierAvis < 60_000) return;
  dernierAvis = Date.now();
  showToast(message);
}

export async function lire<T>(cle: string): Promise<T | undefined> {
  try {
    const { valeur, etat } = await lireSur<T>(fsHorsLigne, nomFichier(cle));
    if (etat === "illisible")
      avertir(
        "Des données gardées sur ce téléphone n'ont pas pu être relues. Elles sont mises de côté (rien n'est effacé).",
      );
    else if (etat === "secours")
      console.warn(`[hors-ligne] ${cle} : relu dans la copie de secours`);
    return valeur;
  } catch (e) {
    avertir("Les données gardées sur ce téléphone n'ont pas pu être relues.", e);
    return undefined;
  }
}

const enCours = new Map<string, Promise<void>>();

/** Écrit la valeur (les écritures d'une même clé passent l'une après l'autre). */
export function ecrire(cle: string, valeur: unknown): Promise<void> {
  // réponse tardive d'un compte déconnecté : rien n'est gardé
  if (cleAutreCompte(cle)) return Promise.resolve();
  const avant = enCours.get(cle) ?? Promise.resolve();
  const p = avant.then(async () => {
    // compte déconnecté pendant l'attente : rien n'est gardé
    if (cleAutreCompte(cle)) return;
    try {
      await ecrireSur(fsHorsLigne, nomFichier(cle), JSON.stringify(valeur));
    } catch (e) {
      // stockage plein ou indisponible : l'application continue en ligne, mais on le dit
      avertir(
        "Le téléphone n'a pas pu enregistrer les modifications en attente (stockage plein ?). Gardez le réseau jusqu'à l'envoi.",
        e,
      );
    }
  });
  enCours.set(cle, p);
  return p;
}

/**
 * Efface tout (déconnexion), sauf les fichiers en attente listés dans `garder` (envois
 * pas encore faits d'un autre compte : ils ne sont pas à effacer sans lui).
 */
export function effacerTout(garder: readonly string[] = []): void {
  supprimerFonds();
  try {
    const d = new Directory(Paths.document, "hors-ligne");
    if (!d.exists) return;
    if (!garder.length) {
      d.delete();
      return;
    }
    const aGarder = new Set(garder.map(fichierLocal).filter(Boolean));
    for (const x of d.list()) {
      if (x instanceof Directory && x.name === "fichiers") {
        for (const f of x.list()) if (!aGarder.has(f.uri)) f.delete();
      } else x.delete();
    }
  } catch {
    // rien à effacer
  }
}

/**
 * Copie un fichier local (photo) dans le dossier privé ; renvoie son chemin relatif au
 * dossier Documents (sur iPhone, l'adresse complète change après une mise à jour de l'appli).
 */
export async function garderFichier(uri: string, nom: string): Promise<string> {
  const dest = new File(dossierFichiers(), nom);
  if (dest.exists) dest.delete();
  await new File(uri).copy(dest);
  return cheminRelatif(dest.uri, Paths.document.uri);
}

/** Adresse actuelle d'un fichier en attente (chemin gardé), ou null s'il n'est plus là. */
export function fichierLocal(local: string): string | null {
  for (const uri of candidatsFichier(local, Paths.document.uri)) {
    try {
      if (new File(uri).exists) return uri;
    } catch {
      // adresse invalide : suivante
    }
  }
  return null;
}

export function supprimerFichier(local: string): void {
  try {
    const uri = fichierLocal(local);
    if (uri) new File(uri).delete();
  } catch {
    // déjà supprimé
  }
}

// Photo de fond d'écran : dans le cache, que ni iCloud ni Google ne sauvegardent (elle ne
// quitte jamais l'appareil). shortcut: le système peut vider le cache, la rechoisir alors.
const dossierFond = () => new Directory(Paths.cache, "fond-ecran");

/** Efface toutes les photos de fond (déconnexion, même imposée) */
export function supprimerFonds(): void {
  try {
    const d = dossierFond();
    if (d.exists) d.delete();
  } catch (e) {
    console.warn("[fond] effacement impossible", e);
  }
}

/** Photo du compte connecté ; celles d'un autre compte sont effacées au passage. */
export function lireFondPhoto(): string | null {
  const cle = cleDuCompte("fond-");
  const d = dossierFond();
  if (!cle || !d.exists) return null;
  const debut = nomFichier(cle).replace(/\.json$/, "");
  let uri: string | null = null;
  for (const x of d.list()) {
    if (x.name.startsWith(debut)) uri = x.uri;
    else x.delete();
  }
  return uri;
}

/** Garde la photo sur l'appareil seulement (jamais envoyée) et renvoie son adresse. */
export async function garderFondPhoto(source: string): Promise<string | null> {
  const cle = cleDuCompte("fond-");
  if (!cle) return null;
  const d = dossierFond();
  if (!d.exists) d.create({ intermediates: true, idempotent: true });
  const anciennes = d.list();
  // Nom daté : l'image affichée n'est pas reprise du cache de l'ancienne
  const dest = new File(
    d,
    `${nomFichier(cle).replace(/\.json$/, "")}${Date.now()}.jpg`,
  );
  await new File(source).copy(dest);
  // l'ancienne n'est effacée qu'une fois la nouvelle en place
  for (const x of anciennes) x.delete();
  return dest.uri;
}
