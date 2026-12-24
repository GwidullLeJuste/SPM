import {
  adopterAnciennes,
  avecEnAttenteDoc,
  avecEnAttenteListe,
  candidatsFichier,
  cheminRelatif,
  choisir,
  doitAttendre,
  erreurDefinitive,
  ESSAIS_TRANSACTION,
  fusionner,
  memeValeur,
  opsDe,
  texteBandeau,
  type Op,
  type OpDoc,
} from "./logique";

const op = (o: Partial<Op> & Pick<Op, "type" | "chemin">): Op =>
  ({ id: Math.random().toString(), cree: 1, ...o }) as Op;

describe("hors connexion", () => {
  it("fusionne les clés avec point", () => {
    expect(
      fusionner({ a: 1, rdv: { start: 1, end: 2 } }, { "rdv.start": 5, b: 2 }),
    ).toEqual({ a: 1, b: 2, rdv: { start: 5, end: 2 } });
  });

  it("document : création, mises à jour puis suppression", () => {
    const ops = [
      op({
        type: "set",
        chemin: "reports/r1",
        data: { constat: "a", status: "brouillon" },
      }),
      op({ type: "update", chemin: "reports/r1", data: { constat: "b" } }),
      op({ type: "update", chemin: "reports/r2", data: { constat: "x" } }),
    ];
    expect(avecEnAttenteDoc("reports", "r1", null, ops)).toEqual({
      id: "r1",
      constat: "b",
      status: "brouillon",
    });
    expect(
      avecEnAttenteDoc("reports", "r1", null, [
        ...ops,
        op({ type: "delete", chemin: "reports/r1" }),
      ]),
    ).toBeNull();
  });

  it("liste : modifiée, complétée (documents), jamais pour les bons", () => {
    const liste = [{ id: "r2", constat: "old" }];
    const ops = [
      op({ type: "update", chemin: "reports/r2", data: { constat: "new" } }),
      op({ type: "set", chemin: "reports/r3", data: { constat: "n" } }),
    ];
    expect(avecEnAttenteListe("reports", liste, ops)).toEqual([
      { id: "r3", constat: "n" },
      { id: "r2", constat: "new" },
    ]);
    expect(
      avecEnAttenteListe(
        "workOrders",
        [],
        [op({ type: "set", chemin: "workOrders/w", data: {} })],
      ),
    ).toEqual([]);
    expect(
      avecEnAttenteListe("reports", liste, [
        op({
          type: "fichier",
          chemin: "reports/r2/p.jpg",
          local: "f",
          contentType: "image/jpeg",
        } as never),
      ]),
    ).toEqual(liste);
  });

  it("hors ligne, un résultat vide ne remplace pas les données gardées", () => {
    expect(choisir([], [{ id: 1 }], false)).toEqual({
      valeur: [{ id: 1 }],
      aGarder: false,
    });
    expect(choisir(null, { id: 1 }, false).valeur).toEqual({ id: 1 });
    expect(choisir([], [{ id: 1 }], true)).toEqual({
      valeur: [],
      aGarder: true,
    });
    expect(choisir([{ id: 2 }], [{ id: 1 }], false).valeur).toEqual([
      { id: 2 },
    ]);
  });

  it("erreurs et bandeau", () => {
    expect(erreurDefinitive("permission-denied")).toBe(true);
    expect(erreurDefinitive("unavailable")).toBe(false);
    expect(texteBandeau(true, 0)).toBeNull();
    expect(texteBandeau(false, 0)).toBe(
      "Hors connexion · tout est enregistré sur le téléphone",
    );
    expect(texteBandeau(false, 3)).toBe(
      "Hors connexion · 3 modifications en attente d'envoi",
    );
    expect(texteBandeau(true, 1)).toBe(
      "Envoi en cours · 1 modification en attente d'envoi",
    );
  });
});

describe("file d'envoi", () => {
  it("une mise à jour attend la création du même document", () => {
    const creation = op({ type: "set", chemin: "workOrders/b1", nouveau: true, data: {} });
    const maj = op({ type: "update", chemin: "workOrders/b1", data: { a: 1 } }) as OpDoc;
    const autre = op({ type: "update", chemin: "workOrders/b2", data: { a: 1 } }) as OpDoc;
    expect(doitAttendre([creation, maj, autre], maj)).toBe(true);
    expect(doitAttendre([creation, maj, autre], autre)).toBe(false);
    // création arrivée (retirée de la file) : la mise à jour part
    expect(doitAttendre([maj, autre], maj)).toBe(false);
  });

  it("un document qui dépend d'un bon attend l'ajout au bon (N6)", () => {
    const ajout = op({ type: "update", chemin: "workOrders/b1", data: { assignedTo: ["T"] }, garde: { assignedTo: [] } });
    const docu = op({ type: "set", chemin: "reports/r1", data: {}, apres: "workOrders/b1" }) as OpDoc;
    expect(doitAttendre([ajout, docu], docu)).toBe(true);
    expect(doitAttendre([docu], docu)).toBe(false);
  });

  it("une mise à jour vérifiée attend un document créé hors ligne", () => {
    const set = op({ type: "set", chemin: "reports/r1", data: {} });
    const garde = op({
      type: "update",
      chemin: "reports/r1",
      data: { constat: "b" },
      garde: { constat: "a" },
    }) as OpDoc;
    const simple = op({ type: "update", chemin: "reports/r1", data: { x: 1 } }) as OpDoc;
    expect(doitAttendre([set, garde], garde)).toBe(true);
    // deux écritures simples : Firestore garde l'ordre, pas besoin d'attendre
    expect(doitAttendre([set, simple], simple)).toBe(false);
    const valide = op({
      type: "update",
      chemin: "reports/r1",
      data: {},
      validation: { uid: "u", nom: "U", le: 1, nouvelle: "v" },
    }) as OpDoc;
    expect(doitAttendre([set, valide], valide)).toBe(true);
    const totaux = op({ type: "update", chemin: "reports/r1", data: {}, prix: true }) as OpDoc;
    expect(doitAttendre([set, totaux], totaux)).toBe(true);
  });

  it("transaction gênée : réessayée, puis refusée après plusieurs essais", () => {
    expect(erreurDefinitive("failed-precondition", { transaction: true, essais: 1 })).toBe(false);
    expect(
      erreurDefinitive("failed-precondition", { transaction: true, essais: ESSAIS_TRANSACTION }),
    ).toBe(true);
    // écriture simple : vraie condition non remplie, définitive
    expect(erreurDefinitive("failed-precondition")).toBe(true);
    expect(erreurDefinitive("permission-denied", { transaction: true, essais: 0 })).toBe(true);
  });

  it("chaque envoi ne part qu'avec le compte qui l'a fait", () => {
    const a = op({ type: "update", chemin: "reports/r1", uid: "A" });
    const b = op({ type: "update", chemin: "reports/r2", uid: "B" });
    const ancien = op({ type: "update", chemin: "reports/r3" });
    expect(opsDe([a, b, ancien], "A")).toEqual([a]);
    expect(opsDe([a, b, ancien], null)).toEqual([]);
    // anciennes : au compte resté connecté au démarrage, sinon de côté
    expect(adopterAnciennes([a, ancien], "A").map((o) => o.uid)).toEqual(["A", "A"]);
    expect(adopterAnciennes([b, ancien], null).map((o) => o.uid)).toEqual(["B", undefined]);
  });

  it("n° comparés sans majuscules ni espaces autour", () => {
    expect(memeValeur(" F01/Y1 ", "f01/y1")).toBe(true);
    expect(memeValeur("12/345", "12-345")).toBe(false);
  });
});

describe("photos en attente", () => {
  const avant = "file:///var/mobile/Containers/Data/Application/AAA/Documents/";
  const apres = "file:///var/mobile/Containers/Data/Application/BBB/Documents/";
  it("chemin gardé relatif au dossier Documents", () => {
    expect(cheminRelatif(`${avant}hors-ligne/fichiers/x.jpg`, avant)).toBe(
      "hors-ligne/fichiers/x.jpg",
    );
    expect(candidatsFichier("hors-ligne/fichiers/x.jpg", apres)).toEqual([
      `${apres}hors-ligne/fichiers/x.jpg`,
    ]);
  });
  it("ancienne adresse complète : retrouvée dans le dossier actuel après une mise à jour", () => {
    expect(candidatsFichier(`${avant}hors-ligne/fichiers/x.jpg`, apres)).toEqual([
      `${avant}hors-ligne/fichiers/x.jpg`,
      `${apres}hors-ligne/fichiers/x.jpg`,
    ]);
  });
});
