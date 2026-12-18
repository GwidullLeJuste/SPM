import type { Commande } from "@/types/models";

import {
  aRecupererEncore,
  attestationsFaites,
  champsCreation,
  champsEtape,
  champsRecuperation,
  cleLien,
  commandePosee,
  commandesParRdv,
  compterCommandes,
  dansFiltre,
  equipeRdv,
  etapeSuivante,
  etatMateriel,
  interventionFaite,
  evenementRecuperation,
  fournisseursPour,
  libelleBon,
  lienBon,
  lienEvenement,
  lienMail,
  ligneMateriel,
  lireQuantite,
  mailCommande,
  parFournisseur,
  referenceBon,
  resumeCommande,
  trierCommandes,
  trierLiens,
} from "./commandes";
import {
  champsManquants,
  detailsAGarder,
  modeleParId,
  MODELES_COMMANDE,
  resumeDetails,
} from "./commande-modeles";

const c = (o: Partial<Commande>): Commande => ({
  id: "c",
  materiel: "Volet roulant PVC",
  quantite: 1,
  urgent: false,
  statut: "a_commander",
  demandePar: "u1",
  createdAt: 0,
  updatedAt: 0,
  ...o,
});

it("enchaîne les étapes", () => {
  expect(etapeSuivante("a_commander")).toBe("commandee");
  expect(etapeSuivante("a_recuperer")).toBe("recuperee");
  expect(etapeSuivante("recuperee")).toBeNull();
  expect(champsEtape("commandee", "p", 5)).toEqual({
    statut: "commandee",
    commandeeLe: 5,
    commandeePar: "p",
  });
  expect(champsEtape("recuperee", "r", 6)).toEqual({
    statut: "recuperee",
    recupereeLe: 6,
    recupereePar: "r",
  });
});

it("trie : urgentes, puis par étape, récupérées à la fin", () => {
  const l = trierCommandes([
    c({ id: "fini", statut: "recuperee" }),
    c({ id: "cmd", statut: "commandee" }),
    c({ id: "normal", createdAt: 1 }),
    c({ id: "urgent", urgent: true, createdAt: 2 }),
  ]);
  expect(l.map((x) => x.id)).toEqual(["urgent", "normal", "cmd", "fini"]);
});

it("compte par étape et les urgentes à commander", () => {
  const n = compterCommandes([
    c({ urgent: true }),
    c({}),
    c({ statut: "a_recuperer", urgent: true }),
  ]);
  expect(n.a_commander).toBe(2);
  expect(n.a_recuperer).toBe(1);
  expect(n.urgentes).toBe(1);
});

it("résume et prépare l’événement de récupération", () => {
  const x = c({
    quantite: 2,
    dimensions: "770 × 2300 mm",
    reference: "AB12",
    pour: "BT 1 · Les Pins",
    fournisseur: {
      nom: "Fournisseur Test",
      adresse: "1 rue des Essais, Nice",
      telephone: "06 00 00 00 09",
    },
  });
  expect(resumeCommande(x)).toBe("2 × Volet roulant PVC (770 × 2300 mm)");
  const e = evenementRecuperation(x);
  expect(e.titre).toBe("Récupérer commande – Fournisseur Test");
  expect(e.lieu).toBe("Fournisseur Test, 1 rue des Essais, Nice");
  expect(e.notes).toContain("Réf. AB12");
  expect(e.notes).toContain("Pour : BT 1 · Les Pins");
});

it("lit la quantité", () => {
  expect(lireQuantite("1,5")).toBe(1.5);
  expect(lireQuantite("0")).toBeNull();
  expect(lireQuantite("abc")).toBeNull();
});

it("modèles : liste et tablier", () => {
  expect(MODELES_COMMANDE.map((m) => m.id)).toEqual([
    "tablier-vr",
    "axe-vr",
    "moteur-vr",
    "porte-garage",
    "fenetre",
    "vitrage",
    "cylindre",
    "serrure",
    "autre",
  ]);
  const m = modeleParId("tablier-vr")!;
  expect(champsManquants(m, { largeur: "770" })).toEqual([
    "Hauteur finie (mm)",
    "Couleur",
    "Matériau",
    "Lame",
  ]);
  const d = {
    largeur: "770",
    hauteur: "2300",
    coloris: "Blanc",
    materiau: "PVC",
    lame: "Petite lame",
  };
  expect(champsManquants(m, d)).toEqual([]);
  expect(resumeDetails(m, d)).toBe(
    "L 770 × H 2300 mm · Blanc · PVC · Petite lame",
  );
});

it("moteur : télécommande seulement en radio", () => {
  const m = modeleParId("moteur-vr")!;
  expect(
    champsManquants(m, {
      commande: "Filaire",
      support: "Avec support",
      bague: "Octo 60",
    }),
  ).toEqual([]);
  expect(
    champsManquants(m, {
      commande: "Radio",
      support: "Avec support",
      bague: "ZF64",
    }),
  ).toEqual(["Télécommande"]);
  const d = {
    commande: "Radio",
    telecommande: "Portative",
    support: "Sans support",
    bague: "ZF54",
  };
  expect(resumeDetails(m, d)).toBe(
    "Radio · Télécommande portative · Sans support · ZF54",
  );
  // Repassé en filaire : la télécommande n'est pas gardée
  expect(detailsAGarder(m, { ...d, commande: "Filaire" })).toEqual({
    commande: "Filaire",
    support: "Sans support",
    bague: "ZF54",
  });
});

it("cylindre ou verrou ; cylindre à bouton", () => {
  const m = modeleParId("cylindre")!;
  expect(
    champsManquants(m, { type: "Verrou", profil: "MV2", cles: "3" }),
  ).toEqual([]);
  expect(
    champsManquants(m, {
      type: "Cylindre",
      bouton: "À bouton",
      profil: "Bâtard",
      cles: "5",
    }),
  ).toEqual(["Cotes (mm)"]);
  expect(
    resumeDetails(m, {
      type: "Cylindre",
      bouton: "À bouton",
      cotes: "30 × 40",
      profil: "160600",
      cles: "5",
    }),
  ).toBe(
    "Cylindre · À bouton · Cotes : 30 × 40 mm · Profil 160600 · 5 clés au total",
  );
});

it("prépare le mail de commande sans infos du locataire", () => {
  const f = { nom: "Fournisseur Test", mail: "contact@fournisseur.test" };
  const a = c({
    modele: "tablier-vr",
    materiel: "Tablier de volet roulant",
    details: {
      largeur: "770",
      hauteur: "2300",
      coloris: "Blanc",
      materiau: "PVC",
      lame: "Petite lame",
    },
    reference: "AB12",
    pour: "BT 1 · Mme Test",
    fournisseur: f,
  });
  const m = mailCommande([a], {
    nom: "Patron Test",
    entreprise: {
      sigle: "S.P.M.",
      nom: "Entreprise Test",
      telIntervention: "06 00 00 00 10",
    },
  });
  expect(m.a).toBe("contact@fournisseur.test");
  expect(m.objet).toBe(
    "Commande S.P.M. – Tablier de volet roulant – Réf. AB12",
  );
  expect(m.corps).toContain(
    "- Tablier de volet roulant × 1\n   L 770 × H 2300 mm · Blanc · PVC · Petite lame\n   Réf. AB12",
  );
  expect(m.corps).not.toContain("Mme Test");
  expect(m.corps).toContain("Tél. 06 00 00 00 10");
  expect(lienMail(m)).toMatch(
    /^mailto:contact@fournisseur\.test\?subject=Commande%20S\.P\.M\./,
  );
  const g = parFournisseur([
    a,
    c({ id: "b", fournisseur: f }),
    c({ id: "x", statut: "commandee", fournisseur: f }),
    c({ id: "y" }),
  ]);
  expect(g.map((x) => [x.nom, x.commandes.length])).toEqual([
    ["Fournisseur Test", 2],
    ["Fournisseur à choisir", 1],
  ]);
  expect(
    mailCommande(g[0].commandes, { entreprise: { sigle: "S.P.M.", nom: "E" } })
      .objet,
  ).toBe("Commande S.P.M. – 2 articles – Réf. AB12");
});

it("commande posée : récupérée et attestation du bon faite", () => {
  const rep = (id: string, wo: string, status: string, t: number) => ({
    id,
    type: "attestation" as const,
    status: status as never,
    workOrderId: wo,
    valideLe: t,
    updatedAt: t,
  });
  const att = attestationsFaites([
    rep("r1", "wo1", "finalise", 500),
    rep("r2", "wo2", "brouillon", 500),
    rep("r3", "wo3", "finalise", 50),
  ]);
  const rec = c({
    id: "a",
    statut: "recuperee",
    workOrderId: "wo1",
    createdAt: 100,
  });
  const rec2 = c({
    id: "b",
    statut: "recuperee",
    workOrderId: "wo2",
    createdAt: 100,
  });
  expect(commandePosee(rec, att)).toBe(true);
  expect(commandePosee(rec2, att)).toBe(false);
  expect(dansFiltre(rec, "recuperee", att)).toBe(false);
  expect(dansFiltre(rec, "posee", att)).toBe(true);
  expect(dansFiltre(rec2, "recuperee", att)).toBe(true);
  // Resté « à récupérer » (personne ne l'a marqué) : posé aussi, plus à récupérer
  const arec = c({
    id: "d",
    statut: "a_recuperer",
    planning: { type: "bon", id: "wo1", libelle: "x" },
    createdAt: 100,
  });
  expect(commandePosee(arec, att)).toBe(true);
  expect(aRecupererEncore(arec, att)).toBe(false);
  expect(dansFiltre(arec, "a_recuperer", att)).toBe(false);
  expect(dansFiltre(arec, "posee", att)).toBe(true);
  // Attestation d'un premier passage, avant la commande : pas posé
  const avant = c({
    id: "e",
    statut: "a_recuperer",
    workOrderId: "wo3",
    createdAt: 100,
  });
  expect(commandePosee(avant, att)).toBe(false);
  expect(aRecupererEncore(avant, att)).toBe(true);
  // Commandée seulement (pas encore prête) : reste visible
  expect(
    commandePosee(
      c({ id: "f", statut: "commandee", workOrderId: "wo1", createdAt: 100 }),
      att,
    ),
  ).toBe(false);
  expect(compterCommandes([rec, arec, avant], att)).toMatchObject({
    recuperee: 0,
    a_recuperer: 1,
  });
  expect(
    mailCommande([c({ id: "x", reference: "REF9" })], {
      entreprise: { sigle: "S.P.M.", nom: "E" },
    }).objet,
  ).toContain("Réf. REF9");
});

it("porte de garage : les deux cotes, hors tout et de l’existant", () => {
  const pg = modeleParId("porte-garage")!;
  expect(
    champsManquants(pg, {
      cotes: "Les deux",
      largeur: "2400",
      hauteur: "2000",
      coloris: "Blanc",
    }),
  ).toEqual(["Largeur de l'existant (mm)", "Hauteur de l'existant (mm)"]);
  expect(
    resumeDetails(pg, {
      cotes: "Les deux",
      largeur: "2400",
      hauteur: "2000",
      largeurExistant: "2350",
      hauteurExistant: "1950",
      coloris: "Gris anthracite",
    }),
  ).toBe(
    "L 2400 × H 2000 mm (cotes hors tout) · L 2350 × H 1950 mm (cotes de l'existant) · Gris anthracite",
  );
});

it("porte de garage basculante et fenêtre : cotes hors tout ou de l’existant", () => {
  const pg = modeleParId("porte-garage")!;
  expect(
    champsManquants(pg, { largeur: "2400", hauteur: "2000", coloris: "Blanc" }),
  ).toEqual(["Cotes"]);
  expect(
    resumeDetails(pg, {
      cotes: "Cotes de l'existant",
      largeur: "2400",
      hauteur: "2000",
      coloris: "Blanc",
    }),
  ).toBe("L 2400 × H 2000 mm (cotes de l'existant) · Blanc");
  const fe = modeleParId("fenetre")!;
  const d = {
    type: "Fenêtre",
    materiau: "PVC",
    cotes: "Cotes hors tout",
    largeur: "1200",
    hauteur: "1350",
    vantaux: "2 vantaux",
    principal: "Droite",
    fixes: "Aucune",
    coloris: "Blanc",
  };
  expect(champsManquants(fe, d)).toEqual([]);
  expect(champsManquants(fe, { ...d, fixes: "1" })).toEqual([
    "Côté des parties fixes",
  ]);
  expect(resumeDetails(fe, d)).toBe(
    "L 1200 × H 1350 mm (cotes hors tout) · Fenêtre · PVC · 2 vantaux · Vantail principal droite · Sans partie fixe · Blanc · Pose en rénovation",
  );
  expect(
    resumeDetails(fe, { ...d, fixes: "1", fixesCote: "En haut (imposte)" }),
  ).toContain("1 partie fixe · Fixe en haut (imposte)");
});

it("ne double pas le « BT »", () => {
  expect(libelleBon("BT 2026 128027")).toBe("BT 2026 128027");
  expect(libelleBon("OS-26-000123")).toBe("OS-26-000123");
  expect(libelleBon("123")).toBe("BT 123");
  expect(libelleBon("")).toBe("");
});

it("rendez-vous du planning à rattacher", () => {
  const now = Date.UTC(2026, 11, 14, 9);
  const b = lienBon({
    id: "w1",
    numeroBon: "BT 1",
    residence: "Les Pins",
    rdv: { start: now + 3_600_000, end: now + 7_200_000 },
  });
  expect(b.type).toBe("bon");
  expect(b.libelle).toContain("BT 1 · Les Pins");
  expect(
    lienBon({ id: "w2", numeroBon: "2", residence: "R", rdv: null }).libelle,
  ).toBe("Pas encore planifié · BT 2 · R");
  const e = lienEvenement({
    id: "e1",
    titre: "Visite",
    rdv: { start: now - 86_400_000, end: now },
    lieu: "Atelier",
  });
  expect(cleLien(e)).toBe("evenement:e1");
  expect(trierLiens([e, b, b], now).map(cleLien)).toEqual([
    "bon:w1",
    "evenement:e1",
  ]);
});

test("état du matériel d’un rendez-vous", () => {
  const k = (
    statut: Commande["statut"],
    id: string,
    extra: Partial<Commande> = {},
  ) =>
    c({
      id,
      statut,
      materiel: `M${id}`,
      planning: { type: "bon", id: "w1", libelle: "x" },
      ...extra,
    });
  expect(etatMateriel([])).toBeNull();
  expect(
    etatMateriel([k("recuperee", "1"), k("a_commander", "2")]),
  ).toMatchObject({
    ton: "danger",
    nonFaisable: true,
    court: "Non faisable · matériel non commandé",
  });
  expect(
    etatMateriel([k("commandee", "1"), k("a_recuperer", "2")]),
  ).toMatchObject({
    ton: "danger",
    nonFaisable: true,
    court: "Non faisable · matériel en commande",
  });
  expect(
    etatMateriel([k("a_recuperer", "1"), k("recuperee", "2")]),
  ).toMatchObject({ ton: "warning", nonFaisable: false });
  expect(etatMateriel([k("recuperee", "1")])).toMatchObject({ ton: "success" });
  const m = commandesParRdv([
    k("a_commander", "1"),
    k("commandee", "2", {
      planning: { type: "evenement", id: "e1", libelle: "x" },
      workOrderId: "w2",
    }),
  ]);
  expect(m.get("bon:w1")?.map((x) => x.id)).toEqual(["1"]);
  expect(m.get("evenement:e1")?.map((x) => x.id)).toEqual(["2"]);
  expect(m.get("bon:w2")?.map((x) => x.id)).toEqual(["2"]);
});

test("référence de commande : locataire ou endroit, et résidence", () => {
  expect(
    referenceBon({
      residence: "Les Pins",
      locataire: { nom: "Mme Test" },
      lieuType: "logement_occupe",
    }),
  ).toBe("Mme Test · Les Pins");
  expect(
    referenceBon({
      residence: "Les Pins",
      locataire: null,
      endroit: "Local vide-ordures",
      lieuType: "parties_communes",
    }),
  ).toBe("Local vide-ordures · Les Pins");
  expect(
    referenceBon({
      residence: "Les Pins",
      locataire: null,
      lieuType: "logement_vide",
    }),
  ).toBe("Logement vide · Les Pins");
  expect(
    lienBon({
      id: "w",
      numeroBon: "1",
      residence: "Les Pins",
      rdv: null,
      locataire: { nom: "Mme Test" },
    }).reference,
  ).toBe("Mme Test · Les Pins");
});

test("fournisseurs conseillés par type de matériel", () => {
  type F = {
    id: string;
    nom: string;
    commande?: Record<string, "defaut" | "propose">;
  };
  const f: F[] = [
    {
      id: "a",
      nom: "Quincaillerie B",
      commande: { serrure: "propose" as const },
    },
    {
      id: "b",
      nom: "Quincaillerie A",
      commande: { serrure: "defaut" as const, cylindre: "defaut" as const },
    },
    { id: "c", nom: "Vitrerie", commande: { vitrage: "defaut" as const } },
    { id: "d", nom: "Autre" },
  ];
  const s = fournisseursPour("serrure", f);
  expect(s.defaut?.id).toBe("b");
  expect(s.conseilles.map((x) => x.id)).toEqual(["b", "a"]);
  expect(s.autres.map((x) => x.id)).toEqual(["c", "d"]);
  expect(fournisseursPour("autre", f).defaut).toBeNull();
});

test("disponibilité, récupération et où est le matériel", () => {
  const nom = (u?: string | null) =>
    ({ R: "Romain", L: "Ludwig" })[u ?? ""] ?? "";
  const f = { nom: "Vitrerie Test" };
  expect(champsCreation(undefined, null, "R", 1)).toEqual({
    statut: "a_commander",
    dispo: null,
  });
  expect(champsCreation("fournisseur", null, "R", 1)).toMatchObject({
    statut: "a_recuperer",
    dispo: "fournisseur",
  });
  expect(champsCreation("personne", null, "R", 1)).toMatchObject({
    statut: "recuperee",
    rangement: "personne",
    detenteur: "R",
  });
  expect(champsCreation("bureau", "R", "R", 1)).toMatchObject({
    statut: "recuperee",
    rangement: "bureau",
    detenteur: null,
  });
  expect(
    champsRecuperation({ livree: true, par: "L", rangement: "bureau" }, "R", 2),
  ).toMatchObject({
    recupereePar: "L",
    livree: true,
    rangement: "bureau",
    detenteur: null,
  });
  expect(
    champsRecuperation({ livree: false, rangement: "personne" }, "R", 2),
  ).toMatchObject({ recupereePar: "R", detenteur: "R" });

  expect(
    ligneMateriel(
      c({
        materiel: "Vitrage",
        quantite: 2,
        statut: "commandee",
        fournisseur: f,
      }),
      nom,
    ),
  ).toBe("Vitrage × 2 : en commande chez Vitrerie Test");
  expect(
    ligneMateriel(
      c({
        materiel: "Vitrage",
        statut: "a_recuperer",
        dispo: "fournisseur",
        fournisseur: f,
        recuperateur: "R",
      }),
      nom,
    ),
  ).toBe("Vitrage : disponible chez Vitrerie Test, à récupérer (par Romain)");
  expect(
    ligneMateriel(
      c({
        materiel: "Vitrage",
        statut: "recuperee",
        livree: true,
        recupereePar: "L",
        rangement: "bureau",
      }),
      nom,
    ),
  ).toBe("Vitrage : livré, reçu par Ludwig, au bureau");
  expect(
    ligneMateriel(
      c({
        materiel: "Vitrage",
        statut: "recuperee",
        recupereePar: "R",
        rangement: "personne",
        detenteur: "R",
      }),
      nom,
    ),
  ).toBe("Vitrage : récupéré par Romain · Matériel : Romain");
  expect(
    ligneMateriel(
      c({
        materiel: "Cylindre",
        statut: "recuperee",
        dispo: "personne",
        rangement: "personne",
        detenteur: "L",
      }),
      nom,
    ),
  ).toBe("Cylindre : en stock · Matériel : Ludwig");
  const e = etatMateriel(
    [
      c({
        materiel: "Vitrage",
        statut: "a_recuperer",
        dispo: "fournisseur",
        fournisseur: f,
      }),
    ],
    nom,
  );
  expect(e?.court).toBe("Dispo chez Vitrerie Test");
  expect(
    etatMateriel(
      [
        c({
          materiel: "X",
          statut: "recuperee",
          rangement: "personne",
          detenteur: "R",
        }),
      ],
      nom,
    )?.court,
  ).toBe("Matériel : Romain");
});

describe("equipeRdv", () => {
  it("les techniciens du rendez-vous, sans doublon", () => {
    expect(equipeRdv(["a", "b", "a", ""], "bon")).toEqual(["a", "b"]);
  });
  it("un événement sans personne concerne toute l'équipe", () => {
    expect(equipeRdv([], "evenement")).toEqual(["tous"]);
    expect(equipeRdv(undefined, "bon")).toEqual([]);
  });
});

test("attestation faite après la commande : le rendez-vous n'est plus non faisable", () => {
  const att = (
    id: string,
    o: {
      workOrderId?: string | null;
      status?: "brouillon" | "finalise" | "envoye";
      valideLe?: number | null;
      updatedAt?: number;
      type?: "attestation" | "devis";
    } = {},
  ) => ({
    id,
    type: o.type ?? "attestation",
    status: o.status ?? "finalise",
    workOrderId: o.workOrderId ?? "w1",
    valideLe: o.valideLe ?? null,
    updatedAt: o.updatedAt ?? 0,
  });
  const cmd = c({
    id: "1",
    statut: "commandee",
    createdAt: 1000,
    planning: { type: "bon", id: "w1", libelle: "x" },
  });
  // Pas d'attestation, brouillon, devis : toujours non faisable
  expect(etatMateriel([cmd])).toMatchObject({ nonFaisable: true });
  for (const r of [
    att("a", { status: "brouillon", updatedAt: 2000 }),
    att("b", { type: "devis", updatedAt: 2000 }),
  ])
    expect(
      etatMateriel([cmd], undefined, attestationsFaites([r])),
    ).toMatchObject({ nonFaisable: true });
  // Attestation validée après la commande (rendez-vous reprogrammé puis fait)
  const faites = attestationsFaites([att("r1", { valideLe: 2000 })]);
  expect(interventionFaite(cmd, faites)).toBe(true);
  expect(etatMateriel([cmd], undefined, faites)).toMatchObject({
    ton: "success",
    nonFaisable: false,
    court: "Intervention faite",
  });
  // Attestation d'un premier passage, avant la commande : le retour reste à faire
  expect(
    etatMateriel(
      [cmd],
      undefined,
      attestationsFaites([att("r0", { valideLe: 500, updatedAt: 3000 })]),
    ),
  ).toMatchObject({ nonFaisable: true });
  // Par l'attestation liée à la commande (retour sur un événement)
  const sav = c({
    id: "2",
    statut: "a_commander",
    createdAt: 1000,
    reportId: "r2",
    planning: { type: "evenement", id: "e1", libelle: "x" },
  });
  expect(
    etatMateriel(
      [sav],
      undefined,
      attestationsFaites([att("r2", { workOrderId: null, updatedAt: 1500 })]),
    ),
  ).toMatchObject({ nonFaisable: false });
  // Une autre commande du même rendez-vous, non couverte, bloque encore
  const autre = c({
    id: "3",
    statut: "a_commander",
    createdAt: 1000,
    planning: { type: "bon", id: "w9", libelle: "x" },
  });
  expect(etatMateriel([cmd, autre], undefined, faites)).toMatchObject({
    nonFaisable: true,
  });
});
