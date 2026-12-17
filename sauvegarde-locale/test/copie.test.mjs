import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { FichierAbime, chiffrer, dechiffrer, cleDepuisMotDePasse, nouveauSel } from "../src/chiffrement.mjs";
import {
  cheminCopie,
  copierBase,
  copierFichiers,
  dernierExportComplet,
  ouvrirDestination,
  sourceDossier,
  verifierDestination,
} from "../src/copie.mjs";
import { etatGlobal } from "../src/compte-rendu.mjs";

const MDP = "un mot de passe assez long";
const md5 = (b) => createHash("md5").update(b).digest("base64");

function fausseSource(contenus) {
  const telechargements = [];
  return {
    telechargements,
    contenus,
    async lister() {
      return Object.entries(contenus).map(([nom, d]) => ({ nom, md5: md5(d), taille: d.length, maj: null }));
    },
    async telecharger(nom) {
      telechargements.push(nom);
      return contenus[nom];
    },
  };
}

async function dossierVide() {
  return mkdtemp(join(tmpdir(), "spm-sauv-"));
}

test("chiffrement : aller-retour, et un octet modifié est détecté", () => {
  const cle = cleDepuisMotDePasse(MDP, nouveauSel());
  const paquet = chiffrer(cle, Buffer.from("Mme Dupont, 3 rue X"));
  assert.equal(dechiffrer(cle, paquet).toString(), "Mme Dupont, 3 rue X");
  assert.ok(!paquet.includes(Buffer.from("Dupont")));
  paquet[paquet.length - 1] ^= 1;
  assert.throws(() => dechiffrer(cle, paquet), FichierAbime);
});

test("mot de passe trop court refusé, mauvais mot de passe refusé à l'ouverture", async () => {
  assert.throws(() => cleDepuisMotDePasse("court", nouveauSel()));
  const racine = await dossierVide();
  await ouvrirDestination(racine, MDP);
  await assert.rejects(ouvrirDestination(racine, "un autre mot de passe long"), FichierAbime);
});

test("fichiers : copie chiffrée dans chaque disque, un seul téléchargement, rien en clair", async () => {
  const source = fausseSource({
    "reports/r1/bon.pdf": Buffer.from("PDF du bon Dupont"),
    "sauvegardes/copie-locale/x.json": Buffer.from("{}"),
  });
  const d1 = await ouvrirDestination(await dossierVide(), MDP);
  const d2 = await ouvrirDestination(await dossierVide(), MDP);
  const bilan = await copierFichiers(source, [d1, d2]);
  assert.deepEqual(bilan, { total: 1, copies: 1, erreurs: [] });
  assert.deepEqual(source.telechargements, ["reports/r1/bon.pdf"]);
  for (const d of [d1, d2]) {
    const v = d.index.fichiers["reports/r1/bon.pdf"][0];
    const brut = await readFile(cheminCopie(d, v.f));
    assert.ok(!brut.includes(Buffer.from("Dupont")));
    assert.equal(dechiffrer(d.cle, brut).toString(), "PDF du bon Dupont");
  }
});

test("fichiers : rien de nouveau = rien téléchargé ; modifié = nouvelle version, l'ancienne reste", async () => {
  const racine = await dossierVide();
  const source = fausseSource({ "reports/r1/bon.pdf": Buffer.from("v1") });
  await copierFichiers(source, [await ouvrirDestination(racine, MDP)]);
  source.telechargements.length = 0;
  let d = await ouvrirDestination(racine, MDP);
  assert.equal((await copierFichiers(source, [d])).copies, 0);
  assert.equal(source.telechargements.length, 0);

  source.contenus["reports/r1/bon.pdf"] = Buffer.from("v2");
  d = await ouvrirDestination(racine, MDP);
  await copierFichiers(source, [d]);
  delete source.contenus["reports/r1/bon.pdf"];
  d = await ouvrirDestination(racine, MDP);
  await copierFichiers(source, [d]);
  const versions = d.index.fichiers["reports/r1/bon.pdf"];
  assert.equal(versions.length, 2);
  assert.equal(dechiffrer(d.cle, await readFile(cheminCopie(d, versions[0].f))).toString(), "v1");
  assert.deepEqual(await verifierDestination(d), []);
});

test("fichiers : téléchargement abîmé (md5) signalé et non copié", async () => {
  const source = fausseSource({ "a.pdf": Buffer.from("ok") });
  source.telecharger = async () => Buffer.from("abîmé");
  const d = await ouvrirDestination(await dossierVide(), MDP);
  const bilan = await copierFichiers(source, [d]);
  assert.equal(bilan.copies, 0);
  assert.equal(bilan.erreurs.length, 1);
  assert.equal(d.index.fichiers["a.pdf"], undefined);
});

test("vérification : un fichier abîmé sur le disque est repéré", async () => {
  const d = await ouvrirDestination(await dossierVide(), MDP);
  await copierFichiers(fausseSource({ "a.pdf": Buffer.from("contenu") }), [d]);
  const chemin = cheminCopie(d, d.index.fichiers["a.pdf"][0].f);
  const brut = await readFile(chemin);
  brut[10] ^= 0xff;
  await writeFile(chemin, brut);
  assert.deepEqual(await verifierDestination(d), ["a.pdf"]);
});

test("base : dernier export complet seulement, et on n'en garde que N", async () => {
  const exportDe = (id, complet = true) => ({
    [`${id}/all_namespaces/all_kinds/output-0`]: Buffer.from(`donnees ${id}`),
    ...(complet ? { [`${id}/${id}.overall_export_metadata`]: Buffer.from("meta") } : {}),
  });
  const contenus = { ...exportDe("2026-12-01T01:00:00_1"), ...exportDe("2026-12-03T01:00:00_3", false) };
  assert.equal(
    dernierExportComplet(Object.keys(contenus).map((nom) => ({ nom }))),
    "2026-12-01T01:00:00_1",
  );
  const racine = await dossierVide();
  const source = fausseSource(contenus);
  let d = await ouvrirDestination(racine, MDP);
  assert.equal((await copierBase(source, [d], 2)).copie, true);
  Object.assign(contenus, exportDe("2026-12-02T01:00:00_2"), exportDe("2026-12-04T01:00:00_4"));
  d = await ouvrirDestination(racine, MDP);
  await copierBase(source, [d], 2);
  d = await ouvrirDestination(racine, MDP);
  assert.equal((await copierBase(source, [d], 2)).copie, false);
  assert.deepEqual(d.index.bases.map((b) => b.id), ["2026-12-01T01:00:00_1", "2026-12-04T01:00:00_4"]);
  const dossiers = await readdir(join(d.dossier, "base"));
  assert.equal(dossiers.length, 2);
});

test("état global du compte rendu", () => {
  const sansErreur = { erreurs: [] };
  assert.equal(etatGlobal([{ etat: "ok" }, { etat: "ok" }], sansErreur, sansErreur), "ok");
  assert.equal(etatGlobal([{ etat: "ok" }, { etat: "absente" }], sansErreur, sansErreur), "partiel");
  assert.equal(etatGlobal([{ etat: "absente" }], sansErreur, sansErreur), "echec");
  assert.equal(etatGlobal([{ etat: "ok" }], { erreurs: ["x"] }, sansErreur), "partiel");
});

test("comptes : seules les copies comptes/ du bucket de la base sont recopiées, chiffrées", async () => {
  const source = fausseSource({
    "comptes/20261217T004500Z.json": Buffer.from('{"users":[]}'),
    "2026-12-17T01:00:00_1/all_namespaces/output-0": Buffer.from("export"),
  });
  const dest = await ouvrirDestination(await dossierVide(), MDP);
  const bilan = await copierFichiers(sourceDossier(source, "comptes/"), [dest]);
  assert.equal(bilan.total, 1);
  assert.equal(bilan.copies, 1);
  assert.deepEqual(Object.keys(dest.index.fichiers), ["comptes/20261217T004500Z.json"]);
  const v = dest.index.fichiers["comptes/20261217T004500Z.json"][0];
  const brut = await readFile(cheminCopie(dest, v.f));
  assert.ok(!brut.toString("latin1").includes("users"));
  assert.equal(dechiffrer(dest.cle, brut).toString(), '{"users":[]}');
});
