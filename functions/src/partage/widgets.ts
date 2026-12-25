// Copie générée depuis app/src par functions/scripts/partage.js : ne pas modifier ici.
/**
 * Données des widgets (écran d'accueil iPhone et Android, écran verrouillé, CarPlay, Android Auto).
 * Calcul pur : l'appli le refait à chaque changement et l'envoie aux widgets, qui n'ont pas
 * accès au réseau. Jamais de téléphone ni de code d'accès (visibles dans la voiture et sur
 * l'écran verrouillé) ; le nom du locataire est affiché, à la demande du patron.
 */
import type {
  AppUser,
  Commande,
  Evenement,
  Report,
  WorkOrder,
} from "./models";
import {
  brouillons,
  documentsNonTraites,
  interventionsNonFaites,
  interventionsSansAttestation,
} from "./accueil";
import { bonRef } from "./bonLabels";
import {
  aRecupererEncore,
  attestationsFaites,
  cleLien,
  commandesParRdv,
  etatMateriel,
} from "./commandes";
import { telLink } from "./format";

/** Un rendez-vous tel que les widgets l'affichent */
export type RdvWidget = {
  /** Identifiant du bon (vide pour un événement de l'agenda) : pour la montre */
  bonId: string;
  /** Identifiant de l'événement de l'agenda : pour la montre */
  evenementId?: string;
  debut: number;
  fin: number;
  /** « 08:30 » */
  heure: string;
  /** « Aujourd'hui », « Demain », « Mer. 16/12 » */
  jour: string;
  /** « BT 2026 128027 » ou le titre de l'événement */
  titre: string;
  /** « Le Clos des Oliviers · Le Cannet » */
  lieu: string;
  /** Nom du locataire, ou l'endroit (parties communes, logement vide) */
  qui: string;
  objet: string;
  /** Adresse pour le GPS */
  adresse: string;
  /** Techniciens (vue bureau) : « Romain » */
  techs: string;
  /** État du matériel : « Non faisable · matériel non commandé » */
  materiel: string;
  ton: "danger" | "warning" | "success" | "";
  /** Lien qui ouvre l'appli sur le bon (ou l'agenda) */
  lien: string;
  /** Lien « Y aller » (l'appli propose Plans, Google Maps ou Waze) */
  gps: string;
};

export type MaterielWidget = {
  /** Identifiant de la commande : pour la montre */
  id: string;
  quoi: string;
  chez: string;
  /** « Pour BT 2026 128124 · Le Clos des Oliviers » */
  pour: string;
};

export type CompteursWidget = {
  interventions: number;
  attestations: number;
  devis: number;
  /** Commandes à passer (bureau) ou en attente (technicien) */
  commandes: number;
  /** Libellés selon le rôle */
  libelles: [string, string, string, string];
};

/** L'intervention que le technicien a commencée (« Je commence ») : Live Activity iPhone, notification fixe Android */
export type EnCoursWidget = {
  bonId: string;
  /** « BT 2026 128027 » */
  titre: string;
  qui: string;
  lieu: string;
  objet: string;
  /** Heure de « Je commence » (sinon début du rendez-vous) */
  depuis: number;
  /** Fin prévue du rendez-vous */
  finPrevue: number;
  /** « 08:30 » */
  heureDebut: string;
  /** « 10:00 » */
  heureFin: string;
  materiel: string;
  ton: RdvWidget["ton"];
  /** Rendez-vous suivant du jour : « 14:00 · Mme Martin » ; vide s'il n'y en a pas */
  ensuite: string;
  lien: string;
};

export type WidgetsDonnees = {
  /** Rendez-vous à venir (7 jours), triés : le widget prend le premier pas encore fini */
  rdvs: RdvWidget[];
  materiel: MaterielWidget[];
  compteurs: CompteursWidget;
  /** Prénom affiché en tête (« Romain ») ; vide = déconnecté */
  pour: string;
  /** Vue bureau (patron, secrétaires sans rendez-vous à eux) */
  bureau: boolean;
  /** Intervention commencée par moi (jamais en vue bureau) */
  enCours: EnCoursWidget | null;
  majA: number;
};

export const WIDGETS_VIDES: WidgetsDonnees = {
  rdvs: [],
  materiel: [],
  compteurs: {
    interventions: 0,
    attestations: 0,
    devis: 0,
    commandes: 0,
    libelles: ["Interventions", "Attestations", "Devis", "Commandes"],
  },
  pour: "",
  bureau: false,
  enCours: null,
  majA: 0,
};

const FINI: WorkOrder["status"][] = [
  "termine",
  "a_regulariser",
  "facture",
  "paye",
  "annule",
];
const JOURS = ["Dim.", "Lun.", "Mar.", "Mer.", "Jeu.", "Ven.", "Sam."];
const deux = (n: number) => String(n).padStart(2, "0");

function heureCourte(ms: number): string {
  const d = new Date(ms);
  return `${deux(d.getHours())}:${deux(d.getMinutes())}`;
}

/** « Aujourd'hui », « Demain » ou « Mer. 16/12 » */
export function jourCourt(ms: number, now: number): string {
  const minuit = (t: number) => {
    const d = new Date(t);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  };
  const ecart = Math.round((minuit(ms) - minuit(now)) / 86_400_000);
  if (ecart === 0) return "Aujourd'hui";
  if (ecart === 1) return "Demain";
  const d = new Date(ms);
  return `${JOURS[d.getDay()]} ${deux(d.getDate())}/${deux(d.getMonth() + 1)}`;
}

/** Un widget iPhone ne peut ouvrir que l'appli : elle propose ensuite l'appli GPS */
const lienYAller = (adresse: string) =>
  adresse.trim()
    ? `spmbons:///y-aller?adresse=${encodeURIComponent(adresse.trim())}`
    : "";

export const adresseBon = (w: WorkOrder) =>
  [
    w.adresse?.rue,
    [w.adresse?.codePostal, w.adresse?.ville].filter(Boolean).join(" "),
  ]
    .filter((x) => x?.trim())
    .join(", ");

export function quiBon(w: WorkOrder): string {
  if (w.locataire?.nom?.trim()) return w.locataire.nom.trim();
  if (w.endroit?.trim()) return w.endroit.trim();
  return w.lieuType === "logement_vide" ? "Logement vide" : "Parties communes";
}

/** Le numéro à appeler pour un bon : locataire, sinon gardien ; chiffres et « + » seulement. */
export const telBon = (w: WorkOrder): string =>
  telLink(
    w.locataire?.telephone?.trim() || w.contactSurPlace?.telephone?.trim(),
  ).slice("tel:".length);

/**
 * Voiture (CarPlay, Android Auto) : numéros du bouton « Appeler », jamais affichés, rangés à
 * part pour que les données des widgets (écran verrouillé) restent sans téléphone.
 */
export function telephonesVoiture(
  bons: readonly WorkOrder[],
  rdvs: readonly RdvWidget[],
): Record<string, string> {
  const affiches = new Set(rdvs.map((r) => r.bonId));
  return Object.fromEntries(
    bons
      .filter((w) => affiches.has(w.id) && telBon(w))
      .map((w) => [w.id, telBon(w)]),
  );
}

export type EntreesWidgets = {
  uid: string;
  role: AppUser["role"];
  prenom: string;
  bons: readonly WorkOrder[];
  evenements: readonly Evenement[];
  commandes: readonly Commande[];
  reports: readonly Report[];
  /** Bons ouverts (compteurs) */
  ouverts: readonly WorkOrder[];
  /** Tous les bons (attestations à faire du technicien) */
  tousBons: readonly WorkOrder[];
  nomDe: (uid: string | null | undefined) => string;
  now: number;
  /** Heures de « Je commence » notées sur l'appareil, par bon */
  debuts?: Readonly<Record<string, number>>;
};

/** Calcule ce que les widgets affichent. */
export function donneesWidgets(e: EntreesWidgets): WidgetsDonnees {
  const editeur = e.role === "admin" || e.role === "secretaire";
  const fin = e.now + 7 * 86_400_000;
  const parRdv = commandesParRdv(e.commandes);
  const faites = attestationsFaites(e.reports);
  const aMoi = (assignedTo: readonly string[]) => assignedTo.includes(e.uid);
  const bonsVisibles = e.bons.filter(
    (w) =>
      w.rdv &&
      !FINI.includes(w.status) &&
      w.rdv.end > e.now &&
      w.rdv.start < fin,
  );
  const evtsVisibles = e.evenements.filter(
    (v) => v.rdv.end > e.now && v.rdv.start < fin,
  );
  const mesBons = bonsVisibles.filter((w) => aMoi(w.assignedTo));
  const mesEvts = evtsVisibles.filter(
    (v) => v.assignedTo.length === 0 || aMoi(v.assignedTo),
  );
  // Patron et secrétaires sans rendez-vous à eux : les interventions de toute l'équipe
  const bureau = editeur && mesBons.length === 0;
  const bons = bureau ? bonsVisibles : mesBons;
  const evts = bureau ? evtsVisibles : mesEvts;
  const techs = (l: readonly string[]) =>
    bureau
      ? l
          .map((u) => e.nomDe(u))
          .filter(Boolean)
          .join(", ")
      : "";
  const materielDe = (type: "bon" | "evenement", id: string) =>
    etatMateriel(parRdv.get(cleLien({ type, id })), (u) => e.nomDe(u), faites);

  const rdvs: RdvWidget[] = [
    ...bons.map((w): RdvWidget => {
      const m = materielDe("bon", w.id);
      const adresse = adresseBon(w);
      return {
        bonId: w.id,
        debut: w.rdv!.start,
        fin: w.rdv!.end,
        heure: heureCourte(w.rdv!.start),
        jour: jourCourt(w.rdv!.start, e.now),
        titre: bonRef(w),
        lieu: [w.residence, w.adresse?.ville]
          .filter((x) => x?.trim())
          .join(" · "),
        qui: quiBon(w),
        objet: w.objet?.trim() ?? "",
        adresse,
        techs: techs(w.assignedTo),
        materiel: m?.court ?? "",
        ton: m?.ton ?? "",
        lien: `spmbons:///bon/${encodeURIComponent(w.id)}`,
        gps: lienYAller(adresse),
      };
    }),
    ...evts
      .filter((v) => !v.commandeId)
      .map((v): RdvWidget => {
        const m = materielDe("evenement", v.id);
        return {
          bonId: "",
          evenementId: v.id,
          debut: v.rdv.start,
          fin: v.rdv.end,
          heure: heureCourte(v.rdv.start),
          jour: jourCourt(v.rdv.start, e.now),
          titre: v.titre.trim(),
          lieu: v.lieu?.trim() ?? "",
          qui: v.assignedTo.length === 0 ? "Toute l'équipe" : "",
          objet: "",
          adresse: v.lieu?.trim() ?? "",
          techs: techs(v.assignedTo),
          materiel: m?.court ?? "",
          ton: m?.ton ?? "",
          lien: "spmbons:///calendrier",
          gps: lienYAller(v.lieu ?? ""),
        };
      }),
  ]
    .sort((a, b) => a.debut - b.debut || a.titre.localeCompare(b.titre))
    .slice(0, 30);

  // Matériel à aller chercher : pour moi (ou tout, au bureau)
  const materiel = e.commandes
    .filter(
      (c) =>
        aRecupererEncore(c, faites) &&
        (editeur ||
          c.recuperateur === e.uid ||
          (!c.recuperateur &&
            (c.demandePar === e.uid || (c.equipe ?? []).includes(e.uid)))),
    )
    .sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0))
    .slice(0, 12)
    .map(
      (c): MaterielWidget => ({
        id: c.id,
        quoi: `${c.materiel.trim()}${c.quantite !== 1 ? ` × ${c.quantite}` : ""}`,
        chez: c.fournisseur?.nom?.trim() || "Fournisseur à choisir",
        pour: c.planning?.libelle?.trim() ?? "",
      }),
    );

  const ouverts = editeur
    ? [...e.ouverts]
    : e.ouverts.filter((w) => aMoi(w.assignedTo));
  const reports = [...e.reports];
  const compteurs: CompteursWidget = editeur
    ? {
        interventions: interventionsNonFaites(ouverts).length,
        attestations: documentsNonTraites(reports, "attestation").length,
        devis: documentsNonTraites(reports, "devis").length,
        commandes: e.commandes.filter((c) => c.statut === "a_commander").length,
        libelles: [
          "Interventions non faites",
          "Attestations à traiter",
          "Devis à traiter",
          "Matériel à commander",
        ],
      }
    : {
        interventions: interventionsNonFaites(ouverts).length,
        attestations:
          interventionsSansAttestation([...e.tousBons], reports, e.uid, e.now)
            .length + brouillons(reports, "attestation", e.uid).length,
        devis: brouillons(reports, "devis", e.uid).length,
        commandes: e.commandes.filter(
          (c) =>
            c.demandePar === e.uid &&
            (c.statut === "a_commander" || c.statut === "commandee"),
        ).length,
        libelles: [
          "Interventions à faire",
          "Attestations à faire",
          "Devis à finir",
          "Matériel en attente",
        ],
      };

  return {
    rdvs,
    materiel,
    compteurs,
    pour: e.prenom,
    bureau,
    enCours: bureau ? null : interventionEnCours(e, rdvs),
    majA: e.now,
  };
}

/** Le bon « en cours » à moi (le plus récemment commencé), avec le rendez-vous suivant du jour */
function interventionEnCours(
  e: EntreesWidgets,
  rdvs: readonly RdvWidget[],
): EnCoursWidget | null {
  const debutDe = (w: WorkOrder) => e.debuts?.[w.id] ?? w.rdv?.start ?? 0;
  const w = e.bons
    .filter(
      (b) =>
        b.status === "en_cours" &&
        b.assignedTo.includes(e.uid) &&
        b.rdv &&
        // Oublié « en cours » depuis plus de 24 h : ne pas l'afficher sur l'écran verrouillé
        e.now - debutDe(b) < 86_400_000,
    )
    .sort((a, b) => debutDe(b) - debutDe(a))[0];
  if (!w || !w.rdv) return null;
  const m = etatMateriel(
    commandesParRdv(e.commandes).get(cleLien({ type: "bon", id: w.id })),
    (u) => e.nomDe(u),
    attestationsFaites(e.reports),
  );
  const finJour = new Date(e.now);
  finJour.setHours(23, 59, 59, 999);
  const suivant = rdvs.find(
    (r) =>
      r.bonId !== w.id &&
      r.debut >= w.rdv!.start &&
      r.debut > e.now &&
      r.debut <= finJour.getTime(),
  );
  const depuis = debutDe(w);
  return {
    bonId: w.id,
    titre: bonRef(w),
    qui: quiBon(w),
    lieu: [w.residence, w.adresse?.ville].filter((x) => x?.trim()).join(" · "),
    objet: w.objet?.trim() ?? "",
    depuis,
    finPrevue: w.rdv.end,
    heureDebut: heureCourte(depuis),
    heureFin: heureCourte(w.rdv.end),
    materiel: m?.court ?? "",
    ton: m?.ton ?? "",
    ensuite: suivant
      ? `${suivant.heure} · ${suivant.qui || suivant.titre}`
      : "",
    lien: `spmbons:///bon/${encodeURIComponent(w.id)}`,
  };
}

/** Ce qui reste aujourd'hui, pour l'écran verrouillé : nombre et prochaine heure */
export function resteDuJour(
  rdvs: readonly RdvWidget[],
  t: number,
): { nombre: number; prochaine: RdvWidget | null } {
  const finJour = new Date(t);
  finJour.setHours(23, 59, 59, 999);
  const l = rdvs.filter((r) => r.fin > t && r.debut <= finJour.getTime());
  return { nombre: l.length, prochaine: l[0] ?? null };
}

/**
 * Moments où le widget « Prochaine intervention » doit changer sans que l'appli soit ouverte
 * (iPhone) : maintenant, puis la fin de chaque rendez-vous.
 */
export function momentsTimeline(d: WidgetsDonnees, now: number): number[] {
  const t = [now, ...d.rdvs.map((r) => r.fin).filter((f) => f > now)];
  return [...new Set(t)].sort((a, b) => a - b).slice(0, 20);
}
