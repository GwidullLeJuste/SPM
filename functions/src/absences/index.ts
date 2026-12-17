/**
 * Absences : efface de Storage l'arrêt de travail (donnée de santé) quand l'absence est
 * supprimée, ou quand l'arrêt est retiré ou remplacé (sinon le fichier resterait pour toujours).
 */
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { logger } from 'firebase-functions/v2';
import { getStorage } from 'firebase-admin/storage';
import { arretAEffacer } from './arret';

export const onAbsencePriveEcrite = onDocumentWritten(
  { document: 'absencesPrive/{id}', retry: true },
  async (event) => {
    const id = event.params.id;
    const avant = event.data?.before?.data();
    const apres = event.data?.after?.data();
    const path = arretAEffacer(id, avant, apres);
    if (!path) return;
    try {
      await getStorage().bucket().file(path).delete({ ignoreNotFound: true });
      logger.info('Arrêt de travail effacé', { absenceId: id });
    } catch (err) {
      logger.warn("Arrêt de travail : effacement impossible, nouvel essai", { absenceId: id, err: String(err) });
      throw err;
    }
  },
);
