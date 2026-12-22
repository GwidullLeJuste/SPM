import {
  debutEnDirect,
  notifsAbsence,
  notifsBon,
  notifsBonSuivi,
  notifsCommande,
  notifsDocument,
  notifsEvenement,
  notifsHeures,
  notifsFacture,
  notifsRelance,
  notifsRetour,
  avisDuJour,
  avisPlantage,
  PLANTAGE_AVIS_PAR_JOUR,
  empreinteServeur,
  plantageDuCompte,
  PLANTAGES_PAR_COMPTE,
  PLANTAGE_AVIS_PAR_COMPTE,
  type CompteDuJour,
  notifsPlantage,
  PLANTAGE_AVIS_MS,
  quandFr,
  texteRappel,
  texteSauvegardes,
  absenteToutLaSemaine,
  acteurDe,
  niveauSauvegardes,
  alerterSauvegardes,
  ficheBon,
} from "./messages";

const t = (j: number, h: number, m = 0) => Date.UTC(2026, 11, j, h - 1, m); // heure de Paris
const now = t(14, 8);
const bon = (o: object) =>
  ({
    numeroBon: "2026130400",
    bailleur: "Erilia",
    residence: "Les Mimosas",
    adresse: { rue: "1 rue X, Bât B, Apt 12", codePostal: "06000", ville: "Nice" },
    lieuType: "logement_occupe",
    locataire: { nom: "Mme Dupont", telephone: "06 12 34 56 78" },
    objet: "Volet roulant bloqué",
    status: "planifie",
    rdv: { start: t(14, 10), end: t(14, 11) },
    assignedTo: ["R"],
    ...o,
  }) as never;

/** Fiche complète du bon de test (choix de Ludwig 16/12 : notifications explicites) */
const FICHE = [
  "BT 2026130400 · Erilia",
  "Mme Dupont · 06 12 34 56 78",
  "1 rue X, Bât B, Apt 12 — Les Mimosas, 06000 Nice",
  "Volet roulant bloqué",
].join("\n");

describe("fiche d'un bon", () => {
  it("n°, bailleur, locataire et téléphone, adresse complète, objet entier", () => {
    expect(ficheBon(bon({})).join("\n")).toBe(FICHE);
  });
  it("urgence, contact sur place, endroit ; objet jamais coupé", () => {
    const long = "Fuite sous l'évier de la cuisine, ".repeat(5).trim();
    expect(
      ficheBon(
        bon({
          numeroBon: "URG-20261214-0930",
          urgence: true,
          lieuType: "parties_communes",
          locataire: null,
          endroit: "Hall bât A",
          contactSurPlace: { nom: "M. Gardien", role: "Gestionnaire", telephone: "04 93 00 00 00" },
          objet: long,
        }),
      ),
    ).toEqual([
      "URG-20261214-0930 · Erilia · URGENT",
      "Parties communes",
      "Sur place : M. Gardien · 04 93 00 00 00",
      "1 rue X, Bât B, Apt 12, Hall bât A — Les Mimosas, 06000 Nice",
      long,
    ]);
  });
  it("parties vides sautées", () => {
    expect(
      ficheBon({ residence: "Les Mimosas", adresse: { rue: "", ville: "Nice" }, objet: "" }),
    ).toEqual(["Locataire non renseigné", "Les Mimosas, Nice"]);
  });
});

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
      "L",
    );
    expect(n).toEqual([
      {
        uids: ["R"],
        theme: "rdv",
        titre: "Nouveau rendez-vous · lun. 14 déc. à 10:00",
        corps: FICHE,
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
    expect(n[0].titre).toBe(
      "Rendez-vous déplacé · lun. 14 déc. à 14:00 (au lieu de lun. 14 déc. à 10:00)",
    );
    expect(n[0].corps).toBe(FICHE);
  });

  it("retiré du planning ; rien pour un rendez-vous passé ou sans changement", () => {
    const retire = notifsBon(
      "b1",
      bon({}),
      bon({ rdv: null, assignedTo: [], updatedBy: "S" }),
      now,
    )[0];
    expect(retire.titre).toBe("Rendez-vous retiré · lun. 14 déc. à 10:00");
    expect(retire.corps).toBe(FICHE);
    expect(notifsBon("b1", bon({}), bon({ objet: "autre" }), now)).toEqual([]);
    expect(notifsBon("b1", bon({ rdv: null }), bon({}), t(15, 8))).toEqual([]);
  });

  it("explicite : nom et téléphone du locataire, adresse, n° de bon, objet", () => {
    const [n] = notifsBon("b1", null, bon({}), now);
    for (const x of ["Mme Dupont", "06 12 34 56 78", "1 rue X", "06000 Nice", "BT 2026130400", "Erilia", "Volet roulant bloqué"])
      expect(n.corps).toContain(x);
  });

  it("bon repris (créé avec une date de plus de 7 jours) : rien", () => {
    const vieux = now - 30 * 86_400_000;
    expect(notifsBon("b1", null, bon({ createdAt: vieux }), now)).toEqual([]);
    expect(notifsBon("b1", null, bon({ createdAt: now - 3_600_000 }), now)).toHaveLength(1);
  });

  it("l'acteur passé en paramètre n'est jamais prévenu (même sans updatedBy)", () => {
    expect(notifsBon("b1", bon({}), bon({ rdv: null, assignedTo: [] }), now, "R")).toEqual([]);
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
        theme: "factures",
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
    expect(remb[0]).toMatchObject({
      uids: ["R"],
      theme: "factures",
      titre: "Facture remboursée",
    });
    expect(notifsFacture("f1", f, f, ["A"])).toEqual([]);
  });

  it("bon de livraison : sans prix", () => {
    const b = {
      authorId: "R",
      authorName: "Romain",
      fournisseur: "Point P",
      montantTTC: 0,
      date: "2026-12-14",
      status: "a_traiter",
      paymentMethod: "carte_societe",
      nature: "bon_livraison",
    } as never;
    expect(notifsFacture("b1", null, b, ["A", "R"])).toEqual([
      {
        uids: ["A"],
        theme: "factures",
        titre: "Nouveau bon de livraison à traiter",
        corps: "Romain · Point P · bon de livraison",
        url: "/facture/b1",
      },
    ]);
    expect(
      notifsFacture("b1", b, { ...(b as object), status: "refuse" } as never, [
        "A",
      ])[0],
    ).toMatchObject({ titre: "Bon de livraison refusé" });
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
  it("commande liée à un bon : n° du bon, résidence et ville", () => {
    const n = notifsCommande("k1", null, c, ["A"], { T1: "Romain" }, bon({}));
    expect(n[0].corps).toBe(
      "Romain : Tablier de volet roulant (L 770 × H 2300 mm)\nBT 2026130400 · Les Mimosas, Nice",
    );
    const pour = notifsCommande("k1", null, { ...c, pour: "BT 99 · Les Pins · M. Y" }, ["A"], {});
    expect(pour[0].corps).toBe("Un technicien : Tablier de volet roulant (L 770 × H 2300 mm)\nBT 99 · Les Pins · M. Y");
  });

  it("prévient le bureau à la création, sauf le demandeur", () => {
    const n = notifsCommande("k1", null, c, ["A", "S", "T1"], { T1: "Romain" });
    expect(n).toEqual([
      {
        uids: ["A", "S"],
        theme: "commandes",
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
        theme: "commandes",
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
        theme: "commandes",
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
        theme: "commandes",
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
      theme: "commandes",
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
        theme: "commandes",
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
        theme: "factures",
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

describe("debutEnDirect (brouillons du rappel du soir)", () => {
  it("12 mois avant, à minuit, comme l'appli", () => {
    const n = new Date(2026, 11, 17, 18, 30).getTime();
    expect(debutEnDirect(n)).toBe(new Date(2025, 11, 17).getTime());
    const vieux = new Date(2025, 11, 16, 23, 59).getTime();
    const recent = new Date(2025, 11, 17, 0, 1).getTime();
    expect(vieux >= debutEnDirect(n)).toBe(false);
    expect(recent >= debutEnDirect(n)).toBe(true);
  });
});

describe("heures", () => {
  const sem = (o: object) =>
    ({ uid: "R", lundi: "2026-12-14", statut: "brouillon", ...o }) as never;
  const bureau = ["A", "S"];

  it("signée : le bureau, avec le nom", () => {
    expect(
      notifsHeures("R_2026-12-14", sem({}), sem({ statut: "signee" }), bureau, "Romain"),
    ).toEqual([
      {
        uids: ["A", "S"],
        theme: "heures",
        titre: "Heures signées",
        corps: "Romain a signé ses heures (14 – 20 déc.).",
        url: "/heures",
      },
    ]);
  });

  it("signée dès la création ; le patron-technicien ne se prévient pas lui-même", () => {
    const n = notifsHeures("A_2026-12-14", null, sem({ uid: "A", statut: "signee" }), bureau);
    expect(n).toHaveLength(1);
    expect(n[0].uids).toEqual(["S"]);
    expect(n[0].corps).toBe("Un technicien a signé ses heures (14 – 20 déc.).");
  });

  it("validée : le technicien, sauf s'il l'a validée lui-même", () => {
    expect(
      notifsHeures("x", sem({ statut: "signee" }), sem({ statut: "validee", validePar: "A" }), bureau),
    ).toEqual([
      {
        uids: ["R"],
        theme: "heures",
        titre: "Heures validées",
        corps: "Votre semaine du 14 – 20 déc. a été validée.",
        url: "/heures",
      },
    ]);
    expect(
      notifsHeures("x", sem({ uid: "A", statut: "signee" }), sem({ uid: "A", statut: "validee", validePar: "A" }), bureau),
    ).toEqual([]);
  });

  it("rouverte : le technicien", () => {
    for (const statut of ["signee", "validee"]) {
      const n = notifsHeures("x", sem({ statut }), sem({}), bureau);
      expect(n).toHaveLength(1);
      expect(n[0]).toMatchObject({ uids: ["R"], theme: "heures", titre: "Heures à corriger" });
      expect(n[0].corps).toBe(
        "Le bureau a rouvert votre semaine du 14 – 20 déc. : corrigez-la puis signez-la de nouveau.",
      );
    }
  });

  it("jamais celui qui a fait la modification (acteur)", () => {
    expect(
      notifsHeures("x", sem({ statut: "signee" }), sem({ statut: "validee" }), bureau, "", "R"),
    ).toEqual([]);
    expect(notifsHeures("x", sem({ statut: "signee" }), sem({}), bureau, "", "R")).toEqual([]);
    expect(
      notifsHeures("x", sem({}), sem({ statut: "signee" }), bureau, "", "S")[0].uids,
    ).toEqual(["A"]);
  });

  it("rien sans changement de statut (heures remplies) ni à la suppression", () => {
    expect(notifsHeures("x", sem({}), sem({ jours: {} }), bureau)).toEqual([]);
    expect(notifsHeures("x", null, sem({}), bureau)).toEqual([]);
    expect(notifsHeures("x", sem({ statut: "signee" }), null, bureau)).toEqual([]);
  });
});

describe("agenda", () => {
  const evt = (o: object) =>
    ({
      titre: "Réunion d'équipe",
      lieu: "Bureau",
      rdv: { start: t(15, 9), end: t(15, 10) },
      assignedTo: [],
      createdBy: "A",
      ...o,
    }) as never;
  const equipe = ["A", "S", "R", "L"];

  it("nouvel événement pour toute l'équipe, sauf celui qui l'a posé", () => {
    expect(notifsEvenement("e1", null, evt({ updatedBy: "A" }), equipe, now, "A")).toEqual([
      {
        uids: ["S", "R", "L"],
        theme: "agenda",
        titre: "Nouvel événement · mar. 15 déc. à 09:00",
        corps: "Réunion d'équipe\nBureau",
        url: "/calendrier",
      },
    ]);
  });

  it("acteur inconnu : tout le monde est prévenu", () => {
    expect(notifsEvenement("e1", null, evt({}), equipe, now)[0].uids).toEqual(["A", "S", "R", "L"]);
    const n = notifsEvenement(
      "e1",
      evt({}),
      evt({ rdv: { start: t(15, 14), end: t(15, 15) } }),
      equipe,
      now,
    );
    expect(n[0].uids).toEqual(["A", "S", "R", "L"]);
  });

  it("déplacé", () => {
    const n = notifsEvenement(
      "e1",
      evt({ assignedTo: ["R", "L"] }),
      evt({ assignedTo: ["R", "L"], rdv: { start: t(15, 14), end: t(15, 15) }, updatedBy: "S" }),
      equipe,
      now,
    );
    expect(n).toEqual([
      {
        uids: ["R", "L"],
        theme: "agenda",
        titre: "Événement déplacé · mar. 15 déc. à 14:00 (au lieu de mar. 15 déc. à 09:00)",
        corps: "Réunion d'équipe\nBureau",
        url: "/calendrier",
      },
    ]);
  });

  it("personnes ajoutées ou retirées ; événement supprimé", () => {
    const n = notifsEvenement(
      "e1",
      evt({ assignedTo: ["R"] }),
      evt({ assignedTo: ["L"], updatedBy: "S" }),
      equipe,
      now,
    );
    expect(n.map((x) => [x.titre, x.uids])).toEqual([
      ["Nouvel événement · mar. 15 déc. à 09:00", ["L"]],
      ["Événement retiré · mar. 15 déc. à 09:00", ["R"]],
    ]);
    expect(n[1].corps).toBe("Réunion d'équipe\nBureau");
    const sup = notifsEvenement("e1", evt({ assignedTo: ["R"] }), null, equipe, now);
    expect(sup.map((x) => [x.titre, x.uids])).toEqual([
      ["Événement retiré · mar. 15 déc. à 09:00", ["R"]],
    ]);
    // supprimé par la personne elle-même : rien
    expect(notifsEvenement("e1", evt({ assignedTo: ["R"] }), null, equipe, now, "R")).toEqual([]);
  });

  it("SAV : « Retour SAV » et la fiche complète du bon", () => {
    const sav = evt({
      titre: "SAV · BT 4521 · Mme Dupont",
      lieu: "12 rue des Lilas, 06000 Nice",
      sav: true,
      workOrderId: "b1",
      assignedTo: ["R"],
    });
    const leBon = bon({});
    const nouveau = notifsEvenement("e1", null, sav, equipe, now, "S", leBon);
    expect(nouveau).toEqual([
      {
        uids: ["R"],
        theme: "agenda",
        titre: "Retour SAV · mar. 15 déc. à 09:00",
        corps: FICHE,
        url: "/calendrier",
      },
    ]);
    const deplace = notifsEvenement(
      "e1",
      sav,
      { ...(sav as object), rdv: { start: t(15, 14), end: t(15, 15) } } as never,
      equipe,
      now,
      "S",
      leBon,
    );
    expect(deplace[0].titre).toBe(
      "Retour SAV déplacé · mar. 15 déc. à 14:00 (au lieu de mar. 15 déc. à 09:00)",
    );
    expect(deplace[0].corps).toBe(FICHE);
    const retire = notifsEvenement("e1", sav, null, equipe, now, "S", leBon);
    expect(retire[0].titre).toBe("Retour SAV retiré · mar. 15 déc. à 09:00");
    // bon introuvable : le titre et le lieu de l'événement
    expect(notifsEvenement("e1", null, sav, equipe, now, "S")[0].corps).toBe(
      "SAV · BT 4521 · Mme Dupont\n12 rue des Lilas, 06000 Nice",
    );
  });

  it("autre événement : titre, lieu et première ligne des notes", () => {
    const n = notifsEvenement(
      "e1",
      null,
      evt({
        titre: "Récupérer commande – Point P",
        lieu: "Point P, 5 rue du Port",
        notes: "Demander Karim\nCode portail 1234",
        commandeId: "c1",
      }),
      equipe,
      now,
      "A",
    );
    expect(n[0].corps).toBe(
      "Récupérer commande – Point P\nPoint P, 5 rue du Port\nDemander Karim",
    );
  });

  it("événement passé ou sans changement utile : rien", () => {
    const passe = evt({ rdv: { start: t(13, 9), end: t(13, 10) } });
    expect(notifsEvenement("e1", null, passe, equipe, now)).toEqual([]);
    expect(notifsEvenement("e1", passe, null, equipe, now)).toEqual([]);
    expect(
      notifsEvenement("e1", evt({}), evt({ notes: "x", updatedBy: "S" }), equipe, now),
    ).toEqual([]);
  });
});

describe("absences", () => {
  const abs = (o: object) =>
    ({ uid: "R", du: "2026-12-14", au: "2026-12-18", remplacant: "L", createdBy: "R", ...o }) as never;
  const noms = { R: "Romain", L: "Laurent" };

  it("le remplaçant est prévenu", () => {
    expect(notifsAbsence(null, abs({}), noms)).toEqual([
      {
        uids: ["L"],
        theme: "agenda",
        titre: "Remplacement",
        corps: "Vous remplacez Romain du lun. 14 déc. au ven. 18 déc.",
        url: "/calendrier",
      },
    ]);
  });

  it("saisie par le bureau : la personne aussi ; jamais celui qui saisit", () => {
    const n = notifsAbsence(null, abs({ createdBy: "S", remplacant: "S", du: "2026-12-16", au: "2026-12-16" }), noms, "S");
    expect(n).toEqual([
      {
        uids: ["R"],
        theme: "agenda",
        titre: "Absence enregistrée",
        corps: "Le bureau a noté votre absence le mer. 16 déc.",
        url: "/calendrier",
      },
    ]);
  });

  it("nouveau remplaçant ; rien pour une autre modification", () => {
    expect(notifsAbsence(abs({}), abs({ remplacant: "M" }), noms)[0]).toMatchObject({
      uids: ["M"],
      titre: "Remplacement",
    });
    expect(notifsAbsence(abs({}), abs({ au: "2026-12-19" }), noms)).toEqual([]);
    expect(notifsAbsence(abs({}), null, noms)).toEqual([]);
    expect(notifsAbsence(null, abs({ remplacant: null }), noms)).toEqual([]);
  });

  it("remplaçant choisi par lui-même (acteur) : rien", () => {
    expect(notifsAbsence(abs({}), abs({ remplacant: "M" }), noms, "M")).toEqual([]);
  });
});

describe("bons : urgence et bon confié", () => {
  const b = (o: object) =>
    ({
      numeroBon: "4521",
      bailleur: "Erilia",
      residence: "Les Mimosas",
      adresse: { rue: "3 av. Foch", ville: "Nice" },
      lieuType: "logement_occupe",
      locataire: { nom: "M. Martin", telephone: "0611223344" },
      objet: "Fuite",
      status: "a_planifier",
      rdv: null,
      assignedTo: [],
      createdBy: "S",
      createdAt: now - 3_600_000,
      ...o,
    }) as never;
  const bureau = ["A", "S", "T"];

  it("urgence créée par la secrétaire : le bureau sauf elle", () => {
    expect(notifsBonSuivi("b1", null, b({ urgence: true, updatedBy: "S" }), bureau, now, "S")).toEqual([
      {
        uids: ["A", "T"],
        theme: "documents",
        titre: "Nouvelle urgence",
        corps: "BT 4521 · Erilia · URGENT\nM. Martin · 0611223344\n3 av. Foch — Les Mimosas, Nice\nFuite",
        url: "/bon/b1",
      },
    ]);
    expect(notifsBonSuivi("b1", null, b({}), bureau, now)).toEqual([]);
    expect(notifsBonSuivi("b1", b({ urgence: true }), b({ urgence: true, objet: "x" }), bureau, now)).toEqual([]);
  });

  it("bon confié sans rendez-vous : seulement le nouveau technicien", () => {
    expect(
      notifsBonSuivi("b1", b({ assignedTo: ["R"] }), b({ assignedTo: ["R", "L"], updatedBy: "S" }), bureau, now, "S"),
    ).toEqual([
      {
        uids: ["L"],
        theme: "rdv",
        titre: "Bon confié · rendez-vous à fixer",
        corps: "BT 4521 · Erilia\nM. Martin · 0611223344\n3 av. Foch — Les Mimosas, Nice\nFuite",
        url: "/bon/b1",
      },
    ]);
  });

  it("pas de « bon confié » avec un rendez-vous, un bon annulé ou à soi-même", () => {
    const rdv = { start: t(15, 9), end: t(15, 10) };
    expect(notifsBonSuivi("b1", b({}), b({ assignedTo: ["L"], rdv }), bureau, now)).toEqual([]);
    expect(notifsBonSuivi("b1", b({}), b({ assignedTo: ["L"], status: "annule" }), bureau, now)).toEqual([]);
    expect(notifsBonSuivi("b1", b({}), b({ assignedTo: ["L"], updatedBy: "L" }), bureau, now, "L")).toEqual([]);
    expect(notifsBonSuivi("b1", null, b({ assignedTo: ["S", "L"] }), bureau, now, "S")[0].uids).toEqual(["L"]);
  });

  it("« bon confié » seulement pour un bon à planifier, en cours ou devis à faire", () => {
    for (const status of ["a_planifier", "en_cours", "devis_a_faire"])
      expect(
        notifsBonSuivi("b1", b({ status }), b({ status, assignedTo: ["L"] }), bureau, now, "S"),
      ).toHaveLength(1);
    for (const status of ["planifie", "termine", "a_regulariser", "facture", "paye", "annule"])
      expect(
        notifsBonSuivi("b1", b({ status }), b({ status, assignedTo: ["L"] }), bureau, now, "S"),
      ).toEqual([]);
  });

  it("bon repris (créé avec une date de plus de 7 jours) : ni urgence ni « bon confié »", () => {
    const vieux = now - 8 * 86_400_000;
    expect(
      notifsBonSuivi("b1", null, b({ createdAt: vieux, urgence: true, assignedTo: ["L"] }), bureau, now),
    ).toEqual([]);
    // un vieux bon confié plus tard à quelqu'un : prévenu quand même
    expect(
      notifsBonSuivi("b1", b({ createdAt: vieux }), b({ createdAt: vieux, assignedTo: ["L"] }), bureau, now, "S"),
    ).toHaveLength(1);
  });
});

describe("documents", () => {
  const d = (o: object) =>
    ({
      type: "attestation",
      numeroBon: "4521",
      bailleur: "Erilia",
      residence: "Les Mimosas",
      adresse: { rue: "3 av. Foch", ville: "Nice" },
      lieuType: "logement_occupe",
      objet: "Fuite",
      locataire: { nom: "Mme X", telephone: "0600000000" },
      status: "brouillon",
      authorId: "R",
      ...o,
    }) as never;
  const bureau = ["A", "S", "R"];

  it("validé : le bureau sauf l'auteur, travaux à reprendre", () => {
    expect(
      notifsDocument("d1", d({}), d({ status: "finalise", etatIntervention: "a_reprendre", resteAFaire: "changer le joint", updatedBy: "R" }), bureau, "R"),
    ).toEqual([
      {
        uids: ["A", "S"],
        theme: "documents",
        titre: "Attestation à envoyer · travaux à reprendre",
        corps: "BT 4521 · Erilia\nMme X · 0600000000\n3 av. Foch — Les Mimosas, Nice\nFuite\nReste à faire : changer le joint",
        url: "/document/d1",
      },
    ]);
    const devis = notifsDocument("d1", d({ type: "devis" }), d({ type: "devis", status: "finalise", updatedBy: "S" }), bureau, "S");
    expect(devis[0]).toMatchObject({ uids: ["A"], titre: "Devis à envoyer" });
    expect(devis[0].corps).toContain("Mme X · 0600000000");
  });

  it("envoyé : l'auteur", () => {
    expect(
      notifsDocument("d1", d({ status: "finalise" }), d({ status: "envoye", updatedBy: "S" }), bureau, "S"),
    ).toEqual([
      {
        uids: ["R"],
        theme: "documents",
        titre: "Attestation envoyée au bailleur",
        corps: "BT 4521 · Erilia\nMme X · 0600000000\n3 av. Foch — Les Mimosas, Nice\nFuite",
        url: "/document/d1",
      },
    ]);
    expect(
      notifsDocument("d1", d({ status: "finalise" }), d({ status: "envoye", updatedBy: "R" }), bureau, "R"),
    ).toEqual([]);
  });

  it("devis accepté ou refusé : l'auteur", () => {
    const dv = (o: object) => d({ type: "devis", status: "envoye", ...o });
    expect(notifsDocument("d1", dv({}), dv({ suiteDevis: "accepte", updatedBy: "S" }), bureau, "S")[0]).toMatchObject({
      uids: ["R"],
      theme: "documents",
      titre: "Devis accepté",
    });
    expect(notifsDocument("d1", dv({}), dv({ suiteDevis: "refuse" }), bureau)[0].titre).toBe("Devis refusé");
  });

  it("document lié à un bon : la fiche du bon (à jour), sinon ce que dit le document", () => {
    const dv = (o: object) => d({ type: "devis", status: "envoye", workOrderId: "b1", ...o });
    const [n] = notifsDocument("d1", dv({}), dv({ suiteDevis: "accepte" }), bureau, "S", bon({}));
    expect(n).toEqual({
      uids: ["R"],
      theme: "documents",
      titre: "Devis accepté",
      corps: FICHE,
      url: "/document/d1",
    });
    const sansBon = notifsDocument("d1", dv({ workOrderId: null }), dv({ workOrderId: null, suiteDevis: "accepte" }), bureau);
    expect(sansBon[0].corps).toBe("BT 4521 · Erilia\nMme X · 0600000000\n3 av. Foch — Les Mimosas, Nice\nFuite");
    expect(notifsDocument("d1", dv({ suiteDevis: "accepte" }), dv({ suiteDevis: "travaux_faits" }), bureau)).toEqual([]);
  });

  it("rien pour un brouillon créé ou modifié", () => {
    expect(notifsDocument("d1", null, d({}), bureau)).toEqual([]);
    expect(notifsDocument("d1", d({}), d({ objet: "x" }), bureau)).toEqual([]);
    expect(notifsDocument("d1", d({ status: "finalise" }), d({ status: "finalise", objet: "x" }), bureau)).toEqual([]);
  });
});

describe("sauvegardes", () => {
  it("textes", () => {
    expect(texteSauvegardes("rouge", true)).toEqual({
      titre: "Sauvegardes en échec",
      corps: "Une sauvegarde ne s'est pas faite. Ouvrez l'écran Sauvegardes.",
    });
    expect(texteSauvegardes("rouge", false)).toEqual({
      titre: "Sauvegardes en échec",
      corps: "Une sauvegarde ne s'est pas faite. Prévenez le patron.",
    });
    expect(texteSauvegardes("orange", true)).toEqual({
      titre: "Sauvegardes à surveiller",
      corps: "Une sauvegarde est en retard ou pas encore en place. Ouvrez l'écran Sauvegardes.",
    });
    expect(texteSauvegardes("orange", false).corps).toBe(
      "Une sauvegarde est en retard ou pas encore en place. Prévenez le patron.",
    );
  });
});

describe("sauvegardes illisibles", () => {
  it("texte", () => {
    expect(texteSauvegardes("illisible", true)).toEqual({
      titre: "État des sauvegardes illisible",
      corps: "Impossible de vérifier les sauvegardes ce matin. Ouvrez l'écran Sauvegardes.",
    });
    expect(texteSauvegardes("illisible", false).corps).toBe(
      "Impossible de vérifier les sauvegardes ce matin. Prévenez le patron.",
    );
  });
});

describe("rappel des heures : absent toute la semaine", () => {
  const lundi = "2026-12-14";
  it("absence du lundi au vendredi (ou plus) : pas de rappel", () => {
    expect(absenteToutLaSemaine([{ du: "2026-12-14", au: "2026-12-18" }], lundi)).toBe(true);
    expect(absenteToutLaSemaine([{ du: "2026-12-01", au: "2027-01-04" }], lundi)).toBe(true);
  });
  it("absence partielle ou aucune : rappel", () => {
    expect(absenteToutLaSemaine([], lundi)).toBe(false);
    expect(absenteToutLaSemaine([{ du: "2026-12-15", au: "2026-12-18" }], lundi)).toBe(false);
    expect(absenteToutLaSemaine([{ du: "2026-12-14", au: "2026-12-17" }], lundi)).toBe(false);
    expect(
      absenteToutLaSemaine(
        [
          { du: "2026-12-10", au: "2026-12-15" },
          { du: "2026-12-17", au: "2026-12-18" },
        ],
        lundi,
      ),
    ).toBe(false);
  });
  it("deux absences qui se suivent couvrent la semaine : pas de rappel", () => {
    expect(
      absenteToutLaSemaine(
        [
          { du: "2026-12-10", au: "2026-12-15" },
          { du: "2026-12-16", au: "2026-12-18" },
        ],
        lundi,
      ),
    ).toBe(true);
  });
});

describe("qui a fait la modification (acteur)", () => {
  it("compte de l'appli : celui de l'évènement", () => {
    expect(acteurDe({ authType: "app_user", authId: "R" }, { updatedBy: "S" }, { updatedBy: "S" })).toBe("R");
  });
  it("serveur : updatedBy seulement s'il change dans cette écriture", () => {
    const srv = { authType: "service_account", authId: "x@y" };
    expect(acteurDe(srv, { updatedBy: "S" }, { updatedBy: "R" })).toBe("R");
    expect(acteurDe(srv, { updatedBy: "S" }, { updatedBy: "S" })).toBeUndefined();
    expect(acteurDe(srv, null, { updatedBy: "R", createdBy: "S" })).toBe("R");
    expect(acteurDe(srv, null, { createdBy: "S" })).toBe("S");
    expect(acteurDe(srv, { updatedBy: "S" }, null)).toBeUndefined();
    expect(acteurDe({}, { updatedBy: "S" }, { createdBy: "S" })).toBeUndefined();
  });
});

describe("niveau de l'alerte sauvegardes", () => {
  const etat = (...couleurs: string[]) =>
    ({ global: "vert", lignes: couleurs.map((couleur) => ({ couleur })) }) as never;
  it("gris = ligne illisible ; rouge passe avant, puis illisible, puis orange", () => {
    expect(niveauSauvegardes(etat("vert", "vert"))).toBe("vert");
    expect(niveauSauvegardes(etat("vert", "gris"))).toBe("illisible");
    expect(niveauSauvegardes(etat("orange", "gris"))).toBe("illisible");
    expect(niveauSauvegardes(etat("rouge", "gris"))).toBe("rouge");
    expect(niveauSauvegardes(etat("orange", "vert"))).toBe("orange");
    expect(niveauSauvegardes(etat())).toBe("illisible");
  });
  it("rouge et illisible chaque jour, orange le lundi seulement", () => {
    expect(alerterSauvegardes("rouge", false)).toBe(true);
    expect(alerterSauvegardes("illisible", false)).toBe(true);
    expect(alerterSauvegardes("orange", false)).toBe(false);
    expect(alerterSauvegardes("orange", true)).toBe(true);
    expect(alerterSauvegardes("vert", true)).toBe(false);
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
        theme: "signalements",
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
        theme: "signalements",
        titre: "Votre demande est faite",
        corps: "Corrigé",
        url: "/retours",
      },
    ]);
  });
});

describe("plantages", () => {
  const t0 = 1_800_000_000_000;
  it("avis au plus une fois par jour pour la même empreinte", () => {
    const a = avisPlantage(undefined, t0);
    expect(a).toEqual({ notifier: true, nombre: 1, dernierAvis: t0 });
    const b = avisPlantage(a, t0 + 3600_000);
    expect(b).toEqual({ notifier: false, nombre: 2, dernierAvis: t0 });
    expect(avisPlantage(b, t0 + PLANTAGE_AVIS_MS).notifier).toBe(true);
    expect(avisPlantage({ nombre: "x", dernierAvis: null }, t0).nombre).toBe(1);
  });
  it("avis pour Ludwig seul, pas à l'auteur", () => {
    const p = { texte: "TypeError: x", auteurUid: "O", plantage: { ecran: "/bons/:id" } };
    expect(notifsPlantage(p, ["LW"], 3)).toEqual([
      {
        uids: ["LW"],
        theme: "signalements",
        titre: "L'appli a planté (3e fois)",
        corps: "/bons/:id : TypeError: x",
        url: "/plantages",
      },
    ]);
    expect(notifsPlantage({ ...p, auteurUid: "LW" }, ["LW"], 1)).toEqual([]);
    expect(notifsPlantage(p, [], 1)).toEqual([]);
  });
});

describe("plantages d'un seul compte (F34)", () => {
  const t0 = Date.UTC(2026, 11, 17, 10);
  it("empreinte calculée par le serveur : même erreur au même endroit, sans la ligne", () => {
    const p = (pile: string, texte = "TypeError: x") => ({ texte, plantage: { pile } });
    const a = empreinteServeur(p("at f (app.js:10:2)\nat g"));
    expect(a).toMatch(/^[0-9a-f]{16}$/);
    expect(empreinteServeur(p("at f (app.js:99:7)\nat h"))).toBe(a);
    expect(empreinteServeur(p("at f (app.js:10:2)", "TypeError: y"))).not.toBe(a);
    expect(empreinteServeur({})).toMatch(/^[0-9a-f]{16}$/);
  });
  it("au-delà de 30 par jour : pas gardés ; 5 avis au plus ; remis à zéro le lendemain", () => {
    let c: Partial<CompteDuJour> | undefined;
    let gardes = 0;
    let avis = 0;
    for (let i = 0; i < 100; i++) {
      const r = plantageDuCompte(c, t0);
      if (r.garder) gardes++;
      if (r.peutPrevenir) avis++;
      c = { ...r.compte, avis: r.compte.avis + (r.peutPrevenir ? 1 : 0) };
    }
    expect(gardes).toBe(PLANTAGES_PAR_COMPTE);
    expect(avis).toBe(PLANTAGE_AVIS_PAR_COMPTE);
    expect(PLANTAGE_AVIS_PAR_COMPTE).toBeLessThan(PLANTAGE_AVIS_PAR_JOUR);
    expect(plantageDuCompte(c, t0 + 24 * 3600_000)).toMatchObject({ garder: true, peutPrevenir: true });
  });
});

it("plantages : 20 avis par jour au plus en tout", () => {
  const t0 = Date.UTC(2026, 11, 17, 10);
  let total: { jour?: unknown; nombre?: unknown } | undefined;
  for (let i = 0; i < PLANTAGE_AVIS_PAR_JOUR; i++) {
    const j = avisDuJour(total, t0);
    expect(j.ok).toBe(true);
    total = j;
  }
  expect(avisDuJour(total, t0).ok).toBe(false);
  expect(avisDuJour(total, t0 + 24 * 3600_000).ok).toBe(true);
});
