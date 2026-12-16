/**
 * Contenu des notifications (fonctions pures, testées). Les notifications passent par
 * Apple / Google : on n'y met ni nom ni téléphone de locataire, seulement la résidence,
 * la ville, l'objet et l'heure.
 */
import type { CalendarSlot, Expense, WorkOrder } from "../shared/models";

export type Notif = {
  uids: string[];
  titre: string;
  corps: string;
  url: string;
};

type Bon = Pick<
  WorkOrder,
  | "residence"
  | "adresse"
  | "objet"
  | "rdv"
  | "assignedTo"
  | "updatedBy"
  | "status"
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

export function heureFr(ms: number): string {
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: TZ,
    hour: "2-digit",
    minute: "2-digit",
  }).format(ms);
}

export function euros(v: number): string {
  return `${(Math.round((v ?? 0) * 100) / 100).toFixed(2).replace(".", ",")} €`;
}

function ou(b: Bon): string {
  return (
    [b.residence?.trim(), b.adresse?.ville?.trim()]
      .filter(Boolean)
      .join(", ") || "Bon de travaux"
  );
}

function objet(b: Bon): string {
  const o = b.objet?.trim() ?? "";
  return o.length > 80 ? `${o.slice(0, 79)}…` : o;
}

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
): Notif[] {
  const url = `/bon/${id}`;
  const acteur = apres?.updatedBy;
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
        titre: "Nouveau rendez-vous",
        corps: [`${quandFr(apres.rdv.start)} · ${ou(apres)}`, objet(apres)]
          .filter(Boolean)
          .join("\n"),
        url,
      });
    }
    const restes = sauf(apresUids.filter((u) => avantUids.includes(u)));
    if (restes.length && avant?.rdv && !memeCreneau(avant.rdv, apres.rdv)) {
      out.push({
        uids: restes,
        titre: "Rendez-vous déplacé",
        corps: `${ou(apres)} : ${quandFr(apres.rdv.start)} (au lieu de ${quandFr(avant.rdv.start)})`,
        url,
      });
    }
  }
  if (avant?.rdv && avant.rdv.end > now && apres) {
    const retires = sauf(avantUids.filter((u) => !apresUids.includes(u)));
    if (retires.length) {
      out.push({
        uids: retires,
        titre: "Rendez-vous retiré",
        corps: `${ou(avant)} : ${quandFr(avant.rdv.start)} n'est plus à votre planning`,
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
  const quoi = `${apres.fournisseur?.trim() || "Facture"} · ${euros(apres.montantTTC)}`;
  if (!avant) {
    const uids = bureau.filter((u) => u !== apres.authorId);
    return uids.length
      ? [
          {
            uids,
            titre: "Nouvelle facture à traiter",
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
        titre: "Facture refusée",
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
  dispo?: string | null;
  fournisseur?: { nom?: string } | null;
  recuperateur?: string | null;
  recupereePar?: string | null;
  livree?: boolean;
  rangement?: string | null;
  detenteur?: string | null;
  updatedBy?: string;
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
 * Jamais celui qui vient de faire la modification.
 */
export function notifsCommande(
  id: string,
  avant: CommandeNotif | null,
  apres: CommandeNotif | null,
  bureau: string[],
  noms: Record<string, string>,
): Notif[] {
  if (!apres) return [];
  const url = `/commandes?id=${encodeURIComponent(id)}`;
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
        titre: `${dispo ? "Matériel à récupérer" : "Matériel à commander"}${apres.urgent ? " · urgent" : ""}`,
        corps: `${nom(apres.demandePar) || "Un technicien"} : ${quoi}${dispo ? chez : ""}`,
        url,
      },
    ];
  }
  const acteur = apres.updatedBy ?? "";
  const pour = (...uids: (string | null | undefined)[]) => [
    ...new Set(uids.filter((u): u is string => !!u && u !== acteur)),
  ];
  const out: Notif[] = [];
  const ajouter = (uids: string[], titre: string, corps: string) => {
    if (uids.length) out.push({ uids, titre, corps, url });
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

export type RetourNotif = {
  type: "bug" | "modification";
  texte: string;
  auteurUid: string;
  auteurNom?: string;
  statut: "nouveau" | "vu" | "fait" | "refuse";
  reponse?: string | null;
};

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
      titre,
      corps: apres.reponse ? extrait(apres.reponse) : extrait(apres.texte),
      url,
    },
  ];
}
