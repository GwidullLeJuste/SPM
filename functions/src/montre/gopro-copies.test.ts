import { readFileSync } from "node:fs";
import { join } from "node:path";

/** Liaison Bluetooth de la GoPro : l'iPhone et la montre ont chacun leur copie. */
it.each(["Camera.swift", "Protocole.swift"])("%s : même fichier sur iPhone et montre", (f) => {
  const lire = (dossier: string) => readFileSync(join(__dirname, "../../../app", dossier, f), "utf8");
  expect(lire("targets/montre")).toBe(lire("modules/spm-gopro/ios"));
});
