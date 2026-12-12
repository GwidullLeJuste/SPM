/**
 * Alimentation automatique de l'annuaire (collection contacts/{id}).
 *
 *  - onWorkOrderForAnnuaire : à chaque bon créé / modifié, crée ou complète la fiche
 *    Résidence et, s'il y a un locataire, la fiche Locataire ; range le BT (fichier
 *    d'origine) sur le locataire, ou sur la résidence sans locataire.
 *  - onReportForAnnuaire : seulement les DEVIS finalisés / envoyés avec PDF → document
 *    « Devis » sur le locataire ou la résidence. Les attestations sont ignorées.
 *
 * Idempotent : les fusions sont sans doublon et la fiche n'est réécrite que si elle change.
 */
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { logger } from 'firebase-functions/v2';
import { getFirestore, type Firestore, type Transaction } from 'firebase-admin/firestore';
import type { Contact, Report, WorkOrder } from '../shared/models';
import { contactIdFor, type ContactPatch, findMatch, mergeContact, slugify } from './helpers';
import { type AnnuairePlan, planForReport, planForWorkOrder } from './plan';

export * from './helpers';
export * from './plan';

const CONTACTS = 'contacts';

interface Resolved {
  id: string;
  existing: Contact | null;
}

/** Retrouve la fiche correspondant au patch (id déterministe puis recherche par catégorie). Lectures uniquement. */
async function resolveContact(db: Firestore, tx: Transaction, patch: ContactPatch): Promise<Resolved> {
  const query = {
    cat: patch.cat,
    nom: patch.nom,
    ville: patch.ville,
    bailleur: patch.bailleur,
    residence: patch.residence,
  };
  const baseId = contactIdFor(patch.cat, patch.nom, patch.ville ?? '');
  const direct = await tx.get(db.collection(CONTACTS).doc(baseId));
  if (direct.exists) {
    const c = { ...(direct.data() as Contact), id: direct.id };
    if (findMatch([c], query)) return { id: c.id, existing: c };
  }
  const snap = await tx.get(db.collection(CONTACTS).where('cat', '==', patch.cat));
  const all = snap.docs.map((d) => ({ ...(d.data() as Contact), id: d.id }));
  const match = findMatch(all, query);
  if (match) return { id: match.id, existing: match };

  // Nouvelle fiche. Si l'id déterministe est pris par un homonyme (autre bailleur / résidence), on le suffixe.
  let id = baseId;
  if (direct.exists) {
    const suffix = slugify(patch.bailleur || patch.residence || '', 40) || 'bis';
    id = `${baseId}-${suffix}`;
    let n = 2;
    while (all.some((c) => c.id === id)) id = `${baseId}-${suffix}-${n++}`;
  }
  return { id, existing: null };
}

/** Applique un plan dans une transaction (résidence puis locataire lié à la résidence). */
export async function applyPlan(db: Firestore, plan: AnnuairePlan, label: string): Promise<void> {
  await db.runTransaction(async (tx) => {
    const res = await resolveContact(db, tx, plan.residence);
    const loc = plan.locataire ? await resolveContact(db, tx, plan.locataire) : null;
    const now = Date.now();

    const resMerged = mergeContact(res.existing, res.id, plan.residence, now);
    if (resMerged.changed) tx.set(db.collection(CONTACTS).doc(res.id), resMerged.contact);

    if (plan.locataire && loc) {
      const patch: ContactPatch = { ...plan.locataire, residenceContactId: res.id };
      const locMerged = mergeContact(loc.existing, loc.id, patch, now);
      if (locMerged.changed) tx.set(db.collection(CONTACTS).doc(loc.id), locMerged.contact);
      logger.info(`annuaire: ${label} → résidence ${res.id}${resMerged.changed ? ' (maj)' : ''}, locataire ${loc.id}${locMerged.changed ? ' (maj)' : ''}`);
    } else {
      logger.info(`annuaire: ${label} → résidence ${res.id}${resMerged.changed ? ' (maj)' : ''}`);
    }
  });
}

export const onWorkOrderForAnnuaire = onDocumentWritten('workOrders/{id}', async (event) => {
  const after = event.data?.after;
  if (!after?.exists) return; // suppression : l'annuaire garde l'historique des fiches
  const wo = { ...(after.data() as WorkOrder), id: event.params.id };
  const plan = planForWorkOrder(wo);
  if (!plan) {
    logger.info(`annuaire: bon ${wo.id} sans résidence / adresse / locataire, ignoré`);
    return;
  }
  await applyPlan(getFirestore(), plan, `bon ${wo.numeroBon || wo.id}`);
});

export const onReportForAnnuaire = onDocumentWritten('reports/{id}', async (event) => {
  const after = event.data?.after;
  if (!after?.exists) return;
  const report = { ...(after.data() as Report), id: event.params.id };
  // Attestations, brouillons et devis sans PDF : jamais dans l'annuaire.
  const plan = planForReport(report);
  if (!plan) return;
  await applyPlan(getFirestore(), plan, `devis ${report.numeroBon || report.id}`);
});
