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

export const CACHET_PATH = "parametres/cachet.jpg";

export type LecteurFichiers = {
  /** Fichier Storage → data URI, ou null (absent, trop gros, pas une image) */
  image(path: string): Promise<string | null>;
  entreprise(): Promise<Partial<Entreprise> | null>;
  nomUtilisateur(uid: string): Promise<string | null>;
};

export function versDataUri(contentType: string | undefined, taille: number, octets: Buffer): string | null {
  const type = (contentType ?? "").split(";")[0].trim().toLowerCase();
  if (!TYPES_IMAGE.has(type) || taille > IMAGE_MAX || octets.length > IMAGE_MAX) return null;
  return `data:${type};base64,${octets.toString("base64")}`;
}

export async function htmlDuDocument(id: string, r: Report, lire: LecteurFichiers): Promise<string> {
  const photos = (
    await Promise.all(
      (Array.isArray(r.photos) ? r.photos : []).slice(0, PHOTOS_MAX).map(async (p) => {
        // Seulement les photos rangées sous le document lui-même
        if (!p || !cheminDuDocument(p.path, id)) return null;
        const src = await lire.image(p.path).catch(() => null);
        if (!src) return null;
        return { kind: p.kind, src, ...(p.legende ? { legende: p.legende } : {}) } as PdfPhoto;
      }),
    )
  ).filter((p): p is PdfPhoto => !!p);
  const entreprise: Entreprise = {
    ...ENTREPRISE_DEFAUT,
    ...((await lire.entreprise().catch(() => null)) ?? {}),
  };
  if (r.type === "devis") {
    const etabliPar = r.authorId ? await lire.nomUtilisateur(r.authorId).catch(() => null) : null;
    // PDF officiel = version avec les prix (sansPrix n'est jamais rangé)
    return devisHtml(r, { photos, entreprise, ...(etabliPar ? { etabliPar } : {}) });
  }
  const cachet = await lire.image(CACHET_PATH).catch(() => null);
  return attestationHtml(r, { photos, cachet, entreprise });
}
