import type { Contact } from "@/types/models";

import {
  findLocataire,
  interventionsDeFiche,
  planAnnuaire,
  type Source,
} from "./annuaire-auto";

const fiche = (p: Partial<Contact>): Contact => ({
  id: "x",
  cat: "Locataires",
  nom: "",
  sub: "",
  adresse: "",
  ville: "",
  tels: [],
  codes: [],
  docs: [],
  searchText: "",
  createdAt: 0,
  updatedAt: 0,
  ...p,
});

const bon: Source = {
  numeroBon: "BT 2026 000111",
  bailleur: "Bailleur Test",
  residence: "Les Essais",
  adresse: { rue: "1 rue Test", codePostal: "06000", ville: "Nice" },
  lieuType: "logement_occupe",
  locataire: { nom: "Mme Dupont Test", telephone: "06 00 00 00 01" },
  objet: "Serrure",
  workOrderId: "w1",
};
const residence = fiche({
  id: "r1",
  cat: "Résidences",
  nom: "Résidence Les Essais",
  ville: "Nice",
});

describe("planAnnuaire", () => {
  it("crée la fiche du locataire, reliée à sa résidence, avec le n° de bon", () => {
    const ops = planAnnuaire(bon, [residence]);
    expect(ops).toHaveLength(1);
    const c = "create" in ops[0] ? ops[0].create : null;
    expect(c).toMatchObject({
      cat: "Locataires",
      nom: "Mme Dupont Test",
      residence: "Les Essais",
      residenceContactId: "r1",
      ville: "Nice",
    });
    expect(c?.tels).toEqual([{ label: "Locataire", numero: "06 00 00 00 01" }]);
    expect(c?.bons).toEqual([
      { type: "BT", numero: "BT 2026 000111", objet: "Serrure" },
    ]);
    expect(c?.searchText).toContain("dupont");
  });

  it("range le PDF du bon quand il existe", () => {
    const ops = planAnnuaire(
      {
        ...bon,
        sourceFilePath: "workOrders/w1/bt.pdf",
        dateEmission: "2026-12-01",
      },
      [],
    );
    const c = "create" in ops[0] ? ops[0].create : null;
    expect(c?.docs[0]).toMatchObject({
      type: "BT",
      storagePath: "workOrders/w1/bt.pdf",
      workOrderId: "w1",
    });
    expect(c?.bons).toBeUndefined();
  });

  it("complète une fiche existante (nouveau téléphone, nouveau bon) sans doublon", () => {
    const existant = fiche({
      id: "l1",
      nom: "DUPONT TEST Mme",
      residence: "Les Essais",
      tels: [{ label: "Appeler", numero: "0600000099" }],
    });
    const ops = planAnnuaire(bon, [existant]);
    expect(ops).toHaveLength(1);
    const u = "update" in ops[0] ? ops[0].update : null;
    expect(u?.id).toBe("l1");
    expect(u?.patch.tels).toHaveLength(2);
    expect(u?.patch.bons).toHaveLength(1);
    // deuxième passage : plus rien à faire
    const apres = { ...existant, ...u!.patch } as Contact;
    expect(planAnnuaire(bon, [apres])).toEqual([]);
  });

  it("ne confond pas un homonyme d’une autre résidence", () => {
    const autre = fiche({
      id: "l2",
      nom: "Mme Dupont Test",
      residence: "Le Parc",
    });
    expect(findLocataire(bon, [autre])).toBeNull();
    expect("create" in planAnnuaire(bon, [autre])[0]).toBe(true);
  });

  it("parties communes : le bon va dans la fiche de la résidence", () => {
    const ops = planAnnuaire(
      { ...bon, lieuType: "parties_communes", locataire: null },
      [residence],
    );
    const u = "update" in ops[0] ? ops[0].update : null;
    expect(u?.id).toBe("r1");
    expect(u?.patch.bons).toEqual([
      { type: "BT", numero: "BT 2026 000111", objet: "Serrure" },
    ]);
  });

  it("urgence sans n° de bon : seulement le locataire", () => {
    const ops = planAnnuaire({ ...bon, urgence: true, numeroBon: "URG-1" }, []);
    const c = "create" in ops[0] ? ops[0].create : null;
    expect(c?.bons).toBeUndefined();
    expect(c?.docs).toEqual([]);
  });
});

describe("interventionsDeFiche", () => {
  const w = (id: string, p: Partial<Source>) =>
    ({
      ...bon,
      ...p,
      id,
      createdAt: Number(id.slice(1)),
      updatedAt: 0,
      status: "a_planifier",
      assignedTo: [],
      rdv: null,
      dateEmission: "",
      delaiJours: null,
      dateEcheance: null,
      createdBy: "",
    }) as never;
  it("retrouve les bons et documents du locataire", () => {
    const loc = fiche({
      id: "l1",
      nom: "Mme Dupont Test",
      residence: "Les Essais",
      ville: "Nice",
    });
    const bons = [
      w("w1", {}),
      w("w2", { locataire: { nom: "M. Autre" } }),
      w("w3", {}),
    ];
    const docs = [
      { ...bon, id: "r1", workOrderId: "w1", updatedAt: 1 },
      {
        ...bon,
        id: "r2",
        workOrderId: null,
        locataire: { nom: "Mme Dupont Test" },
        updatedAt: 2,
      },
      {
        ...bon,
        id: "r3",
        workOrderId: "w2",
        locataire: { nom: "M. Autre" },
        updatedAt: 3,
      },
    ];
    const res = interventionsDeFiche(loc, bons, docs);
    expect(res.bons.map((b: { id: string }) => b.id)).toEqual(["w3", "w1"]);
    expect(res.docs.map((d) => d.id)).toEqual(["r2", "r1"]);
  });
  it("matériel commandé pour les bons du locataire", () => {
    const loc = fiche({
      id: "l1",
      nom: "Mme Dupont Test",
      residence: "Les Essais",
      ville: "Nice",
    });
    const res = interventionsDeFiche(
      loc,
      [w("w1", {}), w("w2", { locataire: { nom: "M. Autre" } })],
      [],
      [
        { id: "k1", workOrderId: "w1", createdAt: 1 },
        { id: "k2", workOrderId: "w2", createdAt: 2 },
        { id: "k3", workOrderId: null, createdAt: 3 },
      ],
    );
    expect(res.commandes.map((c) => c.id)).toEqual(["k1"]);
  });
  it("résidence : seulement les parties communes, pas les locataires", () => {
    const res = fiche({
      id: "res",
      cat: "Résidences",
      nom: "Les Essais",
      ville: "Nice",
    });
    const out = interventionsDeFiche(
      res,
      [w("w1", { locataire: null, lieuType: "parties_communes" }), w("w2", {})],
      [
        {
          ...bon,
          id: "r1",
          workOrderId: "w1",
          locataire: null,
          lieuType: "parties_communes",
          updatedAt: 1,
        },
        { ...bon, id: "r2", workOrderId: "w2", updatedAt: 2 },
      ],
      [
        { id: "k1", workOrderId: "w1", createdAt: 1 },
        { id: "k2", workOrderId: "w2", createdAt: 2 },
      ],
    );
    expect(out.bons.map((b: { id: string }) => b.id)).toEqual(["w1"]);
    expect(out.docs.map((d) => d.id)).toEqual(["r1"]);
    expect(out.commandes.map((c) => c.id)).toEqual(["k1"]);
  });
});
