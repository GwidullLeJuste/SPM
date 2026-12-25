import {
  avancesNonRemboursees,
  bonsNonIntervenus,
  brouillons,
  documentsNonTraites,
  fraisATraiter,
  interventionsNonFaites,
  interventionsPasseesNonFaites,
  interventionsSansAttestation,
} from "./accueil";
import type { Expense, Report, WorkOrder } from "@/types/models";

const bon = (id: string, p: Partial<WorkOrder> = {}): WorkOrder =>
  ({
    id,
    numeroBon: id,
    bailleur: "Erilia",
    residence: "R",
    adresse: { rue: "", codePostal: "", ville: "Nice" },
    lieuType: "logement",
    locataire: null,
    objet: "x",
    dateEmission: "2026-12-01",
    delaiJours: null,
    dateEcheance: null,
    status: "a_planifier",
    assignedTo: [],
    rdv: null,
    createdBy: "a",
    createdAt: 0,
    updatedAt: 0,
    ...p,
  }) as WorkOrder;

const TODAY = "2026-12-12";
const NOW = new Date(2026, 11, 12, 15).getTime();

describe("bonsNonIntervenus", () => {
  it("trie urgences, retards puis échéances, sans les bons terminés", () => {
    const l = bonsNonIntervenus(
      [
        bon("sans-echeance"),
        bon("proche", { dateEcheance: "2026-12-14" }),
        bon("retard-1", { dateEcheance: "2026-12-11" }),
        bon("termine", { status: "termine", urgence: true }),
        bon("urgence", { urgence: true, status: "planifie" }),
        bon("retard-5", { dateEcheance: "2026-12-07" }),
        bon("loin", { dateEcheance: "2026-12-30" }),
      ],
      TODAY,
    ).map((w) => w.id);
    expect(l).toEqual([
      "urgence",
      "retard-5",
      "retard-1",
      "proche",
      "loin",
      "sans-echeance",
    ]);
  });
});

describe("interventionsNonFaites", () => {
  it("garde les bons au planning non terminés, par date", () => {
    const slot = (start: number) => ({ start, end: start + 1 });
    const l = interventionsNonFaites([
      bon("b", { status: "planifie", rdv: slot(20) }),
      bon("fait", { status: "termine", rdv: slot(1) }),
      bon("sans-rdv", { status: "planifie" }),
      bon("a", { status: "en_cours", rdv: slot(10) }),
    ]).map((w) => w.id);
    expect(l).toEqual(["a", "b"]);
  });
});

describe("interventionsPasseesNonFaites", () => {
  it("garde seulement les rendez-vous d'hier ou d'avant, sans attestation", () => {
    const h = (jour: number, heure: number) =>
      new Date(2026, 11, jour, heure).getTime();
    const slot = (jour: number, heure: number) => ({
      start: h(jour, heure),
      end: h(jour, heure + 1),
    });
    const now = h(17, 15);
    const l = interventionsPasseesNonFaites(
      [
        bon("demain", { status: "planifie", rdv: slot(18, 9) }),
        bon("ce-matin", { status: "planifie", rdv: slot(17, 8) }),
        bon("hier-soir", { status: "planifie", rdv: slot(16, 22) }),
        bon("avant-hier", { status: "en_cours", rdv: slot(15, 9) }),
        bon("atteste", { status: "planifie", rdv: slot(14, 9) }),
        bon("fait", { status: "termine", rdv: slot(14, 10) }),
      ],
      [
        {
          id: "r",
          type: "attestation",
          workOrderId: "atteste",
          numeroBon: "atteste",
          bailleur: "Erilia",
        } as Report,
      ],
      now,
    ).map((w) => w.id);
    expect(l).toEqual(["avant-hier", "hier-soir"]);
  });
});

describe("documentsNonTraites", () => {
  const r = (id: string, p: Partial<Report>): Report =>
    ({
      id,
      type: "attestation",
      status: "finalise",
      authorId: "u1",
      updatedAt: 0,
      ...p,
    }) as Report;
  const docs = [
    r("brouillon", { status: "brouillon" }),
    r("envoye", { status: "envoye" }),
    r("devis", { type: "devis" }),
    r("recent", { updatedAt: 5 }),
    r("ancien", {
      updatedAt: 1,
      authorId: "u2",
      intervenant: { uid: "u3", nom: "X", image: null, signedAt: null },
    }),
  ];
  it("seulement les finalisés du bon type, les plus anciens d’abord", () => {
    expect(documentsNonTraites(docs, "attestation").map((d) => d.id)).toEqual([
      "ancien",
      "recent",
    ]);
    expect(documentsNonTraites(docs, "devis").map((d) => d.id)).toEqual([
      "devis",
    ]);
  });
  it("un technicien ne voit que les siens (auteur ou intervenant)", () => {
    expect(
      documentsNonTraites(docs, "attestation", "u3").map((d) => d.id),
    ).toEqual(["ancien"]);
    expect(
      documentsNonTraites(docs, "attestation", "u1").map((d) => d.id),
    ).toEqual(["recent"]);
  });
});

describe("fraisATraiter", () => {
  it("garde les notes à traiter", () => {
    const e = (id: string, status: Expense["status"]) =>
      ({ id, status, createdAt: 0 }) as Expense;
    expect(
      fraisATraiter([
        e("a", "a_traiter"),
        e("b", "valide"),
        e("c", "rembourse"),
      ]).map((x) => x.id),
    ).toEqual(["a"]);
  });
});

describe("technicien", () => {
  const doc = (id: string, p: Partial<Report> = {}): Report =>
    ({
      id,
      type: "attestation",
      status: "brouillon",
      authorId: "u1",
      workOrderId: null,
      numeroBon: "",
      updatedAt: 0,
      ...p,
    }) as Report;

  it("liste ses interventions faites sans attestation", () => {
    const l = interventionsSansAttestation(
      [
        bon("avec", { status: "termine", assignedTo: ["u1"] }),
        bon("avec-numero", {
          status: "termine",
          assignedTo: ["u1"],
          numeroBon: "BT 2026 1",
        }),
        bon("sans", { status: "termine", assignedTo: ["u1"] }),
        bon("devis-seul", { status: "termine", assignedTo: ["u1"] }),
        bon("autre-tech", { status: "termine", assignedTo: ["u2"] }),
        bon("pas-fait", { status: "planifie", assignedTo: ["u1"] }),
      ],
      [
        doc("a", { workOrderId: "avec" }),
        doc("b", { numeroBon: "BT-2026-1" }),
        doc("c", { workOrderId: "devis-seul", type: "devis" }),
      ],
      "u1",
      NOW,
    ).map((w) => w.id);
    expect(l).toEqual(["sans", "devis-seul"]);
  });

  it("ajoute ses interventions d'hier ou d'avant restées au planning, sans attestation", () => {
    const hier = new Date(2026, 11, 11, 9).getTime();
    const ce_matin = new Date(2026, 11, 12, 8).getTime();
    const rdv = (start: number) => ({ start, end: start + 3_600_000 });
    const l = interventionsSansAttestation(
      [
        bon("hier", { status: "planifie", assignedTo: ["u1"], rdv: rdv(hier) }),
        bon("hier-fait", {
          status: "en_cours",
          assignedTo: ["u1"],
          rdv: rdv(hier),
        }),
        bon("ce-matin", {
          status: "planifie",
          assignedTo: ["u1"],
          rdv: rdv(ce_matin),
        }),
        bon("sans-rdv", { status: "a_planifier", assignedTo: ["u1"] }),
        bon("hier-autre", {
          status: "planifie",
          assignedTo: ["u2"],
          rdv: rdv(hier),
        }),
      ],
      [doc("a", { workOrderId: "hier-fait" })],
      "u1",
      NOW,
    ).map((w) => w.id);
    expect(l).toEqual(["hier"]);
  });

  it("garde ses brouillons du type demandé", () => {
    const l = brouillons(
      [
        doc("mien", { updatedAt: 2 }),
        doc("intervenant", {
          authorId: "u2",
          intervenant: { uid: "u1", nom: "X" },
          updatedAt: 1,
        } as Partial<Report>),
        doc("fini", { status: "finalise" }),
        doc("devis", { type: "devis" }),
        doc("autre", { authorId: "u2" }),
      ],
      "attestation",
      "u1",
    ).map((r) => r.id);
    expect(l).toEqual(["intervenant", "mien"]);
  });

  it("liste ses avances non remboursées", () => {
    const f = (id: string, p: Partial<Expense>) =>
      ({
        id,
        authorId: "u1",
        paymentMethod: "avance_ouvrier",
        status: "a_traiter",
        date: "2026-12-01",
        ...p,
      }) as Expense;
    const l = avancesNonRemboursees(
      [
        f("b", { date: "2026-12-05", status: "valide" }),
        f("a", {}),
        f("rembourse", { status: "rembourse" }),
        f("refusee", { status: "refuse" }),
        f("bl", { nature: "bon_livraison" }),
        f("carte", { paymentMethod: "carte_societe" }),
        f("autre", { authorId: "u2" }),
      ],
      "u1",
    ).map((e) => e.id);
    expect(l).toEqual(["a", "b"]);
  });
});
