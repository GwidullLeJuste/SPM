// Copie générée depuis app/src par functions/scripts/partage.js : ne pas modifier ici.
/**
 * Bâtiment et logement d'un devis, pré-remplis : fiche du locataire dans l'annuaire,
 * sinon dernier document du même locataire, sinon lus dans l'adresse ou la fiche (« Bât B, Apt 34 »).
 */
import { normalizeSearch } from "./annuaire";
import { findLocataire } from "./annuaire-auto";
import type { Contact, Report } from "./models";

type BatLogt = { batiment: string; logement: string };

type Source = Pick<Report, "locataire" | "residence" | "adresse"> & {
  contactId?: string | null;
};

/** « Bât B », « Bâtiment C2 », « Escalier 3 », « 2e étage » ; « Apt 34 », « Logt 12 », « Porte 5 ». */
export function lireBatLogt(texte: string | undefined | null): BatLogt {
  const t = texte ?? "";
  const bat = t.match(/\bb[âa]t(?:iment)?\.?\s*([A-Z0-9]{1,4})\b/i);
  const esc = t.match(/\besc(?:alier)?\.?\s*([A-Z0-9]{1,4})\b/i);
  const etg = t.match(
    /\b(\d{1,2})\s*(?:e|er|ème|eme)\s*[ée]tage\b|\brdc\b|\brez[- ]de[- ]chauss[ée]e\b/i,
  );
  const logt = t.match(
    /\b(?:apt|appt|app|appartement|logt|logement|porte)\b\.?\s*(?:n\s*°|no\.?|n°)?\s*([A-Z0-9-]{1,6})\b/i,
  );
  const batiment = [
    bat ? `Bâtiment ${bat[1].toUpperCase()}` : "",
    esc ? `Escalier ${esc[1].toUpperCase()}` : "",
    etg
      ? etg[1]
        ? `${etg[1]}${etg[1] === "1" ? "er" : "e"} étage`
        : "Rez-de-chaussée"
      : "",
  ]
    .filter(Boolean)
    .join(" / ");
  return { batiment, logement: logt ? `Appartement n° ${logt[1]}` : "" };
}

const cle = (s?: string | null) => normalizeSearch(s ?? "").trim();

export function batLogtPour(
  r: Source,
  contacts: Contact[],
  documents: Report[],
): BatLogt {
  const fiche =
    (r.contactId
      ? contacts.find((c) => c.id === r.contactId && c.cat === "Locataires")
      : undefined) ??
    (r.locataire?.nom ? findLocataire(r, contacts) : null) ??
    null;
  const nom = cle(r.locataire?.nom);
  const residence = cle(r.residence);
  const precedents = nom
    ? documents
        .filter(
          (d) =>
            cle(d.locataire?.nom) === nom &&
            (!residence || cle(d.residence) === residence),
        )
        .sort((a, b) => b.updatedAt - a.updatedAt)
    : [];
  const lu = lireBatLogt(`${r.adresse?.rue ?? ""} ${fiche?.sub ?? ""}`);
  const premier = (k: keyof BatLogt) =>
    fiche?.[k]?.trim() ||
    precedents.find((d) => d[k]?.trim())?.[k]?.trim() ||
    lu[k];
  return { batiment: premier("batiment"), logement: premier("logement") };
}
