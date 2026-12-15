// Copie générée depuis app/src par functions/scripts/partage.js : ne pas modifier ici.
/**
 * Accès d'un rendez-vous : codes de la résidence et du logement (fiches de l'annuaire),
 * et notes d'accès des fiches. Affichés dans l'agenda et sur « En ce moment ».
 */
import { findLocataire } from "./annuaire-auto";
import { findResidence } from "./gestionnaire";
import type { Contact, WorkOrder } from "./models";

export interface CodeAcces {
  label: string;
  code: string;
  /** D'où vient le code */
  ou: "Résidence" | "Logement";
}

export interface AccesBon {
  codes: CodeAcces[];
  notes: string[];
}

type Bon = Pick<WorkOrder, "residence" | "bailleur" | "adresse" | "locataire">;

export function accesDuBon(wo: Bon, contacts: Contact[]): AccesBon {
  const res = findResidence(wo, contacts);
  const loc = wo.locataire?.nom ? findLocataire(wo, contacts) : null;
  const codes: CodeAcces[] = [];
  const vus = new Set<string>();
  const ajouter = (c: Contact | null, ou: CodeAcces["ou"]) => {
    for (const k of c?.codes ?? []) {
      const code = k.code.trim();
      if (!code || vus.has(code)) continue;
      vus.add(code);
      codes.push({ label: k.label.trim() || "Code", code, ou });
    }
  };
  ajouter(res, "Résidence");
  ajouter(loc, "Logement");
  const notes = [res?.noteAcces, loc?.noteAcces]
    .map((n) => n?.trim())
    .filter((n): n is string => !!n);
  return { codes, notes };
}

/** Résumé d'une ligne : « Portail 1234 · Bât A 5678 » */
export function resumeAcces(a: AccesBon): string {
  return a.codes.map((k) => `${k.label} ${k.code}`).join(" · ");
}

/** Code d'accès saisi sur un événement de l'agenda, reporté dans une fiche de l'annuaire */
export interface CodeEvenement {
  contactId: string;
  label: string;
  code: string;
}

const cleLabel = (t: string) =>
  t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/**
 * Codes de la fiche une fois le code ajouté : même libellé → code remplacé (mis à jour),
 * sinon ajouté à la fin. null si la fiche a déjà exactement ce code.
 */
export function codesAvecNouveau(
  codes: Contact["codes"],
  label: string,
  code: string,
): Contact["codes"] | null {
  const l = label.trim() || "Code";
  const c = code.trim();
  if (!c) return null;
  const i = codes.findIndex((k) => cleLabel(k.label) === cleLabel(l));
  if (i >= 0) {
    if (codes[i].code.trim() === c) return null;
    return codes.map((k, j) => (j === i ? { label: k.label, code: c } : k));
  }
  if (codes.some((k) => k.code.trim() === c && !k.label.trim())) return null;
  return [...codes, { label: l, code: c }];
}

/** Fiches proposées pour un code d'accès (résidences, puis locataires), selon la recherche */
export function fichesPourCode(
  contacts: Contact[],
  recherche: string,
  max = 5,
): Contact[] {
  const q = cleLabel(recherche);
  if (q.length < 2) return [];
  const mots = q.split(/\s+/).filter(Boolean);
  return contacts
    .filter(
      (c) =>
        (c.cat === "Résidences" || c.cat === "Locataires") &&
        mots.every((m) =>
          (c.searchText || cleLabel(`${c.nom} ${c.adresse}`)).includes(m),
        ),
    )
    .sort(
      (a, b) =>
        Number(b.cat === "Résidences") - Number(a.cat === "Résidences") ||
        a.nom.localeCompare(b.nom, "fr"),
    )
    .slice(0, max);
}
