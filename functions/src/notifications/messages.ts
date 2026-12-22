/**
 * Contenu des notifications (fonctions pures, testées).
 * Notifications explicites : locataire, téléphone, adresse, n° de bon, objet — choix de
 * Ludwig 16/12. L'action et la date sont dans le titre, la fiche du bon (ficheBon) dans le
 * texte ; c'est le téléphone qui coupe ce qui dépasse.
 */
import { createHash } from "node:crypto";

import type {
  CalendarSlot,
  EtatSauvegardes,
  Expense,
  ThemeNotification,
} from "../partage/models";
import { locataireLabel, numeroBonCourt } from "../partage/bonLabels";
import { ajouterJours, titreSemaine } from "../partage/heures";
import type {
  Absence,
  Evenement,
  Report,
  SemaineHeures,
  WorkOrder,
} from "../partage/models";

/** Mois chargés en direct par l'appli (app/src/lib/archives.ts, MOIS_EN_DIRECT) */
const MOIS_EN_DIRECT = 12;

/**
 * Début de la période que l'appli montre en direct (minuit, il y a 12 mois) : le rappel
 * du soir ne compte pas les brouillons plus anciens, que le technicien ne voit plus.
 */
export function debutEnDirect(now: number): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setMonth(d.getMonth() - MOIS_EN_DIRECT);
  return d.getTime();
}

export type Notif = {
  uids: string[];
  theme: ThemeNotification;
  titre: string;
  corps: string;
  url: string;
};

type Bon = FicheBonData &
  Pick<
    WorkOrder,
    | "rdv"
    | "assignedTo"
    | "updatedBy"
    | "status"
    | "urgence"
    | "createdBy"
    | "createdAt"
  >;
type Facture = Pick<
  Expense,
  | "authorId"
  | "authorName"
  | "fournisseur"
  | "montantTTC"
  | "date"
  | "status"
  | "paymentMethod"
  | "nature"
>;

const TZ = "Europe/Paris";

/** « lun. 14 déc. à 10:00 » (heure de Paris) */
export function quandFr(ms: number): string {
  const j = new Intl.DateTimeFormat("fr-FR", {
    timeZone: TZ,
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(ms);
  return `${j} à ${heureFr(ms)}`;
}

function heureFr(ms: number): string {
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: TZ,
    hour: "2-digit",
    minute: "2-digit",
  }).format(ms);
}

export function euros(v: number): string {
  return `${(Math.round((v ?? 0) * 100) / 100).toFixed(2).replace(".", ",")} €`;
}

/** Ce qu'il faut pour décrire un bon (ou un document qui en reprend les infos) */
type FicheBonData = Partial<
  Pick<
    WorkOrder,
    | "numeroBon"
    | "bailleur"
    | "urgence"
    | "residence"
    | "lieuType"
    | "endroit"
    | "contactSurPlace"
    | "objet"
  >
> & {
  adresse?: Partial<WorkOrder["adresse"]> | null;
  locataire?: WorkOrder["locataire"];
};

const net = (t?: string | null) => (t ?? "").replace(/\s+/g, " ").trim();
const joindre = (parts: (string | null | undefined)[], sep: string) =>
  parts.map(net).filter(Boolean).join(sep);

/**
 * Fiche d'un bon, une ligne par sujet (parties vides sautées) :
 *   BT 2026 130400 · Erilia (· URGENT)
 *   Mme Dupont · 06 12 34 56 78
 *   Sur place : M. Gardien · 04 93 …
 *   1 rue X, Bât B, Apt 12, endroit — Les Mimosas, 06000 Nice
 *   objet entier
 */
export function ficheBon(b: FicheBonData): string[] {
  const num = net(b.numeroBon);
  const tete = joindre(
    [num && numeroBonCourt(num), b.bailleur, b.urgence ? "URGENT" : ""],
    " · ",
  );
  const loc = joindre(
    [
      locataireLabel({
        locataire: b.locataire ?? null,
        lieuType: b.lieuType ?? "logement_occupe",
      }),
      b.locataire?.telephone,
    ],
    " · ",
  );
  const sur = b.contactSurPlace?.nom?.trim()
    ? `Sur place : ${joindre([b.contactSurPlace.nom, b.contactSurPlace.telephone], " · ")}`
    : "";
  const lieu = joindre(
    [
      joindre([b.adresse?.rue, b.endroit], ", "),
      joindre(
        [b.residence, joindre([b.adresse?.codePostal, b.adresse?.ville], " ")],
        ", ",
      ),
    ],
    " — ",
  );
  return [tete, loc, sur, lieu, net(b.objet)].filter(Boolean);
}

const fiche = (b: FicheBonData, ...plus: (string | null | undefined)[]) =>
  [...ficheBon(b), ...plus.map(net)].filter(Boolean).join("\n");

/** « BT 2026 130400 · Les Mimosas, Nice » : rappel court du bon (commandes) */
function ligneBon(b: FicheBonData): string {
  const num = net(b.numeroBon);
  return joindre(
    [
      num && numeroBonCourt(num),
      joindre([b.residence, b.adresse?.ville], ", "),
    ],
    " · ",
  );
}

/**
 * Qui a fait la modification : le compte de l'appli qui a écrit (contexte de l'évènement
 * Firestore) ; sinon (écriture du serveur, du connecteur…) le `updatedBy` du document s'il
 * change dans cette écriture (un ancien `updatedBy` resté en place ne compte pas), ou
 * l'auteur d'un nouveau document. Personne si on ne sait pas.
 */
export function acteurDe(
  auth: { authType?: string; authId?: string },
  avant: { updatedBy?: string; createdBy?: string } | null,
  apres: { updatedBy?: string; createdBy?: string } | null,
): string | undefined {
  if (auth.authType === "app_user" && auth.authId) return auth.authId;
  if (!apres) return undefined;
  if (apres.updatedBy && apres.updatedBy !== avant?.updatedBy)
    return apres.updatedBy;
  if (!avant && apres.createdBy) return apres.createdBy;
  return undefined;
}

const SEPT_JOURS = 7 * 86_400_000;

/**
 * Bon créé avec une date de plus de 7 jours : c'est un bon repris (Excel), qui garde la date
 * du BT. Il ne prévient personne.
 */
const bonRepris = (avant: Bon | null, apres: Bon, now: number) =>
  !avant &&
  typeof apres.createdAt === "number" &&
  apres.createdAt < now - SEPT_JOURS;

const memeCreneau = (
  a: CalendarSlot | null | undefined,
  b: CalendarSlot | null | undefined,
) => !!a && !!b && a.start === b.start && a.end === b.end;

/** Nouveau rendez-vous, rendez-vous déplacé ou retiré, pour les techniciens concernés. */
export function notifsBon(
  id: string,
  avant: Bon | null,
  apres: Bon | null,
  now: number,
  acteur?: string,
): Notif[] {
  if (apres && bonRepris(avant, apres, now)) return [];
  const url = `/bon/${id}`;
  const sauf = (uids: string[]) => uids.filter((u) => u && u !== acteur);
  const avantUids = avant?.rdv ? (avant.assignedTo ?? []) : [];
  const apresUids =
    apres?.rdv && apres.status !== "annule" ? (apres.assignedTo ?? []) : [];
  const out: Notif[] = [];

  if (apres?.rdv && apres.rdv.end > now && apres.status !== "annule") {
    const nouveaux = sauf(apresUids.filter((u) => !avantUids.includes(u)));
    if (nouveaux.length) {
      out.push({
        uids: nouveaux,
        theme: "rdv",
        titre: `Nouveau rendez-vous · ${quandFr(apres.rdv.start)}`,
        corps: fiche(apres),
        url,
      });
    }
    const restes = sauf(apresUids.filter((u) => avantUids.includes(u)));
    if (restes.length && avant?.rdv && !memeCreneau(avant.rdv, apres.rdv)) {
      out.push({
        uids: restes,
        theme: "rdv",
        titre: `Rendez-vous déplacé · ${quandFr(apres.rdv.start)} (au lieu de ${quandFr(avant.rdv.start)})`,
        corps: fiche(apres),
        url,
      });
    }
  }
  if (avant?.rdv && avant.rdv.end > now && apres) {
    const retires = sauf(avantUids.filter((u) => !apresUids.includes(u)));
    if (retires.length) {
      out.push({
        uids: retires,
        theme: "rdv",
        titre: `Rendez-vous retiré · ${quandFr(avant.rdv.start)}`,
        corps: fiche(apres),
        url,
      });
    }
  }
  return out;
}

/** Demande de remboursement d'un technicien (créée ou relancée) : pour le bureau. */
export type RelanceNotif = {
  authorId: string;
  authorName?: string;
  total: number;
  nombre?: number;
  demandeLe: number;
};

export function notifsRelance(
  avant: RelanceNotif | null,
  apres: RelanceNotif | null,
  bureau: string[],
): Notif[] {
  if (!apres || (avant && avant.demandeLe === apres.demandeLe)) return [];
  const uids = bureau.filter((u) => u !== apres.authorId);
  if (!uids.length) return [];
  const n = apres.nombre ?? 0;
  return [
    {
      uids,
      theme: "factures",
      titre: avant
        ? "Relance : remboursement demandé"
        : "Remboursement demandé",
      corps: `${apres.authorName?.trim() || "Technicien"} demande ${euros(apres.total)}${n ? ` (${n} facture${n > 1 ? "s" : ""})` : ""}.`,
      url: "/documents?onglet=facture",
    },
  ];
}

/** Nouvelle facture (pour le bureau) ; facture remboursée ou refusée (pour son auteur). */
export function notifsFacture(
  id: string,
  avant: Facture | null,
  apres: Facture | null,
  bureau: string[],
): Notif[] {
  if (!apres) return [];
  const url = `/facture/${id}`;
  // Bon de livraison : pas de prix
  const bl = apres.nature === "bon_livraison";
  const nom = bl ? "Bon de livraison" : "Facture";
  const quoi = bl
    ? `${apres.fournisseur?.trim() || "Fournisseur"} · bon de livraison`
    : `${apres.fournisseur?.trim() || "Facture"} · ${euros(apres.montantTTC)}`;
  if (!avant) {
    const uids = bureau.filter((u) => u !== apres.authorId);
    return uids.length
      ? [
          {
            uids,
            theme: "factures",
            titre: bl
              ? "Nouveau bon de livraison à traiter"
              : "Nouvelle facture à traiter",
            corps: `${apres.authorName?.trim() || "Technicien"} · ${quoi}`,
            url,
          },
        ]
      : [];
  }
  if (avant.status !== apres.status && apres.status === "rembourse") {
    return [
      {
        uids: [apres.authorId],
        theme: "factures",
        titre: "Facture remboursée",
        corps: `${quoi} : vous avez été remboursé.`,
        url,
      },
    ];
  }
  if (avant.status !== apres.status && apres.status === "refuse") {
    return [
      {
        uids: [apres.authorId],
        theme: "factures",
        titre: `${nom} refusé${bl ? "" : "e"}`,
        corps: `${quoi} : voyez le bureau.`,
        url,
      },
    ];
  }
  return [];
}

/** Commande de matériel (champs utiles aux notifications) */
export type CommandeNotif = {
  materiel: string;
  quantite: number;
  urgent?: boolean;
  details?: Record<string, string>;
  demandePar: string;
  statut?: string;
  poseeAuto?: boolean;
  dispo?: string | null;
  fournisseur?: { nom?: string } | null;
  recuperateur?: string | null;
  recupereePar?: string | null;
  livree?: boolean;
  rangement?: string | null;
  detenteur?: string | null;
  updatedBy?: string;
  /** Bon pour lequel le matériel est commandé */
  workOrderId?: string | null;
  /** Rappel lisible écrit par l'appli : « BT 123 · Résidence · Locataire » */
  pour?: string;
};

const quoiCommande = (c: CommandeNotif) => {
  const q = c.quantite && c.quantite !== 1 ? `${c.quantite} × ` : "";
  const l = c.details?.largeur?.trim();
  const h = c.details?.hauteur?.trim();
  const dims = l && h ? ` (L ${l} × H ${h} mm)` : "";
  const quoi = `${q}${c.materiel?.trim() || "Matériel"}${dims}`;
  return quoi.length > 120 ? `${quoi.slice(0, 119)}…` : quoi;
};

/**
 * Commande de matériel :
 *  - nouvelle demande : le bureau (sauf le demandeur) ; « à récupérer » si la pièce est déjà
 *    disponible chez un fournisseur ; rien pour du matériel déjà en stock ;
 *  - commandée, prête chez le fournisseur, récupérée ou livrée : le demandeur ;
 *  - personne choisie pour aller la chercher : cette personne ;
 *  - matériel confié à quelqu'un : cette personne.
 * Jamais celui qui vient de faire la modification. Commande pour un bon (`bon`) : une ligne
 * « BT … · résidence, ville » ; sinon le rappel `pour` de l'appli s'il y en a un.
 */
export function notifsCommande(
  id: string,
  avant: CommandeNotif | null,
  apres: CommandeNotif | null,
  bureau: string[],
  noms: Record<string, string>,
  bon?: FicheBonData | null,
): Notif[] {
  if (!apres) return [];
  const url = `/commandes?id=${encodeURIComponent(id)}`;
  const pourBon = (bon ? ligneBon(bon) : "") || net(apres.pour);
  const avecBon = (corps: string) => (pourBon ? `${corps}\n${pourBon}` : corps);
  const quoi = quoiCommande(apres);
  const nom = (u?: string | null) => (u && noms[u]?.trim()) || "";
  const chez = apres.fournisseur?.nom?.trim()
    ? ` chez ${apres.fournisseur.nom.trim()}`
    : "";
  if (!avant) {
    if (apres.dispo === "bureau" || apres.dispo === "personne") return [];
    const uids = bureau.filter((u) => u && u !== apres.demandePar);
    if (!uids.length) return [];
    const dispo = apres.dispo === "fournisseur";
    return [
      {
        uids,
        theme: "commandes",
        titre: `${dispo ? "Matériel à récupérer" : "Matériel à commander"}${apres.urgent ? " · urgent" : ""}`,
        corps: avecBon(
          `${nom(apres.demandePar) || "Un technicien"} : ${quoi}${dispo ? chez : ""}`,
        ),
        url,
      },
    ];
  }
  // Passée « récupérée » par le serveur parce que l'attestation est faite : pas de notification
  if (apres.poseeAuto && !avant.poseeAuto) return [];
  const acteur = apres.updatedBy ?? "";
  const pour = (...uids: (string | null | undefined)[]) => [
    ...new Set(uids.filter((u): u is string => !!u && u !== acteur)),
  ];
  const out: Notif[] = [];
  const ajouter = (uids: string[], titre: string, corps: string) => {
    if (uids.length)
      out.push({ uids, theme: "commandes", titre, corps: avecBon(corps), url });
  };
  if (avant.statut !== apres.statut) {
    if (apres.statut === "commandee")
      ajouter(pour(apres.demandePar), "Matériel commandé", `${quoi}${chez}`);
    if (apres.statut === "a_recuperer")
      ajouter(
        pour(apres.demandePar),
        "Matériel prêt",
        `${quoi} : à récupérer${chez}`,
      );
    if (apres.statut === "recuperee") {
      const ou =
        apres.rangement === "bureau"
          ? ", au bureau"
          : apres.detenteur
            ? `, avec ${nom(apres.detenteur) || "un technicien"}`
            : "";
      const par = nom(apres.recupereePar);
      ajouter(
        pour(apres.demandePar),
        apres.livree ? "Matériel livré" : "Matériel récupéré",
        `${quoi} : ${apres.livree ? `livré${par ? `, reçu par ${par}` : ""}` : `récupéré${par ? ` par ${par}` : ""}`}${ou}`,
      );
    }
  }
  if (
    apres.recuperateur &&
    apres.recuperateur !== avant.recuperateur &&
    apres.statut === "a_recuperer"
  )
    ajouter(pour(apres.recuperateur), "Matériel à récupérer", `${quoi}${chez}`);
  if (
    apres.detenteur &&
    apres.detenteur !== avant.detenteur &&
    apres.rangement === "personne"
  )
    ajouter(
      pour(apres.detenteur),
      "Matériel avec vous",
      `${quoi} : vous l'avez avec vous`,
    );
  return out;
}

/** Rappel du soir : « il vous reste… » ; null s'il ne reste rien. */
export function texteRappel(r: {
  attestations: number;
  devis: number;
  sansAttestation: number;
}): string | null {
  const pl = (n: number, s: string, p: string) => `${n} ${n > 1 ? p : s}`;
  const parts: string[] = [];
  if (r.sansAttestation)
    parts.push(
      `${pl(r.sansAttestation, "intervention d'aujourd'hui", "interventions d'aujourd'hui")} sans attestation`,
    );
  if (r.attestations)
    parts.push(`${pl(r.attestations, "attestation", "attestations")} à finir`);
  if (r.devis) parts.push(`${pl(r.devis, "devis", "devis")} à finir`);
  if (!parts.length) return null;
  const liste =
    parts.length > 1
      ? `${parts.slice(0, -1).join(", ")} et ${parts[parts.length - 1]}`
      : parts[0];
  return `Il vous reste ${liste}.`;
}

/* ------------------------------------------------------------------ */
/* Heures, agenda, absences, suivi des bons, documents, sauvegardes     */
/* ------------------------------------------------------------------ */

/** Retire les vides, les doublons et la personne qui vient d'agir. */
const sansActeur = (
  uids: (string | null | undefined)[],
  acteur?: string | null,
) => [...new Set(uids.filter((u): u is string => !!u && u !== acteur))];

export type SemaineNotif = Pick<
  SemaineHeures,
  "uid" | "lundi" | "statut" | "validePar"
>;

/**
 * Heures de la semaine : signée (le bureau, sauf le technicien lui-même), validée ou
 * rouverte par le bureau (le technicien). `nom` : nom du technicien, pour le bureau.
 */
export function notifsHeures(
  id: string,
  avant: SemaineNotif | null,
  apres: SemaineNotif | null,
  bureau: string[],
  nom = "",
  acteur?: string,
): Notif[] {
  if (!apres) return [];
  const de = avant?.statut ?? "brouillon";
  if (de === apres.statut) return [];
  const semaine = titreSemaine(apres.lundi);
  const url = "/heures";
  const une = (uids: string[], titre: string, corps: string): Notif[] => {
    const pour = sansActeur(uids, acteur);
    return pour.length
      ? [{ uids: pour, theme: "heures", titre, corps, url }]
      : [];
  };
  if (apres.statut === "signee")
    return une(
      sansActeur(bureau, apres.uid),
      "Heures signées",
      `${nom.trim() || "Un technicien"} a signé ses heures (${semaine}).`,
    );
  if (apres.statut === "validee")
    return une(
      sansActeur([apres.uid], apres.validePar),
      "Heures validées",
      `Votre semaine du ${semaine} a été validée.`,
    );
  return une(
    [apres.uid],
    "Heures à corriger",
    `Le bureau a rouvert votre semaine du ${semaine} : corrigez-la puis signez-la de nouveau.`,
  );
}

export type EvtNotif = Pick<
  Evenement,
  | "titre"
  | "lieu"
  | "rdv"
  | "assignedTo"
  | "createdBy"
  | "updatedBy"
  | "notes"
  | "sav"
  | "workOrderId"
  | "commandeId"
>;

const estSav = (e: EvtNotif) => !!(e.sav || e.workOrderId);

/** Titre, lieu et première ligne des notes de l'événement */
const ficheEvt = (e: EvtNotif) =>
  [net(e.titre) || "Événement", net(e.lieu), net(e.notes?.split("\n")[0])]
    .filter(Boolean)
    .join("\n");

/**
 * Événement de l'agenda ajouté, déplacé ou retiré (supprimé, ou personnes retirées), pour
 * les personnes concernées (`assignedTo` vide = toute l'équipe active). Jamais `acteur`,
 * celui qui a fait la modification (voir acteurDe). Rien pour un événement passé.
 * Retour chez le client (SAV, lié à un bon) : « Retour SAV » et la fiche du bon `bon` ;
 * autre événement (ou bon introuvable) : titre, lieu et première ligne des notes.
 */
export function notifsEvenement(
  id: string,
  avant: EvtNotif | null,
  apres: EvtNotif | null,
  equipe: string[],
  now: number,
  acteur?: string,
  bon?: FicheBonData | null,
): Notif[] {
  const url = "/calendrier";
  const corps = (e: EvtNotif) => (estSav(e) && bon ? fiche(bon) : ficheEvt(e));
  const nomEvt = (e: EvtNotif, sav: string, autre: string) =>
    estSav(e) ? sav : autre;
  const qui = (e: EvtNotif | null) =>
    !e ? [] : e.assignedTo?.length ? e.assignedTo : equipe;
  const avantUids = qui(avant);
  const apresUids = qui(apres);
  const out: Notif[] = [];
  const ajouter = (uids: string[], titre: string, corps: string) => {
    const pour = sansActeur(uids, acteur);
    if (pour.length)
      out.push({ uids: pour, theme: "agenda", titre, corps, url });
  };

  if (apres?.rdv && apres.rdv.end > now) {
    ajouter(
      apresUids.filter((u) => !avantUids.includes(u)),
      `${nomEvt(apres, "Retour SAV", "Nouvel événement")} · ${quandFr(apres.rdv.start)}`,
      corps(apres),
    );
    if (avant?.rdv && !memeCreneau(avant.rdv, apres.rdv))
      ajouter(
        apresUids.filter((u) => avantUids.includes(u)),
        `${nomEvt(apres, "Retour SAV déplacé", "Événement déplacé")} · ${quandFr(apres.rdv.start)} (au lieu de ${quandFr(avant.rdv.start)})`,
        corps(apres),
      );
  }
  if (avant?.rdv && avant.rdv.end > now)
    ajouter(
      avantUids.filter((u) => !apresUids.includes(u)),
      `${nomEvt(avant, "Retour SAV retiré", "Événement retiré")} · ${quandFr(avant.rdv.start)}`,
      corps(avant),
    );
  return out;
}

export type AbsenceNotif = Pick<
  Absence,
  "uid" | "du" | "au" | "remplacant" | "createdBy"
>;

/** « lun. 14 déc. » à partir de yyyy-mm-dd */
function jourFr(iso: string): string {
  const [a, m, j] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(Date.UTC(a, m - 1, j));
}

const periode = (a: AbsenceNotif) =>
  a.du === a.au
    ? `le ${jourFr(a.du)}`
    : `du ${jourFr(a.du)} au ${jourFr(a.au)}`;

/** Point final, sans le doubler après « déc. » */
const phrase = (t: string) => (t.endsWith(".") ? t : `${t}.`);

/**
 * Absence (sans le motif, qui ne regarde que la personne et le bureau) : le remplaçant, à la
 * création ou quand il change ; la personne absente si le bureau l'a saisie pour elle.
 */
export function notifsAbsence(
  avant: AbsenceNotif | null,
  apres: AbsenceNotif | null,
  noms: Record<string, string>,
  acteur?: string,
): Notif[] {
  if (!apres) return [];
  const url = "/calendrier";
  const out: Notif[] = [];
  const remplacant = sansActeur([apres.remplacant], acteur).filter(
    (u) => u !== apres.uid && u !== avant?.remplacant,
  );
  if (remplacant.length)
    out.push({
      uids: remplacant,
      theme: "agenda",
      titre: "Remplacement",
      corps: phrase(
        `Vous remplacez ${noms[apres.uid]?.trim() || "un collègue"} ${periode(apres)}`,
      ),
      url,
    });
  if (
    !avant &&
    apres.createdBy &&
    apres.createdBy !== apres.uid &&
    apres.uid !== acteur
  )
    out.push({
      uids: [apres.uid],
      theme: "agenda",
      titre: "Absence enregistrée",
      corps: phrase(`Le bureau a noté votre absence ${periode(apres)}`),
      url,
    });
  return out;
}

/** Bons qu'on peut encore « confier » (pas planifié, ni fini, ni facturé…) */
const A_CONFIER: WorkOrder["status"][] = [
  "a_planifier",
  "en_cours",
  "devis_a_faire",
];

/**
 * Suivi des bons : urgence créée (le bureau, sauf son auteur) ; bon à planifier, en cours ou
 * devis à faire confié à quelqu'un sans rendez-vous (les nouvelles personnes, sauf `acteur`).
 * Rien pour un bon repris (créé avec une date de plus de 7 jours). Les rendez-vous sont
 * dans notifsBon.
 */
export function notifsBonSuivi(
  id: string,
  avant: Bon | null,
  apres: Bon | null,
  bureau: string[],
  now: number,
  acteur?: string,
): Notif[] {
  if (!apres || bonRepris(avant, apres, now)) return [];
  const url = `/bon/${id}`;
  const out: Notif[] = [];
  if (!avant && apres.urgence) {
    const uids = sansActeur(bureau, acteur).filter(
      (u) => u !== apres.createdBy,
    );
    if (uids.length)
      out.push({
        uids,
        theme: "documents",
        titre: "Nouvelle urgence",
        corps: fiche(apres),
        url,
      });
  }
  if (!apres.rdv && A_CONFIER.includes(apres.status)) {
    const avantUids = avant?.assignedTo ?? [];
    const nouveaux = sansActeur(
      (apres.assignedTo ?? []).filter((u) => !avantUids.includes(u)),
      acteur,
    );
    if (nouveaux.length)
      out.push({
        uids: nouveaux,
        theme: "rdv",
        titre: "Bon confié · rendez-vous à fixer",
        corps: fiche(apres),
        url,
      });
  }
  return out;
}

export type DocNotif = Pick<
  Report,
  | "type"
  | "workOrderId"
  | "numeroBon"
  | "bailleur"
  | "residence"
  | "adresse"
  | "lieuType"
  | "locataire"
  | "gestionnaire"
  | "objet"
  | "resteAFaire"
  | "status"
  | "authorId"
  | "etatIntervention"
  | "suiteDevis"
  | "updatedBy"
>;

/**
 * Attestations et devis, seulement aux changements d'étape : validé (le bureau, sauf
 * l'auteur), envoyé au bailleur (l'auteur), devis accepté ou refusé (l'auteur).
 * Texte : la fiche du bon lié (`bon`), sinon ce que le document en a copié ; travaux à
 * reprendre : ce qu'il reste à faire.
 */
export function notifsDocument(
  id: string,
  avant: DocNotif | null,
  apres: DocNotif | null,
  bureau: string[],
  acteur?: string,
  bon?: FicheBonData | null,
): Notif[] {
  if (!apres) return [];
  const url = `/document/${id}`;
  const devis = apres.type === "devis";
  const corps = fiche(
    bon ?? { ...apres, contactSurPlace: apres.gestionnaire ?? null },
    apres.etatIntervention === "a_reprendre" && net(apres.resteAFaire)
      ? `Reste à faire : ${net(apres.resteAFaire)}`
      : "",
  );
  const out: Notif[] = [];
  const ajouter = (uids: string[], titre: string) => {
    if (uids.length) out.push({ uids, theme: "documents", titre, corps, url });
  };
  if (avant?.status !== apres.status) {
    if (apres.status === "finalise")
      ajouter(
        sansActeur(bureau, acteur).filter((u) => u !== apres.authorId),
        `${devis ? "Devis" : "Attestation"} à envoyer${apres.etatIntervention === "a_reprendre" ? " · travaux à reprendre" : ""}`,
      );
    if (apres.status === "envoye" && avant)
      ajouter(
        sansActeur([apres.authorId], acteur),
        devis ? "Devis envoyé au bailleur" : "Attestation envoyée au bailleur",
      );
  }
  if (
    avant &&
    avant.suiteDevis !== apres.suiteDevis &&
    (apres.suiteDevis === "accepte" || apres.suiteDevis === "refuse")
  )
    ajouter(
      sansActeur([apres.authorId], acteur),
      apres.suiteDevis === "accepte" ? "Devis accepté" : "Devis refusé",
    );
  return out;
}

/**
 * Rappel des heures du vendredi : personne absente tous les jours du lundi au vendredi
 * (une ou plusieurs absences, dates yyyy-mm-dd incluses) : pas de rappel.
 */
export function absenteToutLaSemaine(
  absences: Pick<Absence, "du" | "au">[],
  lundi: string,
): boolean {
  return [0, 1, 2, 3, 4]
    .map((n) => ajouterJours(lundi, n))
    .every((j) => absences.some((a) => a.du <= j && a.au >= j));
}

export type NiveauSauvegardes = "vert" | "orange" | "rouge" | "illisible";

/**
 * Niveau de l'alerte du matin. Une ligne grise de l'écran Sauvegardes veut dire « impossible
 * à lire » (une copie pas encore en place est orange ou rouge, jamais grise) : c'est
 * « illisible », qui passe avant l'orange (sinon un orange cacherait une lecture ratée).
 * Aucune ligne : illisible aussi.
 */
export function niveauSauvegardes(
  etat: Pick<EtatSauvegardes, "lignes">,
): NiveauSauvegardes {
  const c = etat.lignes.map((l) => l.couleur);
  if (c.includes("rouge")) return "rouge";
  if (!c.length || c.includes("gris")) return "illisible";
  if (c.includes("orange")) return "orange";
  return "vert";
}

/** Rouge et illisible : chaque matin ; orange : le lundi seulement. */
export function alerterSauvegardes(
  niveau: NiveauSauvegardes,
  lundi: boolean,
): niveau is Exclude<NiveauSauvegardes, "vert"> {
  return (
    niveau === "rouge" ||
    niveau === "illisible" ||
    (niveau === "orange" && lundi)
  );
}

/**
 * Alerte du matin sur les sauvegardes (le patron a l'écran, la secrétaire non).
 * « illisible » : l'état n'a pas pu être lu ou calculé.
 */
export function texteSauvegardes(
  pire: "orange" | "rouge" | "illisible",
  patron: boolean,
): { titre: string; corps: string } {
  const fin = patron ? "Ouvrez l'écran Sauvegardes." : "Prévenez le patron.";
  if (pire === "illisible")
    return {
      titre: "État des sauvegardes illisible",
      corps: `Impossible de vérifier les sauvegardes ce matin. ${fin}`,
    };
  return pire === "rouge"
    ? {
        titre: "Sauvegardes en échec",
        corps: `Une sauvegarde ne s'est pas faite. ${fin}`,
      }
    : {
        titre: "Sauvegardes à surveiller",
        corps: `Une sauvegarde est en retard ou pas encore en place. ${fin}`,
      };
}

export type RetourNotif = {
  type: "bug" | "modification";
  texte: string;
  auteurUid: string;
  auteurNom?: string;
  statut: "nouveau" | "vu" | "fait" | "refuse";
  reponse?: string | null;
};

/** Plantages : au plus un avis par empreinte et par jour. */
export const PLANTAGE_AVIS_MS = 24 * 3600 * 1000;
/** Plantages effacés 90 jours après (règle TTL sur supprimeLe) */
export const PLANTAGE_GARDE_MS = 90 * 24 * 3600 * 1000;

/** Nouveau plantage de cette empreinte : compteur, et faut-il prévenir Ludwig ? */
export function avisPlantage(
  avis: { nombre?: unknown; dernierAvis?: unknown } | undefined,
  maintenant: number,
): { notifier: boolean; nombre: number; dernierAvis: number } {
  const nombre = (typeof avis?.nombre === "number" ? avis.nombre : 0) + 1;
  const dernier = typeof avis?.dernierAvis === "number" ? avis.dernierAvis : 0;
  const notifier = maintenant - dernier >= PLANTAGE_AVIS_MS;
  return { notifier, nombre, dernierAvis: notifier ? maintenant : dernier };
}

/** Au plus 20 avis de plantage par jour en tout (des erreurs toutes différentes : pas d'avalanche) */
export const PLANTAGE_AVIS_PAR_JOUR = 20;

/** Compteur des avis du jour (jour = yyyy-mm-dd UTC) : peut-on encore prévenir ? */
export function avisDuJour(
  total: { jour?: unknown; nombre?: unknown } | undefined,
  maintenant: number,
): { ok: boolean; jour: string; nombre: number } {
  const jour = new Date(maintenant).toISOString().slice(0, 10);
  const deja =
    total?.jour === jour && typeof total.nombre === "number" ? total.nombre : 0;
  return deja >= PLANTAGE_AVIS_PAR_JOUR
    ? { ok: false, jour, nombre: deja }
    : { ok: true, jour, nombre: deja + 1 };
}

/**
 * Empreinte d'un plantage, calculée ici (jamais celle du téléphone, qui peut mentir) : même message
 * au même endroit, sans le n° de ligne qui bouge à chaque version. Sert d'id de document.
 */
export function empreinteServeur(p: {
  texte?: unknown;
  plantage?: { pile?: unknown };
}): string {
  const pile = typeof p.plantage?.pile === "string" ? p.plantage.pile : "";
  const cadre = pile.split("\n")[0].replace(/:\d+(:\d+)?\)?$/, "");
  const texte = typeof p.texte === "string" ? p.texte : "";
  return createHash("sha256").update(`${texte}|${cadre}`).digest("hex").slice(0, 16);
}

/** Plantages gardés par compte et par jour (l'appli en envoie 10 au plus par appareil) */
export const PLANTAGES_PAR_COMPTE = 30;
/** Avis par compte et par jour : un seul compte ne prend pas les 20 avis de tous (F34) */
export const PLANTAGE_AVIS_PAR_COMPTE = 5;

export type CompteDuJour = { jour: string; recus: number; avis: number };

/** Un plantage de plus pour ce compte : le garder ? peut-il encore déclencher un avis ? */
export function plantageDuCompte(
  c: { jour?: unknown; recus?: unknown; avis?: unknown } | undefined,
  maintenant: number,
): { garder: boolean; peutPrevenir: boolean; compte: CompteDuJour } {
  const jour = new Date(maintenant).toISOString().slice(0, 10);
  const n = (v: unknown) => (c?.jour === jour && typeof v === "number" ? v : 0);
  const recus = n(c?.recus) + 1;
  const avis = n(c?.avis);
  const garder = recus <= PLANTAGES_PAR_COMPTE;
  return {
    garder,
    peutPrevenir: garder && avis < PLANTAGE_AVIS_PAR_COMPTE,
    compte: { jour, recus, avis },
  };
}

/** Avis d'un nouveau plantage, pour Ludwig seul (comptes au jeton voitPlantages). */
export function notifsPlantage(
  p: { texte?: unknown; auteurUid?: unknown; plantage?: { ecran?: unknown } },
  destinataires: string[],
  nombre: number,
): Notif[] {
  const uids = destinataires.filter((u) => u !== p.auteurUid);
  if (!uids.length) return [];
  const texte = typeof p.texte === "string" ? p.texte : "";
  const ecran = typeof p.plantage?.ecran === "string" ? p.plantage.ecran : "?";
  return [
    {
      uids,
      theme: "signalements",
      titre:
        nombre > 1 ? `L'appli a planté (${nombre}e fois)` : "L'appli a planté",
      corps: `${extrait(ecran, 40)} : ${extrait(texte)}`,
      url: "/plantages",
    },
  ];
}

const extrait = (t: string, n = 120) => {
  const s = t.replace(/\s+/g, " ").trim();
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
};

/**
 * Signalement (bug, modification) : nouveau → le patron ; traité (fait, pas retenu) ou
 * réponse ajoutée → son auteur.
 */
export function notifsRetour(
  avant: RetourNotif | null,
  apres: RetourNotif | null,
  patrons: string[],
): Notif[] {
  if (!apres) return [];
  const url = "/retours";
  if (!avant) {
    const uids = patrons.filter((u) => u !== apres.auteurUid);
    return uids.length
      ? [
          {
            uids,
            theme: "signalements",
            titre:
              apres.type === "bug" ? "Bug signalé" : "Modification demandée",
            corps: `${apres.auteurNom?.trim() || "Quelqu'un"} : ${extrait(apres.texte)}`,
            url,
          },
        ]
      : [];
  }
  const traite =
    avant.statut !== apres.statut &&
    (apres.statut === "fait" || apres.statut === "refuse");
  const repondu = !!apres.reponse && apres.reponse !== avant.reponse;
  if (!traite && !repondu) return [];
  if (patrons.includes(apres.auteurUid)) return [];
  const titre =
    apres.statut === "fait"
      ? "Votre demande est faite"
      : apres.statut === "refuse"
        ? "Votre demande n'est pas retenue"
        : "Réponse à votre message";
  return [
    {
      uids: [apres.auteurUid],
      theme: "signalements",
      titre,
      corps: apres.reponse ? extrait(apres.reponse) : extrait(apres.texte),
      url,
    },
  ];
}
