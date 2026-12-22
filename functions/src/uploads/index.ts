/**
 * Envois temporaires (uploads/{uid}/…) : 1 Go par compte et par jour au plus, le reste est effacé
 * à l'arrivée (F4). Les règles Storage ne savent pas compter ; elles limitent déjà à 25 Mo par
 * fichier et aux comptes de l'équipe. Compteur : uploadsVolume/{uid} (collection fermée).
 */
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { logger } from "firebase-functions/v2";
import { onObjectFinalized } from "firebase-functions/v2/storage";

import { ajouterEnvoi } from "./quota";

export const limiterUploads = onObjectFinalized({ memory: "256MiB", retry: true }, async (event) => {
  const { name, bucket, size, generation } = event.data;
  const uid = /^uploads\/([^/]+)\//.exec(name ?? "")?.[1];
  if (!uid) return;
  const db = getFirestore();
  const ref = db.collection("uploadsVolume").doc(uid);
  const garder = await db.runTransaction(async (tx) => {
    const r = ajouterEnvoi((await tx.get(ref)).data(), Number(size) || 0, Date.now());
    tx.set(ref, r.compte);
    return r.garder;
  });
  if (garder) return;
  // Cette version du fichier seulement, pas une plus récente au même endroit
  await getStorage()
    .bucket(bucket)
    .file(name, { generation })
    .delete({ ignoreNotFound: true });
  logger.warn("limiterUploads : volume du jour dépassé, fichier effacé", { uid });
});
