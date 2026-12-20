import type { Contact, Report, WorkOrder } from "@/types/models";

import { locataireMisAJour, planPropagation } from "./propagation-locataire";

const fiche = (p: Partial<Contact>): Contact => ({
  id: "f",
  cat: "Locataires",
  nom: "Mme Test Alpha",
  sub: "",
  adresse: "",
  ville: "Nice",
  residence: "Les Essais",
  tels: [{ label: "Locataire", numero: "06 00 00 00 01" }],
  codes: [],
  docs: [],
  bons: [
    { type: "BT", numero: "BT 1" },
    { type: "BT", numero: "BT 2" },
    { type: "BT", numero: "BT 3" },
  ],
  searchText: "",
  createdAt: 0,
  updatedAt: 0,
  ...p,
});
const avant = fiche({});
const apres = fiche({
  tels: [{ label: "Locataire", numero: "06 00 00 00 99" }],
});

describe("locataireMisAJour", () => {
  it("remplace le numéro qui venait de la fiche", () => {
    expect(
      locataireMisAJour(
        { nom: "Mme Test Alpha", telephone: "0600000001" },
        avant,
        apres,
      ),
    ).toEqual({ nom: "Mme Test Alpha", telephone: "06 00 00 00 99" });
  });
  it("garde un autre numéro saisi sur le bon", () => {
    expect(
      locataireMisAJour(
        { nom: "Mme Test Alpha", telephone: "06 00 00 00 55" },
        avant,
        apres,
      ),
    ).toBeNull();
  });
  it("ajoute le numéro quand le bon n’en avait pas, et suit un changement de nom", () => {
    const renomme = fiche({ nom: "Mme Test Beta" });
    expect(
      locataireMisAJour({ nom: "Mme Test Alpha" }, avant, renomme),
    ).toEqual({ nom: "Mme Test Beta", telephone: "06 00 00 00 01" });
  });
});

describe("planPropagation", () => {
  const b = (id: string, numeroBon: string, status: WorkOrder["status"]) =>
    ({
      id,
      numeroBon,
      status,
      bailleur: "B",
      residence: "Les Essais",
      adresse: { rue: "", codePostal: "", ville: "Nice" },
      lieuType: "logement_occupe",
      locataire: { nom: "Mme Test Alpha", telephone: "06 00 00 00 01" },
      objet: "",
      createdAt: 0,
    }) as unknown as WorkOrder;
  const d = (id: string, workOrderId: string, status: Report["status"]) =>
    ({
      id,
      workOrderId,
      status,
      numeroBon: "",
      bailleur: "B",
      residence: "Les Essais",
      adresse: { rue: "", codePostal: "", ville: "Nice" },
      lieuType: "logement_occupe",
      locataire: { nom: "Mme Test Alpha", telephone: "06 00 00 00 01" },
      objet: "",
      updatedAt: 0,
    }) as unknown as Report;
  it("met à jour les bons ouverts et les brouillons, jamais un document validé", () => {
    const plan = planPropagation(
      avant,
      apres,
      [
        b("w1", "BT 1", "planifie"),
        b("w2", "BT 2", "facture"),
        b("w3", "BT 3", "termine"),
      ],
      [
        d("r1", "w1", "brouillon"),
        d("r2", "w3", "finalise"),
        d("r3", "w3", "envoye"),
      ],
    );
    expect(plan.bons.map((x) => x.id).sort()).toEqual(["w1", "w3"]);
    expect(plan.bons).toHaveLength(2);
    expect(plan.docs.map((x) => x.id).sort()).toEqual(["r1"]);
    const bureau = planPropagation(avant, apres, [], [d("r2", "w3", "finalise"), d("r3", "w3", "envoye")], true);
    expect(bureau.docs.map((x) => x.id)).toEqual(["r2"]);
    expect(plan.docs[0].locataire.telephone).toBe("06 00 00 00 99");
  });
  it("ne touche à rien pour une résidence", () => {
    expect(
      planPropagation(
        fiche({ cat: "Résidences" }),
        apres,
        [b("w1", "BT 1", "planifie")],
        [],
      ),
    ).toEqual({ bons: [], docs: [] });
  });
});
