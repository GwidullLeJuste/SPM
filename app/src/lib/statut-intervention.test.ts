import type { Report, WorkOrder } from "@/types/models";

import {
  changerStatutIntervention,
  etatDuBon,
  heureDebut,
  interventionCourante,
  interventionsDuJour,
  premiereDuProchainJour,
  prochaineEtape,
  resumeJournee,
} from "./statut-intervention";

const mockUpdate = jest.fn((_id: string, _patch: unknown) => Promise.resolve());
jest.mock("@/services/workOrders", () => ({
  updateWorkOrder: (id: string, patch: unknown) => mockUpdate(id, patch),
}));

const H = (h: number, m = 0, j = 14) => new Date(2026, 11, j, h, m).getTime();
const bon = (
  id: string,
  start: number,
  end: number,
  p: Partial<WorkOrder> = {},
) =>
  ({
    id,
    numeroBon: `BT ${id}`,
    rdv: { start, end },
    assignedTo: ["u1"],
    status: "planifie",
    adresse: { rue: "12 rue des Lilas", ville: "Cannes" },
    updatedAt: H(7),
    ...p,
  }) as WorkOrder;

const attestation = (p: Partial<Report>) =>
  ({
    id: "r1",
    type: "attestation",
    workOrderId: "a",
    numeroBon: "BT a",
    status: "brouillon",
    updatedAt: H(9),
    ...p,
  }) as Report;

describe("etatDuBon", () => {
  it("fait, en cours ou à faire", () => {
    expect(etatDuBon(bon("a", H(8), H(9), { status: "termine" }))).toBe("fait");
    expect(etatDuBon(bon("a", H(8), H(9), { status: "facture" }))).toBe("fait");
    expect(etatDuBon(bon("a", H(8), H(9), { status: "en_cours" }))).toBe(
      "en_cours",
    );
    expect(etatDuBon(bon("a", H(8), H(9)))).toBe("a_faire");
  });
});

describe("interventionsDuJour", () => {
  const bons = [
    bon("c", H(14), H(15)),
    bon("a", H(8), H(9), { status: "termine" }),
    bon("b", H(10), H(11)),
    bon("autre", H(9), H(10), { assignedTo: ["u2"] }),
    bon("demain", H(8, 0, 15), H(9, 0, 15)),
    bon("annule", H(11), H(12), { status: "annule" }),
    { ...bon("sans", 0, 0), rdv: null } as WorkOrder,
  ];
  it("les miennes du jour, faites comprises, triées par heure, sans les annulées", () => {
    expect(interventionsDuJour(bons, "u1", H(9)).map((w) => w.id)).toEqual([
      "a",
      "b",
      "c",
    ]);
  });
  it("la courante : la première pas faite, même si son heure est passée", () => {
    const j = interventionsDuJour(bons, "u1", H(12));
    expect(interventionCourante(j)?.id).toBe("b");
  });
  it("la courante : celle en cours passe devant", () => {
    const j = interventionsDuJour(
      [...bons, bon("d", H(15), H(16), { status: "en_cours" })],
      "u1",
      H(9),
    );
    expect(interventionCourante(j)?.id).toBe("d");
  });
  it("en cours depuis hier : dans la frise, en tête, et c'est la courante", () => {
    const j = interventionsDuJour(
      [
        ...bons,
        bon("hier", H(16, 0, 13), H(17, 0, 13), { status: "en_cours" }),
      ],
      "u1",
      H(9),
    );
    expect(j.map((w) => w.id)).toEqual(["hier", "a", "b", "c"]);
    expect(interventionCourante(j)?.id).toBe("hier");
  });
  it("en cours sans rendez-vous : gardée quand même, en tête", () => {
    const sansRdv = {
      ...bon("x", 0, 0, { status: "en_cours" }),
      rdv: null,
    } as WorkOrder;
    const j = interventionsDuJour([...bons, sansRdv], "u1", H(9));
    expect(j[0].id).toBe("x");
    expect(interventionCourante(j)?.id).toBe("x");
  });
  it("un en cours d'un autre ou annulé n'entre pas", () => {
    const j = interventionsDuJour(
      [
        bon("lui", H(8, 0, 13), H(9, 0, 13), {
          status: "en_cours",
          assignedTo: ["u2"],
        }),
      ],
      "u1",
      H(9),
    );
    expect(j).toEqual([]);
  });
  it("rendez-vous qui passe minuit ou sur plusieurs jours : compris", () => {
    const l = [
      bon("nuit", H(22, 0, 13), H(1, 0, 14)),
      bon("chantier", H(8, 0, 12), H(17, 0, 16)),
      bon("ce-soir", H(23, 0, 14), H(2, 0, 15)),
    ];
    expect(interventionsDuJour(l, "u1", H(9)).map((w) => w.id)).toEqual([
      "chantier",
      "nuit",
      "ce-soir",
    ]);
  });
  it("limite de minuit : fini pile à minuit hier ou commençant pile à minuit demain, exclus", () => {
    const l = [
      bon("finiMinuit", H(22, 0, 13), H(0, 0, 14)),
      bon("debutMinuit", H(0, 0, 14), H(1, 0, 14)),
      bon("demainMinuit", H(0, 0, 15), H(1, 0, 15)),
      bon("finDeJournee", H(23, 30), H(23, 59)),
    ];
    expect(interventionsDuJour(l, "u1", H(23, 59)).map((w) => w.id)).toEqual([
      "debutMinuit",
      "finDeJournee",
    ]);
    // Juste après minuit, on est le lendemain
    expect(interventionsDuJour(l, "u1", H(0, 0, 15)).map((w) => w.id)).toEqual([
      "demainMinuit",
    ]);
  });
  it("à planifier : sans rendez-vous, absente ; avec un rendez-vous aujourd'hui, à faire", () => {
    const sansRdv = {
      ...bon("ap", 0, 0, { status: "a_planifier" }),
      rdv: null,
    } as WorkOrder;
    const avecRdv = bon("ap2", H(10), H(11), { status: "a_planifier" });
    const j = interventionsDuJour([sansRdv, avecRdv], "u1", H(9));
    expect(j.map((w) => w.id)).toEqual(["ap2"]);
    expect(interventionCourante(j)?.id).toBe("ap2");
  });
  it("tout est fait : aucune courante", () => {
    expect(
      interventionCourante([bon("a", H(8), H(9), { status: "termine" })]),
    ).toBeNull();
  });
  it("journée vide : la première du prochain jour qui en a", () => {
    const l = [
      bon("loin", H(8, 0, 18), H(9, 0, 18)),
      bon("tard", H(14, 0, 16), H(15, 0, 16)),
      bon("tot", H(7, 0, 16), H(8, 0, 16)),
      bon("faite", H(7, 0, 15), H(8, 0, 15), { status: "termine" }),
      bon("hier", H(8, 0, 13), H(9, 0, 13)),
    ];
    expect(premiereDuProchainJour(l, "u1", H(12))?.id).toBe("tot");
    expect(premiereDuProchainJour([], "u1", H(12))).toBeNull();
  });
});

describe("resumeJournee", () => {
  it("compte les interventions et celles déjà faites", () => {
    const a = bon("a", H(8), H(9), { status: "termine" });
    const b = bon("b", H(10), H(11));
    expect(resumeJournee([])).toBe("Aucune intervention aujourd'hui");
    expect(resumeJournee([b])).toBe("1 intervention");
    expect(resumeJournee([a, b])).toBe("2 interventions, 1 déjà faite");
    expect(resumeJournee([a, { ...a, id: "c" }, b])).toBe(
      "3 interventions, 2 déjà faites",
    );
    expect(resumeJournee([a])).toBe("1 intervention, déjà faite");
    expect(resumeJournee([a, { ...a, id: "c" }])).toBe(
      "2 interventions, toutes faites",
    );
  });
});

describe("prochaineEtape", () => {
  const wo = bon("a", H(10), H(11));
  it("pas commencée, avant l'heure : J'y vais", () => {
    expect(prochaineEtape(wo, [], { now: H(9), parti: false })).toEqual({
      etape: "y_aller",
    });
  });
  it("pas commencée, parti ou à l'heure : Je commence", () => {
    expect(prochaineEtape(wo, [], { now: H(9), parti: true }).etape).toBe(
      "commencer",
    );
    expect(prochaineEtape(wo, [], { now: H(10), parti: false }).etape).toBe(
      "commencer",
    );
  });
  it("sans adresse : directement Je commence", () => {
    const sans = { ...wo, adresse: { rue: "", ville: "" } };
    expect(prochaineEtape(sans, [], { now: H(9), parti: false }).etape).toBe(
      "commencer",
    );
  });
  it("en cours sans attestation : faire l'attestation", () => {
    const enCours = { ...wo, status: "en_cours" as const };
    expect(prochaineEtape(enCours, [], { now: H(10), parti: true })).toEqual({
      etape: "attestation",
    });
  });
  it("en cours avec un brouillon : le finir", () => {
    const enCours = { ...wo, status: "en_cours" as const };
    expect(
      prochaineEtape(enCours, [attestation({})], { now: H(10), parti: true }),
    ).toEqual({ etape: "finir_attestation", attestationId: "r1" });
  });
  it("en cours avec l'attestation finalisée : Terminé", () => {
    const enCours = { ...wo, status: "en_cours" as const };
    const r = attestation({ status: "finalise" });
    expect(prochaineEtape(enCours, [r], { now: H(10), parti: true })).toEqual({
      etape: "terminer",
      attestationId: "r1",
    });
  });
  it("un devis ne compte pas comme attestation", () => {
    const enCours = { ...wo, status: "en_cours" as const };
    const d = attestation({ type: "devis", status: "finalise" });
    expect(
      prochaineEtape(enCours, [d], { now: H(10), parti: true }).etape,
    ).toBe("attestation");
  });
  it("faite : rien à faire", () => {
    expect(
      prochaineEtape({ ...wo, status: "termine" }, [], {
        now: H(12),
        parti: true,
      }).etape,
    ).toBe("fait");
  });
});

describe("heureDebut", () => {
  it("l'heure notée en appuyant sur Je commence, sinon la dernière modification", () => {
    const enCours = bon("a", H(8), H(9), {
      status: "en_cours",
      updatedAt: H(8, 5),
    });
    expect(heureDebut(enCours, { a: H(8, 42) })).toBe(H(8, 42));
    expect(heureDebut(enCours, {})).toBe(H(8, 5));
    expect(heureDebut(bon("a", H(8), H(9)), { a: H(8, 42) })).toBeNull();
  });

  it("jamais avant l'heure prévue du rendez-vous", () => {
    const ancien = bon("a", H(8, 30), H(9), {
      status: "en_cours",
      updatedAt: H(7),
    });
    expect(heureDebut(ancien, {})).toBe(H(8, 30));
  });
});

describe("changerStatutIntervention", () => {
  beforeEach(() => mockUpdate.mockClear());
  it("Je commence : le bon passe en cours", async () => {
    await changerStatutIntervention(bon("a", H(8), H(9)), "commencer", "u1");
    expect(mockUpdate).toHaveBeenCalledWith("a", { status: "en_cours" });
  });
  it("Terminé : le bon passe terminé", async () => {
    await changerStatutIntervention(
      bon("a", H(8), H(9), { status: "en_cours" }),
      "terminer",
      "u1",
    );
    expect(mockUpdate).toHaveBeenCalledWith("a", { status: "termine" });
  });
  it("refuse ce qui n'est pas permis (comme la montre)", async () => {
    await expect(
      changerStatutIntervention(
        bon("a", H(8), H(9), { status: "en_cours" }),
        "commencer",
        "u1",
      ),
    ).rejects.toThrow("Intervention déjà commencée.");
    await expect(
      changerStatutIntervention(bon("a", H(8), H(9)), "terminer", "u1"),
    ).rejects.toThrow("L'intervention n'est pas en cours.");
    await expect(
      changerStatutIntervention(
        bon("a", H(8), H(9), { assignedTo: ["u2"] }),
        "commencer",
        "u1",
      ),
    ).rejects.toThrow();
    expect(mockUpdate).not.toHaveBeenCalled();
  });
});
