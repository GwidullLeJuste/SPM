/**
 * Commandes de matériel : quand les personnes d'un rendez-vous changent (bon réassigné,
 * événement modifié), les commandes rattachées suivent, pour que les bons techniciens voient
 * l'état du matériel (règle Firestore : commandes.equipe).
 */
import { getFirestore } from "firebase-admin/firestore";
import { onDocumentWritten } from "firebase-functions/v2/firestore";

import { equipeChangee } from "./equipe";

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
  const batch = db.batch();
  snap.docs.forEach((d) => batch.update(d.ref, { equipe }));
  await batch.commit();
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
