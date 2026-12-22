import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { ref, uploadBytes, deleteObject, getBytes } from 'firebase/storage';
import { doc, setDoc } from 'firebase/firestore';
import fs from 'fs';
const env = await initializeTestEnvironment({ projectId: 'demo-spm',
  storage: { host: '127.0.0.1', port: 9199, rules: fs.readFileSync(new URL('../../storage.rules', import.meta.url), 'utf8') },
  firestore: { host: '127.0.0.1', port: 8080, rules: fs.readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8') } });
const now = Math.floor(Date.now() / 1000);
const st = (uid, claims) => env.authenticatedContext(uid, claims).storage();
const ouv = st('O', { role: 'ouvrier' }), ouv2 = st('O2', { role: 'ouvrier' }), sec = st('S', { role: 'secretaire' });
const adminFrais = st('A', { role: 'admin', auth_time: now, firebase: { sign_in_provider: 'password' } }), adminVieux = st('A', { role: 'admin', auth_time: now - 3600 });
const anon = env.unauthenticatedContext().storage();
const data = new Uint8Array([1, 2, 3]);
const up = (s, path, ct, by) => uploadBytes(ref(s, path), data, { contentType: ct, ...(by ? { customMetadata: { uploadedBy: by } } : {}) });
await env.withSecurityRulesDisabled(async (c) => {
  await uploadBytes(ref(c.storage(), 'reports/r1/attestation.pdf'), data, { contentType: 'application/pdf', customMetadata: { uploadedBy: 'O' } });
  // PDF officiel écrit par le serveur : pas de signature
  await uploadBytes(ref(c.storage(), 'reports/r1/officiel.pdf'), data, { contentType: 'application/pdf' });
  await uploadBytes(ref(c.storage(), 'expenses/O/e-ok/1.jpg'), data, { contentType: 'image/jpeg' });
  await uploadBytes(ref(c.storage(), 'heures/O/decompte-2026-2027.xlsx'), data, { contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  await uploadBytes(ref(c.storage(), 'expenses/O/e-new/1.jpg'), data, { contentType: 'image/jpeg' });
  await setDoc(doc(c.firestore(), 'expenses/e-ok'), { authorId: 'O', status: 'valide' });
  await setDoc(doc(c.firestore(), 'expenses/e-new'), { authorId: 'O', status: 'a_traiter' });
  // Fiches des comptes : O actif (relue par compteActif), D secrétaire désactivée
  await setDoc(doc(c.firestore(), 'users/O'), { active: true, role: 'ouvrier' });
  await setDoc(doc(c.firestore(), 'users/D'), { active: false, role: 'secretaire' });
  await setDoc(doc(c.firestore(), 'users/R'), { active: true, role: 'ouvrier' });
});
const desactivee = st('D', { role: 'secretaire' });
const roleRetire = st('R', { role: 'secretaire' });
const r = [];
const t = async (name, p, ok) => { try { await (ok ? assertSucceeds(p) : assertFails(p)); r.push(['OK', name]); } catch (e) { r.push(['ÉCHEC', name, e.message.slice(0, 120)]); } };
await t('anonyme ne lit pas un PDF', getBytes(ref(anon, 'reports/r1/attestation.pdf')), false);
await t('équipe lit un PDF', getBytes(ref(ouv2, 'reports/r1/attestation.pdf')), true);
await t('ouvrier envoie une photo signée', up(ouv, 'reports/r2/photos/avant-O-1.jpg', 'image/jpeg', 'O'), true);
await t('envoi non signé refusé', up(ouv, 'reports/r2/photos/avant-O-2.jpg', 'image/jpeg'), false);
await t('signature d’un autre refusée', up(ouv, 'reports/r2/photos/avant-O-3.jpg', 'image/jpeg', 'O2'), false);
await t('SVG refusé', up(ouv, 'reports/r2/photos/avant-O-x.svg', 'image/svg+xml', 'O'), false);
await t('HTML refusé', up(ouv, 'reports/r2/photos/avant-O-x.html', 'text/html', 'O'), false);
await t('technicien NE remplace PAS un PDF (serveur seul)', up(ouv, 'reports/r1/attestation.pdf', 'application/pdf', 'O'), false);
await t('autre ouvrier NE remplace PAS le PDF', up(ouv2, 'reports/r1/attestation.pdf', 'application/pdf', 'O2'), false);
await t('secrétaire NE remplace PAS un PDF (serveur seul)', up(sec, 'reports/r1/attestation.pdf', 'application/pdf', 'S'), false);
await t('secrétaire NE remplace PAS le PDF du serveur', up(sec, 'reports/r1/officiel.pdf', 'application/pdf', 'S'), false);
await t('patron NE remplace PAS le PDF du serveur', up(adminFrais, 'reports/r1/officiel.pdf', 'application/pdf', 'A'), false);
await t('ouvrier NE supprime PAS un PDF', deleteObject(ref(ouv, 'reports/r1/attestation.pdf')), false);
await t('technicien joint son arrêt de travail', up(ouv, 'absences/O/a1/arret.pdf', 'application/pdf', 'O'), true);
await t('technicien relit son arrêt', getBytes(ref(ouv, 'absences/O/a1/arret.pdf')), true);
await t('collègue NE lit PAS l’arrêt de travail', getBytes(ref(ouv2, 'absences/O/a1/arret.pdf')), false);
await t('collègue NE joint PAS d’arrêt pour un autre', up(ouv2, 'absences/O/a1/x.jpg', 'image/jpeg', 'O2'), false);
await t('secrétaire lit l’arrêt de travail', getBytes(ref(sec, 'absences/O/a1/arret.pdf')), true);
await t('ouvrier ne lit pas le ticket d’un autre', getBytes(ref(ouv2, 'expenses/O/e-ok/1.jpg')), false);
await t('secrétaire lit le ticket', getBytes(ref(sec, 'expenses/O/e-ok/1.jpg')), true);
await t('auteur NE remplace PAS un ticket validé', up(ouv, 'expenses/O/e-ok/1.jpg', 'image/jpeg'), false);
await t('auteur NE supprime PAS un ticket validé', deleteObject(ref(ouv, 'expenses/O/e-ok/1.jpg')), false);
await t('auteur supprime un ticket à traiter', deleteObject(ref(ouv, 'expenses/O/e-new/1.jpg')), true);
await t('cachet : patron après mot de passe', up(adminFrais, 'parametres/cachet.jpg', 'image/jpeg'), true);
await t('cachet : patron connexion ancienne refusé', up(adminVieux, 'parametres/cachet.jpg', 'image/jpeg'), false);
await t('cachet : ouvrier refusé', up(st('O', { role: 'ouvrier', auth_time: now }), 'parametres/cachet.jpg', 'image/jpeg'), false);
await t('cachet : PDF refusé', up(adminFrais, 'parametres/cachet.jpg', 'application/pdf'), false);
await t('N1 : cachet refusé depuis une session de la montre', up(st('A', { role: 'admin', auth_time: now, montre: true, firebase: { sign_in_provider: 'custom' } }), 'parametres/cachet.jpg', 'image/jpeg'), false);
await t('cachet : jamais supprimé', deleteObject(ref(adminFrais, 'parametres/cachet.jpg')), false);
await t('photo d’événement signée', up(ouv, 'evenements/ev1/photos/O-1.jpg', 'image/jpeg', 'O'), true);
await t('PDF refusé dans les photos d’événement', up(ouv, 'evenements/ev1/photos/O-2.pdf', 'application/pdf', 'O'), false);
await t('autre ouvrier NE remplace PAS la photo d’événement', up(ouv2, 'evenements/ev1/photos/O-1.jpg', 'image/jpeg', 'O2'), false);
await t('photo de commande signée', up(ouv, 'commandes/k1/photos/O-1.jpg', 'image/jpeg', 'O'), true);
await t('PDF refusé dans les photos de commande', up(ouv, 'commandes/k1/photos/O-2.pdf', 'application/pdf', 'O'), false);
await t('équipe voit la photo d’événement', getBytes(ref(sec, 'evenements/ev1/photos/O-1.jpg')), true);
await t('anonyme ne voit pas la photo d’événement', getBytes(ref(anon, 'evenements/ev1/photos/O-1.jpg')), false);
await t('chemin inconnu refusé', up(adminFrais, 'autre/x.jpg', 'image/jpeg', 'A'), false);
await t('technicien lit son décompte Excel', getBytes(ref(ouv, 'heures/O/decompte-2026-2027.xlsx')), true);
await t('collègue NE lit PAS le décompte Excel', getBytes(ref(ouv2, 'heures/O/decompte-2026-2027.xlsx')), false);
await t('secrétaire lit le décompte Excel', getBytes(ref(sec, 'heures/O/decompte-2026-2027.xlsx')), true);
await t('personne n’écrit le décompte (serveur seul)', up(ouv, 'heures/O/decompte-2026-2027.xlsx', 'application/pdf', 'O'), false);
// Captures des signalements (bug, modification)
await t('technicien joint une capture à son signalement', up(ouv, 'retours/O/r1.jpg', 'image/jpeg', 'O'), true);
await t('technicien relit sa capture', getBytes(ref(ouv, 'retours/O/r1.jpg')), true);
await t('patron lit la capture', getBytes(ref(adminFrais, 'retours/O/r1.jpg')), true);
await t('secrétaire NE lit PAS la capture', getBytes(ref(sec, 'retours/O/r1.jpg')), false);
await t('collègue NE lit PAS la capture', getBytes(ref(ouv2, 'retours/O/r1.jpg')), false);
await t('collègue NE dépose PAS chez un autre', up(ouv2, 'retours/O/r2.jpg', 'image/jpeg', 'O2'), false);
await t('PDF refusé comme capture', up(ouv, 'retours/O/r3.pdf', 'application/pdf', 'O'), false);
await t('auteur renvoie sa capture (nouvel essai)', up(ouv, 'retours/O/r1.jpg', 'image/jpeg', 'O'), true);
await t('patron NE remplace PAS la capture', up(adminFrais, 'retours/O/r1.jpg', 'image/jpeg', 'A'), false);
await t('auteur NE supprime PAS la capture', deleteObject(ref(ouv, 'retours/O/r1.jpg')), false);
await t('patron supprime la capture', deleteObject(ref(adminFrais, 'retours/O/r1.jpg')), true);
await t('technicien met sa photo de profil', up(ouv, 'users/O/photo.jpg', 'image/jpeg', 'O'), true);
await t('collègue voit la photo de profil', getBytes(ref(ouv2, 'users/O/photo.jpg')), true);
await t('collègue NE remplace PAS la photo', up(ouv2, 'users/O/photo.jpg', 'image/jpeg', 'O2'), false);
await t('photo de profil en PNG refusée (JPEG seulement)', up(ouv, 'users/O/photo.jpg', 'image/png', 'O'), false);
await t('photo non signée refusée', up(ouv, 'users/O/photo.jpg', 'image/jpeg'), false);
await t('collègue NE retire PAS la photo', deleteObject(ref(ouv2, 'users/O/photo.jpg')), false);
await t('technicien retire sa photo', deleteObject(ref(ouv, 'users/O/photo.jpg')), true);
await t('anonyme NE lit PAS les photos', getBytes(ref(anon, 'users/O/photo.jpg')), false);
// Compte désactivé ou rôle retiré : jeton encore valable (1 h), accès coupé tout de suite
await t('secrétaire désactivée NE lit PAS un PDF', getBytes(ref(desactivee, 'reports/r1/attestation.pdf')), false);
await t('secrétaire désactivée NE supprime PAS un PDF', deleteObject(ref(desactivee, 'reports/r1/attestation.pdf')), false);
await t('rôle retiré : ancien jeton secrétaire NE supprime PAS', deleteObject(ref(roleRetire, 'reports/r1/attestation.pdf')), false);
// Envois temporaires (lecture d'un bon, d'une facture) : comptes de l'équipe seulement
await t('technicien envoie un fichier à lire', up(ouv, 'uploads/O/x.pdf', 'application/pdf'), true);
await t('compte sans rôle N’envoie PAS dans uploads', up(st('N', {}), 'uploads/N/x.pdf', 'application/pdf'), false);
await t('compte désactivé N’envoie PAS dans uploads', up(desactivee, 'uploads/D/x.pdf', 'application/pdf'), false);
// F36 : personne ne prend la place d'un fichier attendu chez un collègue
await env.withSecurityRulesDisabled(async (c) => {
  const f = c.firestore();
  await setDoc(doc(f, 'workOrders/w-o2'), { createdBy: 'O2', assignedTo: ['O3'] });
  await setDoc(doc(f, 'workOrders/w-o'), { createdBy: 'O', assignedTo: [] });
  await setDoc(doc(f, 'workOrders/w-equipe'), { createdBy: 'A', assignedTo: ['O'] });
  await setDoc(doc(f, 'reports/r-brouillon'), { status: 'brouillon', authorId: 'O' });
  await setDoc(doc(f, 'reports/r-valide'), { status: 'finalise', authorId: 'O' });
  for (const id of ['r-brouillon', 'r-valide'])
    await uploadBytes(ref(c.storage(), `reports/${id}/photos/avant-O-9.jpg`), data, { contentType: 'image/jpeg', customMetadata: { uploadedBy: 'O' } });
});
await t('F36 : NE dépose PAS à la place de la photo d’un collègue', up(ouv, 'reports/r9/photos/avant-O2-1.jpg', 'image/jpeg', 'O'), false);
await t('F36 : ni en ajoutant son id ailleurs dans le nom', up(ouv, 'reports/r9/photos/avant-O2-O-1.jpg', 'image/jpeg', 'O'), false);
await t('F36 : NE dépose PAS de faux PDF dans un document', up(ouv, 'reports/r9/Attestation - Dupont.pdf', 'application/pdf', 'O'), false);
await t('F36 : NE dépose PAS dans le bon d’un autre', up(ouv, 'sources/w-o2/O-bt.pdf', 'application/pdf', 'O'), false);
await t('F36 : créateur du bon joint son PDF', up(ouv, 'sources/w-o/O-bt.pdf', 'application/pdf', 'O'), true);
await t('F36 : NE prend PAS la place du fichier d’un collègue', up(ouv, 'sources/w-equipe/O2-bt.pdf', 'application/pdf', 'O'), false);
await t('F36 : technicien prévu joint le PDF', up(ouv, 'sources/w-equipe/O-bt.pdf', 'application/pdf', 'O'), true);
await t('F36 : bon pas encore arrivé au serveur (créé sans réseau)', up(ouv, 'sources/w-pas-encore/O-bt.pdf', 'application/pdf', 'O'), true);
await t('F36 : secrétaire joint le PDF de tout bon', up(sec, 'sources/w-o2/bt.pdf', 'application/pdf', 'S'), true);
await t('photo d’un brouillon renvoyée (nouvel essai)', up(ouv, 'reports/r-brouillon/photos/avant-O-9.jpg', 'image/jpeg', 'O'), true);
await t('photo NON remplacée après validation', up(ouv, 'reports/r-valide/photos/avant-O-9.jpg', 'image/jpeg', 'O'), false);
await t('F35 : technicien NE dépose PAS dans les documents de l’annuaire', up(ouv, 'annuaire/x/faux.pdf', 'application/pdf', 'O'), false);
await t('F35 : secrétaire dépose dans l’annuaire', up(sec, 'annuaire/x/devis.pdf', 'application/pdf', 'S'), true);
// PDF avec des prix (devis, BPU) : bureau seul
await env.withSecurityRulesDisabled(async (c) => {
  for (const p of ['reports/r1/Devis_Parc_Dupont.pdf', 'annuaire-bureau/x/bpu.pdf', 'annuaire/x/BT-1.pdf'])
    await uploadBytes(ref(c.storage(), p), data, { contentType: 'application/pdf' });
});
await t('technicien NE lit PAS le PDF d’un devis', getBytes(ref(ouv, 'reports/r1/Devis_Parc_Dupont.pdf')), false);
await t('secrétaire lit le PDF d’un devis', getBytes(ref(sec, 'reports/r1/Devis_Parc_Dupont.pdf')), true);
await t('technicien lit les photos d’un document', getBytes(ref(ouv2, 'reports/r2/photos/avant-O-1.jpg')), true);
await t('technicien NE lit PAS le BPU de l’annuaire', getBytes(ref(ouv, 'annuaire-bureau/x/bpu.pdf')), false);
await t('secrétaire lit le BPU de l’annuaire', getBytes(ref(sec, 'annuaire-bureau/x/bpu.pdf')), true);
await t('technicien lit un BT de l’annuaire', getBytes(ref(ouv, 'annuaire/x/BT-1.pdf')), true);
console.log(r.map((x) => x.join(' · ')).join('\n'));
await env.cleanup();
process.exit(r.some((x) => x[0] !== 'OK') ? 1 : 0);
