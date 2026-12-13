/**
 * Commandes de matériel : étapes, libellés, tri et compteurs (logique pure, testée).
 */
import type {
  Commande,
  CommandeStatut,
  Evenement,
  PlanningLien,
  WorkOrder,
} from "@/types/models";

import { modeleParId, resumeDetails } from "./commande-modeles";

export const ETAPES: CommandeStatut[] = [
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

export type CompteCommandes = Record<CommandeStatut, number> & {
  urgentes: number;
};

export function compterCommandes(l: readonly Commande[]): CompteCommandes {
  const c: CompteCommandes = {
    a_commander: 0,
    commandee: 0,
    a_recuperer: 0,
    recuperee: 0,
    urgentes: 0,
  };
  for (const x of l) {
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
export type SignatureMail = {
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
  const objet =
    l.length === 1
      ? `Commande ${sig.entreprise.sigle} – ${l[0].materiel.trim()}`
      : `Commande ${sig.entreprise.sigle} – ${l.length} articles`;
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
    Partial<Pick<WorkOrder, "locataire" | "endroit" | "lieuType">>,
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
  };
}

/** Événement sans bon, pour rattacher une commande */
export function lienEvenement(
  e: Pick<Evenement, "id" | "titre" | "rdv" | "lieu">,
): PlanningLien {
  return {
    type: "evenement",
    id: e.id,
    start: e.rdv.start,
    libelle: [DATE_RDV.format(e.rdv.start), e.titre, e.lieu]
      .filter(Boolean)
      .join(" · "),
    ...(e.lieu?.trim() ? { reference: e.lieu.trim() } : {}),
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
  /** Pour la fiche du rendez-vous */
  texte: string;
  /** Matériel pas encore arrivé : l'intervention ne peut pas se faire */
  nonFaisable: boolean;
};

const liste = (l: readonly Commande[]) =>
  l.map((c) => c.materiel.trim()).join(", ");

/**
 * État du matériel d'un rendez-vous : non faisable tant qu'une commande n'est pas arrivée
 * (à commander ou commandée), mis en avant quand le matériel est à récupérer.
 */
export function etatMateriel(
  l: readonly Commande[] | undefined,
): EtatMateriel | null {
  if (!l?.length) return null;
  const de = (s: CommandeStatut) => l.filter((c) => c.statut === s);
  const aCommander = de("a_commander");
  if (aCommander.length)
    return {
      ton: "danger",
      court: "Non faisable · matériel non commandé",
      texte: `Non faisable : matériel pas encore commandé (${liste(aCommander)})`,
      nonFaisable: true,
    };
  const commandee = de("commandee");
  if (commandee.length)
    return {
      ton: "danger",
      court: "Non faisable · matériel en commande",
      texte: `Non faisable : matériel commandé, pas encore arrivé (${liste(commandee)})`,
      nonFaisable: true,
    };
  const aRecuperer = de("a_recuperer");
  if (aRecuperer.length)
    return {
      ton: "warning",
      court: "Matériel à récupérer",
      texte: `Matériel à récupérer chez le fournisseur avant l'intervention (${liste(aRecuperer)})`,
      nonFaisable: false,
    };
  return {
    ton: "success",
    court: "Matériel récupéré",
    texte: `Matériel récupéré (${liste(l)})`,
    nonFaisable: false,
  };
}
