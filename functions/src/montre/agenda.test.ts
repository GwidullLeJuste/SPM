/** Agenda de la montre : demandes vérifiées, droits, et parcours sur une base en mémoire. */
type Doc = Record<string, unknown>;
const base = new Map<string, Doc>();
const lireCle = (d: Doc | undefined, k: string) =>
  k.split(".").reduce<unknown>((o, x) => (o as Doc | null | undefined)?.[x], d);
const instantane = (chemin: string) => {
  const d = base.get(chemin);
  return { exists: !!d, id: chemin.split("/").pop()!, ref: { parent: { id: chemin.split("/")[0] } }, data: () => d && structuredClone(d), get: (k: string) => lireCle(d, k) };
};
const doc = (chemin: string) => ({ chemin, id: chemin.split("/").pop()!, get: async () => instantane(chemin) });
const collection = (col: string, ok: (d: Doc) => boolean = () => true): object => ({
  doc: (id: string) => doc(`${col}/${id}`),
  where: (k: string, op: string, v: number | string) =>
    collection(col, (d) => {
      const x = lireCle(d, k) as number;
      return ok(d) && x != null && (op === ">=" ? x >= (v as number) : x < (v as number));
    }),
  get: async () => ({
    docs: [...base.keys()].filter((c) => c.startsWith(`${col}/`) && ok(base.get(c)!)).map(instantane),
  }),
});
jest.mock("firebase-admin/firestore", () => ({
  getFirestore: () => ({
    collection: (c: string) => collection(c),
    getAll: async (...l: { chemin: string }[]) => l.map((r) => instantane(r.chemin)),
    runTransaction: async (f: (t: unknown) => Promise<unknown>) =>
      f({
        get: (r: { get: () => unknown }) => r.get(),
        set: (r: { chemin: string }, v: Doc) => base.set(r.chemin, v),
        update: (r: { chemin: string }, v: Doc) => base.set(r.chemin, { ...base.get(r.chemin), ...v }),
        delete: (r: { chemin: string }) => base.delete(r.chemin),
      }),
  }),
}));

import type { Contact } from "../partage/models";
import { lireAgenda, numeroUrgence, traiterAgenda } from "./agenda";
import { Perimee, Refus, type Moi } from "./attestation";

const NOW = Date.UTC(2026, 11, 25, 8);
const h = (heure: number, jour = 28) => Date.UTC(2026, 11, jour, heure);
const tech: Moi = { uid: "t1", role: "ouvrier", nom: "Tech" };
const bureau: Moi = { uid: "s1", role: "secretaire", nom: "Bureau" };
const contacts: Contact[] = [
  {
    id: "loc", cat: "Locataires", nom: "Mme Test", sub: "", adresse: "1 rue X, 06000 Nice", ville: "Nice",
    residence: "Les Tests", bailleur: "Bailleur", tels: [{ label: "", numero: "0600000001" }], codes: [], docs: [],
    searchText: "", createdAt: 0, updatedAt: 0,
  },
  {
    id: "gest", cat: "Gestionnaires", nom: "M. G", sub: "", adresse: "", ville: "", tels: [], codes: [], docs: [],
    searchText: "", createdAt: 0, updatedAt: 0,
  },
];
const faire = (d: object, qui = tech) => {
  const l = lireAgenda(d);
  if (!l) throw new Error("mal formée");
  return traiterAgenda(l, qui, async () => contacts);
};
const bon = (p: Doc = {}) =>
  base.set("workOrders/b", { numeroBon: "1", status: "a_planifier", assignedTo: [], rdv: null, contactSurPlace: { nom: "G" }, ...p });
const planifier = { type: "planifier", bonId: "b", avant: 0, avantQui: [] as string[], debut: h(8), duree: 60 };

beforeAll(() => void jest.useFakeTimers({ now: NOW }));
afterAll(() => void jest.useRealTimers());
beforeEach(() => {
  jest.setSystemTime(NOW);
  base.clear();
  base.set("users/t1", { displayName: "Tech", active: true });
  base.set("users/t2", { displayName: "Romain", active: true });
  bon();
});

it("demandes mal formées refusées", () => {
  for (const d of [null, {}, { ...planifier, bonId: "a/b" }, { ...planifier, duree: 4.5 }, { ...planifier, avantQui: undefined }, { ...planifier, debut: "x" },
    { ...planifier, qui: ["a/b"] }, { type: "evenement", cle: "11111111-2222-4333-8444-555555555554", titre: " ", debut: 1, duree: 60 },
    { type: "urgence", cle: "11111111-2222-4333-8444-555555555554", contactId: "loc", objet: "x", debut: "demain" }])
    expect(lireAgenda(d)).toBeNull();
});

it("technicien : se planifie lui-même, jamais un autre", async () => {
  await faire({ ...planifier, qui: ["t2"] });
  expect(base.get("workOrders/b")).toMatchObject({
    status: "planifie", assignedTo: ["t1"], rdv: { start: h(8), end: h(9) }, updatedBy: "t1",
  });
});

it("bureau : choisit les personnes ; compte désactivé refusé", async () => {
  await faire({ ...planifier, qui: ["t2"] }, bureau);
  expect(base.get("workOrders/b")).toMatchObject({ assignedTo: ["t2"] });
  base.set("users/t1", { displayName: "Tech", active: false });
  await expect(faire({ ...planifier, avant: h(8), avantQui: ["t2"], debut: h(10), qui: ["t1"] }, bureau)).rejects.toThrow(Refus);
});

it("bon commencé, facturé ou déplacé ailleurs : rien n'est écrasé", async () => {
  for (const status of ["en_cours", "termine", "a_regulariser", "facture", "paye", "annule"]) {
    bon({ status });
    await expect(faire(planifier)).rejects.toThrow(Refus);
  }
  bon({ status: "planifie", rdv: { start: h(5), end: h(6) }, assignedTo: ["t2"] });
  await expect(faire(planifier)).rejects.toThrow(Perimee);
  // Même heure, mais personnes changées ailleurs
  await expect(faire({ ...planifier, avant: h(5), avantQui: ["t1"] })).rejects.toThrow(Perimee);
  await expect(faire({ type: "retirer", bonId: "b", avant: h(4) })).rejects.toThrow(Perimee);
  await faire({ type: "retirer", bonId: "b", avant: h(5) });
  expect(base.get("workOrders/b")).toMatchObject({ rdv: null, status: "a_planifier", assignedTo: ["t2"] });
});

it("demande renvoyée après une réponse perdue : acceptée sans rien changer", async () => {
  await faire(planifier);
  const avant = base.get("workOrders/b");
  await expect(faire(planifier)).resolves.toEqual({ alerte: "" });
  expect(base.get("workOrders/b")).toEqual(avant);
});

it("absent : refusé sans dire le motif ; heure déjà prise : seulement dit", async () => {
  base.set("absences/a", { uid: "t1", du: "2026-12-28", au: "2026-12-29", motif: "maladie" });
  const e = await faire(planifier).catch((x: Error) => x);
  expect(e).toBeInstanceOf(Refus);
  expect((e as Error).message).not.toMatch(/maladie/i);
  base.delete("absences/a");
  base.set("evenements/e", { titre: "x", rdv: { start: h(8), end: h(9) }, assignedTo: [] });
  expect((await faire(planifier)).alerte).toMatch(/déjà un rendez-vous/);
});

it("événement : créé une seule fois, modifiable par son auteur ou le bureau", async () => {
  const d = { type: "evenement", cle: "11111111-2222-4333-8444-555555555551", titre: "Brouillon", lieu: "", tous: true, debut: h(8), duree: 30 };
  await faire(d);
  // Corrigé puis renvoyé, réponse perdue : la correction est prise, sans doublon
  await faire({ ...d, titre: "Réunion" });
  expect(base.get("evenements/11111111-2222-4333-8444-555555555551")).toMatchObject({ titre: "Réunion", assignedTo: [], createdBy: "t1" });
  const autre: Moi = { uid: "t2", role: "ouvrier", nom: "" };
  await expect(faire({ type: "supprimer", evenementId: "11111111-2222-4333-8444-555555555551", avant: h(8) }, autre)).rejects.toThrow(Refus);
  jest.setSystemTime(NOW + 1000);
  await faire({ type: "deplacer", evenementId: "11111111-2222-4333-8444-555555555551", avant: h(8), debut: h(10), duree: 60 }, bureau);
  expect(base.get("evenements/11111111-2222-4333-8444-555555555551")).toMatchObject({ rdv: { start: h(10), end: h(11) } });
  await expect(faire(d)).rejects.toThrow(/puis modifié/);
  await expect(faire({ type: "supprimer", evenementId: "11111111-2222-4333-8444-555555555551", avant: h(8) })).rejects.toThrow(Perimee);
  await faire({ type: "supprimer", evenementId: "11111111-2222-4333-8444-555555555551", avant: h(10) });
  expect(base.has("evenements/11111111-2222-4333-8444-555555555551")).toBe(false);
});

it("urgence : remplie depuis l'annuaire, à l'heure de Nice, une seule fois", async () => {
  const d = { type: "urgence", cle: "11111111-2222-4333-8444-555555555552", contactId: "loc", objet: "Porte bloquée", debut: h(8), duree: 60 };
  await faire(d);
  await faire(d);
  expect(base.get("workOrders/11111111-2222-4333-8444-555555555552")).toMatchObject({
    urgence: true, numeroBon: "URG-20261225-090000", bailleur: "Bailleur", residence: "Les Tests",
    adresse: { rue: "1 rue X", codePostal: "06000", ville: "Nice" }, lieuType: "logement_occupe",
    locataire: { nom: "Mme Test" }, dateEmission: "2026-12-25", dateEcheance: "2026-12-26",
    status: "planifie", assignedTo: ["t1"], createdBy: "t1",
  });
  await expect(faire({ ...d, cle: "11111111-2222-4333-8444-555555555553", contactId: "gest" })).rejects.toThrow(Refus);
  expect(numeroUrgence(Date.UTC(2026, 6, 1, 23, 5, 7))).toBe("URG-20260702-010507");
});
