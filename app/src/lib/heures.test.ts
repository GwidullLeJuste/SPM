import {
  absenceDuJour,
  ecartJour,
  jourFerie,
  paques,
  aRemplir,
  auDela,
  dureeJour,
  erreurPlages,
  HORAIRE_NORMAL,
  joursAffiches,
  joursHeuresARemplir,
  joursComplets,
  journeeNormale,
  lundiDe,
  resumeMois,
  semainesASigner,
  semainesDuMois,
  signable,
  texteDuree,
  titreSemaine,
  totalSemaine,
} from "./heures";
import type { SemaineHeures } from "@/types/models";

const semaine = (
  lundi: string,
  jours: SemaineHeures["jours"],
): SemaineHeures => ({
  id: `u_${lundi}`,
  uid: "u",
  lundi,
  jours,
  statut: "brouillon",
  createdAt: 0,
  updatedAt: 0,
});

describe("heures", () => {
  it("l'horaire normal fait 39 h", () => {
    const total = Object.keys(HORAIRE_NORMAL).reduce(
      (t, k) => t + dureeJour({ plages: HORAIRE_NORMAL[Number(k)] }),
      0,
    );
    expect(total).toBe(39 * 60);
    expect(dureeJour({ plages: journeeNormale("2026-12-15") })).toBe(570);
    expect(dureeJour({ plages: journeeNormale("2026-12-18") })).toBe(240);
  });

  it("semaines du lundi, à cheval comptées entières", () => {
    expect(lundiDe("2026-12-16")).toBe("2026-12-14");
    expect(lundiDe("2026-12-14")).toBe("2026-12-14");
    expect(lundiDe("2026-12-20")).toBe("2026-12-14");
    expect(semainesDuMois(2026, 12)).toEqual([
      "2026-11-30",
      "2026-12-07",
      "2026-12-14",
      "2026-12-21",
      "2026-12-28",
    ]);
    expect(titreSemaine("2026-12-28")).toBe("28 déc. – 3 janv.");
    expect(titreSemaine("2026-12-14")).toBe("14 – 20 déc.");
  });

  it("durées et texte", () => {
    expect(texteDuree(570)).toBe("9 h 30");
    expect(texteDuree(480)).toBe("8 h");
    expect(auDela(41 * 60)).toBe(120);
    expect(auDela(30 * 60)).toBe(0);
  });

  it("journée sans pause : une seule plage", () => {
    expect(dureeJour({ plages: [{ debut: "07:00", fin: "15:00" }] })).toBe(480);
    expect(erreurPlages([{ debut: "07:00", fin: "15:00" }])).toBeNull();
  });

  it("refuse les plages fausses", () => {
    expect(erreurPlages([{ debut: "12:00", fin: "08:00" }])).toMatch(/après/);
    expect(
      erreurPlages([
        { debut: "08:00", fin: "12:00" },
        { debut: "11:00", fin: "13:00" },
      ]),
    ).toMatch(/chevauchent/);
    expect(erreurPlages([{ debut: "8:00", fin: "12:00" }])).toMatch(
      /incomplète/,
    );
  });

  it("congés repris des absences, sauf si des heures sont notées", () => {
    const abs = [
      {
        uid: "u",
        du: "2026-12-15",
        au: "2026-12-16",
        motif: "conges" as const,
      },
    ];
    expect(absenceDuJour(abs, "u", "2026-12-15")).toBe("conges");
    expect(absenceDuJour(abs, "v", "2026-12-15")).toBeNull();
    const s = semaine("2026-12-14", {
      "2026-12-14": { plages: journeeNormale("2026-12-14") },
      "2026-12-16": { plages: [{ debut: "08:00", fin: "10:00" }] },
    });
    const j = joursAffiches(s, "2026-12-14", "u", abs);
    expect(j.map((x) => x.etat)).toEqual([
      "rempli",
      "absent",
      "rempli",
      "a_remplir",
      "a_remplir",
      "repos",
      "repos",
    ]);
    expect(totalSemaine(j)).toBe(480 + 120);
    expect(aRemplir(j)).toEqual(["2026-12-17", "2026-12-18"]);
    expect(joursComplets(j)["2026-12-15"]).toEqual({
      plages: [],
      absence: "conges",
    });
  });

  it("signable à partir du vendredi", () => {
    expect(signable("2026-12-14", "2026-12-17")).toBe(false);
    expect(signable("2026-12-14", "2026-12-18")).toBe(true);
  });

  it("résumé du mois : heures au-delà de 39 h par semaine", () => {
    const jours: SemaineHeures["jours"] = {};
    for (const d of ["14", "15", "16", "17", "18"])
      jours[`2026-12-${d}`] = { plages: journeeNormale(`2026-12-${d}`) };
    jours["2026-12-15"] = {
      plages: [
        { debut: "07:30", fin: "12:00" },
        { debut: "12:30", fin: "19:30" },
      ],
    };
    const r = resumeMois(2026, 12, [semaine("2026-12-14", jours)], "u", []);
    expect(r.semaines).toHaveLength(5);
    expect(r.semaines[2].minutes).toBe(41 * 60);
    expect(r.auDela).toBe(120);
  });

  it("semaines à signer", () => {
    expect(semainesASigner([], "2026-12-16")).toEqual(["2026-12-07"]);
    expect(semainesASigner([], "2026-12-18")).toEqual([
      "2026-12-07",
      "2026-12-14",
    ]);
    expect(
      semainesASigner(
        [
          { lundi: "2026-11-23", statut: "brouillon" },
          { lundi: "2026-12-07", statut: "signee" },
        ],
        "2026-12-16",
      ),
    ).toEqual(["2026-11-23"]);
  });

  it("jours fériés : pas à remplir, mais on peut y noter des heures", () => {
    expect(paques(2027)).toBe("2027-03-28");
    expect(jourFerie("2026-12-25")).toBe("Noël");
    expect(jourFerie("2027-05-17")).toBe("Lundi de Pentecôte");
    expect(jourFerie("2026-12-24")).toBeNull();
    const j = joursAffiches(null, "2026-12-21", "u", []);
    expect(j.map((x) => x.etat)).toEqual([
      "a_remplir",
      "a_remplir",
      "a_remplir",
      "a_remplir",
      "ferie",
      "repos",
      "repos",
    ]);
    const s = semaine("2026-12-21", {
      "2026-12-25": { plages: [{ debut: "08:00", fin: "12:00" }] },
    });
    const v = joursAffiches(s, "2026-12-21", "u", [])[4];
    expect(v.etat).toBe("rempli");
    expect(ecartJour(v)).toBe(240);
  });
});

describe("heures de la veille (et du jour après 18 h) à remplir", () => {
  // Mercredi 16/12/2026 ; mardi 15/12 = la veille
  const semaine = (
    jours: Record<string, { plages: { debut: string; fin: string }[] }>,
    statut: "brouillon" | "signee" = "brouillon",
  ) => ({
    lundi: "2026-12-14",
    statut,
    jours,
  });
  const plein = { plages: [{ debut: "08:00", fin: "12:00" }] };

  it("avant 18 h : seulement la veille", () => {
    expect(
      joursHeuresARemplir([], "u", [], new Date(2026, 11, 16, 10)),
    ).toEqual(["2026-12-15"]);
  });
  it("après 18 h : la veille et aujourd'hui", () => {
    expect(
      joursHeuresARemplir([], "u", [], new Date(2026, 11, 16, 18, 5)),
    ).toEqual(["2026-12-15", "2026-12-16"]);
  });
  it("rien si c'est rempli, absent ou signé", () => {
    const m = new Date(2026, 11, 16, 19);
    expect(
      joursHeuresARemplir(
        [semaine({ "2026-12-15": plein, "2026-12-16": plein })],
        "u",
        [],
        m,
      ),
    ).toEqual([]);
    expect(
      joursHeuresARemplir(
        [semaine({ "2026-12-16": plein })],
        "u",
        [{ uid: "u", du: "2026-12-15", au: "2026-12-15", motif: "conges" }],
        m,
      ),
    ).toEqual([]);
    expect(joursHeuresARemplir([semaine({}, "signee")], "u", [], m)).toEqual(
      [],
    );
  });
  it("lundi matin : dimanche n'est pas à remplir", () => {
    expect(joursHeuresARemplir([], "u", [], new Date(2026, 11, 14, 9))).toEqual(
      [],
    );
  });
});

it.each([{}, { plages: "x" }, { plages: [null] }])("jour abîmé %j : compté 0, sans planter", (brut) => {
  const abime = brut as unknown as SemaineHeures["jours"][string];
  expect(dureeJour(abime)).toBe(0);
  const [j] = joursAffiches(
    semaine("2026-12-14", { "2026-12-14": abime }),
    "2026-12-14",
    "u",
    [],
  );
  expect(j.minutes).toBe(0);
});
