/** Commandes depuis la montre : champs obligatoires, droits, et parcours sur une base en mémoire. */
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
  select: () => collection(col, ok),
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

import type { Commande, Contact } from "../partage/models";
import { Perimee, type Moi } from "./attestation";
import { lireCommande, traiterCommande } from "./commande";

const NOW = Date.UTC(2026, 11, 25, 8);
const CLE = "11111111-2222-4333-8444-555555555551";
const tech: Moi = { uid: "t1", role: "ouvrier", nom: "Tech" };
const autre: Moi = { uid: "t2", role: "ouvrier", nom: "Autre" };
const bureau: Moi = { uid: "s1", role: "secretaire", nom: "Bureau" };
const contacts = [
  { id: "f1", cat: "Fournisseurs", nom: "Zinc", tels: [{ label: "", numero: "0400000000" }], commande: { "tablier-vr": "defaut" } },
  { id: "f2", cat: "Fournisseurs", nom: "Alu", tels: [] },
  { id: "loc", cat: "Locataires", nom: "Mme Test", tels: [] },
] as unknown as Contact[];
const commandes = async () =>
  [...base].filter(([c]) => c.startsWith("commandes/")).map(([c, d]) => ({ ...d, id: c.split("/")[1] }) as unknown as Commande);
const faire = (d: object, qui = tech) => {
  const l = lireCommande(d);
  if (!l) throw new Error("mal formée");
  return traiterCommande(l, qui, async () => contacts, commandes) as Promise<Record<string, never>>;
};
const lien = { type: "bon", id: "b" };
const details = { largeur: "770", hauteur: "2300", coloris: "Blanc", materiau: "PVC", lame: "Petite lame" };
const demande = {
  type: "commander", cle: CLE, lien, modele: "tablier-vr", details, materiel: "", quantite: 2, reference: "Mme Test",
  urgent: true, fournisseurId: "f1", notes: "",
};
const lue = () => base.get(`commandes/${CLE}`);

beforeAll(() => void jest.useFakeTimers({ now: NOW }));
afterAll(() => void jest.useRealTimers());
beforeEach(() => {
  jest.setSystemTime(NOW);
  base.clear();
  base.set("users/t1", { displayName: "Tech", role: "ouvrier" });
  base.set("users/s1", { displayName: "Bureau", role: "secretaire" });
  base.set("workOrders/b", {
    numeroBon: "BT 1", residence: "Les Tests", status: "planifie", assignedTo: ["t1"], locataire: { nom: "Mme Test" },
    rdv: { start: Date.UTC(2026, 11, 28, 8), end: Date.UTC(2026, 11, 28, 9) },
  });
});

it("demandes mal formées refusées", () => {
  for (const d of [null, {}, { ...demande, cle: "x" }, { ...demande, lien: { type: "bon", id: "a/b" } }, { ...demande, modele: "x" },
    { ...demande, quantite: 0 }, { ...demande, quantite: NaN }, { ...demande, dispo: "x" }, { ...demande, details: [] },
    { ...demande, details: { largeur: 770 } }, { ...demande, fournisseurId: "a/b" }, { type: "etape", commandeId: "c", avant: "recuperee" }])
    expect(lireCommande(d)).toBeNull();
});

it("formulaire : référence du bon, fournisseurs seulement, celui par défaut, serrure sur l'iPhone", async () => {
  const f = (await faire({ type: "formulaire", lien })) as unknown as {
    reference: string; avecMoi: boolean; fournisseurs: object[]; modeles: { id: string; defaut: string; refus: string }[];
  };
  expect(f.reference).toBe("Mme Test · Les Tests");
  expect(f.fournisseurs).toEqual([{ id: "f2", nom: "Alu" }, { id: "f1", nom: "Zinc" }]);
  expect(f.modeles.find((m) => m.id === "tablier-vr")).toMatchObject({ defaut: "f1", refus: "" });
  expect(f.modeles.find((m) => m.id === "serrure")?.refus).toMatch(/Photo obligatoire/);
  expect(f.avecMoi).toBe(true);
  expect(await faire({ type: "formulaire", lien }, bureau)).toMatchObject({ avecMoi: false });
});

it("demande enregistrée comme par l'appli, à l'heure de Nice, une seule fois", async () => {
  await faire({ ...demande, quantite: 1 });
  jest.setSystemTime(NOW + 5000);
  await faire(demande);
  const c = lue()!;
  expect(c).toMatchObject({
    modele: "tablier-vr", materiel: "Tablier de volet roulant", details, quantite: 2, statut: "a_commander", dispo: null,
    demandePar: "t1", createdAt: NOW, updatedAt: NOW, equipe: ["t1"], workOrderId: "b",
    planning: { type: "bon", id: "b", reference: "Mme Test · Les Tests" },
    fournisseur: { contactId: "f1", nom: "Zinc", telephone: "0400000000" },
  });
  expect((c.planning as { libelle: string }).libelle).toMatch(/28\/12.*09:00.*BT 1 · Les Tests/);
  expect([...base.keys()].filter((k) => k.startsWith("commandes/"))).toHaveLength(1);
  await expect(faire(demande, autre)).rejects.toThrow(/Recommencez/);
  jest.setSystemTime(NOW + 9000);
  await faire({ type: "etape", commandeId: CLE, avant: "a_commander" }, bureau);
  await expect(faire(demande)).rejects.toThrow(/déjà envoyée/);
  expect(lue()).toMatchObject({ statut: "commandee", commandeePar: "s1" });
});

it("champs vérifiés comme dans l'appli", async () => {
  await expect(faire({ ...demande, details: { ...details, hauteur: "" } })).rejects.toThrow(/À remplir : Hauteur/);
  await expect(faire({ ...demande, details: { ...details, largeur: "large" } })).rejects.toThrow(/millimètres/);
  await expect(faire({ ...demande, details: { ...details, lame: "Autre" } })).rejects.toThrow(/choix inconnu/);
  await expect(faire({ ...demande, reference: " " })).rejects.toThrow(/référence/);
  await expect(faire({ ...demande, fournisseurId: "loc" })).rejects.toThrow(/annuaire/);
  await expect(faire({ ...demande, fournisseurId: "", dispo: "fournisseur" })).rejects.toThrow(/fournisseur/);
  await expect(faire({ ...demande, modele: "serrure", details: {} })).rejects.toThrow(/Photo obligatoire/);
  await expect(faire({ ...demande, modele: "autre", details: {} })).rejects.toThrow(/Indiquez le matériel/);
  await expect(faire({ ...demande, lien: { type: "bon", id: "z" } })).rejects.toThrow(/introuvable/);
  expect(lue()).toBeUndefined();
  // Clé inconnue ou champ caché : jamais enregistrés
  await faire({ ...demande, details: { ...details, intrus: "x" } });
  expect(lue()!.details).toEqual(details);
});

it("matériel déjà disponible, et événement de toute l'équipe", async () => {
  base.set("evenements/e", { titre: "Dépôt", lieu: "Nice", assignedTo: [], rdv: { start: Date.UTC(2026, 11, 28, 8), end: 0 } });
  await faire({ ...demande, lien: { type: "evenement", id: "e" }, dispo: "personne" });
  expect(lue()).toMatchObject({ statut: "recuperee", rangement: "personne", detenteur: "t1", equipe: ["tous"] });
  expect(lue()).not.toHaveProperty("workOrderId");
  await faire({ ...demande, dispo: "fournisseur" });
  expect(lue()).toMatchObject({ statut: "a_recuperer", dispo: "fournisseur" });
  await expect(faire({ ...demande, dispo: "personne" }, bureau)).rejects.toThrow(/bureau/);
});

it("suivi : le bureau avance, le demandeur supprime sa demande, rien n'est écrasé", async () => {
  await faire(demande);
  const vue = async (qui: Moi) => ((await faire({ type: "liste" }, qui)) as unknown as { commandes: object[] }).commandes;
  expect(await vue(tech)).toMatchObject([{ quoi: "2 × Tablier de volet roulant", etat: "À commander chez Zinc", suivante: "", supprimable: true, par: "Tech" }]);
  expect(await vue(autre)).toMatchObject([{ suivante: "", supprimable: false }]);
  expect(await vue(bureau)).toMatchObject([{ suivante: "Marquer commandée", supprimable: true }]);
  const etape = { type: "etape", commandeId: CLE, avant: "a_commander" };
  await expect(faire(etape)).rejects.toThrow(/bureau/);
  await expect(faire({ type: "supprimer", commandeId: CLE }, autre)).rejects.toThrow(/autre personne/);
  await faire(etape, bureau);
  await faire(etape, bureau);
  expect(lue()!.statut).toBe("commandee");
  await expect(faire({ type: "supprimer", commandeId: CLE })).rejects.toThrow(Perimee);
  await faire({ ...etape, avant: "commandee" }, bureau);
  await expect(faire(etape, bureau)).rejects.toThrow(Perimee);
  expect(lue()!.statut).toBe("a_recuperer");
  expect(await vue(bureau)).toEqual([]);
  jest.setSystemTime(NOW + 1);
  base.delete(`commandes/${CLE}`);
  await faire(demande);
  await faire({ type: "supprimer", commandeId: CLE });
  await faire({ type: "supprimer", commandeId: CLE });
  expect(lue()).toBeUndefined();
});
