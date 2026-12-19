/**
 * Fonctions réservées aux administrateurs : le rôle du jeton ne suffit pas. Un jeton reste
 * valable jusqu'à 1 h après la désactivation du compte ou le retrait du rôle ; comme les
 * règles Firestore (compteActif), on relit la fiche users/{uid} à chaque appel.
 */
import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https';
import { getFirestore } from 'firebase-admin/firestore';
import { refusAdmin, type FicheCompte } from './validation';

/** uid de l'administrateur appelant, compte actif vérifié ; sinon erreur. */
export async function exigerAdminActif(request: CallableRequest<unknown>, message?: string): Promise<string> {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Vous devez être connecté.');
  const s = await getFirestore().collection('users').doc(request.auth.uid).get();
  const refus = refusAdmin(request.auth.token.role, s.exists ? (s.data() as FicheCompte) : null);
  if (refus) throw new HttpsError('permission-denied', message && refus !== 'Ce compte est désactivé.' ? message : refus);
  return request.auth.uid;
}
