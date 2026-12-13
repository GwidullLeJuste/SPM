import { dettesParOuvrier, montantDu, parseMontant } from "./factures";
import type { Expense } from "@/types/models";

const e = (p: Partial<Expense>): Expense =>
  ({
    id: "x",
    authorId: "a",
    authorName: "Julien",
    date: "2026-12-01",
    fournisseur: "F",
    categorie: "carburant",
    montantTTC: 50,
    paymentMethod: "avance_ouvrier",
    photoPaths: [],
    status: "a_traiter",
    createdAt: 0,
    updatedAt: 0,
    ...p,
  }) as Expense;

it("compte ce qu’on doit à chaque ouvrier", () => {
  expect(montantDu(e({ montantDu: 30 }))).toBe(30);
  expect(montantDu(e({ paymentMethod: "carte_societe" }))).toBe(0);
  expect(montantDu(e({ status: "rembourse" }))).toBe(0);
  const d = dettesParOuvrier([
    e({}),
    e({ montantTTC: 20.1 }),
    e({ authorId: "b", authorName: "Karim", montantTTC: 100 }),
    e({ status: "rembourse" }),
  ]);
  expect(d).toEqual([
    { authorId: "b", nom: "Karim", total: 100, nombre: 1 },
    { authorId: "a", nom: "Julien", total: 70.1, nombre: 2 },
  ]);
  expect(parseMontant("12,50 €")).toBe(12.5);
  expect(parseMontant("")).toBeNull();
});
