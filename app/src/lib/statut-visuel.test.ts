import {
  statutBon,
  statutDocument,
  statutFactureVisuel,
} from "@/lib/statut-visuel";

describe("statut-visuel", () => {
  it("documents : brouillon, validé, envoyé", () => {
    expect(statutDocument("brouillon")).toMatchObject({
      ton: "warning",
      libelle: "Brouillon",
    });
    expect(statutDocument("finalise").libelle).toBe("Validé");
    expect(statutDocument("envoye")).toMatchObject({
      ton: "success",
      libelle: "Envoyé",
    });
  });
  it("factures : à traiter en orange, validée en vert", () => {
    expect(statutFactureVisuel("a_traiter")).toMatchObject({
      ton: "warning",
      libelle: "À traiter",
    });
    expect(statutFactureVisuel("valide")).toMatchObject({
      ton: "success",
      libelle: "Validée",
    });
    expect(statutFactureVisuel("refuse").ton).toBe("danger");
  });
  it("chaque état a un pictogramme", () => {
    const tous = [
      ...(["brouillon", "finalise", "envoye"] as const).map(statutDocument),
      ...(["a_traiter", "valide", "rembourse", "refuse"] as const).map(
        statutFactureVisuel,
      ),
      ...(
        [
          "a_planifier",
          "planifie",
          "en_cours",
          "termine",
          "devis_a_faire",
          "facture",
          "annule",
        ] as const
      ).map(statutBon),
    ];
    for (const s of tous) expect(s.picto).toMatch(/^[a-zA-Z]+$/);
  });
});
