/**
 * Prix rangés à part (22/12) : `reports` et `bpu`, lus par toute l'équipe, n'ont aucun prix ; ils
 * sont dans `reportsPrix/{id}` et `bpuPrix/{id}`, lus par le bureau seul (partage/prix.ts).
 *
 *  - completerPrix : ligne ajoutée par un technicien (il ne voit pas les prix) → prix du BPU, ou
 *    du devis du bon pour une attestation qui en reprend les lignes ;
 *    document supprimé → ses prix aussi.
 *  - separerPrixBpu : BPU enregistré avec ses prix → lignes et prix séparés.
 */
import { getFirestore, type DocumentReference } from "firebase-admin/firestore";
import { onDocumentWritten } from "firebase-functions/v2/firestore";

import { devisDuBon, lignesDepuisDevis } from "../partage/attestation-prefill";
import type { Bpu, Report } from "../partage/models";
import { avecPrix, clesPrix, prixDesLignes, prixManquants, separerBpu, type Prix } from "../partage/prix";
import { docDe } from "../shared/chemins";

type Lire = (ref: DocumentReference) => Promise<{ get(champ: string): unknown }>;

export async function lirePrix(id: string, bpuId: unknown, lire: Lire = (r) => r.get()) {
  const db = getFirestore();
  const tarif = docDe("bpuPrix", bpuId);
  const [p, t] = await Promise.all([
    lire(db.collection("reportsPrix").doc(id)),
    tarif ? lire(db.doc(tarif)) : null,
  ]);
  return { prix: p.get("prix") as Prix | undefined, tarif: t?.get("prix") as Prix | undefined };
}

/** Document lu par le serveur, avec ses prix (PDF officiel, connecteur) */
export async function documentAvecPrix<T extends object>(id: string, d: T): Promise<T> {
  const { lignes, bpuId } = d as { lignes?: unknown; bpuId?: unknown };
  if (!Array.isArray(lignes) || !lignes.length) return d;
  const { prix, tarif } = await lirePrix(id, bpuId);
  return avecPrix(d, prix, tarif);
}

export const completerPrix = onDocumentWritten({ document: "reports/{id}", retry: true }, async (event) => {
  const db = getFirestore();
  const ref = db.collection("reports").doc(event.params.id);
  const refPrix = db.collection("reportsPrix").doc(event.params.id);
  const lignes = event.data?.after.get("lignes") as unknown[] | undefined;
  if (event.data?.after.exists && !lignes?.length) return;
  await db.runTransaction(async (tx) => {
    // Relu : la dernière version, pas celle de l'événement
    const s = await tx.get(ref);
    if (!s.exists) {
      tx.delete(refPrix);
      return;
    }
    const d = s.data() as Partial<Report>;
    const { prix, tarif } = await lirePrix(ref.id, d.bpuId, (r) => tx.get(r));
    const duDevis: Prix = {};
    if (!prix && d.type === "attestation" && typeof d.workOrderId === "string" && d.workOrderId) {
      const docs = await tx.get(db.collection("reports").where("workOrderId", "==", d.workOrderId));
      const devis = devisDuBon(d.workOrderId, docs.docs.map((x) => ({ ...x.data(), id: x.id }) as Report));
      if (devis) {
        const p = await lirePrix(devis.id, devis.bpuId, (r) => tx.get(r));
        const lignes = lignesDepuisDevis(avecPrix(devis, p.prix, p.tarif));
        const cles = new Set(clesPrix(d.lignes ?? []));
        for (const [c, v] of Object.entries(prixDesLignes(lignes))) if (cles.has(c)) duDevis[c] = v;
      }
    }
    const connus = prix ?? duDevis;
    const tous = { ...connus, ...prixManquants(d, connus, tarif) };
    if (Object.keys(tous).length > Object.keys(prix ?? {}).length)
      tx.set(refPrix, { prix: tous, createdAt: d.createdAt ?? 0 });
  });
});

export const separerPrixBpu = onDocumentWritten({ document: "bpu/{id}", retry: true }, async (event) => {
  const db = getFirestore();
  const ref = db.collection("bpu").doc(event.params.id);
  await db.runTransaction(async (tx) => {
    const s = await tx.get(ref);
    if (!s.exists) return;
    const brut = s.data() as Bpu;
    // Déjà séparé (ou écriture de cette fonction) : rien
    if (!Array.isArray(brut.lignes) || !brut.lignes.some((l) => "prixHT" in l || "pourcent" in l)) return;
    const { bpu, prix } = separerBpu(brut);
    tx.set(ref, bpu);
    tx.set(db.collection("bpuPrix").doc(ref.id), { prix }, { merge: true }); // une seule ligne retouchée : les autres prix restent
  });
});
