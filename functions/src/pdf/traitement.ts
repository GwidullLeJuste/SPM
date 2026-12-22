/**
 * Fait le PDF officiel d'un document (orchestration, testée avec de faux services).
 * Ordre : réservation (marqueur + compteur du jour, en transaction), rendu, fichier
 * Storage, pdfPath (seulement s'il change), puis marqueur : un nouvel essai après une
 * panne refait le PDF, jamais une boucle (pdfPath ne change pas l'empreinte).
 */
import type { Report } from "../partage/models";
import { cheminPdf, empreintePdf, estFinal, PDF_PAR_COMPTE, PDF_PAR_JOUR, reserver, type DocPdf, type Marqueur, type Reservation } from "./decision";

export type DepsPdf = {
  jour: string;
  lireDoc(id: string): Promise<DocPdf | null>;
  /**
   * Transaction : lit pdfServeur/{id} et pdfCompteurs/{jour} (total et part de `compte`),
   * note l'essai sur le marqueur si `decider` dit de faire, +1 aux deux compteurs s'il dit de compter
   */
  transaction(
    id: string,
    jour: string,
    compte: string,
    decider: (m: Marqueur, faits: number | undefined, faitsDuCompte: number | undefined) => Reservation,
  ): Promise<Reservation>;
  html(id: string, doc: Report): Promise<string>;
  rendre(html: string): Promise<Buffer>;
  ecrirePdf(chemin: string, pdf: Buffer): Promise<void>;
  poserChemin(id: string, chemin: string): Promise<void>;
  poserMarqueur(id: string, m: { empreinte: string; chemin: string; le: number; debut: number }): Promise<void>;
  log: { info(m: string, d?: object): void; warn(m: string, d?: object): void };
};

export type Resultat = "rien" | "plein" | "nom-refuse" | "fait";

/** `compte` : uid du compte de l'appli qui a écrit, « serveur » sinon (connecteur, fonctions) */
export async function traiterDocument(
  deps: DepsPdf,
  id: string,
  avant: DocPdf | null,
  apres: DocPdf | null,
  compte = "serveur",
): Promise<Resultat> {
  // Document pas validé (le plus souvent) : rien à lire
  if (!estFinal(apres)) return "rien";
  // Écriture du serveur (pdfPath, champs Drive…) sans effet sur le PDF : rien. Sinon elle rendrait
  // une modification plus récente d'une personne aux frais du serveur (limite par personne contournée)
  // (updatedAt pareil : une modification faite par le connecteur, elle, le change, même pour un prix seul)
  if (compte === "serveur" && estFinal(avant) && avant.updatedAt === apres.updatedAt && empreintePdf(avant) === empreintePdf(apres)) return "rien";
  // Relit le document : c'est toujours la dernière version qui est rendue
  const doc = await deps.lireDoc(id);
  if (!estFinal(doc)) return "rien";
  const chemin = cheminPdf(id, doc);
  if (!chemin) {
    deps.log.warn("genererPdfDocument : nom de fichier refusé", { id });
    return "nom-refuse";
  }
  const debut = Date.now();
  const r = await deps.transaction(id, deps.jour, compte, (m, faits, fc) => reserver(avant, doc, m, deps.jour, faits, fc));
  if (!r.faire) {
    if (r.plein) {
      deps.log.warn(`genererPdfDocument : limite du jour atteinte (${PDF_PAR_JOUR} en tout, ${PDF_PAR_COMPTE} par personne)`, { id, jour: deps.jour, compte });
      return "plein";
    }
    return "rien";
  }
  const pdf = await deps.rendre(await deps.html(id, { ...(doc as unknown as Report), id }));
  await deps.ecrirePdf(chemin, pdf);
  // Même nom : le fichier remplacé suffit à la copie Drive (onReportFileFinalized)
  if (doc.pdfPath !== chemin) await deps.poserChemin(id, chemin);
  await deps.poserMarqueur(id, { empreinte: r.empreinte, chemin, le: Date.now(), debut });
  deps.log.info("PDF officiel fait", { id, chemin, octets: pdf.length });
  return "fait";
}
