/**
 * Commandes de matériel : quand les personnes d'un rendez-vous changent (bon réassigné,
 * événement modifié), les commandes rattachées suivent, pour que les bons techniciens voient
 * l'état du matériel (règle Firestore : commandes.equipe).
 */
import { getFirestore } from "firebase-admin/firestore";
import { onDocumentWritten } from "firebase-functions/v2/firestore";

import { equipeChangee } from "./equipe";
import {
  aPasserRecuperee,
  attestationFaite,
  auteurAutorise,
  recuperePar,
} from "./posee";

async function majEquipe(
  type: "bon" | "evenement",
  id: string,
  equipe: string[],
): Promise<void> {
  const db = getFirestore();
  const snap = await db
    .collection("commandes")
    .where("planning.type", "==", type)
    .where("planning.id", "==", id)
    .get();
  if (snap.empty) return;
  // 500 écritures au plus par envoi
  for (let i = 0; i < snap.docs.length; i += 500) {
    const batch = db.batch();
    snap.docs.slice(i, i + 500).forEach((d) => batch.update(d.ref, { equipe }));
    await batch.commit();
  }
}

export const equipeCommandesBon = onDocumentWritten(
  "workOrders/{id}",
  async (event) => {
    const equipe = equipeChangee(
      "bon",
      event.data?.before?.data(),
      event.data?.after?.data(),
    );
    if (equipe) await majEquipe("bon", event.params.id, equipe);
  },
);

export const equipeCommandesEvenement = onDocumentWritten(
  "evenements/{id}",
  async (event) => {
    const equipe = equipeChangee(
      "evenement",
      event.data?.before?.data(),
      event.data?.after?.data(),
    );
    if (equipe) await majEquipe("evenement", event.params.id, equipe);
  },
);

/**
 * Attestation faite : le matériel encore « à récupérer » de son bon (ou de l'intervention
 * sans bon), ou lié à cette attestation, passe en « récupérée » (posée, voir ./posee).
 */
export const commandesPosees = onDocumentWritten(
  "reports/{id}",
  async (event) => {
    const f = attestationFaite(
      event.data?.before?.data(),
      event.data?.after?.data(),
      Date.now(),
    );
    if (!f || !f.auteur) return;
    const db = getFirestore();
    const [compteSnap, bonSnap] = await Promise.all([
      db.doc(`users/${f.auteur}`).get(),
      f.bon ? db.doc(`workOrders/${f.bon}`).get() : Promise.resolve(null),
    ]);
    const compte = compteSnap.data();
    const equipeBon = bonSnap?.data()?.assignedTo as unknown[] | undefined;
    const col = db.collection("commandes");
    const requetes = [col.where("reportId", "==", event.params.id)];
    if (f.bon)
      requetes.push(
        col.where("workOrderId", "==", f.bon),
        col
          .where("planning.type", "==", "bon")
          .where("planning.id", "==", f.bon),
      );
    const snaps = await Promise.all(requetes.map((q) => q.get()));
    const vues = new Set<string>();
    const batch = db.batch();
    let n = 0;
    for (const snap of snaps)
      for (const d of snap.docs) {
        if (vues.has(d.id)) continue;
        vues.add(d.id);
        const c = d.data();
        // Équipe : celle du bon, sinon celle du rendez-vous de la commande
        const equipe = f.bon ? equipeBon : (c.equipe as unknown[] | undefined);
        if (!aPasserRecuperee(c, f.t)) continue;
        if (!auteurAutorise(f.auteur, compte, equipe)) continue;
        n += 1;
        batch.update(d.ref, {
          statut: "recuperee",
          recupereeLe: f.t,
          recupereePar: recuperePar(f.auteur, f.intervenant, equipe),
          poseeAuto: true,
          updatedAt: Date.now(),
        });
      }
    if (n) await batch.commit();
  },
);
