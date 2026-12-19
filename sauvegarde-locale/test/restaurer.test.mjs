import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";

import { cheminRestaure } from "../src/copie.mjs";

test("cheminRestaure garde chaque fichier dans son dossier", () => {
  const sortie = join("/tmp", "restauration");
  assert.equal(cheminRestaure(sortie, "fichiers", "reports/r1/a.pdf"), join(sortie, "fichiers", "reports/r1/a.pdf"));
  // Un nom d'objet piégé ne sort pas de fichiers/ (ni vers comptes/, ni vers base/)
  assert.throws(() => cheminRestaure(sortie, "fichiers", "uploads/x/../../../comptes/a.json"));
  assert.throws(() => cheminRestaure(sortie, "fichiers", "../base/x"));
  assert.throws(() => cheminRestaure(sortie, "fichiers", "/etc/passwd"));
  // Ni vers fichiers/comptes/ (exports de comptes) ni vers le fichier d'un autre
  assert.throws(() => cheminRestaure(sortie, "fichiers", "uploads/x/../../comptes/2099-01-01.json"));
  assert.throws(() => cheminRestaure(sortie, "fichiers", "uploads/x/..\\..\\comptes\\a.json"));
  assert.throws(() => cheminRestaure(sortie, "fichiers", "uploads/x//a.pdf"));
  assert.equal(cheminRestaure(sortie, "fichiers", "reports/r1/a..b é.pdf"), join(sortie, "fichiers", "reports/r1/a..b é.pdf"));
});
