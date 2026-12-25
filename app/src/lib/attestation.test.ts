import type { ReportPhoto, WorkOrder } from "@/types/models";

import {
  attestationManques,
  defaultSignataire,
  planningCandidates,
  signataireOptions,
  signatairePrefill,
  signatureSvg,
  strokePath,
} from "./attestation";

const loc = { nom: "Mme Exemple Rose", telephone: "06 00 00 00 11" };
const gest = {
  nom: "Bruno Exemple",
  role: "Gestionnaire" as const,
  telephone: "06 00 00 00 22",
  mail: "bruno@example.invalid",
};

describe("attestation", () => {
  it("signataires proposés et coordonnées", () => {
    expect(signataireOptions({ locataire: loc, gestionnaire: gest })).toEqual([
      "locataire",
      "gestionnaire",
      "autre",
    ]);
    expect(signataireOptions({ locataire: null, gestionnaire: gest })).toEqual([
      "gestionnaire",
      "autre",
    ]);
    expect(signataireOptions({ locataire: null, gestionnaire: null })).toEqual([
      "autre",
    ]);
    expect(defaultSignataire({ locataire: null, gestionnaire: gest })).toBe(
      "gestionnaire",
    );
    expect(
      signatairePrefill("locataire", { locataire: loc, gestionnaire: gest }),
    ).toEqual({
      nom: "Mme Exemple Rose",
      qualite: "Locataire",
      telephone: "06 00 00 00 11",
      mail: "",
    });
    expect(
      signatairePrefill("gestionnaire", { locataire: loc, gestionnaire: gest }),
    ).toMatchObject({ nom: "Bruno Exemple", mail: "bruno@example.invalid" });
    expect(
      signatairePrefill("autre", { locataire: loc, gestionnaire: gest }).nom,
    ).toBe("");
  });

  it("ce qui manque avant validation", () => {
    const base = {
      dateIntervention: "2026-12-12",
      constat: "",
      travauxRealises: "",
      signature: null,
      photos: [] as ReportPhoto[],
    };
    expect(attestationManques(base)).toEqual([
      "le constat",
      "le compte-rendu",
      "au moins une photo",
      "la signature",
    ]);
    // Jamais validée sans photo (choix de Ludwig 25/12)
    base.photos = [{ path: "p", kind: "avant", takenAt: 1 }];
    const sig = {
      signataire: "autre" as const,
      nom: "",
      image: "data:x",
      signedAt: 1,
    };
    expect(
      attestationManques({
        ...base,
        constat: "a",
        travauxRealises: "b",
        signature: sig,
      }),
    ).toEqual(["le nom du signataire"]);
    expect(
      attestationManques({
        ...base,
        constat: "a",
        travauxRealises: "b",
        signature: { ...sig, nom: "X" },
      }),
    ).toEqual([]);
    expect(
      attestationManques({
        ...base,
        constat: "a",
        travauxRealises: "b",
        signature: { ...sig, nom: "X" },
        etatIntervention: "a_reprendre",
      }),
    ).toEqual(["ce qui reste à faire"]);
  });

  it("interventions : jour, puis passées, puis à venir", () => {
    const now = new Date(2026, 11, 12, 10).getTime();
    const wo = (id: string, day: number, h: number, status = "planifie") =>
      ({
        id,
        status,
        rdv: { start: new Date(2026, 11, day, h).getTime(), end: 0 },
      }) as unknown as WorkOrder;
    const list = [
      wo("futur", 14, 8),
      wo("hier", 11, 8),
      wo("ajd-tard", 12, 15),
      wo("ajd-tot", 12, 8),
      wo("avant-hier", 10, 8),
      wo("annule", 12, 9, "annule"),
      { id: "sans", rdv: null } as unknown as WorkOrder,
    ];
    expect(planningCandidates(list, now).map((w) => w.id)).toEqual([
      "ajd-tot",
      "ajd-tard",
      "hier",
      "avant-hier",
      "futur",
    ]);
  });

  it("signature en SVG", () => {
    expect(strokePath([{ x: 1, y: 2 }])).toBe("M1 2l0.1 0");
    expect(
      strokePath([
        { x: 1, y: 2 },
        { x: 3.04, y: 4 },
      ]),
    ).toBe("M1 2L3 4");
    const uri = signatureSvg(
      [
        [
          { x: 1, y: 2 },
          { x: 3, y: 4 },
        ],
      ],
      300,
      150,
    );
    expect(decodeURIComponent(uri)).toContain('<path d="M1 2L3 4"');
    expect(uri.startsWith("data:image/svg+xml")).toBe(true);
  });
});
