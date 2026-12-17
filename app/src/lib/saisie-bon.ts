/**
 * Saisie d'un bon : quels champs ont été lus sur le bon, faut-il déplier « Plus de détails »,
 * et ce que l'annuaire peut compléter (téléphone du locataire, code postal).
 * Fonctions pures, sans écriture.
 */
import type { Contact, ExtractedFields, WorkOrder } from "@/types/models";

import { findLocataire } from "./annuaire-auto";
import { findResidence, mobileFirst } from "./gestionnaire";

/** Champs du formulaire qu'on peut marquer « Lu sur le bon » */
export type ChampBon =
  | "bailleur"
  | "numero"
  | "objet"
  | "ville"
  | "emission"
  | "delai"
  | "residence"
  | "rue"
  | "codePostal"
  | "locNom"
  | "locTel";

/** Champs rangés dans « Plus de détails » */
export const CHAMPS_DETAILS: readonly ChampBon[] = [
  "residence",
  "rue",
  "codePostal",
  "locNom",
  "locTel",
];

const rempli = (v: string | null | undefined) => !!v && !!v.trim();

/** Champs remplis par la lecture du bon */
export function champsLus(f: ExtractedFields): ChampBon[] {
  const lus: ChampBon[] = [];
  if (rempli(f.bailleur)) lus.push("bailleur");
  if (rempli(f.numeroBon)) lus.push("numero");
  if (rempli(f.objet)) lus.push("objet");
  if (rempli(f.adresse?.ville)) lus.push("ville");
  if (rempli(f.dateEmission)) lus.push("emission");
  if (f.delaiJours != null) lus.push("delai");
  if (rempli(f.residence)) lus.push("residence");
  if (rempli(f.adresse?.rue)) lus.push("rue");
  if (rempli(f.adresse?.codePostal)) lus.push("codePostal");
  if (rempli(f.locataire?.nom)) lus.push("locNom");
  if (rempli(f.locataire?.telephone)) lus.push("locTel");
  return lus;
}

/** « Plus de détails » s'ouvre seul si la lecture y a mis quelque chose */
export function ouvrirDetails(lus: readonly ChampBon[]): boolean {
  return lus.some((c) => CHAMPS_DETAILS.includes(c));
}

/** « 12 av X, 06400 Cannes » → « 06400 » */
export function codePostalDe(adresse: string | undefined): string | null {
  return adresse?.match(/\b\d{5}\b/)?.[0] ?? null;
}

/**
 * Ce que l'annuaire peut compléter dans le bon : téléphone du locataire (fiche locataire)
 * et code postal (fiche locataire, sinon fiche résidence). Seulement les champs encore vides.
 */
export function completerDepuisAnnuaire(
  bon: Pick<WorkOrder, "locataire" | "residence" | "bailleur" | "adresse">,
  contacts: Contact[] | undefined,
): { telephone?: string; codePostal?: string } {
  if (!contacts?.length) return {};
  const res: { telephone?: string; codePostal?: string } = {};
  const loc = bon.locataire?.nom ? findLocataire(bon, contacts) : null;
  if (loc && !rempli(bon.locataire?.telephone)) {
    const tel = mobileFirst(loc.tels);
    if (tel) res.telephone = tel;
  }
  if (!rempli(bon.adresse?.codePostal)) {
    const cp =
      codePostalDe(loc?.adresse) ??
      codePostalDe(findResidence(bon, contacts)?.adresse);
    if (cp) res.codePostal = cp;
  }
  return res;
}

/** D'où vient un champ pré-rempli : lu sur le bon, repris de l'annuaire, date du jour par
 * défaut, ou lu dans le SMS collé (urgence) */
export type Origine = "lu" | "annuaire" | "jour" | "sms";

/**
 * Locataire ou résidence changés : le téléphone et le code postal repris de l'annuaire
 * pour l'ancien nom ne valent plus (on les efface avant de chercher à nouveau).
 */
export function reprisPerimes(
  change: "locNom" | "residence",
  origine: Partial<Record<ChampBon, Origine>>,
): ChampBon[] {
  const perimes: ChampBon[] = [];
  if (change === "locNom" && origine.locTel === "annuaire")
    perimes.push("locTel");
  if (origine.codePostal === "annuaire") perimes.push("codePostal");
  return perimes;
}
