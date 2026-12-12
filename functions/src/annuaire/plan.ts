/**
 * Logique pure des triggers : à partir d'un bon de travaux ou d'un devis,
 * calcule les fiches à créer / compléter et le document à ranger.
 */
import type { Adresse, ContactDoc, LieuType, Locataire, Report, WorkOrder } from '../shared/models';
import {
  type ContactPatch,
  formatAdresse,
  formatBatEtageLogt,
  formatPhone,
  parseBatEtageLogt,
  streetOnly,
} from './helpers';

/** Champs communs à un bon et à un devis, utiles à l'annuaire. */
export interface AnnuaireSource {
  bailleur?: string;
  residence?: string;
  adresse?: Partial<Adresse>;
  lieuType?: LieuType;
  locataire?: Locataire | null;
}

export interface AnnuairePlan {
  residence: ContactPatch;
  /** null = pas de locataire (logement vide / parties communes) */
  locataire: ContactPatch | null;
  /** Document à ranger : sur le locataire s'il existe, sinon sur la résidence */
  doc: ContactDoc | null;
}

const clean = (s: string | undefined | null) => (s ?? '').trim();

/** Locataire exploitable (nom non vide, pas en parties communes). */
export function effectiveLocataire(src: AnnuaireSource): Locataire | null {
  if (src.lieuType === 'parties_communes') return null;
  const loc = src.locataire;
  if (!loc || !clean(loc.nom)) return null;
  return loc;
}

/** Fiches à mettre à jour pour une source (bon ou devis). */
export function planContacts(src: AnnuaireSource, doc: ContactDoc | null): AnnuairePlan {
  const rue = clean(src.adresse?.rue);
  const cp = clean(src.adresse?.codePostal);
  const ville = clean(src.adresse?.ville);
  const bailleur = clean(src.bailleur) || undefined;
  const street = streetOnly(rue);
  // Sans nom de résidence, la fiche résidence porte l'adresse (rue) comme nom.
  const residenceNom = clean(src.residence) || street || rue;

  const residence: ContactPatch = {
    cat: 'Résidences',
    nom: residenceNom,
    adresse: formatAdresse(street, cp, ville),
    ville,
    bailleur,
  };

  const loc = effectiveLocataire(src);
  let locataire: ContactPatch | null = null;
  if (loc) {
    const bel = formatBatEtageLogt(parseBatEtageLogt(rue));
    const sub = [bel, clean(src.residence)].filter(Boolean).join(' · ');
    locataire = {
      cat: 'Locataires',
      nom: clean(loc.nom),
      sub,
      adresse: formatAdresse(rue, cp, ville),
      ville,
      bailleur,
      residence: clean(src.residence) || undefined,
      tels: clean(loc.telephone) ? [{ label: 'Appeler', numero: formatPhone(clean(loc.telephone)) }] : [],
    };
  }

  if (doc) {
    if (locataire) locataire.docs = [doc];
    else residence.docs = [doc];
  }
  return { residence, locataire, doc };
}

/** Document BT d'un bon (null si le fichier source n'est pas encore là). */
export function workOrderDoc(wo: Partial<WorkOrder> & { id: string }): ContactDoc | null {
  const path = clean(wo.sourceFilePath);
  const numero = clean(wo.numeroBon);
  if (!path || !numero) return null;
  const doc: ContactDoc = {
    type: 'BT',
    numero: `BT ${numero}`,
    storagePath: path,
    workOrderId: wo.id,
  };
  if (clean(wo.dateEmission)) doc.date = clean(wo.dateEmission);
  if (clean(wo.objet)) doc.objet = clean(wo.objet);
  return doc;
}

export function planForWorkOrder(wo: Partial<WorkOrder> & { id: string }): AnnuairePlan | null {
  if (!clean(wo.residence) && !clean(wo.adresse?.rue) && !clean(wo.locataire?.nom)) return null;
  return planContacts(wo, workOrderDoc(wo));
}

/** Un devis entre dans l'annuaire seulement s'il est finalisé/envoyé avec son PDF. Jamais d'attestation. */
export function isReportEligible(r: Partial<Report> | undefined | null): r is Partial<Report> & { pdfPath: string } {
  if (!r) return false;
  if (r.type !== 'devis') return false;
  if (r.status !== 'finalise' && r.status !== 'envoye') return false;
  return !!clean(r.pdfPath);
}

/** Document Devis d'un rapport éligible. */
export function reportDoc(r: Partial<Report> & { id: string; pdfPath: string }): ContactDoc {
  const numeroBon = clean(r.numeroBon);
  const date = clean(r.dateIntervention) || undefined;
  const numero = numeroBon
    ? `Devis ${numeroBon}`
    : `Devis ${[clean(r.residence) || clean(r.adresse?.rue), date].filter(Boolean).join(' ')}`.trim();
  const doc: ContactDoc = { type: 'Devis', numero, storagePath: clean(r.pdfPath), reportId: r.id };
  if (date) doc.date = date;
  if (clean(r.objet)) doc.objet = clean(r.objet);
  if (r.workOrderId) doc.workOrderId = r.workOrderId;
  return doc;
}

export function planForReport(r: (Partial<Report> & { id: string }) | null | undefined): AnnuairePlan | null {
  if (!r || !isReportEligible(r)) return null;
  if (!clean(r.residence) && !clean(r.adresse?.rue) && !clean(r.locataire?.nom)) return null;
  return planContacts(r, reportDoc(r as Partial<Report> & { id: string; pdfPath: string }));
}
