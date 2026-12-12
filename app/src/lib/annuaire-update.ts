/** Applique la mise à jour de l'annuaire calculée par lib/annuaireSync (sans bloquer le rendez-vous). */
import { createContact, updateContact } from '@/services/contacts';
import type { Contact, ContactSurPlace, WorkOrder } from '@/types/models';

import { annuairePlan } from './annuaireSync';
import { mobileFirst } from './gestionnaire';

type Bon = Pick<WorkOrder, 'lieuType' | 'locataire' | 'objet' | 'residence' | 'bailleur' | 'adresse'>;

/** Renvoie ce qui a été fait (« Résidence ajoutée à l'annuaire »…) ou null. */
export async function syncAnnuaire(wo: Bon, contacts: Contact[] | null | undefined, choisi?: Contact | null): Promise<string | null> {
  if (!contacts?.length) return null;
  const plan = annuairePlan(wo, contacts, choisi);
  try {
    if (plan.create) {
      await createContact(plan.create);
      return `Résidence « ${plan.create.nom} » ajoutée à l'annuaire${choisi ? ` avec ${choisi.nom}` : ''}.`;
    }
    if (plan.update) {
      await updateContact(plan.update.id, plan.update.patch);
      return choisi ? `${choisi.nom} enregistré comme gestionnaire de la résidence.` : null;
    }
  } catch {
    return null; // droits insuffisants ou hors ligne : le rendez-vous reste enregistré
  }
  return null;
}

/** Contact sur place à partir de la fiche d'un gestionnaire. */
export function contactFromFiche(g: Contact, residence?: string): ContactSurPlace {
  return { nom: g.nom, role: 'Gestionnaire', telephone: mobileFirst(g.tels), mail: g.mail || undefined, residence, contactId: g.id };
}
