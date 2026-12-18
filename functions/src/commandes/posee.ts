/**
 * Matériel posé (logique pure, testée) : quand une attestation devient faite (plus brouillon),
 * le matériel « à récupérer » de son bon (ou de l'intervention sans bon, ou lié à cette
 * attestation), demandé avant, passe en « récupérée ». Personne ne l'avait marqué : il a
 * forcément été récupéré pour être posé. Il ne s'affiche ensuite plus (« Posée »).
 */
type ReportLu = {
  type?: unknown;
  status?: unknown;
  workOrderId?: unknown;
  valideLe?: unknown;
  updatedAt?: unknown;
  authorId?: unknown;
  intervenant?: { uid?: unknown } | null;
};

const faite = (r: ReportLu | undefined): boolean =>
  !!r &&
  r.type === "attestation" &&
  typeof r.status === "string" &&
  r.status !== "brouillon";

/** Attestation qui vient d'être faite : son bon, sa date et l'intervenant ; sinon null */
export function attestationFaite(
  avant: ReportLu | undefined,
  apres: ReportLu | undefined,
  maintenant: number,
): {
  bon: string | null;
  t: number;
  auteur: string | null;
  intervenant: string | null;
} | null {
  if (!faite(apres) || faite(avant)) return null;
  const a = apres as ReportLu;
  const t =
    typeof a.valideLe === "number"
      ? a.valideLe
      : typeof a.updatedAt === "number"
        ? a.updatedAt
        : null;
  if (t === null) return null;
  const uid = a.intervenant?.uid;
  return {
    bon:
      typeof a.workOrderId === "string" && a.workOrderId ? a.workOrderId : null,
    // Une date dans le futur ne fait pas passer le matériel demandé plus tard
    t: Math.min(t, maintenant),
    auteur: typeof a.authorId === "string" && a.authorId ? a.authorId : null,
    intervenant: typeof uid === "string" && uid ? uid : null,
  };
}

/** La commande passe-t-elle en « récupérée » ? (à récupérer, demandée avant l'attestation) */
export function aPasserRecuperee(
  c: { statut?: unknown; createdAt?: unknown },
  t: number,
): boolean {
  return (
    c.statut === "a_recuperer" &&
    typeof c.createdAt === "number" &&
    c.createdAt <= t
  );
}

type Compte = {
  role?: unknown;
  active?: unknown;
  droitsSecretaire?: unknown;
};

/** Patron ou secrétaire (ou technicien avec les droits de secrétaire), compte actif */
export function bureau(u: Compte | undefined): boolean {
  if (!u || u.active === false) return false;
  return (
    u.role === "admin" ||
    u.role === "secretaire" ||
    (u.role === "ouvrier" && u.droitsSecretaire === true)
  );
}

/**
 * Qui peut, par son attestation, faire passer le matériel en « récupérée » : le bureau, ou un
 * technicien prévu sur le bon (ou, sans bon, sur le rendez-vous de la commande). Évite qu'une
 * attestation faite sur le bon d'un autre fasse disparaître son matériel.
 */
export function auteurAutorise(
  auteur: string | null,
  compte: Compte | undefined,
  equipe: readonly unknown[] | null | undefined,
): boolean {
  if (!auteur || !compte || compte.active === false) return false;
  return bureau(compte) || (equipe ?? []).includes(auteur);
}

/** Qui a récupéré : l'intervenant s'il fait partie du rendez-vous, sinon l'auteur */
export function recuperePar(
  auteur: string,
  intervenant: string | null,
  equipe: readonly unknown[] | null | undefined,
): string {
  return intervenant &&
    (intervenant === auteur || (equipe ?? []).includes(intervenant))
    ? intervenant
    : auteur;
}
