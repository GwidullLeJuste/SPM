// Copie générée depuis app/src par functions/scripts/partage.js : ne pas modifier ici.
/**
 * Commandes de matériel : étapes, libellés, tri et compteurs (logique pure, testée).
 */
import type {
  Commande,
  CommandeDispo,
  CommandeStatut,
  Evenement,
  PlanningLien,
  Report,
  WorkOrder,
} from "./models";

import { modeleParId, resumeDetails } from "./commande-modeles";

const ETAPES: CommandeStatut[] = [
  "a_commander",
  "commandee",
  "a_recuperer",
  "recuperee",
];

export const LIBELLE_STATUT: Record<CommandeStatut, string> = {
  a_commander: "À commander",
  commandee: "Commandée",
  a_recuperer: "À récupérer",
  recuperee: "Récupérée",
};

/** Ton du badge pour chaque étape */
export const TON_STATUT: Record<
  CommandeStatut,
  "warning" | "primary" | "danger" | "success"
> = {
  a_commander: "warning",
  commandee: "primary",
  a_recuperer: "danger",
  recuperee: "success",
};

/**
 * Filtre des listes de commandes : les étapes, plus « Posée » (matériel récupéré dont
 * l'attestation du bon est faite). « Récupérée » ne montre alors que le matériel pas encore posé.
 */
export type FiltreCommande = CommandeStatut | "posee";
export const FILTRES_COMMANDE: FiltreCommande[] = [...ETAPES, "posee"];
export const LIBELLE_FILTRE: Record<FiltreCommande, string> = {
  ...LIBELLE_STATUT,
  posee: "Posée",
};

/** Bon de travaux auquel la commande est liée (directement, ou par son rendez-vous) */
export function bonDeCommande(
  c: Pick<Commande, "workOrderId" | "planning">,
): string | null {
  return (
    c.workOrderId ||
    (c.planning?.type === "bon" && c.planning.id ? c.planning.id : null)
  );
}

/**
 * Attestations faites (pas brouillon), par bon et par attestation (« r:<id> ») : date de
 * validation (sinon de dernière modification), la plus récente.
 */
export function attestationsFaites(
  reports: readonly Pick<
    Report,
    "id" | "type" | "status" | "workOrderId" | "valideLe" | "updatedAt"
  >[],
): Map<string, number> {
  const m = new Map<string, number>();
  const noter = (k: string, t: number) => m.set(k, Math.max(m.get(k) ?? 0, t));
  for (const r of reports) {
    if (r.type !== "attestation" || r.status === "brouillon") continue;
    const t = r.valideLe ?? r.updatedAt;
    noter(`r:${r.id}`, t);
    if (r.workOrderId) noter(r.workOrderId, t);
  }
  return m;
}

/**
 * Intervention faite malgré la commande : une attestation du bon (ou celle liée à la
 * commande) a été validée après la demande de matériel. Une attestation plus ancienne
 * (premier passage, avant la commande) ne compte pas : le retour reste à faire.
 */
export function interventionFaite(
  c: Pick<Commande, "workOrderId" | "planning" | "reportId" | "createdAt">,
  faites: ReadonlyMap<string, number> | undefined,
): boolean {
  if (!faites?.size) return false;
  const bon = bonDeCommande(c);
  const t = Math.max(
    (c.reportId && faites.get(`r:${c.reportId}`)) || 0,
    (bon && faites.get(bon)) || 0,
  );
  return t > 0 && t >= c.createdAt;
}

/**
 * Matériel posé : récupéré, ou encore « à récupérer » (personne ne l'a marqué récupéré),
 * et l'attestation du bon ou de l'intervention sans bon (ou celle liée) est faite après la
 * demande. Il ne s'affiche plus dans « À récupérer » ni « Récupérée » ; le serveur le passe
 * aussi en « récupérée » (functions/src/commandes).
 */
export function commandePosee(
  c: Pick<
    Commande,
    "statut" | "workOrderId" | "planning" | "reportId" | "createdAt"
  >,
  faites: ReadonlyMap<string, number> | undefined,
): boolean {
  return (
    (c.statut === "recuperee" || c.statut === "a_recuperer") &&
    interventionFaite(c, faites)
  );
}

/** Encore à aller chercher : « à récupérer » et pas déjà posé */
export function aRecupererEncore(
  c: Commande,
  faites: ReadonlyMap<string, number> | undefined,
): boolean {
  return c.statut === "a_recuperer" && !commandePosee(c, faites);
}

/** La commande est-elle dans ce filtre ? */
export function dansFiltre(
  c: Commande,
  f: FiltreCommande,
  faites: ReadonlyMap<string, number> | undefined,
): boolean {
  if (f === "posee") return commandePosee(c, faites);
  if (f === "recuperee" || f === "a_recuperer")
    return c.statut === f && !commandePosee(c, faites);
  return c.statut === f;
}

/** Étape suivante (null à la fin) */
export function etapeSuivante(s: CommandeStatut): CommandeStatut | null {
  const i = ETAPES.indexOf(s);
  return i >= 0 && i < ETAPES.length - 1 ? ETAPES[i + 1] : null;
}

/** Texte du bouton qui passe à l'étape suivante */
export function actionSuivante(s: CommandeStatut): string | null {
  switch (s) {
    case "a_commander":
      return "Marquer commandée";
    case "commandee":
      return "Prête chez le fournisseur";
    case "a_recuperer":
      return "Marquer récupérée";
    default:
      return null;
  }
}

/** Champs à écrire pour passer à l'étape `s` */
export function champsEtape(
  s: CommandeStatut,
  uid: string,
  now: number,
): Partial<Commande> {
  switch (s) {
    case "commandee":
      return { statut: s, commandeeLe: now, commandeePar: uid };
    case "a_recuperer":
      return { statut: s, preteLe: now };
    case "recuperee":
      return { statut: s, recupereeLe: now, recupereePar: uid };
    default:
      return { statut: s };
  }
}

/** Ordre d'affichage : en cours avant récupérées, urgentes d'abord, puis par étape, puis plus anciennes d'abord */
export function trierCommandes(l: readonly Commande[]): Commande[] {
  return [...l].sort((a, b) => {
    const fa = a.statut === "recuperee" ? 1 : 0;
    const fb = b.statut === "recuperee" ? 1 : 0;
    if (fa !== fb) return fa - fb;
    if (fa)
      return (b.recupereeLe ?? b.updatedAt) - (a.recupereeLe ?? a.updatedAt);
    if (a.urgent !== b.urgent) return a.urgent ? -1 : 1;
    const ea = ETAPES.indexOf(a.statut);
    const eb = ETAPES.indexOf(b.statut);
    if (ea !== eb) return ea - eb;
    return a.createdAt - b.createdAt;
  });
}

type CompteCommandes = Record<CommandeStatut, number> & {
  urgentes: number;
};

/** Compteurs par étape (le matériel déjà posé ne compte plus dans « à récupérer » / « récupérée ») */
export function compterCommandes(
  l: readonly Commande[],
  faites?: ReadonlyMap<string, number>,
): CompteCommandes {
  const c: CompteCommandes = {
    a_commander: 0,
    commandee: 0,
    a_recuperer: 0,
    recuperee: 0,
    urgentes: 0,
  };
  for (const x of l) {
    if (commandePosee(x, faites)) continue;
    c[x.statut] += 1;
    if (x.urgent && x.statut === "a_commander") c.urgentes += 1;
  }
  return c;
}

/** « 2 × Volet roulant PVC blanc (770 × 2300 mm) » */
export function resumeCommande(
  c: Pick<
    Commande,
    "materiel" | "quantite" | "dimensions" | "modele" | "details"
  >,
): string {
  const q = c.quantite && c.quantite !== 1 ? `${c.quantite} × ` : "";
  const d = c.dimensions?.trim() ? ` (${c.dimensions.trim()})` : "";
  return `${q}${c.materiel.trim()}${d}`;
}

/** Détails du modèle sur une ligne (« L 770 × H 2300 mm · Blanc · PVC · Petite lame ») */
export function detailsCommande(
  c: Pick<Commande, "modele" | "details">,
): string {
  return resumeDetails(modeleParId(c.modele), c.details);
}

/** Préremplissage de l'événement « récupérer la commande » */
export function evenementRecuperation(c: Commande): {
  titre: string;
  lieu: string;
  notes: string;
} {
  const f = c.fournisseur;
  const titre = `Récupérer commande${f?.nom ? ` – ${f.nom}` : ""}`;
  const notes = [
    resumeCommande(c),
    detailsCommande(c),
    c.reference?.trim() ? `Réf. ${c.reference.trim()}` : "",
    c.pour ? `Pour : ${c.pour}` : "",
    f?.telephone ? `Fournisseur : ${f.telephone}` : "",
    c.notes?.trim() ?? "",
  ].filter(Boolean);
  return {
    titre: titre.slice(0, 200),
    lieu: [f?.nom, f?.adresse].filter(Boolean).join(", "),
    notes: notes.join("\n"),
  };
}

/** Quantité saisie (« 2 », « 1,5 ») ; null si invalide */
export function lireQuantite(t: string): number | null {
  const n = Number(t.replace(",", ".").trim());
  return Number.isFinite(n) && n > 0 && n <= 10000 ? n : null;
}

/** Signature du mail : qui écrit et coordonnées de l'entreprise */
type SignatureMail = {
  nom?: string;
  entreprise: {
    sigle: string;
    nom: string;
    adresse?: string;
    telIntervention?: string;
    email?: string;
  };
};

/**
 * Mail de commande au fournisseur (une ou plusieurs commandes) : le matériel et la
 * référence de commande (locataire et résidence, ou l'endroit), pour reconnaître le colis.
 * Ni téléphone, ni adresse, ni code d'accès.
 */
export function mailCommande(
  l: readonly Commande[],
  sig: SignatureMail,
): { a: string; objet: string; corps: string } {
  const f = l.find((c) => c.fournisseur?.nom)?.fournisseur;
  // Référence dans l'objet : celle du fournisseur, sinon celle de la commande (locataire, endroit)
  const refs = [
    ...new Set(
      l
        .map((c) => c.reference?.trim() || c.planning?.reference?.trim() || "")
        .filter(Boolean),
    ),
  ];
  const ref = refs.length ? ` – Réf. ${refs.join(", ")}` : "";
  const objet =
    l.length === 1
      ? `Commande ${sig.entreprise.sigle} – ${l[0].materiel.trim()}${ref}`
      : `Commande ${sig.entreprise.sigle} – ${l.length} articles${ref}`;
  const lignes = l.map((c, i) => {
    const d = detailsCommande(c);
    return [
      `${l.length > 1 ? `${i + 1}. ` : "- "}${c.materiel.trim()} × ${c.quantite}`,
      d ? `   ${d}` : "",
      c.dimensions?.trim() ? `   ${c.dimensions.trim()}` : "",
      c.reference?.trim() ? `   Réf. ${c.reference.trim()}` : "",
    ]
      .filter(Boolean)
      .join("\n");
  });
  const e = sig.entreprise;
  const corps = [
    "Bonjour,",
    "",
    l.length > 1
      ? "Nous souhaitons commander les articles suivants :"
      : "Nous souhaitons commander :",
    "",
    lignes.join("\n\n"),
    "",
    "Merci de nous confirmer la disponibilité, le délai et le prix.",
    "",
    "Cordialement,",
    [
      sig.nom,
      `${e.sigle} – ${e.nom}`,
      e.adresse,
      e.telIntervention ? `Tél. ${e.telIntervention}` : "",
      e.email,
    ]
      .filter(Boolean)
      .join("\n"),
  ].join("\n");
  return { a: f?.mail?.trim() ?? "", objet, corps };
}

/** Lien mailto: (ouvre la messagerie avec le mail prêt) */
export function lienMail(m: {
  a: string;
  objet: string;
  corps: string;
}): string {
  return `mailto:${encodeURIComponent(m.a).replace(/%40/g, "@")}?subject=${encodeURIComponent(m.objet)}&body=${encodeURIComponent(m.corps)}`;
}

/** Commandes « à commander » regroupées par fournisseur (pour un mail groupé) */
export function parFournisseur(
  l: readonly Commande[],
): { nom: string; mail?: string; commandes: Commande[] }[] {
  const m = new Map<
    string,
    { nom: string; mail?: string; commandes: Commande[] }
  >();
  for (const c of l) {
    if (c.statut !== "a_commander") continue;
    const nom = c.fournisseur?.nom?.trim() || "Fournisseur à choisir";
    const k = nom.toLowerCase();
    const g = m.get(k) ?? { nom, mail: c.fournisseur?.mail, commandes: [] };
    g.mail ??= c.fournisseur?.mail;
    g.commandes.push(c);
    m.set(k, g);
  }
  return [...m.values()];
}

/** « BT 2026 128027 » (sans doubler le « BT » déjà présent dans le numéro) */
export function libelleBon(n: string | null | undefined): string {
  const t = (n ?? "").trim();
  if (!t) return "";
  return /^(BT|RT|OS)\b/i.test(t) ? t : `BT ${t}`;
}

const DATE_RDV = new Intl.DateTimeFormat("fr-FR", {
  weekday: "short",
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

/**
 * Référence de commande : nom du locataire et résidence ; sans locataire, l'endroit
 * dans la résidence (« Local vide-ordures · Les Oliviers »). Modifiable dans la fiche.
 */
export function referenceBon(
  wo: Partial<
    Pick<WorkOrder, "residence" | "locataire" | "endroit" | "lieuType">
  >,
): string {
  const nom = wo.locataire?.nom?.trim();
  const ou =
    nom ||
    wo.endroit?.trim() ||
    (wo.lieuType === "logement_vide"
      ? "Logement vide"
      : wo.lieuType === "parties_communes"
        ? "Parties communes"
        : "");
  return [ou, wo.residence?.trim()].filter(Boolean).join(" · ");
}

/** Rendez-vous d'un bon, pour rattacher une commande */
export function lienBon(
  wo: Pick<WorkOrder, "id" | "numeroBon" | "residence" | "rdv"> &
    Partial<
      Pick<WorkOrder, "locataire" | "endroit" | "lieuType" | "assignedTo">
    >,
): PlanningLien {
  const reference = referenceBon(wo);
  const start = wo.rdv?.start ?? null;
  const quand = start ? DATE_RDV.format(start) : "Pas encore planifié";
  return {
    type: "bon",
    id: wo.id,
    start,
    libelle: [quand, libelleBon(wo.numeroBon), wo.residence]
      .filter(Boolean)
      .join(" · "),
    ...(reference ? { reference } : {}),
    ...(wo.assignedTo ? { equipe: equipeRdv(wo.assignedTo, "bon") } : {}),
  };
}

/** Qui voit le matériel d'un rendez-vous : les personnes assignées ; « tous » pour un événement d'équipe */
export function equipeRdv(
  assignedTo: readonly string[] | null | undefined,
  type: "bon" | "evenement",
): string[] {
  const l = [...new Set((assignedTo ?? []).filter(Boolean))];
  return l.length ? l : type === "evenement" ? ["tous"] : [];
}

/** Événement sans bon, pour rattacher une commande */
export function lienEvenement(
  e: Pick<Evenement, "id" | "titre" | "rdv" | "lieu"> &
    Partial<Pick<Evenement, "assignedTo">>,
): PlanningLien {
  return {
    type: "evenement",
    id: e.id,
    start: e.rdv.start,
    libelle: [DATE_RDV.format(e.rdv.start), e.titre, e.lieu]
      .filter(Boolean)
      .join(" · "),
    ...(e.lieu?.trim() ? { reference: e.lieu.trim() } : {}),
    ...(e.assignedTo ? { equipe: equipeRdv(e.assignedTo, "evenement") } : {}),
  };
}

export const cleLien = (l: Pick<PlanningLien, "type" | "id">) =>
  `${l.type}:${l.id}`;

/** Rendez-vous proposés : les prochains d'abord (du plus proche au plus lointain), puis les passés (du plus récent) */
export function trierLiens(
  l: readonly PlanningLien[],
  now: number,
): PlanningLien[] {
  const vus = new Set<string>();
  const uniques = l.filter((x) =>
    vus.has(cleLien(x)) ? false : (vus.add(cleLien(x)), true),
  );
  const futurs = uniques
    .filter((x) => (x.start ?? 0) >= now - 3_600_000)
    .sort((a, b) => (a.start ?? 0) - (b.start ?? 0));
  const passes = uniques
    .filter((x) => (x.start ?? 0) < now - 3_600_000)
    .sort((a, b) => (b.start ?? 0) - (a.start ?? 0));
  return [...futurs, ...passes];
}

/** Commandes rattachées à chaque rendez-vous (clé « bon:id » ou « evenement:id »). */
export function commandesParRdv(
  l: readonly Commande[],
): Map<string, Commande[]> {
  const m = new Map<string, Commande[]>();
  const ajouter = (k: string, c: Commande) => {
    const x = m.get(k) ?? [];
    if (!x.includes(c)) m.set(k, [...x, c]);
  };
  for (const c of l) {
    if (c.planning?.id) ajouter(cleLien(c.planning), c);
    if (c.workOrderId) ajouter(cleLien({ type: "bon", id: c.workOrderId }), c);
  }
  return m;
}

export type EtatMateriel = {
  ton: "danger" | "warning" | "success";
  /** Pour la grille du calendrier : « Non faisable · matériel non commandé » */
  court: string;
  /** Pour la fiche du rendez-vous : une ligne par matériel */
  texte: string;
  lignes: string[];
  /** Matériel pas encore arrivé : l'intervention ne peut pas se faire */
  nonFaisable: boolean;
};

/** Toutes les commandes du rendez-vous ont leur attestation faite */
const FAITE = "Intervention faite";

type NomDe = (uid: string | null | undefined) => string;

/** Où est le matériel récupéré : « au bureau », ou le nom de la personne qui l'a (« Romain ») */
export function ouEstMateriel(c: Commande, nomDe: NomDe): string {
  if (c.rangement === "bureau") return "au bureau";
  if (c.rangement === "personne" && c.detenteur)
    return nomDe(c.detenteur) || "un technicien";
  return "";
}

/** Fin de ligne : « , au bureau » ou « · Matériel : Romain » */
const suiteOu = (ou: string) =>
  !ou ? "" : ou === "au bureau" ? ", au bureau" : ` · ${phraseOu(ou)}`;

/** « Matériel au bureau » ou « Matériel : Romain » */
export function phraseOu(ou: string): string {
  if (!ou) return "";
  return ou === "au bureau" ? "Matériel au bureau" : `Matériel : ${ou}`;
}

/** Une ligne par matériel : statut, fournisseur, qui l'a récupéré ou reçu, où il est */
export function ligneMateriel(c: Commande, nomDe: NomDe): string {
  const quoi = `${c.materiel.trim()}${c.quantite !== 1 ? ` × ${c.quantite}` : ""}`;
  const chez = c.fournisseur?.nom ? ` chez ${c.fournisseur.nom}` : "";
  const qui = (u?: string | null) => (u ? nomDe(u) : "");
  switch (c.statut) {
    case "a_commander":
      return `${quoi} : pas encore commandé`;
    case "commandee":
      return `${quoi} : en commande${chez}`;
    case "a_recuperer": {
      const par = c.recuperateur ? ` (par ${qui(c.recuperateur)})` : "";
      return c.dispo === "fournisseur"
        ? `${quoi} : disponible${chez}, à récupérer${par}`
        : `${quoi} : prêt${chez}, à récupérer${par}`;
    }
    default: {
      const ou = ouEstMateriel(c, nomDe);
      if (c.dispo === "bureau" || c.dispo === "personne")
        return `${quoi} : en stock${suiteOu(ou)}`;
      const comment = c.livree
        ? `livré${c.recupereePar ? `, reçu par ${qui(c.recupereePar)}` : ""}`
        : `récupéré${c.recupereePar ? ` par ${qui(c.recupereePar)}` : ""}`;
      return `${quoi} : ${comment}${suiteOu(ou)}`;
    }
  }
}

/**
 * État du matériel d'un rendez-vous : non faisable tant qu'une commande n'est pas arrivée
 * (à commander ou commandée), mis en avant quand le matériel est à récupérer (ou disponible
 * chez un fournisseur), sinon où il est (au bureau, avec une personne).
 * Une commande dont l'intervention est faite (attestation validée après la demande,
 * `faites` : voir `attestationsFaites`) ne rend plus le rendez-vous non faisable.
 */
export function etatMateriel(
  tout: readonly Commande[] | undefined,
  nomDe: NomDe = () => "",
  faites?: ReadonlyMap<string, number>,
): EtatMateriel | null {
  if (!tout?.length) return null;
  const lignes = tout.map((c) => ligneMateriel(c, nomDe));
  const texte = lignes.join("\n");
  const l = tout.filter((c) => !interventionFaite(c, faites));
  if (!l.length)
    return { ton: "success", court: FAITE, texte, lignes, nonFaisable: false };
  const de = (s: CommandeStatut) => l.filter((c) => c.statut === s);
  if (de("a_commander").length)
    return {
      ton: "danger",
      court: "Non faisable · matériel non commandé",
      texte,
      lignes,
      nonFaisable: true,
    };
  if (de("commandee").length)
    return {
      ton: "danger",
      court: "Non faisable · matériel en commande",
      texte,
      lignes,
      nonFaisable: true,
    };
  const aRecuperer = de("a_recuperer");
  if (aRecuperer.length) {
    const noms = [
      ...new Set(aRecuperer.map((c) => c.fournisseur?.nom).filter(Boolean)),
    ];
    const tousDispo = aRecuperer.every((c) => c.dispo === "fournisseur");
    return {
      ton: "warning",
      court: `${tousDispo ? "Dispo" : "À récupérer"}${noms.length === 1 ? ` chez ${noms[0]}` : ""}`,
      texte,
      lignes,
      nonFaisable: false,
    };
  }
  const ous = [...new Set(l.map((c) => ouEstMateriel(c, nomDe)))];
  return {
    ton: "success",
    court: ous.length === 1 && ous[0] ? phraseOu(ous[0]) : "Matériel prêt",
    texte,
    lignes,
    nonFaisable: false,
  };
}

/** Champs d'une nouvelle demande selon la disponibilité du matériel */
export function champsCreation(
  dispo: CommandeDispo | null | undefined,
  detenteur: string | null | undefined,
  uid: string,
  now: number,
): Partial<Commande> & { statut: CommandeStatut } {
  switch (dispo) {
    case "fournisseur":
      return { statut: "a_recuperer", dispo, preteLe: now };
    case "bureau":
      return {
        statut: "recuperee",
        dispo,
        rangement: "bureau",
        detenteur: null,
        recupereeLe: now,
      };
    case "personne":
      return {
        statut: "recuperee",
        dispo,
        rangement: "personne",
        detenteur: detenteur || uid,
        recupereeLe: now,
      };
    default:
      return { statut: "a_commander", dispo: null };
  }
}

export type Recuperation = {
  /** Livrée par le fournisseur (sinon récupérée au comptoir) */
  livree: boolean;
  /** Qui l'a récupérée ou reçue (par défaut : soi) */
  par?: string | null;
  rangement: "bureau" | "personne";
  detenteur?: string | null;
};

export function champsRecuperation(
  r: Recuperation,
  uid: string,
  now: number,
): Partial<Commande> {
  return {
    statut: "recuperee",
    recupereeLe: now,
    recupereePar: r.par || uid,
    livree: r.livree,
    rangement: r.rangement,
    detenteur: r.rangement === "personne" ? r.detenteur || r.par || uid : null,
  };
}

/**
 * Fournisseurs d'un type de matériel : celui par défaut (pré-choisi), puis ceux proposés,
 * en tête de liste ; les autres fournisseurs de l'annuaire ensuite.
 */
export function fournisseursPour<
  T extends {
    id: string;
    nom: string;
    commande?: Record<string, "defaut" | "propose">;
  },
>(
  modele: string,
  fournisseurs: readonly T[],
): { defaut: T | null; conseilles: T[]; autres: T[] } {
  const role = (f: T) => f.commande?.[modele];
  const parNom = (a: T, b: T) => a.nom.localeCompare(b.nom);
  const defauts = fournisseurs.filter((f) => role(f) === "defaut").sort(parNom);
  const proposes = fournisseurs
    .filter((f) => role(f) === "propose")
    .sort(parNom);
  return {
    defaut: defauts[0] ?? null,
    conseilles: [...defauts, ...proposes],
    autres: fournisseurs.filter((f) => !role(f)),
  };
}
