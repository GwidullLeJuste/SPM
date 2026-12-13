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
