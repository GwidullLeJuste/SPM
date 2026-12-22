/**
 * Envoi de fichiers locaux (file://, content://) vers Firebase Storage.
 */
import { getBlob, getDownloadURL, ref, uploadBytes } from "firebase/storage";

import { envoyerFichierPlusTard, fichierEnAttente } from "./file-envoi";
import { auth, storage } from "./firebase";

/** Nom de fichier sûr pour un chemin Storage (sans / ni caractères spéciaux). */
export function safeFileName(name: string): string {
  const cleaned = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\w.-]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^[_.]+/, "");
  return cleaned || "fichier";
}

/** Lit un fichier local en Blob (fetch fonctionne avec les URI locales en React Native). */
async function readLocalFile(localUri: string): Promise<Blob> {
  const res = await fetch(localUri);
  if (!res.ok && res.status !== 0)
    throw new Error("Impossible de lire le fichier sur le téléphone.");
  return res.blob();
}

/** Envoie un fichier local à `storagePath`. Retourne le chemin Storage. */
export async function uploadLocalFile(
  localUri: string,
  storagePath: string,
  contentType: string,
): Promise<string> {
  let blob: Blob;
  try {
    blob = await readLocalFile(localUri);
  } catch {
    throw new Error("Impossible de lire le fichier sur le téléphone.");
  }
  return uploadBlob(blob, storagePath, contentType);
}

/** Envoie un Blob à `storagePath`. Retourne le chemin Storage. */
async function uploadBlob(
  blob: Blob,
  storagePath: string,
  contentType: string,
): Promise<string> {
  try {
    // L'auteur de l'envoi est noté sur le fichier : les règles ne laissent que lui
    // (ou le patron / une secrétaire) le remplacer.
    const uid = auth.currentUser?.uid ?? "";
    await uploadBytes(ref(storage, storagePath), blob, {
      contentType,
      customMetadata: { uploadedBy: uid },
    });
  } catch (e) {
    const code = (e as { code?: string })?.code ?? "";
    if (code === "storage/unauthorized") {
      throw new Error(
        "Envoi refusé : fichier trop volumineux (25 Mo max), format non accepté ou droits insuffisants.",
        { cause: e },
      );
    }
    if (
      code === "storage/retry-limit-exceeded" ||
      code === "storage/canceled"
    ) {
      throw new Error(
        "L'envoi du fichier a échoué : vérifiez la connexion internet.",
        { cause: e },
      );
    }
    throw new Error("L'envoi du fichier a échoué.", { cause: e });
  } finally {
    // Libère la mémoire native du Blob (React Native)
    (blob as Blob & { close?: () => void }).close?.();
  }
  return storagePath;
}

/** URL de téléchargement (https) d'un fichier Storage. */
export function getDownloadUrl(path: string): Promise<string> {
  // photo prise sans réseau, pas encore envoyée : copie gardée sur le téléphone
  const local = fichierEnAttente(path);
  if (local) return Promise.resolve(local);
  // Chemin du stockage de l'appli seulement : une adresse complète ouvrirait le fichier d'un autre (F35)
  if (path.includes("://"))
    return Promise.reject(new Error("Fichier introuvable."));
  return getDownloadURL(ref(storage, path));
}

/**
 * « Déplace » un fichier envoyé pour extraction vers sources/{workOrderId}/{fileName}.
 * Le client ne pouvant pas déplacer un fichier Storage, le contenu est renvoyé :
 * depuis `localUri` si fourni (évite un téléchargement), sinon téléchargé depuis `uploadPath`.
 * Le fichier temporaire uploads/... n'est pas supprimé. Retourne le nouveau chemin.
 */
export async function moveUploadToSource(
  uploadPath: string,
  workOrderId: string,
  fileName: string,
  localUri?: string,
): Promise<string> {
  // Nom avec le compte qui envoie : personne ne prend la place du fichier d'un collègue (F36)
  const dest = `sources/${workOrderId}/${auth.currentUser?.uid ?? ""}-${safeFileName(fileName)}`;
  if (localUri) {
    try {
      // Sans réseau (sous-sol) : gardé sur le téléphone, envoyé au retour du réseau
      return await envoyerFichierPlusTard(
        localUri,
        dest,
        guessContentType(fileName),
      );
    } catch {
      // fichier du téléphone illisible : la copie déjà envoyée est reprise
    }
  }
  let blob: Blob;
  try {
    blob = await getBlob(ref(storage, uploadPath));
  } catch (e) {
    throw new Error("Impossible de récupérer le fichier envoyé.", {
      cause: e,
    });
  }
  return uploadBlob(blob, dest, blob.type || guessContentType(fileName));
}

/** Type MIME déduit de l'extension. */
export function guessContentType(fileName: string): string {
  const ext = fileName.split(".").pop()?.toLowerCase();
  switch (ext) {
    case "pdf":
      return "application/pdf";
    case "png":
      return "image/png";
    case "heic":
      return "image/heic";
    case "webp":
      return "image/webp";
    default:
      return "image/jpeg";
  }
}

/** Photo, ticket ou PDF : envoyé tout de suite si possible, sinon dès le retour du réseau. */
export { envoyerFichierPlusTard };
