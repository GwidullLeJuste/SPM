/**
 * Données gardées sur le téléphone pour travailler sans réseau (iPhone, Android) :
 * fichiers JSON dans le dossier privé de l'application (chiffré par le téléphone,
 * inaccessible aux autres applis), effacés à la déconnexion.
 */
import { Directory, File, Paths } from "expo-file-system";

const nomFichier = (cle: string) =>
  `${cle.replace(/[^\w.-]+/g, "_").slice(0, 150)}.json`;

function dossier(): Directory {
  const d = new Directory(Paths.document, "hors-ligne");
  if (!d.exists) d.create({ intermediates: true, idempotent: true });
  return d;
}

/** Dossier des photos et fichiers en attente d'envoi */
export function dossierFichiers(): Directory {
  const d = new Directory(Paths.document, "hors-ligne", "fichiers");
  if (!d.exists) d.create({ intermediates: true, idempotent: true });
  return d;
}

export const stockageDisponible = true;

export async function lire<T>(cle: string): Promise<T | undefined> {
  try {
    const f = new File(dossier(), nomFichier(cle));
    if (!f.exists) return undefined;
    return JSON.parse(await f.text()) as T;
  } catch {
    return undefined;
  }
}

const enCours = new Map<string, Promise<void>>();

/** Écrit la valeur (les écritures d'une même clé passent l'une après l'autre). */
export function ecrire(cle: string, valeur: unknown): Promise<void> {
  const avant = enCours.get(cle) ?? Promise.resolve();
  const p = avant.then(async () => {
    try {
      const f = new File(dossier(), nomFichier(cle));
      if (!f.exists) f.create({ intermediates: true, overwrite: true });
      await f.write(JSON.stringify(valeur));
    } catch {
      // stockage plein ou indisponible : l'application continue en ligne
    }
  });
  enCours.set(cle, p);
  return p;
}

/** Efface tout (déconnexion). */
export function effacerTout(): void {
  try {
    const d = new Directory(Paths.document, "hors-ligne");
    if (d.exists) d.delete();
  } catch {
    // rien à effacer
  }
}

/** Copie un fichier local (photo) dans le dossier privé ; renvoie sa nouvelle adresse. */
export async function garderFichier(uri: string, nom: string): Promise<string> {
  const dest = new File(dossierFichiers(), nom);
  if (dest.exists) dest.delete();
  await new File(uri).copy(dest);
  return dest.uri;
}

export function supprimerFichier(uri: string): void {
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // déjà supprimé
  }
}
