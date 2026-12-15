/** Sources Google Cloud Storage pour la copie de nuit (compte « copie-bureau », lecture seule). */
import { Storage } from "@google-cloud/storage";

export function stockage(cleCompteService) {
  return new Storage({ keyFilename: cleCompteService });
}

export function sourceBucket(storage, nomBucket) {
  const bucket = storage.bucket(nomBucket);
  return {
    async lister() {
      const [fichiers] = await bucket.getFiles({ autoPaginate: true });
      return fichiers
        .filter((f) => !f.name.endsWith("/"))
        .map((f) => ({
          nom: f.name,
          md5: f.metadata.md5Hash ?? null,
          taille: Number(f.metadata.size ?? 0),
          maj: f.metadata.updated ?? null,
        }));
    },
    async telecharger(nom) {
      const [donnees] = await bucket.file(nom).download({ validation: false });
      return donnees;
    },
  };
}

/** Dépose le compte rendu de la copie (lu par l'écran « Sauvegardes » de l'appli). */
export async function deposerCompteRendu(storage, nomBucket, compteRendu) {
  const horodatage = compteRendu.fin.replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  await storage
    .bucket(nomBucket)
    .file(`sauvegardes/copie-locale/${horodatage}.json`)
    .save(JSON.stringify(compteRendu), { contentType: "application/json", resumable: false });
}
