/**
 * Donne (ou retire) l'accès aux plantages de l'appli à UN compte : Ludwig seul.
 * Pose le custom claim { voitPlantages: true } (les autres claims sont gardés). Ni l'appli
 * ni les fonctions ne peuvent le poser : seul ce script, lancé avec les droits du projet.
 *
 * Prérequis : gcloud auth application-default login (compte avec les droits Firebase Auth).
 * Utilisation (depuis functions/) :
 *   npx -y tsx scripts/voit-plantages.ts <email> --project <id-projet>
 *   npx -y tsx scripts/voit-plantages.ts <email> --project <id-projet> --retirer
 * Ensuite : se déconnecter puis se reconnecter dans l'appli (nouveau jeton).
 */
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

async function main() {
  const args = process.argv.slice(2);
  let projectId = process.env.GOOGLE_CLOUD_PROJECT || process.env.GCLOUD_PROJECT;
  const i = args.indexOf('--project');
  if (i >= 0) {
    projectId = args[i + 1];
    args.splice(i, 2);
  }
  const r = args.indexOf('--retirer');
  const retirer = r >= 0;
  if (retirer) args.splice(r, 1);
  const email = (args[0] ?? '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !projectId) {
    console.error('Utilisation : npx -y tsx scripts/voit-plantages.ts <email> --project <id-projet> [--retirer]');
    process.exit(1);
  }
  initializeApp({ credential: applicationDefault(), projectId });
  const auth = getAuth();
  const user = await auth.getUserByEmail(email);
  const claims: Record<string, unknown> = { ...(user.customClaims ?? {}) };
  if (retirer) delete claims.voitPlantages;
  else claims.voitPlantages = true;
  await auth.setCustomUserClaims(user.uid, claims);
  // Autres comptes qui l'auraient encore (il ne doit y en avoir qu'un)
  const autres: string[] = [];
  let page: string | undefined;
  do {
    const l = await auth.listUsers(1000, page);
    for (const u of l.users)
      if (u.uid !== user.uid && u.customClaims?.voitPlantages === true) autres.push(u.email ?? u.uid);
    page = l.pageToken;
  } while (page);
  console.log(`${email} : plantages ${retirer ? 'retirés' : 'visibles'}. Se reconnecter dans l'appli.`);
  if (autres.length) console.warn(`Attention, autres comptes avec l'accès : ${autres.join(', ')}`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
