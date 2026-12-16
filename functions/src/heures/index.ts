/**
 * Décompte Excel des heures : à chaque changement d'une semaine d'heures (heures/{uid}_{lundi})
 * ou d'une absence, le serveur refait le fichier Excel de l'exercice (octobre → septembre) du
 * technicien et le range dans Storage : heures/{uid}/decompte-{2026-2027}.xlsx.
 * Le fichier suit donc toujours l'appli, et il est copié avec les autres fichiers dans les
 * sauvegardes (bucket de secours, copie du bureau). Seul le serveur l'écrit.
 */
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { onDocumentWritten } from "firebase-functions/v2/firestore";
import { logger } from "firebase-functions/v2";

import { ajouterJours, lundiDe, noteSesHeures } from "../partage/heures";
import { fichierDecompte, moisExercice } from "../partage/heures-excel";
import type { Absence, SemaineHeures } from "../partage/models";

import { cheminDecompte, exercicesTouches } from "./chemins";

const ENTREPRISE_DEFAUT = "Société Provençale de Métallerie";

async function refaireDecompte(uid: string, debut: number): Promise<void> {
  const db = getFirestore();
  const user = await db.doc(`users/${uid}`).get();
  // Le patron seul ne remplit pas d'heures : techniciens et patron qui travaille sur le terrain
  if (!user.exists || !noteSesHeures(user.data() as { role: string; technicien?: boolean }))
    return;

  const mois = moisExercice(debut);
  const premierLundi = lundiDe(`${debut}-10-01`);
  const dernierJour = `${debut + 1}-09-30`;
  const [semaines, absences, entreprise] = await Promise.all([
    db
      .collection("heures")
      .where("uid", "==", uid)
      .where("lundi", ">=", premierLundi)
      .where("lundi", "<=", dernierJour)
      .get(),
    db.collection("absences").where("uid", "==", uid).get(),
    db.doc("parametres/entreprise").get(),
  ]);
  const octets = fichierDecompte(
    {
      uid,
      nom: String(user.get("displayName") || user.get("email") || "Salarié"),
      etablissement: String(entreprise.get("nom") || ENTREPRISE_DEFAUT),
      semaines: semaines.docs.map(
        (d) => ({ ...d.data(), id: d.id }) as SemaineHeures,
      ),
      absences: absences.docs
        .map((d) => d.data() as Absence)
        .filter((a) => a.au >= premierLundi && a.du <= ajouterJours(dernierJour, 6)),
    },
    mois[0].annee,
    mois[0].mois,
  );
  await getStorage()
    .bucket()
    .file(cheminDecompte(uid, debut))
    .save(Buffer.from(octets), {
      contentType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      metadata: { metadata: { uploadedBy: "serveur", majLe: String(Date.now()) } },
      resumable: false,
    });
  logger.info("Décompte des heures mis à jour", { uid, debut });
}

export const decompteHeures = onDocumentWritten(
  "heures/{id}",
  async (event) => {
    const d =
      event.data?.after?.data() ?? event.data?.before?.data() ?? undefined;
    if (!d?.uid || !d?.lundi) return;
    const lundi = String(d.lundi);
    for (const debut of exercicesTouches(lundi, ajouterJours(lundi, 6)))
      await refaireDecompte(String(d.uid), debut);
  },
);

export const decompteHeuresAbsence = onDocumentWritten(
  "absences/{id}",
  async (event) => {
    const avant = event.data?.before?.data();
    const apres = event.data?.after?.data();
    const touches = new Map<string, Set<number>>();
    for (const a of [avant, apres]) {
      if (!a?.uid || !a?.du || !a?.au) continue;
      const s = touches.get(a.uid) ?? new Set<number>();
      exercicesTouches(String(a.du), String(a.au)).forEach((e) => s.add(e));
      touches.set(String(a.uid), s);
    }
    for (const [uid, exercices] of touches)
      for (const debut of exercices) await refaireDecompte(uid, debut);
  },
);
