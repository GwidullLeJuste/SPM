/** Documents sur la montre : liste, relecture selon le rôle, envoi au bailleur. */
type Doc = Record<string, unknown>;
const base = new Map<string, Doc>();
const fichiers = new Set<string>();
const instantane = (c: string) => {
  const d = base.get(c);
  return { exists: !!d, id: c.split("/").pop()!, data: () => d && structuredClone(d) };
};
type Filtre = (d: Doc) => boolean;
const collection = (col: string, ok: Filtre = () => true): object => {
  const suite = {
    doc: (id: string) => ({
      chemin: `${col}/${id}`,
      get: async () => instantane(`${col}/${id}`),
      collection: (c: string) => collection(`${col}/${id}/${c}`),
    }),
    where: (k: string, op: string, v: unknown) =>
      collection(col, (d) => ok(d) && (op === "==" ? d[k] === v : (d[k] as number) >= (v as number))),
    orderBy: () => suite,
    select: () => suite,
    get: async () => ({
      docs: [...base.keys()]
        .filter((c) => c.startsWith(`${col}/`) && !c.slice(col.length + 1).includes("/") && ok(base.get(c)!))
        .map(instantane),
    }),
  };
  return suite;
};
jest.mock("firebase-admin/firestore", () => ({
  getFirestore: () => ({
    collection: (c: string) => collection(c),
    runTransaction: async (f: (t: unknown) => Promise<unknown>) =>
      f({
        get: (r: { get: () => unknown }) => r.get(),
        update: (r: { chemin: string }, v: Doc) => base.set(r.chemin, { ...base.get(r.chemin), ...v }),
      }),
  }),
}));
jest.mock("firebase-admin/storage", () => ({
  getStorage: () => ({ bucket: () => ({ file: (c: string) => ({ exists: async () => { if (c === "panne") throw new Error("panne"); return [fichiers.has(c)]; } }) }) }),
}));

import { Perimee, type Moi } from "./attestation";
import { lireDocuments, traiterDocuments } from "./documents";

const NOW = Date.UTC(2026, 11, 25, 8);
const tech: Moi = { uid: "t1", role: "ouvrier", nom: "Tech" };
const bureau: Moi = { uid: "s1", role: "secretaire", nom: "Bureau" };
const faire = (d: object, qui: Moi) => {
  const l = lireDocuments(d);
  if (!l) throw new Error("mal formée");
  return traiterDocuments(l, qui) as Promise<Record<string, never>>;
};
const attestation = {
  type: "attestation", status: "finalise", numeroBon: "B1", residence: "Les Pins", locataire: { nom: "Mme Test" },
  adresse: { rue: "1 rue A", ville: "Nice" }, dateIntervention: "2026-12-24", constat: "Volet bloqué",
  travauxRealises: "Tablier changé", lignes: [{ code: "ME2", designation: "Tablier", quantite: 1, prixUnitaireHT: 987.65 }],
  totalHT: 987.65, authorId: "t1", contenuPar: "t1", createdAt: NOW - 1000, updatedAt: NOW - 500,
};

beforeAll(() => void jest.useFakeTimers({ now: NOW }));
afterAll(() => void jest.useRealTimers());
beforeEach(() => {
  base.clear();
  fichiers.clear();
  base.set("reports/a", { ...attestation });
});

test("demandes mal formées refusées", () => {
  for (const d of [
    null, {}, { type: "liste" }, { type: "liste", genre: "facture" }, { type: "lire", id: "a/b" },
    { type: "envoi", id: "a", envoye: true }, { type: "envoi", id: "a", envoye: "oui", version: 1 },
    { type: "envoi", id: "a", envoye: true, version: NaN },
  ])
    expect(lireDocuments(d)).toBeNull();
});

test("liste : à envoyer d'abord pour le bureau, brouillons d'abord pour le technicien, un an au plus", async () => {
  base.set("reports/b", { ...attestation, status: "brouillon" });
  base.set("reports/vieux", { ...attestation, createdAt: NOW - 400 * 86_400_000 });
  base.set("reports/d", { ...attestation, type: "devis", numeroDevis: "D12" });
  const titres = async (qui: Moi) =>
    (await faire({ type: "liste", genre: "attestation" }, qui)).groupes as unknown as { id: string; total: number }[];
  expect((await titres(bureau)).map((g) => [g.id, g.total])).toEqual([["a-envoyer", 1], ["brouillons", 1]]);
  expect((await titres(tech)).map((g) => g.id)).toEqual(["brouillons", "a-envoyer"]);
  expect(JSON.stringify(await faire({ type: "liste", genre: "devis" }, bureau))).toContain("Devis D12 · 24/12/2026");
});

test("relire : tout le contenu, jamais de prix, bouton pour le bureau seulement", async () => {
  const lu = await faire({ type: "lire", id: "a" }, bureau);
  expect(lu).toMatchObject({ titre: "Mme Test", etat: "À envoyer au bailleur", action: "envoyer", surGopro: 0 });
  expect(JSON.stringify(lu)).toContain("1 × ME2 Tablier");
  expect(JSON.stringify(lu)).not.toContain("987");
  expect(await faire({ type: "lire", id: "a" }, tech)).toMatchObject({ action: "" });
  await expect(faire({ type: "lire", id: "z" }, tech)).rejects.toThrow("introuvable");
});

test("le technicien relit sa version, pas les retouches du bureau", async () => {
  base.set("reports/a/versions/v", { savedBy: "t1", motif: "validation", savedAt: NOW - 600, data: { ...attestation } });
  base.set("reports/a", { ...attestation, constat: "Changé au bureau", contenuPar: "s1", aRenvoyer: { motif: "Secret", le: 1 } });
  const sien = JSON.stringify(await faire({ type: "lire", id: "a" }, tech));
  expect(sien).toContain("Volet bloqué");
  expect(sien).not.toMatch(/Changé au bureau|Secret/);
  expect(JSON.stringify(await faire({ type: "lire", id: "a" }, bureau))).toMatch(/Changé au bureau/);
});

test("photos encore sur la GoPro signalées avant l'envoi", async () => {
  const photos = ["1", "2"].map((n) => ({ path: `reports/a/${n}.jpg`, kind: "avant", gopro: `100GOPRO/${n}.JPG` }));
  base.set("reports/a", { ...attestation, photos: [...photos, { path: "reports/a/3.jpg", kind: "avant" }, { path: "panne", kind: "avant", gopro: "100GOPRO/9.JPG" }] });
  fichiers.add("reports/a/1.jpg");
  expect(await faire({ type: "lire", id: "a" }, bureau)).toMatchObject({ surGopro: 1 });
});

test("marquer envoyé puis annuler ; jamais par un technicien, sur un brouillon ou une version dépassée", async () => {
  const envoi = { type: "envoi", id: "a", envoye: true, version: NOW - 500 };
  await expect(faire(envoi, tech)).rejects.toThrow("bureau");
  await expect(faire({ ...envoi, version: 1 }, bureau)).rejects.toThrow(Perimee);
  base.set("reports/a", { ...attestation, aRenvoyer: { motif: "Bon reçu", le: 1 } });
  await faire(envoi, bureau);
  expect(base.get("reports/a")).toMatchObject({ status: "envoye", envoyeLe: NOW, aRenvoyer: null, updatedBy: "s1", updatedAt: NOW });
  // Réponse perdue : la même demande ne change plus rien
  await faire(envoi, bureau);
  expect(base.get("reports/a")).toMatchObject({ updatedAt: NOW });
  await faire({ ...envoi, envoye: false, version: NOW }, bureau);
  expect(base.get("reports/a")).toMatchObject({ status: "finalise", envoyeLe: null, updatedAt: NOW + 1 });
  base.set("reports/a", { ...attestation, status: "brouillon" });
  await expect(faire(envoi, bureau)).rejects.toThrow("brouillon");
});

test("ancien document mal rempli : lisible quand même", async () => {
  base.set("reports/a", { type: "attestation", status: "envoye", envoyeLe: "hier", createdAt: NOW, photos: null, lignes: null });
  expect(await faire({ type: "lire", id: "a" }, bureau)).toMatchObject({ etat: "Envoyé au bailleur", action: "annuler", rubriques: [] });
  expect(JSON.stringify(await faire({ type: "liste", genre: "attestation" }, bureau))).toContain("Sans nom");
});
