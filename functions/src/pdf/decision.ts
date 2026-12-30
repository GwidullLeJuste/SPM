/**
 * PDF officiel d'une attestation ou d'un devis, fait par le serveur : quand le faire.
 * Fonctions pures (testées) ; le déclencheur est dans index.ts.
 *
 *  - Seulement un document validé (« finalise » ou « envoye »).
 *  - Empreinte = hachage des seuls champs qui changent le PDF : un changement de statut,
 *    les champs Drive ou l'écriture de pdfPath par le serveur ne refont jamais le PDF.
 *  - L'empreinte du dernier PDF fait est gardée par le serveur dans pdfServeur/{id}
 *    (collection fermée) : un nouvel essai du même événement ne refait rien.
 */
import { createHash } from "node:crypto";

import { attestationFileName } from "../partage/attestation-pdf";
import { devisFileName } from "../partage/devis-pdf";
import type { Report } from "../partage/models";
import { cheminDuDocument } from "../shared/chemins";

/** PDF faits par jour au plus (garde-fou de coût) */
export const PDF_PAR_JOUR = 200;
/** Et par personne : un seul compte ne prive pas les autres de leurs PDF */
export const PDF_PAR_COMPTE = 40;
/** Nouveaux essais d'un même PDF raté qui ne reprennent pas de place dans la journée */
export const ESSAIS_GRATUITS = 3;

/**
 * Champs lus par attestationHtml / devisHtml / noms de fichier (partage/attestation-pdf.ts,
 * partage/devis-pdf.ts). Le test vérifie que la liste couvre tout ce que ces fichiers lisent.
 */
export const CHAMPS_PDF = [
  "type",
  "adresse",
  "avisLocataire",
  "bailleur",
  "batiment",
  "constat",
  "dateIntervention",
  "defautsConstates",
  "etatIntervention",
  "gestionnaire",
  "intervenant",
  "lignes",
  "locataire",
  "logement",
  "lieux",
  "mesures",
  "numeroBon",
  "numeroDevis",
  "objet",
  "photos",
  "postes",
  "residence",
  "resteAFaire",
  "signature",
  "tauxTVA",
  "travauxRealises",
  "typesElement",
] as const;

export type DocPdf = Omit<Partial<Report>, "status" | "type"> & { status?: string; type?: string; pdfPath?: string; photosArriveesLe?: number };

/** JSON aux clés triées (même empreinte quel que soit l'ordre des champs) */
function stable(v: unknown): string {
  if (v === undefined) return "null";
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o)
    .filter((k) => o[k] !== undefined)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${stable(o[k])}`)
    .join(",")}}`;
}

export function empreintePdf(d: DocPdf): string {
  const champs: Record<string, unknown> = {};
  for (const k of CHAMPS_PDF) champs[k] = (d as Record<string, unknown>)[k] ?? null;
  // Photo arrivée après le PDF (posé par le serveur) : à refaire
  if (d.photosArriveesLe) champs.photosArriveesLe = d.photosArriveesLe;
  return createHash("sha256").update(stable(champs)).digest("hex");
}

export const estFinal = (d: DocPdf | null | undefined): d is DocPdf =>
  !!d &&
  (d.type === "attestation" || d.type === "devis") &&
  (d.status === "finalise" || d.status === "envoye");

/** Chemin du PDF officiel : même nom que celui que faisait le téléphone */
export function cheminPdf(id: string, d: DocPdf): string | null {
  const r = d as unknown as Report;
  const nom = d.type === "devis" ? devisFileName(r) : attestationFileName(r);
  const chemin = `reports/${id}/${nom || "Document"}.pdf`;
  return cheminDuDocument(chemin, id) ? chemin : null;
}

/** Dernière place prise pour un document : quel contenu, quel jour, combien de nouveaux essais */
export type Essai = { empreinte: string; jour: string; nombre: number };

export type Marqueur = { empreinte?: string; chemin?: string; essai?: Essai; debut?: number } | null;

/**
 * Photo du document arrivée au serveur après le début du dernier rendu (réseau lent, sous-sol) : elle
 * manque dans le PDF. 5 s de marge entre les horloges : au pire un PDF refait pour rien.
 */
export function photoTardive(d: DocPdf | null, marqueur: Marqueur, chemin: string, arriveeLe: number): boolean {
  return (
    estFinal(d) &&
    typeof marqueur?.debut === "number" &&
    arriveeLe > marqueur.debut - 5000 &&
    Array.isArray(d.photos) &&
    d.photos.some((p) => p?.path === chemin)
  );
}

/**
 * Faut-il faire le PDF ?
 *  - non si le document n'est pas validé, ou si le dernier PDF du serveur a la même empreinte ;
 *  - document validé avant cette fonction (PDF du téléphone, pas de marqueur) : refait
 *    seulement si son contenu change ou s'il n'a pas de PDF.
 */
export function faireLePdf(
  avant: DocPdf | null,
  apres: DocPdf | null,
  marqueur: Marqueur,
): { faire: false } | { faire: true; empreinte: string } {
  if (!estFinal(apres)) return { faire: false };
  const empreinte = empreintePdf(apres);
  if (marqueur?.empreinte === empreinte) return { faire: false };
  if (
    !marqueur?.empreinte &&
    apres.pdfPath &&
    estFinal(avant) &&
    empreintePdf(avant) === empreinte
  )
    return { faire: false };
  return { faire: true, empreinte };
}

/** Compteur du jour : place libre ? */
export function placeDuJour(faits: number | undefined): boolean {
  return (faits ?? 0) < PDF_PAR_JOUR;
}

export type Reservation =
  | { faire: false; plein?: true }
  /** `compter` : prend une place du jour ; faux pour un nouvel essai du même PDF raté */
  | { faire: true; empreinte: string; compter: boolean; essai: Essai };

/** Décision prise dans la transaction : PDF à faire (et compté) si place dans la journée */
export function reserver(
  avant: DocPdf | null,
  doc: DocPdf | null,
  marqueur: Marqueur,
  jour: string,
  faitsDuJour: number | undefined,
  faitsDuCompte?: number,
): Reservation {
  const d = faireLePdf(avant, doc, marqueur);
  if (!d.faire) return d;
  const e = marqueur?.essai;
  if (e?.empreinte === d.empreinte && e.jour === jour && e.nombre < ESSAIS_GRATUITS)
    return { ...d, compter: false, essai: { ...e, nombre: e.nombre + 1 } };
  return placeDuJour(faitsDuJour) && (faitsDuCompte ?? 0) < PDF_PAR_COMPTE
    ? { ...d, compter: true, essai: { empreinte: d.empreinte, jour, nombre: 0 } }
    : { faire: false, plein: true };
}
