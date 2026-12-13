/**
 * Enregistre le bon reçu après une urgence : l'urgence devient le bon (lib/urgence-bon),
 * le PDF du bon est joint, et ses attestations / devis passent au n° du bon
 * (l'ancienne version reste dans leur historique).
 */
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
): Promise<{ documents: number; fichierJoint: boolean }> {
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
  for (const r of docs) {
    if (r.numeroBon === patch.numeroBon) continue;
    if (r.status !== "brouillon")
      await addReportVersion(r, "avant_modification", qui);
    await updateReport(r.id, {
      numeroBon: patch.numeroBon,
      // la date de validation affichée ne doit pas devenir celle du rattachement
      ...(r.status !== "brouillon" && !r.valideLe
        ? { valideLe: r.updatedAt }
        : {}),
    });
    documents++;
  }
  return { documents, fichierJoint };
}
