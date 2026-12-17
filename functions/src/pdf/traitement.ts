/**
 * Fait le PDF officiel d'un document (orchestration, testée avec de faux services).
 * Ordre : réservation (marqueur + compteur du jour, en transaction), rendu, fichier
 * Storage, pdfPath (seulement s'il change), puis marqueur : un nouvel essai après une
 * panne refait le PDF, jamais une boucle (pdfPath ne change pas l'empreinte).
 */
import type { Report } from "../partage/models";
import { cheminPdf, estFinal, PDF_PAR_JOUR, reserver, type DocPdf, type Marqueur, type Reservation } from "./decision";

export type DepsPdf = {
  jour: string;
  lireDoc(id: string): Promise<DocPdf | null>;
  /** Transaction : lit pdfServeur/{id} et pdfCompteurs/{jour}, compte +1 si `decider` dit de faire */
  transaction(id: string, jour: string, decider: (m: Marqueur, faits: number | undefined) => Reservation): Promise<Reservation>;
  html(id: string, doc: Report): Promise<string>;
  rendre(html: string): Promise<Buffer>;
  ecrirePdf(chemin: string, pdf: Buffer): Promise<void>;
  poserChemin(id: string, chemin: string): Promise<void>;
  poserMarqueur(id: string, m: { empreinte: string; chemin: string; le: number }): Promise<void>;
  log: { info(m: string, d?: object): void; warn(m: string, d?: object): void };
};

export type Resultat = "rien" | "plein" | "nom-refuse" | "fait";

export async function traiterDocument(deps: DepsPdf, id: string, avant: DocPdf | null, apres: DocPdf | null): Promise<Resultat> {
  // Document pas validé (le plus souvent) : rien à lire
  if (!estFinal(apres)) return "rien";
  // Relit le document : c'est toujours la dernière version qui est rendue
  const doc = await deps.lireDoc(id);
  if (!estFinal(doc)) return "rien";
  const chemin = cheminPdf(id, doc);
  if (!chemin) {
    deps.log.warn("genererPdfDocument : nom de fichier refusé", { id });
    return "nom-refuse";
  }
  const r = await deps.transaction(id, deps.jour, (m, faits) => reserver(avant, doc, m, faits));
  if (!r.faire) {
    if (r.plein) {
      deps.log.warn(`genererPdfDocument : ${PDF_PAR_JOUR} PDF faits aujourd'hui, limite atteinte`, { id, jour: deps.jour });
      return "plein";
    }
    return "rien";
  }
  const pdf = await deps.rendre(await deps.html(id, { ...(doc as unknown as Report), id }));
  await deps.ecrirePdf(chemin, pdf);
  // Même nom : le fichier remplacé suffit à la copie Drive (onReportFileFinalized)
  if (doc.pdfPath !== chemin) await deps.poserChemin(id, chemin);
  await deps.poserMarqueur(id, { empreinte: r.empreinte, chemin, le: Date.now() });
  deps.log.info("PDF officiel fait", { id, chemin, octets: pdf.length });
  return "fait";
}
