/**
 * Enregistre le bon reçu après une urgence : l'urgence devient le bon (lib/urgence-bon),
 * le PDF du bon est joint, et ses attestations / devis passent au n° du bon
 * (l'ancienne version reste dans leur historique).
 */
import { ancienneAGarder, devientAuteur } from "@/lib/historique-attestation";
import { patchBonArrive, type BonRecu } from "@/lib/urgence-bon";
import {
  addReportVersion,
  subscribeReports,
  updateReport,
} from "@/services/reports";
import { moveUploadToSource } from "@/services/uploads";
import { updateWorkOrder } from "@/services/workOrders";
import type { Report, WorkOrder } from "@/types/models";

/** Documents du bon (lecture unique) */
function documentsDuBon(workOrderId: string): Promise<Report[]> {
  return new Promise((resolve, reject) => {
    let fin: (() => void) | null = null;
    let fait = false;
    fin = subscribeReports(
      { workOrderId },
      (l) => {
        if (fait) return;
        fait = true;
        resolve(l);
        setTimeout(() => fin?.(), 0);
      },
      (e) => {
        if (fait) return;
        fait = true;
        reject(e);
      },
    );
  });
}

export async function enregistrerBonArrive(
  urgence: WorkOrder,
  bon: BonRecu,
  fichier: { uploadPath: string; name: string; uri?: string } | null,
  qui: { uid: string; nom: string },
): Promise<{ documents: number; aRenvoyer: number; fichierJoint: boolean }> {
  const patch = patchBonArrive(urgence, bon, qui);
  let fichierJoint = false;
  if (fichier) {
    try {
      patch.sourceFilePath = await moveUploadToSource(
        fichier.uploadPath,
        urgence.id,
        fichier.name,
        fichier.uri,
      );
      fichierJoint = true;
    } catch {
      // le bon est quand même rattaché ; le PDF pourra être joint plus tard
    }
  }
  await updateWorkOrder(urgence.id, patch);
  const docs = await documentsDuBon(urgence.id).catch(() => []);
  let documents = 0;
  let aRenvoyer = 0;
  for (const r of docs) {
    if (r.numeroBon === patch.numeroBon) continue;
    if (r.status !== "brouillon" && ancienneAGarder(r, qui.uid))
      await addReportVersion(r, "avant_modification", qui);
    const envoye = r.status === "envoye";
    await updateReport(r.id, {
      numeroBon: patch.numeroBon,
      ...devientAuteur(r, qui.uid),
      // déjà envoyé avec le n° de l'urgence : à renvoyer au bailleur avec le n° du bon
      ...(envoye
        ? {
            status: "finalise" as const,
            envoyeLe: null,
            aRenvoyer: {
              motif: `Envoyé avec le n° ${r.numeroBon} : à renvoyer avec le n° ${patch.numeroBon}.`,
              le: Date.now(),
              envoyeLe: r.envoyeLe ?? null,
            },
          }
        : {}),
      // la date de validation affichée ne doit pas devenir celle du rattachement
      ...(r.status !== "brouillon" && !r.valideLe
        ? { valideLe: r.updatedAt }
        : {}),
    });
    documents++;
    if (envoye) aRenvoyer++;
  }
  return { documents, aRenvoyer, fichierJoint };
}
