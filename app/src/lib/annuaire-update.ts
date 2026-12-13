/** Applique la mise à jour de l'annuaire calculée par lib/annuaireSync (sans bloquer le rendez-vous). */
import { createContact, updateContact } from "@/services/contacts";
import type { Contact, ContactSurPlace, WorkOrder } from "@/types/models";

import { planAnnuaire, type Source } from "./annuaire-auto";
import { annuairePlan } from "./annuaireSync";
import { mobileFirst } from "./gestionnaire";

type Bon = Pick<
  WorkOrder,
  "lieuType" | "locataire" | "objet" | "residence" | "bailleur" | "adresse"
>;

/** Renvoie ce qui a été fait (« Résidence ajoutée à l'annuaire »…) ou null. */
export async function syncAnnuaire(
  wo: Bon,
  contacts: Contact[] | null | undefined,
  choisi?: Contact | null,
): Promise<string | null> {
  if (!contacts?.length) return null;
  const plan = annuairePlan(wo, contacts, choisi);
  try {
    if (plan.create) {
      await createContact(plan.create);
      return `Résidence « ${plan.create.nom} » ajoutée à l'annuaire${choisi ? ` avec ${choisi.nom}` : ""}.`;
    }
    if (plan.update) {
      await updateContact(plan.update.id, plan.update.patch);
      return choisi
        ? `${choisi.nom} enregistré comme gestionnaire de la résidence.`
        : null;
    }
  } catch {
    return null; // droits insuffisants ou hors ligne : le rendez-vous reste enregistré
  }
  return null;
}

/** Champs qu'un technicien peut compléter sur une fiche qu'il n'a pas créée (règles Firestore). */
const CHAMPS_TECHNICIEN = [
  "bons",
  "docs",
  "tels",
  "residenceContactId",
  "searchText",
] as const;

/**
 * Met l'annuaire à jour à partir d'une saisie (bon, rendez-vous, attestation, devis) :
 * résidence ajoutée si absente, fiche du locataire créée ou complétée (téléphone, n° de bon),
 * bon des parties communes rangé dans la résidence. Ne bloque jamais la saisie.
 * Renvoie ce qui a été fait, en une phrase, ou null.
 */
export async function majAnnuaire(
  src: Source,
  contacts: Contact[] | null | undefined,
  choisi?: Contact | null,
): Promise<string | null> {
  if (!contacts) return null;
  const faits: string[] = [];
  let residenceId: string | undefined;
  let liste = contacts;
  const plan = annuairePlan(src, contacts, choisi);
  try {
    if (plan.create) {
      residenceId = await createContact(plan.create);
      liste = [
        ...contacts,
        {
          ...plan.create,
          id: residenceId,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        },
      ];
      faits.push(
        `résidence « ${plan.create.nom} » ajoutée${choisi ? ` avec ${choisi.nom}` : ""}`,
      );
    } else if (plan.update) {
      await updateContact(plan.update.id, plan.update.patch);
      residenceId = plan.update.id;
      if (choisi)
        faits.push(
          `${choisi.nom} enregistré comme gestionnaire de la résidence`,
        );
    }
  } catch {
    // droits insuffisants ou hors ligne : la saisie reste enregistrée
  }
  for (const op of planAnnuaire(src, liste, residenceId)) {
    try {
      if ("create" in op) {
        await createContact(op.create);
        faits.push(`fiche de ${op.create.nom} ajoutée`);
      } else {
        try {
          await updateContact(op.update.id, op.update.patch);
        } catch {
          // Technicien sur une fiche d'un autre : seulement les champs permis
          const permis = Object.fromEntries(
            Object.entries(op.update.patch).filter(([k]) =>
              (CHAMPS_TECHNICIEN as readonly string[]).includes(k),
            ),
          );
          if (Object.keys(permis).length > 1)
            await updateContact(op.update.id, permis);
        }
      }
    } catch {
      // idem : on continue
    }
  }
  if (!faits.length) return null;
  const phrase = faits.join(", ");
  return `Annuaire : ${phrase.charAt(0).toLowerCase()}${phrase.slice(1)}.`;
}

/** Contact sur place à partir de la fiche d'un gestionnaire. */
export function contactFromFiche(
  g: Contact,
  residence?: string,
): ContactSurPlace {
  return {
    nom: g.nom,
    role: "Gestionnaire",
    telephone: mobileFirst(g.tels),
    mail: g.mail || undefined,
    residence,
    contactId: g.id,
  };
}
