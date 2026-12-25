/**
 * Point d'entrée des Cloud Functions SPM (région europe-west1).
 * Chaque module est développé séparément ; ne pas mettre de logique ici.
 */
import { setGlobalOptions } from "firebase-functions/v2";
import { initializeApp } from "firebase-admin/app";

initializeApp();
setGlobalOptions({ region: "europe-west1" });

export {
  inviteUser,
  updateUser,
  resendInvite,
  motDePasseTemporaire,
  motDePasseChoisi,
  majMonEmail,
} from "./users";
export { onWorkOrderWritten, onReportWritten, onExpenseWritten, onReportFileFinalized } from "./drive";
export { onWorkOrderForAnnuaire, onReportForAnnuaire } from "./annuaire";
export { onAbsencePriveEcrite } from "./absences";
export { getCalendarLink, resetCalendarLink, calendarFeed } from "./calendar";
export {
  alerteSauvegardes,
  notifierAbsence,
  notifierBon,
  notifierCommande,
  notifierDocument,
  notifierEvenement,
  notifierFacture,
  notifierHeures,
  notifierRelance,
  notifierPlantage,
  notifierRetour,
  rappelDuSoir,
  rappelHeures,
} from "./notifications";
export { commandesPosees, equipeCommandesBon, equipeCommandesEvenement } from "./commandes";
export { montreJeton, montreTournee, montreAction, montreAttestation, montreRecherche, montreAgenda, montreCommande, montreDocuments } from "./montre";
export { etatSauvegardes, exportComptes } from "./sauvegardes";
export { connecteur, connecteurCouper } from "./connecteur";
export { decompteHeures, decompteHeuresAbsence, decompteHeuresMotif } from "./heures";
export { genererPdfDocument, refairePdfPhotoTardive } from "./pdf";
export { completerPrix, separerPrixBpu } from "./prix";
export { limiterUploads } from "./uploads";
export { tvPlanning, tvAssocier, tvRetirer } from "./tv";
