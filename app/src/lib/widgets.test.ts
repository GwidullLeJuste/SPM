import type { Commande, Evenement, WorkOrder } from "@/types/models";

import {
  donneesWidgets,
  jourCourt,
  momentsTimeline,
  resteDuJour,
  telephonesVoiture,
  type EntreesWidgets,
} from "./widgets";

const NOW = new Date(2026, 11, 14, 10, 0).getTime();
const h = (jour: number, heure: number, min = 0) =>
  new Date(2026, 11, 14 + jour, heure, min).getTime();

const bon = (id: string, p: Partial<WorkOrder> = {}): WorkOrder =>
  ({
    id,
    numeroBon: `2026 ${id}`,
    bailleur: "Bailleur test",
    residence: "Résidence Test",
    adresse: { rue: "1 rue de l'Exemple", codePostal: "06000", ville: "Nice" },
    lieuType: "logement_occupe",
    locataire: { nom: "M. Test Alpha", telephone: "06 00 00 00 01" },
    objet: "Volet bloqué",
    dateEmission: "2026-12-01",
    delaiJours: null,
    dateEcheance: null,
    status: "planifie",
    assignedTo: ["T1"],
    rdv: { start: h(0, 14), end: h(0, 15) },
    createdBy: "a",
    createdAt: 0,
    updatedAt: 0,
    ...p,
  }) as WorkOrder;

const evt = (id: string, p: Partial<Evenement> = {}): Evenement => ({
  id,
  titre: "Réunion d'équipe",
  lieu: "Atelier",
  rdv: { start: h(1, 7, 30), end: h(1, 8, 30) },
  assignedTo: [],
  createdBy: "a",
  createdAt: 0,
  updatedAt: 0,
  ...p,
});

const cmd = (p: Partial<Commande>): Commande => ({
  id: "c",
  materiel: "Tablier de volet roulant",
  quantite: 1,
  urgent: false,
  statut: "a_recuperer",
  demandePar: "T1",
  createdAt: 0,
  updatedAt: 0,
  ...p,
});

const entrees = (p: Partial<EntreesWidgets>): EntreesWidgets => ({
  uid: "T1",
  role: "ouvrier",
  prenom: "Romain",
  bons: [],
  evenements: [],
  commandes: [],
  reports: [],
  ouverts: [],
  tousBons: [],
  nomDe: (u) => ({ T1: "Romain", T2: "Ludwig" })[u ?? ""] ?? "",
  now: NOW,
  ...p,
});

describe("donneesWidgets", () => {
  it("mes rendez-vous à venir, triés, sans les bons terminés ni ceux des autres", () => {
    const d = donneesWidgets(
      entrees({
        bons: [
          bon("b2", { rdv: { start: h(0, 16), end: h(0, 17) } }),
          bon("b1"),
          bon("fini", { status: "termine" }),
          bon("passe", { rdv: { start: h(0, 8), end: h(0, 9) } }),
          bon("autre", { assignedTo: ["T2"] }),
        ],
        evenements: [evt("e1"), evt("e2", { assignedTo: ["T2"] })],
      }),
    );
    expect(d.rdvs.map((r) => r.titre)).toEqual([
      "BT 2026 b1",
      "BT 2026 b2",
      "Réunion d'équipe",
    ]);
    // Numéro déjà préfixé : pas de « BT BT » sur la montre
    const pre = donneesWidgets(
      entrees({ bons: [bon("b1", { numeroBon: "BT 2026 143893" })] }),
    );
    expect(pre.rdvs[0].titre).toBe("BT 2026 143893");
    const r = d.rdvs[0];
    expect(r).toMatchObject({
      heure: "14:00",
      jour: "Aujourd'hui",
      qui: "M. Test Alpha",
      lieu: "Résidence Test · Nice",
      lien: "spmbons:///bon/b1",
      techs: "",
    });
    expect(r.gps).toBe(
      `spmbons:///y-aller?adresse=${encodeURIComponent("1 rue de l'Exemple, 06000 Nice")}`,
    );
    expect(d.rdvs[2]).toMatchObject({ jour: "Demain", qui: "Toute l'équipe" });
    expect(d.bureau).toBe(false);
  });

  it("jamais le téléphone du locataire", () => {
    const d = donneesWidgets(entrees({ bons: [bon("b1")] }));
    expect(JSON.stringify(d)).not.toContain("06 00 00 00 01");
  });

  it("voiture : un numéro par bon affiché, à part des données des widgets", () => {
    const bons = [
      bon("b1"),
      bon("b2", { locataire: null, contactSurPlace: null }),
      bon("b3", { assignedTo: ["T2"] }),
    ];
    const d = donneesWidgets(entrees({ bons }));
    expect(telephonesVoiture(bons, d.rdvs)).toEqual({ b1: "0600000001" });
  });

  it("parties communes : l'endroit à la place du locataire", () => {
    const d = donneesWidgets(
      entrees({
        bons: [
          bon("b1", {
            locataire: null,
            lieuType: "parties_communes",
            endroit: "Local vide-ordures",
          }),
        ],
      }),
    );
    expect(d.rdvs[0].qui).toBe("Local vide-ordures");
  });

  it("état du matériel du rendez-vous", () => {
    const d = donneesWidgets(
      entrees({
        bons: [bon("b1")],
        commandes: [
          cmd({
            statut: "a_commander",
            planning: { type: "bon", id: "b1", libelle: "BT" },
          }),
        ],
      }),
    );
    expect(d.rdvs[0]).toMatchObject({
      materiel: "Non faisable · matériel non commandé",
      ton: "danger",
    });
  });

  it("bureau sans rendez-vous à lui : l'équipe, avec les techniciens", () => {
    const d = donneesWidgets(
      entrees({
        uid: "A",
        role: "admin",
        bons: [bon("b1", { assignedTo: ["T1", "T2"] })],
      }),
    );
    expect(d.bureau).toBe(true);
    expect(d.rdvs[0].techs).toBe("Romain, Ludwig");
  });

  it("matériel à récupérer : le mien ou sans personne désignée", () => {
    const d = donneesWidgets(
      entrees({
        commandes: [
          cmd({
            id: "1",
            recuperateur: "T1",
            fournisseur: { nom: "Fournisseur A" },
          }),
          cmd({ id: "2", recuperateur: "T2" }),
          cmd({ id: "3", demandePar: "T2", equipe: ["T1"], quantite: 2 }),
          cmd({ id: "4", statut: "commandee" }),
        ],
      }),
    );
    expect(d.materiel).toEqual([
      {
        id: "1",
        quoi: "Tablier de volet roulant",
        chez: "Fournisseur A",
        pour: "",
      },
      {
        id: "3",
        quoi: "Tablier de volet roulant × 2",
        chez: "Fournisseur à choisir",
        pour: "",
      },
    ]);
    expect(d.compteurs.commandes).toBe(1);
  });
});

it("jourCourt", () => {
  expect(jourCourt(h(0, 18), NOW)).toBe("Aujourd'hui");
  expect(jourCourt(h(1, 8), NOW)).toBe("Demain");
  expect(jourCourt(h(2, 8), NOW)).toBe("Mer. 16/12");
});

it("le widget change à la fin de chaque rendez-vous", () => {
  const d = donneesWidgets(
    entrees({
      bons: [bon("b1"), bon("b2", { rdv: { start: h(0, 16), end: h(0, 17) } })],
    }),
  );
  expect(momentsTimeline(d, NOW)).toEqual([NOW, h(0, 15), h(0, 17)]);
});

describe("intervention en cours", () => {
  it("le bon commencé, depuis « Je commence », avec le rendez-vous suivant", () => {
    const d = donneesWidgets(
      entrees({
        bons: [
          bon("b1", {
            status: "en_cours",
            rdv: { start: h(0, 9, 30), end: h(0, 11) },
          }),
          bon("b2"),
        ],
        debuts: { b1: h(0, 9, 40) },
      }),
    );
    expect(d.enCours).toMatchObject({
      bonId: "b1",
      qui: "M. Test Alpha",
      depuis: h(0, 9, 40),
      heureDebut: "09:40",
      heureFin: "11:00",
      ensuite: "14:00 · M. Test Alpha",
      lien: "spmbons:///bon/b1",
    });
    expect(JSON.stringify(d.enCours)).not.toContain("06 00 00 00 01");
  });

  it("rien en cours, bon d'un autre, ou vue bureau", () => {
    expect(donneesWidgets(entrees({ bons: [bon("b1")] })).enCours).toBeNull();
    const autre = bon("b1", { status: "en_cours", assignedTo: ["T2"] });
    expect(donneesWidgets(entrees({ bons: [autre] })).enCours).toBeNull();
    expect(
      donneesWidgets(entrees({ uid: "A", role: "admin", bons: [autre] }))
        .enCours,
    ).toBeNull();
  });

  it("oublié en cours depuis plus d'un jour : pas affiché", () => {
    const d = donneesWidgets(
      entrees({
        bons: [bon("b1", { status: "en_cours" })],
        debuts: { b1: NOW - 25 * 3600_000 },
      }),
    );
    expect(d.enCours).toBeNull();
  });
});

it("resteDuJour : nombre et prochaine du jour", () => {
  const d = donneesWidgets(
    entrees({
      bons: [bon("b1"), bon("b2", { rdv: { start: h(0, 16), end: h(0, 17) } })],
      evenements: [evt("e1")],
    }),
  );
  const r = resteDuJour(d.rdvs, NOW);
  expect(r.nombre).toBe(2);
  expect(r.prochaine?.heure).toBe("14:00");
  expect(resteDuJour(d.rdvs, h(0, 18)).nombre).toBe(0);
});
