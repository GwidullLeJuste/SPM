/**
 * Point d'entrée des Cloud Functions SPM (région europe-west1).
 * Chaque module est développé séparément ; ne pas mettre de logique ici.
 */
import { setGlobalOptions } from 'firebase-functions/v2';
import { initializeApp } from 'firebase-admin/app';

initializeApp();
setGlobalOptions({ region: 'europe-west1' });

export { extractDocument } from './extraction';
export { inviteUser, updateUser, resendInvite } from './users';
export { onWorkOrderWritten, onReportWritten } from './drive';
export { onWorkOrderForAnnuaire, onReportForAnnuaire } from './annuaire';
