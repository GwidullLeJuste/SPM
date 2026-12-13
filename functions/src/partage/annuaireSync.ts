// Copie générée depuis app/src par functions/scripts/partage.js : ne pas modifier ici.
/**
 * Mise à jour automatique de l'annuaire quand on place un rendez-vous :
 * - résidence absente → fiche « Résidences » créée à partir du bon ;
 * - gestionnaire trouvé par son nom dans la fiche → résidence reliée à sa fiche ;
 * - gestionnaire choisi à la main (résidence sans gestionnaire) → enregistré dans la résidence.
 * Le gestionnaire vient toujours de l'annuaire, jamais du bon.
 */
import type { Contact, WorkOrder } from "./models";

import { contactSearchText, normalizeSearch } from "./annuaire";
import { formatAdresse } from "./format";
import {
  findGestionnaire,
  findResidence,
  gestionnaireNames,
  nameKey,
} from "./gestionnaire";

type Bon = Pick<
  WorkOrder,
  "lieuType" | "locataire" | "objet" | "residence" | "bailleur" | "adresse"
>;
export type NewContact = Omit<Contact, "id" | "createdAt" | "updatedAt">;
export type ContactPatch = Partial<Omit<Contact, "id" | "createdAt">>;
export type AnnuairePlan = {
  create?: NewContact;
  update?: { id: string; patch: ContactPatch };
};

/** La résidence a-t-elle un gestionnaire connu dans l'annuaire ? */
export function residenceHasGestionnaire(
  res: Contact | null,
  contacts: Contact[],
): boolean {
  if (!res) return false;
  if (
    res.gestionnaireContactId &&
    contacts.some((c) => c.id === res.gestionnaireContactId)
  )
    return true;
  return gestionnaireNames(res.sub)?.role === "Gestionnaire";
}

/**
 * Gestionnaires proposés pour une résidence sans gestionnaire : ceux du même bailleur,
 * en tête ceux qui suivent le plus de résidences dans la même ville (même secteur).
 */
export function gestionnaireSuggestions(
  wo: Bon,
  contacts: Contact[],
): { contact: Contact; secteur: number }[] {
  const bailleur = normalizeSearch(wo.bailleur);
  const ville = normalizeSearch(wo.adresse?.ville);
  const fiches = contacts.filter(
    (c) =>
      c.cat === "Gestionnaires" &&
      (!bailleur || !c.bailleur || normalizeSearch(c.bailleur) === bailleur),
  );
  const parNom = new Map(fiches.map((c) => [nameKey(c.nom), c.id]));
  const count = new Map<string, number>();
  if (ville) {
    for (const r of contacts) {
      if (
        r.cat !== "Résidences" ||
        !normalizeSearch(r.ville || r.adresse).includes(ville)
      )
        continue;
      if (bailleur && r.bailleur && normalizeSearch(r.bailleur) !== bailleur)
        continue;
      const g =
        r.gestionnaireContactId ??
        parNom.get(nameKey(gestionnaireNames(r.sub)?.nom ?? ""));
      if (g) count.set(g, (count.get(g) ?? 0) + 1);
    }
  }
  return fiches
    .map((contact) => ({ contact, secteur: count.get(contact.id) ?? 0 }))
    .sort(
      (a, b) =>
        b.secteur - a.secteur ||
        a.contact.nom.localeCompare(b.contact.nom, "fr"),
    );
}

const withSearch = <T extends ContactPatch | NewContact>(
  base: Contact | null,
  patch: T,
): T => ({
  ...patch,
  searchText: contactSearchText({
    ...(base ?? { tels: [], codes: [], docs: [] }),
    ...patch,
  } as Contact),
});

/** « Erilia · Gest. Ancien » → « Erilia · Gest. Nouveau » (ou ajouté à la fin) */
export function subAvecGestionnaire(sub: string, nom: string): string {
  const re = /(?<!\p{L})Gest(?:ionnaire)?\.?\s*:?\s*[^·(\n]+/giu;
  const sans = sub
    .replace(re, "")
    .replace(/(\s*·\s*)+/g, " · ")
    .replace(/^\s*·\s*|\s*·\s*$/g, "")
    .trim();
  return [sans, `Gest. ${nom}`].filter(Boolean).join(" · ");
}

/** Modifications à faire dans l'annuaire pour ce bon (rien si tout y est déjà). */
export function annuairePlan(
  wo: Bon,
  contacts: Contact[],
  choisi?: Contact | null,
): AnnuairePlan {
  const residence = findResidence(wo, contacts);
  if (!residence) {
    const nom = wo.residence?.trim();
    if (!nom) return {};
    const sub = [wo.bailleur, choisi ? `Gest. ${choisi.nom}` : ""]
      .filter(Boolean)
      .join(" · ");
    return {
      create: withSearch(null, {
        cat: "Résidences",
        nom,
        sub,
        adresse: formatAdresse(wo.adresse),
        ville: wo.adresse?.ville ?? "",
        bailleur: wo.bailleur || undefined,
        ...(choisi ? { gestionnaireContactId: choisi.id } : {}),
        tels: [],
        codes: [],
        docs: [],
        searchText: "",
      }),
    };
  }
  if (choisi) {
    if (residence.gestionnaireContactId === choisi.id) return {};
    return {
      update: {
        id: residence.id,
        patch: withSearch(residence, {
          sub: subAvecGestionnaire(residence.sub, choisi.nom),
          gestionnaireContactId: choisi.id,
        }),
      },
    };
  }
  // Gestionnaire cité par son nom dans la fiche : relier la résidence à sa fiche
  const g = findGestionnaire(wo, contacts);
  const fiche = g?.contactId
    ? contacts.find((c) => c.id === g.contactId && c.cat === "Gestionnaires")
    : undefined;
  if (fiche && residence.gestionnaireContactId !== fiche.id) {
    return {
      update: { id: residence.id, patch: { gestionnaireContactId: fiche.id } },
    };
  }
  return {};
}
