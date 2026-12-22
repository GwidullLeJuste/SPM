/**
 * Données inventées, en mémoire, pour essayer le connecteur sans vraie base
 * (tests et script scripts/connecteur-demo.ts). Rien n'est gardé entre deux lancements.
 */
import type {
  Absence,
  AppUser,
  Bpu,
  Evenement,
  Report,
  WorkOrder,
} from "../partage/models";
import { avecPrix, prixDesLignes } from "../partage/prix";
import { jourIso, parisVersMs, plusJours } from "./dates";
import { ModifieEntreTemps, type Depot, type Signalement } from "./depot";

export const DEMO = {
  ludwig: "demo-ludwig",
  romain: "demo-romain",
  bureau: "demo-bureau",
} as const;

const L = (code: string, designation: string, unite: string, prixHT: number) => ({
  code,
  designation,
  unite,
  prixHT,
});

/** Petit carré gris (JPEG) qui tient lieu de photo dans la démo */
const PHOTO_DEMO =
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==";

export function depotDemo(now = Date.now()): Depot {
  const today = jourIso(now);
  const at = (jours: number, h: string) => parisVersMs(plusJours(today, jours), h) as number;
  const slot = (jours: number, h: string, minutes = 60) => {
    const start = at(jours, h);
    return { start, end: start + minutes * 60_000 };
  };

  const signalements: Signalement[] = [
    {
      id: "sig1",
      type: "bug",
      texte: "Quand j'appuie sur PDF dans une attestation, l'écran reste blanc.",
      photo: `retours/${DEMO.romain}/sig1.jpg`,
      auteurUid: DEMO.romain,
      auteurNom: "Romain",
      createdAt: now - 3_600_000,
      statut: "nouveau",
      contexte: { plateforme: "ios 18.2", appareil: "iPhone 15", version: "1.0.0" },
    },
    {
      id: "sig2",
      type: "modification",
      texte: "Pouvoir trier l'annuaire par résidence.",
      auteurUid: DEMO.bureau,
      auteurNom: "Samantha",
      createdAt: now - 2 * 86_400_000,
      statut: "fait",
      reponse: "C'est en place.",
      contexte: { plateforme: "web", appareil: "", version: "1.0.0" },
    },
  ];

  const users: AppUser[] = [
    { uid: DEMO.ludwig, email: "ludwig@spm-demo.fr", displayName: "Ludwig", role: "ouvrier", active: true, createdAt: 0 },
    { uid: DEMO.romain, email: "romain@spm-demo.fr", displayName: "Romain", role: "ouvrier", active: true, createdAt: 0 },
    { uid: DEMO.bureau, email: "bureau@spm-demo.fr", displayName: "Samantha", role: "secretaire", active: true, createdAt: 0 },
  ];

  const bon = (w: Partial<WorkOrder> & Pick<WorkOrder, "id" | "numeroBon">): WorkOrder => ({
    bailleur: "Erilia",
    residence: "Les Mimosas",
    adresse: { rue: "12 avenue des Fleurs, Bât B, Apt 34", codePostal: "06300", ville: "Nice" },
    lieuType: "logement_occupe",
    locataire: { nom: "Mme Martin", telephone: "06 00 00 00 01" },
    objet: "Volet roulant de la cuisine bloqué",
    dateEmission: plusJours(today, -3),
    delaiJours: 15,
    dateEcheance: plusJours(today, 12),
    status: "a_planifier",
    assignedTo: [],
    rdv: null,
    createdBy: DEMO.bureau,
    createdAt: now - 3 * 86_400_000,
    updatedAt: now - 3 * 86_400_000,
    ...w,
  });

  const bons: WorkOrder[] = [
    bon({ id: "b1", numeroBon: "1234" }),
    bon({
      id: "b2",
      numeroBon: "1235",
      residence: "Le Paillon",
      adresse: { rue: "4 rue Pastorelli", codePostal: "06000", ville: "Nice" },
      locataire: { nom: "M. Rossi", telephone: "06 00 00 00 02" },
      objet: "Fenêtre de la chambre qui ferme mal",
      status: "planifie",
      assignedTo: [DEMO.ludwig],
      rdv: slot(1, "09:00"),
    }),
    bon({
      id: "b3",
      numeroBon: "1236",
      bailleur: "Côte d'Azur Habitat",
      residence: "Les Moulins",
      adresse: { rue: "Bât C, hall", codePostal: "06200", ville: "Nice" },
      lieuType: "parties_communes",
      locataire: null,
      endroit: "Hall bât C",
      objet: "Porte du hall qui ne se ferme plus",
      status: "planifie",
      assignedTo: [DEMO.romain],
      rdv: slot(1, "14:00", 90),
    }),
    bon({
      id: "b4",
      numeroBon: "1237",
      residence: "Les Mimosas",
      adresse: { rue: "12 avenue des Fleurs, Bât A, Apt 3", codePostal: "06300", ville: "Nice" },
      locataire: { nom: "M. Benali", telephone: "06 00 00 00 03" },
      objet: "Remplacement du treuil du volet du séjour",
      status: "termine",
      assignedTo: [DEMO.ludwig],
      rdv: slot(-1, "10:00"),
    }),
  ];

  const evenements: Evenement[] = [
    {
      id: "e1",
      titre: "Récupérer commande chez le fournisseur",
      lieu: "Saint-Laurent-du-Var",
      rdv: slot(1, "08:00", 30),
      assignedTo: [DEMO.ludwig],
      createdBy: DEMO.bureau,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const absences: Absence[] = [
    {
      id: "a1",
      uid: DEMO.romain,
      motif: "conges",
      du: plusJours(today, 3),
      au: plusJours(today, 4),
      remplacant: null,
      createdBy: DEMO.bureau,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const bpus: Bpu[] = [
    {
      id: "erilia-2027",
      bailleur: "Erilia",
      nom: "BPU Erilia (exemple)",
      lignes: [
        L("SE1-4", "Déplacement sur site", "FOR", 40),
        L("ME2-7", "Révision, mise en jeu et ajustement d'un volet de tout type", "FOR", 100),
        L("ME2-6", "Révision, mise en jeu et ajustement d'un ouvrant de tout type", "FOR", 85),
        L("ME5-11", "Fourniture et pose d'un treuil (ou enrouleur à sangle) de volet roulant manuel", "FOR", 115),
        L("ME5-12", "Fourniture et pose d'une manivelle de volet roulant", "FOR", 75),
        L("ME5-20", "Fourniture et pose d'une sangle de volet roulant", "FOR", 45),
      ],
    },
    {
      id: "cah-2026",
      bailleur: "Côte d'Azur Habitat",
      nom: "BPU Côte d'Azur Habitat (exemple)",
      lignes: [
        L("D01", "Déplacement", "FOR", 35),
        L("P12", "Réglage et graissage d'une porte de hall", "FOR", 90),
        L("P14", "Remplacement d'un ferme-porte", "U", 180),
      ],
    },
  ];

  const reports: Report[] = [
    {
      id: "r1",
      type: "attestation",
      workOrderId: "b4",
      numeroBon: "1237",
      bailleur: "Erilia",
      residence: "Les Mimosas",
      adresse: { rue: "12 avenue des Fleurs, Bât A, Apt 3", codePostal: "06300", ville: "Nice" },
      lieuType: "logement_occupe",
      locataire: { nom: "M. Benali", telephone: "06 00 00 00 03" },
      objet: "Remplacement du treuil du volet du séjour",
      dateIntervention: plusJours(today, -1),
      constat: "",
      travauxRealises: "",
      lignes: [],
      tauxTVA: 10,
      totalHT: 0,
      totalTTC: 0,
      photos: [
        { kind: "avant", path: "reports/r1/photos/avant.jpg", takenAt: now },
        { kind: "apres", path: "reports/r1/photos/apres.jpg", takenAt: now },
      ],
      photoPaths: ["reports/r1/photos/avant.jpg", "reports/r1/photos/apres.jpg"],
      intervenant: { uid: DEMO.ludwig, nom: "Ludwig", image: null, signedAt: null },
      status: "brouillon",
      authorId: DEMO.ludwig,
      createdAt: now,
      updatedAt: now,
    },
  ];

  let n = 0;
  let prochainDevis = 1001;
  const id = (p: string) => `${p}-nouveau-${++n}`;
  const copie = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

  return {
    async utilisateurs() {
      return copie(users);
    },
    async bonsDansPlage({ debut, fin }) {
      return copie(
        bons
          .filter((b) => b.rdv && b.rdv.start >= debut && b.rdv.start < fin)
          .sort((a, b) => (a.rdv?.start ?? 0) - (b.rdv?.start ?? 0)),
      );
    },
    async evenementsDansPlage({ debut, fin }) {
      return copie(evenements.filter((e) => e.rdv.start >= debut && e.rdv.start < fin));
    },
    async absences(du, au, avecMotif) {
      return copie(
        absences
          .filter((a) => a.au >= du && a.du <= au)
          .map(({ motif, notes, justificatif, ...a }) => (avecMotif ? { ...a, motif, notes, justificatif } : a)),
      );
    },
    async bonsOuverts(limite) {
      return copie(
        bons
          .filter((b) => !["facture", "paye", "annule"].includes(b.status))
          .sort((a, b) => b.updatedAt - a.updatedAt)
          .slice(0, limite),
      );
    },
    async bonsParNumero(numero) {
      return copie(bons.filter((b) => b.numeroBon === numero.trim()).slice(0, 5));
    },
    async bon(i) {
      return copie(bons.find((b) => b.id === i) ?? null);
    },
    async majBon(i, patch, version) {
      const b = bons.find((x) => x.id === i);
      if (b && version !== undefined && (b.updatedAt ?? 0) !== version) throw new ModifieEntreTemps();
      if (b) Object.assign(b, copie(patch));
    },
    async creerBon(data) {
      const i = id("bon");
      bons.push({ ...copie(data), id: i });
      return i;
    },
    async bpus() {
      return copie(bpus);
    },
    async documentsDuBon(w) {
      return copie(reports.filter((r) => r.workOrderId === w));
    },
    async document(i) {
      return copie(reports.find((r) => r.id === i) ?? null);
    },
    async creerDocument(data) {
      const i = id("doc");
      const nd = data.type === "devis" ? prochainDevis++ : null;
      reports.push({ ...copie(data), id: i, ...(nd ? { numeroDevis: `D${nd}`, numeroDevisN: nd } : {}) });
      return i;
    },
    async majDocument(i, patch, version, garderPrix) {
      const r = reports.find((x) => x.id === i);
      if (r && version !== undefined && (r.updatedAt ?? 0) !== version) throw new ModifieEntreTemps();
      const lignes = patch.lignes && garderPrix && r
        ? avecPrix({ lignes: patch.lignes }, prixDesLignes(r.lignes), prixDesLignes(patch.lignes)).lignes
        : patch.lignes;
      if (r) Object.assign(r, copie(lignes ? { ...patch, lignes } : patch));
    },
    async signalements(limite) {
      return copie([...signalements].sort((a, b) => b.createdAt - a.createdAt).slice(0, limite));
    },
    async signalement(i) {
      return copie(signalements.find((r) => r.id === i) ?? null);
    },
    async majSignalement(i, patch) {
      const r = signalements.find((x) => x.id === i);
      if (r) Object.assign(r, copie(patch));
    },
    async photo(path) {
      return path.startsWith("reports/r1/") || path.startsWith("retours/") ? { mimeType: "image/jpeg", base64: PHOTO_DEMO } : null;
    },
  };
}
