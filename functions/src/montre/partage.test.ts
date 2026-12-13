import * as fs from "node:fs";
import * as path from "node:path";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { genererPartage, DEST } = require("../../scripts/partage.js") as {
  genererPartage: () => Record<string, string>;
  DEST: string;
};

it("src/partage est à jour avec l'appli (sinon : node scripts/partage.js)", () => {
  const attendu = genererPartage();
  const presents = fs.readdirSync(DEST).sort();
  expect(presents).toEqual(Object.keys(attendu).sort());
  for (const [nom, contenu] of Object.entries(attendu)) {
    expect(fs.readFileSync(path.join(DEST, nom), "utf8")).toBe(contenu);
  }
});
