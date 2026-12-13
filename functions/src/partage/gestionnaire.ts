// Copie générée depuis app/src par functions/scripts/partage.js : ne pas modifier ici.
/**
 * Gestionnaire de la résidence du bon (affiché avec ou sans locataire ; seul contact pour les parties communes,
 * logement vide, état des lieux…) : on retrouve la résidence du bon dans l'annuaire, puis son
 * gestionnaire (« Gest. … », sinon « Émetteur … ») et ses coordonnées.
 * Règles simples, sans IA, sur l'appareil.
 */
import type { Contact, ContactSurPlace, WorkOrder } from "./models";

import { normalizeSearch } from "./annuaire";

export type { ContactSurPlace };

type Bon = Pick<
  WorkOrder,
  "lieuType" | "locataire" | "objet" | "residence" | "bailleur" | "adresse"
>;

/** Faut-il un autre contact que le locataire ? */
export function needsGestionnaire(
  wo: Pick<WorkOrder, "lieuType" | "locataire" | "objet">,
): boolean {
  if (wo.lieuType !== "logement_occupe") return true;
  if (!wo.locataire?.nom?.trim()) return true;
  return /\betat des lieux\b|\bedl\b/.test(normalizeSearch(wo.objet));
}

const STOP = new Set([
  "residence",
  "res",
  "les",
  "le",
  "la",
  "l",
  "de",
  "des",
  "du",
  "d",
  "cite",
  "immeuble",
  "programme",
]);

/** « Résidence Les Oliviers » → « oliviers » */
export function residenceKey(name: string | undefined | null): string {
  return normalizeSearch(name)
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((w) => w && !STOP.has(w))
    .join(" ");
}

/** Fiche « Résidences » de l'annuaire correspondant au bon. */
export function findResidence(
  wo: Pick<Bon, "residence" | "bailleur" | "adresse">,
  contacts: Contact[],
): Contact | null {
  const key = residenceKey(wo.residence);
  if (key.length < 3) return null;
  const bailleur = normalizeSearch(wo.bailleur);
  const ville = normalizeSearch(wo.adresse?.ville);
  let best: { c: Contact; score: number } | null = null;
  for (const c of contacts) {
    if (c.cat !== "Résidences") continue;
    if (c.bailleur && bailleur && normalizeSearch(c.bailleur) !== bailleur)
      continue;
    const k = residenceKey(c.nom);
    if (!k) continue;
    let score = 0;
    if (k === key) score = 3;
    else if (k.length >= 4 && (key.includes(k) || k.includes(key))) score = 1;
    if (!score) continue;
    if (ville && normalizeSearch(c.ville || c.adresse).includes(ville))
      score += 1;
    if (!best || score > best.score) best = { c, score };
  }
  return best?.c ?? null;
}

/** Noms cités dans la fiche résidence : dernier « Gest. » en priorité, sinon « Émetteur ». */
export function gestionnaireNames(
  sub: string,
): { nom: string; role: ContactSurPlace["role"] } | null {
  const found: { nom: string; role: ContactSurPlace["role"] }[] = [];
  const re =
    /(?<!\p{L})(Gest(?:ionnaire)?\.?|[ÉEée]metteur)\s*:?\s*([^·(\n]+)/giu;
  for (const m of sub.matchAll(re)) {
    const nom = m[2].split("/")[0].trim();
    if (nom)
      found.push({
        nom,
        role: /^gest/i.test(m[1]) ? "Gestionnaire" : "Émetteur",
      });
  }
  const gest = found.filter((f) => f.role === "Gestionnaire");
  return gest.at(-1) ?? found.at(-1) ?? null;
}

export const nameKey = (s: string) =>
  normalizeSearch(s)
    .replace(/[^a-z ]+/g, " ")
    .split(" ")
    .filter(Boolean)
    .sort()
    .join(" ");

export const mobileFirst = (tels: Contact["tels"]) =>
  tels.find(
    (t) =>
      /portable|mobile/i.test(t.label) ||
      /^0[67]/.test(t.numero.replace(/\s/g, "")),
  )?.numero ?? tels[0]?.numero;

/** Gestionnaire (ou émetteur) de la résidence du bon, avec téléphone et e-mail ; null si introuvable. */
export function findGestionnaire(
  wo: Bon,
  contacts: Contact[],
): ContactSurPlace | null {
  const residence = findResidence(wo, contacts);
  if (!residence) return null;
  const lie = residence.gestionnaireContactId
    ? contacts.find((c) => c.id === residence.gestionnaireContactId)
    : undefined;
  if (lie) {
    return {
      nom: lie.nom,
      role: "Gestionnaire",
      telephone: mobileFirst(lie.tels),
      mail: lie.mail || undefined,
      residence: residence.nom,
      contactId: lie.id,
    };
  }
  const who = gestionnaireNames(residence.sub);
  if (!who) {
    const tel =
      residence.tels.find((t) => !/agence|accueil/i.test(t.label)) ??
      residence.tels[0];
    return tel
      ? {
          nom: tel.label || "Contact résidence",
          role: "Gestionnaire",
          telephone: tel.numero,
          residence: residence.nom,
          contactId: residence.id,
        }
      : null;
  }
  const key = nameKey(who.nom);
  const fiche = contacts.find(
    (c) => c.cat === "Gestionnaires" && nameKey(c.nom) === key,
  );
  if (fiche) {
    return {
      nom: fiche.nom,
      role: who.role,
      telephone: mobileFirst(fiche.tels),
      mail: fiche.mail || undefined,
      residence: residence.nom,
      contactId: fiche.id,
    };
  }
  // Pas de fiche : numéro rangé dans la résidence sous son prénom
  const prenom = normalizeSearch(who.nom.split(" ")[0]);
  const tel =
    residence.tels.find((t) => normalizeSearch(t.label) === prenom) ??
    residence.tels.find((t) => !/agence|accueil/i.test(t.label));
  return {
    nom: who.nom,
    role: who.role,
    telephone: tel?.numero,
    residence: residence.nom,
    contactId: residence.id,
  };
}
