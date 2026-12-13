/**
 * Paramètres de l'entreprise (en-tête, pied de page et RIB des PDF) : champs autorisés,
 * longueurs maximales, contrôle de l'IBAN, masquage du RIB à l'écran, journal des changements.
 * Les mêmes limites sont imposées côté serveur (firestore.rules, match /parametres).
 */
import type { Entreprise } from "@/constants/entreprise";

/** Champs modifiables et longueur maximale de chacun (mêmes valeurs dans firestore.rules). */
export const CHAMPS_ENTREPRISE: Record<
  keyof Entreprise,
  { label: string; max: number }
> = {
  sigle: { label: "Sigle", max: 20 },
  nom: { label: "Raison sociale", max: 120 },
  adresse: { label: "Adresse", max: 200 },
  ville: { label: "Ville (signature des documents)", max: 60 },
  telIntervention: { label: "Téléphone interventions", max: 30 },
  telFacturation: { label: "Téléphone facturation", max: 30 },
  email: { label: "E-mail", max: 120 },
  mentions: { label: "Mentions légales (pied de page)", max: 600 },
  rib: { label: "Coordonnées bancaires (RIB)", max: 300 },
};

export const CLES_ENTREPRISE = Object.keys(
  CHAMPS_ENTREPRISE,
) as (keyof Entreprise)[];

/** Champs dont le changement demande de retaper son mot de passe (risque de fraude). */
export const CHAMPS_SENSIBLES: (keyof Entreprise)[] = ["rib"];

/** IBAN trouvé dans un texte de RIB (« IBAN : FR76 3000 … »), sans espaces, ou null. */
export function ibanDuRib(rib: string | undefined): string | null {
  const m = (rib ?? "")
    .toUpperCase()
    .match(/\b([A-Z]{2}\d{2}(?: ?[A-Z0-9]){10,30})\b/);
  return m ? m[1].replace(/\s/g, "") : null;
}

/** Contrôle de la clé d'un IBAN (norme ISO 13616, modulo 97). */
export function ibanValide(iban: string): boolean {
  const s = iban.replace(/\s/g, "").toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(s)) return false;
  if (s.startsWith("FR") && s.length !== 27) return false;
  const r = s.slice(4) + s.slice(0, 4);
  let reste = 0;
  for (const ch of r) {
    const v = /\d/.test(ch) ? ch : String(ch.charCodeAt(0) - 55);
    for (const d of v) reste = (reste * 10 + Number(d)) % 97;
  }
  return reste === 1;
}

/** Erreurs de saisie (champ → message), vide si tout va bien. */
export function erreursEntreprise(
  e: Partial<Entreprise>,
): Partial<Record<keyof Entreprise, string>> {
  const err: Partial<Record<keyof Entreprise, string>> = {};
  for (const k of CLES_ENTREPRISE) {
    const v = e[k] ?? "";
    if (v.length > CHAMPS_ENTREPRISE[k].max)
      err[k] = `${CHAMPS_ENTREPRISE[k].max} caractères au plus.`;
  }
  if (!e.sigle?.trim()) err.sigle = "Obligatoire.";
  if (!e.nom?.trim()) err.nom = "Obligatoire.";
  if (e.email?.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.email.trim()))
    err.email = "Adresse e-mail invalide.";
  if (e.rib?.trim()) {
    const iban = ibanDuRib(e.rib);
    if (!iban) err.rib = "Indiquez l'IBAN (ex. FR76 …).";
    else if (!ibanValide(iban))
      err.rib = "L'IBAN est incorrect : vérifiez les chiffres.";
  }
  return err;
}

/** RIB masqué à l'écran : seuls les 4 derniers caractères de l'IBAN restent visibles. */
export function masquerRib(rib: string | undefined): string {
  const iban = ibanDuRib(rib);
  if (!iban) return rib?.trim() ? "••••" : "";
  return `${iban.slice(0, 4)} •••• •••• •••• ${iban.slice(-4)}`;
}

/** Champs qui changent entre deux versions (comparaison sans espaces de début et de fin). */
export function champsModifies(
  avant: Partial<Entreprise>,
  apres: Partial<Entreprise>,
): (keyof Entreprise)[] {
  return CLES_ENTREPRISE.filter(
    (k) => (avant[k] ?? "").trim() !== (apres[k] ?? "").trim(),
  );
}

/** Entreprise nettoyée : seulement les champs autorisés, sans espaces superflus. */
export function nettoyerEntreprise(e: Partial<Entreprise>): Entreprise {
  const out: Record<string, string> = {};
  for (const k of CLES_ENTREPRISE) out[k] = (e[k] ?? "").trim();
  return out as unknown as Entreprise;
}

/** Ligne du journal des changements */
export interface JournalParametres {
  id: string;
  /** uid et nom de la personne */
  par: string;
  parNom: string;
  le: number;
  /** Champs modifiés (jamais leur valeur : le RIB n'apparaît pas dans le journal) ; « cachet » pour l'image */
  champs: string[];
}
