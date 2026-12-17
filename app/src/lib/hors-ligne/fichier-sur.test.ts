import { ecrireSur, lireSur, type FsSimple } from "./fichier-sur";

/** Faux disque en mémoire ; `panne` fait échouer l'écriture suivante. */
function disque(init: Record<string, string> = {}) {
  const f = new Map(Object.entries(init));
  let panne = false;
  const fs: FsSimple = {
    existe: (n) => f.has(n),
    lireTexte: async (n) => f.get(n) ?? "",
    ecrireTexte: async (n, t) => {
      if (panne) throw new Error("disque plein");
      f.set(n, t);
    },
    deplacer: (de, vers) => {
      const v = f.get(de);
      if (v === undefined) throw new Error("absent");
      f.delete(de);
      f.set(vers, v);
    },
  };
  return { f, fs, casser: () => (panne = true) };
}

describe("fichier sûr", () => {
  it("écrit à côté puis remplace, garde la version d'avant", async () => {
    const { f, fs } = disque();
    await ecrireSur(fs, "file.json", "[1]");
    await ecrireSur(fs, "file.json", "[1,2]");
    expect(f.get("file.json")).toBe("[1,2]");
    expect(f.get("file.json.bak")).toBe("[1]");
    expect(f.has("file.json.tmp")).toBe(false);
    expect(await lireSur(fs, "file.json")).toEqual({ valeur: [1, 2], etat: "ok" });
  });

  it("écriture ratée : le fichier d'avant est intact et l'erreur remonte", async () => {
    const { f, fs, casser } = disque({ "file.json": "[1]" });
    casser();
    await expect(ecrireSur(fs, "file.json", "[1,2]")).rejects.toThrow();
    expect(f.get("file.json")).toBe("[1]");
  });

  it("fichier illisible : relu dans la copie, et mis de côté sans être écrasé", async () => {
    const { f, fs } = disque({ "file.json": "[1,2", "file.json.bak": "[1]" });
    expect(await lireSur(fs, "file.json", 42)).toEqual({ valeur: [1], etat: "secours" });
    expect(f.get("file.json.illisible-42")).toBe("[1,2");
    await ecrireSur(fs, "file.json", "[3]");
    expect(f.get("file.json.illisible-42")).toBe("[1,2");
    expect(f.get("file.json.bak")).toBe("[1]");
  });

  it("fichier et copie illisibles : signalé, rien d'écrasé", async () => {
    const { f, fs } = disque({ "file.json": "{", "file.json.bak": "[" });
    expect(await lireSur(fs, "file.json", 7)).toEqual({ valeur: undefined, etat: "illisible" });
    expect(f.get("file.json.illisible-7")).toBe("{");
  });

  it("arrêt entre deux étapes (fichier absent, copie présente)", async () => {
    const { fs } = disque({ "file.json.bak": "[1]", "file.json.tmp": "[1,2]" });
    expect(await lireSur(fs, "file.json")).toEqual({ valeur: [1], etat: "secours" });
  });

  it("rien de gardé", async () => {
    expect(await lireSur(disque().fs, "file.json")).toEqual({ valeur: undefined, etat: "absent" });
  });
});
