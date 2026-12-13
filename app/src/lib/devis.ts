/** Devis fait depuis une fiche de l'annuaire (résidence ou locataire). */
import { DEFAULT_TAUX_TVA } from "@/services/reports";
import type {
  Contact,
  ContactSurPlace,
  Report,
  ReportType,
} from "@/types/models";

import { todayIso } from "./dates";

/** « 12 av X, 06400 Cannes » → rue / code postal / ville. */
export function splitAdresse(
  adresse: string,
  ville: string,
): Report["adresse"] {
  const m = adresse.match(/^(.*?),?\s*(\d{5})\s+(.+)$/);
  if (m)
    return { rue: m[1].trim(), codePostal: m[2], ville: m[3].trim() || ville };
  return { rue: adresse.trim(), ville };
}

export function reportFromContact(
  c: Contact,
  contacts: Contact[],
  type: ReportType,
  authorId: string,
): Omit<Report, "id"> {
  const now = Date.now();
  const locataire = c.cat === "Locataires";
  const residence = locataire
    ? contacts.find((x) => x.id === c.residenceContactId)
    : c;
  const gestId = residence?.gestionnaireContactId ?? c.gestionnaireContactId;
  const g = gestId ? contacts.find((x) => x.id === gestId) : undefined;
  const gestionnaire: ContactSurPlace | null = g
    ? {
        nom: g.nom,
        role: "Gestionnaire",
        telephone: g.tels[0]?.numero ?? "",
        ...(g.mail ? { mail: g.mail } : {}),
      }
    : null;
  return {
    type,
    workOrderId: null,
    contactId: c.id,
    numeroBon: "",
    bailleur: c.bailleur ?? residence?.bailleur ?? "",
    residence: locataire ? (c.residence ?? residence?.nom ?? "") : c.nom,
    adresse: splitAdresse(
      c.adresse || residence?.adresse || "",
      c.ville || residence?.ville || "",
    ),
    lieuType: locataire ? "logement_occupe" : "parties_communes",
    locataire: locataire
      ? {
          nom: c.nom,
          ...(c.tels[0]?.numero ? { telephone: c.tels[0].numero } : {}),
        }
      : null,
    gestionnaire,
    objet: "",
    dateIntervention: todayIso(),
    constat: "",
    travauxRealises: "",
    lignes: [],
    tauxTVA: DEFAULT_TAUX_TVA,
    totalHT: 0,
    totalTTC: 0,
    photoPaths: [],
    status: "brouillon",
    authorId,
    createdAt: now,
    updatedAt: now,
  };
}
