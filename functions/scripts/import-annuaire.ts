/**
 * Import ponctuel de l'« Annuaire SPM » existant (page HTML avec `const DATA=[...]`)
 * dans Firestore (contacts/{id}) et Storage (annuaire/{contactId}/{fichier}.pdf).
 *
 * Prérequis :
 *   1. gcloud auth application-default login   (Application Default Credentials)
 *   2. Variables : GCLOUD_PROJECT (ou GOOGLE_CLOUD_PROJECT) et FIREBASE_STORAGE_BUCKET
 *      (ex. mon-projet.firebasestorage.app).
 *
 * Utilisation (depuis le dossier functions/) :
 *   npx -y tsx scripts/import-annuaire.ts <chemin/index.html> <chemin/dossier-docs> --dry-run
 *   GCLOUD_PROJECT=<id> FIREBASE_STORAGE_BUCKET=<bucket> \
 *     npx -y tsx scripts/import-annuaire.ts <chemin/index.html> <chemin/dossier-docs>
 *
 * Le champ « f » des documents (ex. « docs/BT-2026-124537.pdf ») est cherché dans
 * <dossier-docs>/docs/BT-2026-124537.pdf puis <dossier-docs>/BT-2026-124537.pdf.
 *
 * Relançable sans risque : identifiants déterministes (slug cat + nom + ville), fusion sans
 * doublon avec les fiches existantes (y compris celles créées par les triggers), fichiers déjà
 * présents dans Storage non renvoyés. Les attestations ne sont jamais importées.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import type { Contact } from '../src/partage/models';
import { findMatch, mergeContact } from '../src/annuaire/helpers';
import { basename, buildImport, extractData, formatSummary, type PlannedUpload } from '../src/annuaire/importer';

function usage(msg?: string): never {
  if (msg) console.error(`Erreur : ${msg}\n`);
  console.error('Utilisation : npx -y tsx scripts/import-annuaire.ts <index.html> <dossier-docs> [--dry-run]');
  process.exit(1);
}

function localFileFor(docsDir: string, f: string): string | null {
  const candidates = [join(docsDir, f), join(docsDir, basename(f))];
  return candidates.find((p) => existsSync(p)) ?? null;
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const [htmlPath, docsDirArg] = args.filter((a) => !a.startsWith('--'));
  if (!htmlPath || !docsDirArg) usage();
  if (!existsSync(htmlPath)) usage(`fichier introuvable : ${htmlPath}`);
  const docsDir = resolve(docsDirArg);

  const entries = extractData(readFileSync(htmlPath, 'utf8'));
  const now = Date.now();
  const result = buildImport(entries, now);

  // Documents dont le PDF est absent localement : retirés des fiches (storagePath obligatoire).
  const missing = new Set<string>();
  const local = new Map<string, string>();
  for (const u of result.uploads) {
    const p = localFileFor(docsDir, u.sourceFile);
    if (p) local.set(u.storagePath, p);
    else missing.add(u.storagePath);
  }
  const missingFiles = result.uploads.filter((u) => missing.has(u.storagePath)).map((u) => u.sourceFile);
  for (const c of result.contacts) c.docs = c.docs.filter((d) => !missing.has(d.storagePath));
  const uploads: PlannedUpload[] = result.uploads.filter((u) => !missing.has(u.storagePath));

  console.log(`Entrées lues : ${entries.length}`);
  console.log(formatSummary({ ...result, uploads }, { missingFiles }));

  if (dryRun) {
    console.log('\n--dry-run : rien n\'a été écrit.');
    return;
  }

  const projectId = process.env.GCLOUD_PROJECT || process.env.GOOGLE_CLOUD_PROJECT;
  const storageBucket = process.env.FIREBASE_STORAGE_BUCKET;
  if (!projectId) usage('variable GCLOUD_PROJECT manquante.');
  if (!storageBucket) usage('variable FIREBASE_STORAGE_BUCKET manquante.');
  initializeApp({ credential: applicationDefault(), projectId, storageBucket });
  const db = getFirestore();
  const bucket = getStorage().bucket();

  // 1. Envoi des PDF (sautés s'ils existent déjà).
  let sent = 0;
  for (const u of uploads) {
    const file = bucket.file(u.storagePath);
    const [exists] = await file.exists();
    if (exists) continue;
    await bucket.upload(local.get(u.storagePath)!, {
      destination: u.storagePath,
      contentType: 'application/pdf',
      metadata: { cacheControl: 'private, max-age=3600' },
    });
    sent++;
  }
  console.log(`PDF envoyés : ${sent} (déjà présents : ${uploads.length - sent})`);

  // 2. Fusion avec les fiches existantes (créées par un import précédent ou par les triggers).
  const existingSnap = await db.collection('contacts').get();
  const existing = existingSnap.docs.map((d) => ({ ...(d.data() as Contact), id: d.id }));
  const idMap = new Map<string, string>();
  const targets = result.contacts.map((c) => {
    const byId = existing.find((e) => e.id === c.id);
    const match =
      (byId && findMatch([byId], c) ? byId : null) ??
      findMatch(existing, { cat: c.cat, nom: c.nom, ville: c.ville, bailleur: c.bailleur, residence: c.residence });
    idMap.set(c.id, match?.id ?? c.id);
    return { contact: c, existing: match };
  });

  let created = 0;
  let updated = 0;
  let unchanged = 0;
  let batch = db.batch();
  let pending = 0;
  for (const { contact, existing: ex } of targets) {
    const id = idMap.get(contact.id)!;
    const { id: _id, createdAt: _c, updatedAt: _u, searchText: _s, ...patch } = contact;
    if (patch.residenceContactId) patch.residenceContactId = idMap.get(patch.residenceContactId) ?? patch.residenceContactId;
    const { contact: merged, changed } = mergeContact(ex, id, patch, now);
    if (!changed) {
      unchanged++;
      continue;
    }
    if (ex) updated++;
    else created++;
    batch.set(db.collection('contacts').doc(id), merged);
    if (++pending >= 400) {
      await batch.commit();
      batch = db.batch();
      pending = 0;
    }
  }
  if (pending) await batch.commit();
  console.log(`Fiches créées : ${created}, mises à jour : ${updated}, inchangées : ${unchanged}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
