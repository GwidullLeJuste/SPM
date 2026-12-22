import {
  dateIsoOuNull,
  epochMsOuNull,
  nombre,
  normaliserBon,
  normaliserContact,
  normaliserDocument,
  normaliserUtilisateur,
  texte,
} from "./donnees-sures";
import { isOverdue } from "./dates";
import {
  formatAdresse,
  formatDateFr,
  formatEuro,
  formatPhoneFr,
  formatSlot,
  formatTime,
  lieuTypeLabel,
  statusLabel,
} from "./format";
import { egal } from "./conflits";

describe("documents vides ou bizarres", () => {
  it("bon sans aucun champ", () => {
    const wo = normaliserBon(undefined, "x");
    expect(wo).toMatchObject({
      id: "x",
      numeroBon: "",
      adresse: { rue: "", ville: "" },
      locataire: null,
      dateEmission: "",
      dateEcheance: null,
      status: "a_planifier",
      assignedTo: [],
      rdv: null,
      createdAt: 0,
    });
    expect(formatSlot(wo.rdv)).toBe("");
    expect(isOverdue(wo)).toBe(false);
    expect(Object.values(wo.adresse)).not.toContain(undefined);
  });

  it("bon venu de l'Excel (types mélangés)", () => {
    const wo = normaliserBon(
      {
        numeroBon: 124537,
        adresse: { rue: "12 rue X", codePostal: 6400, ville: null },
        locataire: "M. Dupont",
        dateEmission: "12/03/2024",
        dateEcheance: "pas de date",
        delaiJours: "15",
        status: "Terminé",
        assignedTo: null,
        rdv: { start: "2024-03-14T09:00:00", end: null },
        createdAt: { seconds: 1710000000, nanoseconds: 0 },
      },
      "y",
    );
    expect(wo.numeroBon).toBe("124537");
    expect(wo.adresse).toEqual({
      rue: "12 rue X",
      codePostal: "6400",
      ville: "",
    });
    expect(wo.locataire).toEqual({ nom: "M. Dupont" });
    expect(wo.dateEmission).toBe("2024-03-12");
    expect(wo.dateEcheance).toBeNull();
    expect(wo.delaiJours).toBe(15);
    expect(wo.status).toBe("planifie");
    expect(wo.assignedTo).toEqual([]);
    expect(wo.rdv!.end - wo.rdv!.start).toBe(3_600_000);
    expect(wo.createdAt).toBe(1_710_000_000_000);
    expect(() => formatSlot(wo.rdv)).not.toThrow();
  });

  it("données valides inchangées", () => {
    const valide = {
      numeroBon: "BT1",
      bailleur: "B",
      residence: "R",
      adresse: { rue: "1 rue", codePostal: "06000", ville: "Nice" },
      lieuType: "logement_vide",
      locataire: { nom: "A", telephone: "0612345678" },
      objet: "o",
      dateEmission: "2026-12-01",
      delaiJours: 10,
      dateEcheance: "2026-12-11",
      status: "en_cours",
      assignedTo: ["u1"],
      rdv: { start: 1, end: 2 },
      createdBy: "c",
      createdAt: 5,
      updatedAt: 6,
      urgence: true,
    };
    expect(normaliserBon(valide, "id")).toEqual({ ...valide, id: "id" });
  });

  it("document, utilisateur et fiche sans aucun champ", () => {
    const r = normaliserDocument(null, "r");
    expect(r).toMatchObject({
      type: "attestation",
      status: "brouillon",
      lignes: [],
      photoPaths: [],
      workOrderId: null,
      totalHT: 0,
    });
    const r2 = normaliserDocument(
      {
        lignes: [{ quantite: "2", prixUnitaireHT: "10,5" }, null],
        photos: null,
      },
      "r2",
    );
    expect(r2.lignes).toEqual([
      { designation: "", quantite: 2, prixUnitaireHT: 10.5 },
    ]);
    expect(r2.photos).toEqual([]);
    const u = normaliserUtilisateur({}, "u");
    expect(u).toMatchObject({
      displayName: "",
      email: "",
      role: "ouvrier",
      active: true,
    });
    const c = normaliserContact({ tels: ["0612345678"], codes: null }, "c");
    expect(c.tels).toEqual([{ label: "", numero: "0612345678" }]);
    expect(c.codes).toEqual([]);
    expect(c.nom).toBe("");
  });
});

describe("petits lecteurs", () => {
  it("texte, nombre, dates", () => {
    expect(texte(undefined)).toBe("");
    expect(texte(12)).toBe("12");
    expect(nombre("abc", 7)).toBe(7);
    expect(nombre(" 1 234,5 ")).toBe(1234.5);
    expect(dateIsoOuNull("31/02/2024")).toBeNull();
    expect(dateIsoOuNull("2024-03-12T10:00:00Z")).toBe("2024-03-12");
    expect(dateIsoOuNull(undefined)).toBeNull();
    expect(epochMsOuNull({ toMillis: () => 42 })).toBe(42);
    expect(epochMsOuNull("n'importe quoi")).toBeNull();
  });
});

describe("formateurs avec entrées absentes ou bizarres", () => {
  it("ne plantent pas", () => {
    expect(formatTime(undefined)).toBe("");
    expect(formatTime("pas une date")).toBe("");
    expect(formatDateFr("pas une date")).toBe("");
    expect(formatSlot({ start: NaN, end: NaN })).toBe("");
    expect(formatEuro(undefined)).toMatch(/^0,00\s€$/);
    expect(formatPhoneFr(612345678 as unknown as string)).toBe("612345678");
    expect(
      formatAdresse({
        rue: "1 rue",
        codePostal: 6000 as unknown as string,
        ville: "Nice",
      }),
    ).toBe("1 rue, 6000 Nice");
    expect(statusLabel(undefined as never)).toBe("");
    expect(statusLabel("inconnu" as never)).toBe("inconnu");
    expect(lieuTypeLabel(undefined as never)).toBe("");
  });

  it("champ vide = champ absent pour les conflits", () => {
    expect(egal("", undefined)).toBe(true);
    expect(egal([], null)).toBe(true);
    expect(egal({ a: "", b: 1 }, { b: 1 })).toBe(true);
    expect(egal("x", "")).toBe(false);
  });
});

it("signature : une adresse extérieure n'est jamais affichée (F30)", () => {
  const r = normaliserDocument(
    {
      signature: { nom: "L", image: "https://espion.example/p.gif" },
      intervenant: { uid: "u", nom: "I", image: "data:image/svg+xml,x" },
    },
    "r",
  );
  expect(r.signature?.image).toBeNull();
  expect(r.intervenant?.image).toBe("data:image/svg+xml,x");
});
