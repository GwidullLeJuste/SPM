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

/**
 * Motif (congés / maladie) : rangé à part dans absencesPrive/{même id} (donnée de santé,
 * lue ici par le serveur seulement pour remplir le décompte de la personne).
 */
async function avecMotifs(liste: Absence[]): Promise<Absence[]> {
  if (!liste.length) return liste;
  const db = getFirestore();
  const prives = await db.getAll(
    ...liste.map((a) => db.collection("absencesPrive").doc(a.id)),
  );
  const motifs = new Map(
    prives.map((s) => [s.id, s.get("motif") as Absence["motif"] | undefined]),
  );
  return liste.map((a) => ({ ...a, motif: motifs.get(a.id) ?? a.motif }));
}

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
      absences: await avecMotifs(
        absences.docs
          .map((d) => ({ ...(d.data() as Absence), id: d.id }))
          .filter((a) => a.au >= premierLundi && a.du <= ajouterJours(dernierJour, 6)),
      ),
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

/** Exercices (1er oct. → 30 sept.) touchés par les absences données, par personne */
async function refaireAbsences(
  absences: ({ uid?: unknown; du?: unknown; au?: unknown } | undefined)[],
): Promise<void> {
  const touches = new Map<string, Set<number>>();
  for (const a of absences) {
    if (!a?.uid || !a?.du || !a?.au) continue;
    const uid = String(a.uid);
    const s = touches.get(uid) ?? new Set<number>();
    exercicesTouches(String(a.du), String(a.au)).forEach((e) => s.add(e));
    touches.set(uid, s);
  }
  for (const [uid, exercices] of touches)
    for (const debut of exercices) await refaireDecompte(uid, debut);
}

export const decompteHeuresAbsence = onDocumentWritten(
  "absences/{id}",
  async (event) =>
    refaireAbsences([event.data?.before?.data(), event.data?.after?.data()]),
);

/**
 * Motif changé (congés ↔ maladie) : écrit dans absencesPrive/{id}, parfois après l'absence
 * elle-même. Les dates sont relues dans absences/{id} (absencesPrive n'a que le dernier jour).
 */
export const decompteHeuresMotif = onDocumentWritten(
  "absencesPrive/{id}",
  async (event) => {
    const avant = event.data?.before?.data();
    const apres = event.data?.after?.data();
    if (avant && apres && avant.motif === apres.motif) return;
    const a = await getFirestore().doc(`absences/${event.params.id}`).get();
    if (a.exists) await refaireAbsences([a.data()]);
  },
);
