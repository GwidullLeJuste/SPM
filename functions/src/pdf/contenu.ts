/**
 * HTML du PDF officiel, construit par le serveur avec les mêmes fonctions que l'appli
 * (partage/attestation-pdf.ts, partage/devis-pdf.ts) et les mêmes images que le
 * téléphone (export-attestation-assets.ts) : photos du document, cachet pour les
 * attestations, coordonnées de l'entreprise (RIB compris pour le devis, version avec prix).
 * Jamais de HTML venu d'un client.
 */
import { attestationHtml, type PdfPhoto } from "../partage/attestation-pdf";
import { devisHtml } from "../partage/devis-pdf";
import { ENTREPRISE_DEFAUT, type Entreprise } from "../partage/entreprise";
import type { Report } from "../partage/models";
import { cheminDuDocument } from "../shared/chemins";

/** Image acceptée dans le PDF */
const TYPES_IMAGE = new Set(["image/jpeg", "image/png", "image/webp", "image/heic", "image/gif"]);
/** Taille max d'une image lue (octets) */
export const IMAGE_MAX = 12 * 1024 * 1024;
/** Photos lues au plus */
const PHOTOS_MAX = 100;

/** Volume des photos d'un document au plus (N5) : Chromium refuse une page de plus de 100 Mo environ, base64 compris */
export const PHOTOS_OCTETS_MAX = 60 * 1024 * 1024;

export const CACHET_PATH = "parametres/cachet.jpg";

export type LecteurFichiers = {
  /** Fichier Storage → data URI, ou null (absent, trop gros, pas une image) */
  image(path: string): Promise<string | null>;
  entreprise(): Promise<Partial<Entreprise> | null>;
  nomUtilisateur(uid: string): Promise<string | null>;
  avertir?(message: string): void;
};

export function versDataUri(contentType: string | undefined, taille: number, octets: Buffer): string | null {
  const type = (contentType ?? "").split(";")[0].trim().toLowerCase();
  if (!TYPES_IMAGE.has(type) || taille > IMAGE_MAX || octets.length > IMAGE_MAX) return null;
  return `data:${type};base64,${octets.toString("base64")}`;
}

export async function htmlDuDocument(id: string, r: Report, lire: LecteurFichiers): Promise<string> {
  const photos: PdfPhoto[] = [];
  // Seulement les photos rangées sous le document lui-même, chacune une fois
  const aLire = [
    ...new Map(
      (Array.isArray(r.photos) ? r.photos : [])
        .filter((p) => p && cheminDuDocument(p.path, id))
        .map((p) => [p.path, p]),
    ).values(),
  ];
  let octets = 0;
  // Une à la fois : jamais cent photos en mémoire avant de savoir leur poids
  for (const p of aLire.slice(0, PHOTOS_MAX)) {
    const src = await lire.image(p.path).catch(() => null);
    if (!src) continue;
    octets += (src.length * 3) / 4;
    if (octets > PHOTOS_OCTETS_MAX) {
      lire.avertir?.("photos trop lourdes : les dernières ne sont pas dans le PDF");
      break;
    }
    photos.push({ kind: p.kind, src, ...(p.legende ? { legende: p.legende } : {}) } as PdfPhoto);
  }
  // Trop lourdes, trop nombreuses ou pas encore arrivées : dit sur le document
  const photosManquantes = aLire.length - photos.length;
  const entreprise: Entreprise = {
    ...ENTREPRISE_DEFAUT,
    ...((await lire.entreprise().catch(() => null)) ?? {}),
  };
  if (r.type === "devis") {
    const etabliPar = r.authorId ? await lire.nomUtilisateur(r.authorId).catch(() => null) : null;
    // PDF officiel = version avec les prix (sansPrix n'est jamais rangé)
    return devisHtml(r, { photos, photosManquantes, entreprise, ...(etabliPar ? { etabliPar } : {}) });
  }
  const cachet = await lire.image(CACHET_PATH).catch(() => null);
  return attestationHtml(r, { photos, photosManquantes, cachet, entreprise });
}
