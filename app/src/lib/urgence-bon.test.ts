import {
  libelleUrgence,
  patchBonArrive,
  urgencesPourBon,
  type BonRecu,
} from "@/lib/urgence-bon";
import type { WorkOrder } from "@/types/models";

const urgence = (p: Partial<WorkOrder> = {}): WorkOrder =>
  ({
    id: "u1",
    numeroBon: "URG-20261210-101500",
    urgence: true,
    bailleur: "Erilia",
    residence: "Le Clos des Oliviers",
    adresse: { rue: "4 rue des Glycines, Bât 1, Apt 42", ville: "Le Cannet" },
    lieuType: "logement_occupe",
    locataire: { nom: "Mme Fournier Laura", telephone: "0600000000" },
    objet: "Volet bloqué",
    dateEmission: "2026-12-10",
    delaiJours: 1,
    dateEcheance: "2026-12-11",
    status: "termine",
    assignedTo: ["romain"],
    rdv: null,
    sourceFilePath: "sources/u1/capture.jpg",
    createdBy: "x",
    createdAt: new Date(2026, 11, 10, 10, 15).getTime(),
    updatedAt: 0,
    ...p,
  }) as WorkOrder;

const bon: BonRecu = {
  numeroBon: "BT 2026 130001",
  bailleur: "Erilia",
  residence: "Clos des Oliviers",
  adresse: { rue: "4, rue des glycines Bât 1 Apt 42", ville: "LE CANNET" },
  lieuType: "logement_occupe",
  locataire: { nom: "FOURNIER Laura" },
  objet: "Remise en jeu volet roulant",
  dateEmission: "2026-12-12",
  delaiJours: 15,
  dateEcheance: "2026-12-27",
};

describe("urgencesPourBon", () => {
  it("retrouve l'urgence à la même adresse", () => {
    expect(urgencesPourBon([urgence()], bon).map((w) => w.id)).toEqual(["u1"]);
  });
  it("retrouve l'urgence du même locataire même si l'adresse est écrite autrement", () => {
    const w = urgence({ adresse: { rue: "Bât 1 apt 42", ville: "Le Cannet" } });
    expect(urgencesPourBon([w], bon)).toHaveLength(1);
  });
  it("ignore les bons normaux, les urgences annulées, un autre bailleur ou une autre ville", () => {
    expect(
      urgencesPourBon(
        [
          urgence({ id: "a", urgence: false }),
          urgence({ id: "b", status: "annule" }),
          urgence({ id: "c", bailleur: "CDC Habitat" }),
          urgence({
            id: "d",
            adresse: { rue: bon.adresse.rue, ville: "Nice" },
          }),
        ],
        bon,
      ),
    ).toEqual([]);
  });
  it("met la plus récente en premier", () => {
    const l = urgencesPourBon(
      [
        urgence({ id: "vieux", createdAt: 1 }),
        urgence({ id: "neuf", createdAt: 2 }),
      ],
      bon,
    );
    expect(l.map((w) => w.id)).toEqual(["neuf", "vieux"]);
  });
});

describe("patchBonArrive", () => {
  it("l'urgence devient le bon et garde la trace de l'urgence", () => {
    const p = patchBonArrive(
      urgence(),
      bon,
      { uid: "phil", nom: "Phillipe" },
      5,
    );
    expect(p).toMatchObject({
      numeroBon: "BT 2026 130001",
      urgence: false,
      objet: "Remise en jeu volet roulant",
      dateEmission: "2026-12-12",
      dateEcheance: "2026-12-27",
      exUrgence: {
        numero: "URG-20261210-101500",
        piecePath: "sources/u1/capture.jpg",
        recuLe: 5,
        parNom: "Phillipe",
      },
    });
  });
  it("garde ce que l'urgence avait quand le bon ne le donne pas", () => {
    const p = patchBonArrive(
      urgence(),
      {
        ...bon,
        objet: " ",
        residence: "",
        adresse: { rue: "", ville: "" },
        locataire: null,
      },
      { uid: "phil" },
    );
    expect(p.objet).toBe("Volet bloqué");
    expect(p.residence).toBe("Le Clos des Oliviers");
    expect(p.adresse?.rue).toBe("4 rue des Glycines, Bât 1, Apt 42");
    expect(p.locataire?.nom).toBe("Mme Fournier Laura");
  });
});

it("libelleUrgence", () => {
  expect(libelleUrgence(urgence())).toBe(
    "Sans bon du 10/12/2026 · Volet bloqué",
  );
});
