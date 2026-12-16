import {
  notifsBon,
  notifsCommande,
  notifsFacture,
  notifsRelance,
  notifsRetour,
  quandFr,
  texteRappel,
} from "./messages";

const t = (j: number, h: number, m = 0) => Date.UTC(2026, 11, j, h - 1, m); // heure de Paris
const now = t(14, 8);
const bon = (o: object) =>
  ({
    residence: "Les Mimosas",
    adresse: { rue: "1 rue X", ville: "Nice" },
    objet: "Volet roulant bloqué",
    status: "planifie",
    rdv: { start: t(14, 10), end: t(14, 11) },
    assignedTo: ["R"],
    ...o,
  }) as never;

describe("notifications", () => {
  it("date de Paris", () => {
    expect(quandFr(t(14, 10))).toBe("lun. 14 déc. à 10:00");
  });

  it("nouveau rendez-vous, sans prévenir celui qui l’a posé", () => {
    const n = notifsBon(
      "b1",
      bon({ rdv: null, assignedTo: [] }),
      bon({ assignedTo: ["R", "L"], updatedBy: "L" }),
      now,
    );
    expect(n).toEqual([
      {
        uids: ["R"],
        titre: "Nouveau rendez-vous",
        corps: "lun. 14 déc. à 10:00 · Les Mimosas, Nice\nVolet roulant bloqué",
        url: "/bon/b1",
      },
    ]);
  });

  it("rendez-vous déplacé", () => {
    const n = notifsBon(
      "b1",
      bon({}),
      bon({ rdv: { start: t(14, 14), end: t(14, 15) }, updatedBy: "S" }),
      now,
    );
    expect(n).toHaveLength(1);
    expect(n[0].titre).toBe("Rendez-vous déplacé");
    expect(n[0].corps).toBe(
      "Les Mimosas, Nice : lun. 14 déc. à 14:00 (au lieu de lun. 14 déc. à 10:00)",
    );
  });

  it("retiré du planning ; rien pour un rendez-vous passé ou sans changement", () => {
    expect(
      notifsBon(
        "b1",
        bon({}),
        bon({ rdv: null, assignedTo: [], updatedBy: "S" }),
        now,
      )[0].titre,
    ).toBe("Rendez-vous retiré");
    expect(notifsBon("b1", bon({}), bon({ objet: "autre" }), now)).toEqual([]);
    expect(notifsBon("b1", bon({ rdv: null }), bon({}), t(15, 8))).toEqual([]);
  });

  it("pas de nom ni de téléphone de locataire", () => {
    const n = notifsBon(
      "b1",
      null,
      bon({ locataire: { nom: "Mme X", telephone: "0600000000" } }),
      now,
    );
    expect(JSON.stringify(n)).not.toMatch(/Mme X|0600000000/);
  });

  it("factures", () => {
    const f = {
      authorId: "R",
      authorName: "Romain",
      fournisseur: "Quincaillerie",
      montantTTC: 42.5,
      date: "2026-12-14",
      status: "a_traiter",
      paymentMethod: "avance_ouvrier",
    } as never;
    expect(notifsFacture("f1", null, f, ["A", "S", "R"])).toEqual([
      {
        uids: ["A", "S"],
        titre: "Nouvelle facture à traiter",
        corps: "Romain · Quincaillerie · 42,50 €",
        url: "/facture/f1",
      },
    ]);
    const remb = notifsFacture(
      "f1",
      f,
      { ...(f as object), status: "rembourse" } as never,
      ["A"],
    );
    expect(remb[0]).toMatchObject({ uids: ["R"], titre: "Facture remboursée" });
    expect(notifsFacture("f1", f, f, ["A"])).toEqual([]);
  });

  it("rappel du soir", () => {
    expect(texteRappel({ attestations: 2, devis: 1, sansAttestation: 0 })).toBe(
      "Il vous reste 2 attestations à finir et 1 devis à finir.",
    );
    expect(texteRappel({ attestations: 0, devis: 0, sansAttestation: 1 })).toBe(
      "Il vous reste 1 intervention d'aujourd'hui sans attestation.",
    );
    expect(
      texteRappel({ attestations: 0, devis: 0, sansAttestation: 0 }),
    ).toBeNull();
  });
});

describe("commande de matériel", () => {
  const c = {
    materiel: "Tablier de volet roulant",
    quantite: 1,
    urgent: true,
    details: { largeur: "770", hauteur: "2300" },
    demandePar: "T1",
  };
  it("prévient le bureau à la création, sauf le demandeur", () => {
    const n = notifsCommande("k1", null, c, ["A", "S", "T1"], { T1: "Romain" });
    expect(n).toEqual([
      {
        uids: ["A", "S"],
        titre: "Matériel à commander · urgent",
        corps: "Romain : Tablier de volet roulant (L 770 × H 2300 mm)",
        url: "/commandes?id=k1",
      },
    ]);
  });
  it("rien à la modification", () => {
    expect(
      notifsCommande("k1", c, { ...c, quantite: 2 }, ["A"], { T1: "Romain" }),
    ).toEqual([]);
  });
  it("rien pour du matériel déjà en stock, « à récupérer » s'il est dispo chez un fournisseur", () => {
    expect(
      notifsCommande("k1", null, { ...c, dispo: "bureau" }, ["A"], {}),
    ).toEqual([]);
    expect(
      notifsCommande("k1", null, { ...c, dispo: "personne" }, ["A"], {}),
    ).toEqual([]);
    const n = notifsCommande(
      "k1",
      null,
      { ...c, urgent: false, dispo: "fournisseur", fournisseur: { nom: "F1" } },
      ["A"],
      {},
    );
    expect(n[0].titre).toBe("Matériel à récupérer");
    expect(n[0].corps).toBe(
      "Un technicien : Tablier de volet roulant (L 770 × H 2300 mm) chez F1",
    );
  });
  const base = {
    ...c,
    details: {},
    statut: "a_commander",
    fournisseur: { nom: "F1" },
  };
  it("prévient le demandeur quand la commande avance, jamais l'auteur", () => {
    const cmd = notifsCommande(
      "k1",
      base,
      { ...base, statut: "commandee", updatedBy: "S" },
      [],
      {},
    );
    expect(cmd).toEqual([
      {
        uids: ["T1"],
        titre: "Matériel commandé",
        corps: "Tablier de volet roulant chez F1",
        url: "/commandes?id=k1",
      },
    ]);
    expect(
      notifsCommande(
        "k1",
        base,
        { ...base, statut: "commandee", updatedBy: "T1" },
        [],
        {},
      ),
    ).toEqual([]);
    const pret = notifsCommande(
      "k1",
      base,
      { ...base, statut: "a_recuperer", updatedBy: "S" },
      [],
      {},
    );
    expect(pret[0].titre).toBe("Matériel prêt");
    expect(pret[0].corps).toBe(
      "Tablier de volet roulant : à récupérer chez F1",
    );
  });
  it("prévient la personne qui doit aller chercher le matériel", () => {
    const a = { ...base, statut: "a_recuperer" };
    const n = notifsCommande(
      "k1",
      a,
      { ...a, recuperateur: "T2", updatedBy: "S" },
      [],
      {},
    );
    expect(n).toEqual([
      {
        uids: ["T2"],
        titre: "Matériel à récupérer",
        corps: "Tablier de volet roulant chez F1",
        url: "/commandes?id=k1",
      },
    ]);
  });
  it("dit qui a récupéré ou reçu le matériel et où il est", () => {
    const a = { ...base, statut: "a_recuperer" };
    const noms = { T2: "Ludwig", S: "Samantha" };
    const r = notifsCommande(
      "k1",
      a,
      {
        ...a,
        statut: "recuperee",
        recupereePar: "T2",
        rangement: "personne",
        detenteur: "T2",
        updatedBy: "T2",
      },
      [],
      noms,
    );
    expect(r).toEqual([
      {
        uids: ["T1"],
        titre: "Matériel récupéré",
        corps: "Tablier de volet roulant : récupéré par Ludwig, avec Ludwig",
        url: "/commandes?id=k1",
      },
    ]);
    const l = notifsCommande(
      "k1",
      a,
      {
        ...a,
        statut: "recuperee",
        livree: true,
        recupereePar: "S",
        rangement: "bureau",
        updatedBy: "S",
      },
      [],
      noms,
    );
    expect(l[0]).toMatchObject({
      uids: ["T1"],
      titre: "Matériel livré",
      corps: "Tablier de volet roulant : livré, reçu par Samantha, au bureau",
    });
  });
  it("prévient la personne à qui le matériel est confié", () => {
    const a = { ...base, statut: "recuperee", rangement: "bureau" };
    const n = notifsCommande(
      "k1",
      a,
      { ...a, rangement: "personne", detenteur: "T1", updatedBy: "S" },
      [],
      {},
    );
    expect(n).toEqual([
      {
        uids: ["T1"],
        titre: "Matériel avec vous",
        corps: "Tablier de volet roulant : vous l'avez avec vous",
        url: "/commandes?id=k1",
      },
    ]);
  });
});

describe("notifsRelance", () => {
  const r = {
    authorId: "R",
    authorName: "Romain",
    total: 45.5,
    nombre: 2,
    demandeLe: 1,
  };
  it("prévient le bureau (sans le demandeur)", () => {
    expect(notifsRelance(null, r, ["A", "S", "R"])).toEqual([
      {
        uids: ["A", "S"],
        titre: "Remboursement demandé",
        corps: "Romain demande 45,50 € (2 factures).",
        url: "/documents?onglet=facture",
      },
    ]);
  });
  it("relance : nouvelle date", () => {
    expect(notifsRelance(r, { ...r, demandeLe: 2 }, ["A"])[0].titre).toBe(
      "Relance : remboursement demandé",
    );
  });
  it("rien si la date ne change pas ou si supprimée", () => {
    expect(notifsRelance(r, { ...r }, ["A"])).toEqual([]);
    expect(notifsRelance(r, null, ["A"])).toEqual([]);
  });
});

describe("notifsRetour", () => {
  const r = {
    type: "bug" as const,
    texte: "Le bouton PDF ne marche pas",
    auteurUid: "O",
    auteurNom: "Romain",
    statut: "nouveau" as const,
  };
  it("nouveau : prévient le patron", () => {
    expect(notifsRetour(null, r, ["A"])).toEqual([
      {
        uids: ["A"],
        titre: "Bug signalé",
        corps: "Romain : Le bouton PDF ne marche pas",
        url: "/retours",
      },
    ]);
  });
  it("le patron ne se prévient pas lui-même", () => {
    expect(notifsRetour(null, { ...r, auteurUid: "A" }, ["A"])).toEqual([]);
  });
  it("lu seulement : rien", () => {
    expect(notifsRetour(r, { ...r, statut: "vu" }, ["A"])).toEqual([]);
  });
  it("fait avec réponse : prévient l'auteur", () => {
    expect(
      notifsRetour(r, { ...r, statut: "fait", reponse: "Corrigé" }, ["A"]),
    ).toEqual([
      {
        uids: ["O"],
        titre: "Votre demande est faite",
        corps: "Corrigé",
        url: "/retours",
      },
    ]);
  });
});
