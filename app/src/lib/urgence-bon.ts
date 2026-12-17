/**
 * Urgence dont le bon de travaux arrive après (SMS ou appel du gestionnaire, bon envoyé
 * quelques jours plus tard) : l'urgence devient ce bon (n°, émission, échéance, PDF) et ses
 * attestations passent au n° du bon. Ensuite tout se fait sur le bon, comme d'habitude.
 */
import { normalizeSearch } from "@/lib/annuaire";
import { formatDateShortFr } from "@/lib/format";
import type { Adresse, LieuType, Locataire, WorkOrder } from "@/types/models";

/** Champs du bon reçu (saisis ou lus sur le PDF) */
export type BonRecu = {
  numeroBon: string;
  bailleur: string;
  residence: string;
  adresse: Adresse;
  lieuType: LieuType;
  endroit?: string;
  locataire: Locataire | null;
  objet: string;
  dateEmission: string;
  delaiJours: number | null;
  dateEcheance: string | null;
};

const net = (s: string | undefined | null) =>
  normalizeSearch(s ?? "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Nom sans civilité (« Mme Fournier Laura » = « Fournier Laura ») */
const nomNet = (s: string | undefined | null) =>
  net(s)
    .replace(/^(m|mr|mme|mlle|monsieur|madame)\s+/, "")
    .trim();

/** Urgences (sans bon) qui peuvent correspondre à ce bon : même bailleur et même adresse,
 * ou même locataire dans la même ville. Les plus récentes d'abord. */
export function urgencesPourBon(
  bons: readonly WorkOrder[],
  bon: Pick<BonRecu, "bailleur" | "residence" | "adresse" | "locataire">,
): WorkOrder[] {
  const bailleur = net(bon.bailleur);
  const rue = net(bon.adresse.rue);
  const ville = net(bon.adresse.ville);
  const loc = nomNet(bon.locataire?.nom);
  const residence = net(bon.residence);
  return bons
    .filter((w) => {
      if (!w.urgence || w.status === "annule") return false;
      if (bailleur && net(w.bailleur) && net(w.bailleur) !== bailleur)
        return false;
      const memeVille =
        !ville || !net(w.adresse.ville) || net(w.adresse.ville) === ville;
      if (!memeVille) return false;
      const memeRue = !!rue && net(w.adresse.rue) === rue;
      const memeLoc = !!loc && nomNet(w.locataire?.nom) === loc;
      const memeResidence =
        !!residence && net(w.residence) === residence && !loc && !w.locataire;
      return memeRue || memeLoc || memeResidence;
    })
    .sort((a, b) => b.createdAt - a.createdAt);
}

/** « Sans bon du 12/12/2026 · Volet bloqué » */
export function libelleUrgence(w: Pick<WorkOrder, "createdAt" | "objet">) {
  return [
    `Sans bon du ${formatDateShortFr(new Date(w.createdAt))}`,
    w.objet.trim(),
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Modifications de l'urgence quand son bon arrive : elle devient ce bon. */
export function patchBonArrive(
  urgence: WorkOrder,
  bon: BonRecu,
  qui: { uid: string; nom?: string },
  now = Date.now(),
): Partial<WorkOrder> {
  const garde = <T>(v: T | undefined | null, avant: T) =>
    v === undefined || v === null || (typeof v === "string" && !v.trim())
      ? avant
      : v;
  return {
    numeroBon: bon.numeroBon.trim(),
    urgence: false,
    exUrgence: {
      numero: urgence.numeroBon,
      piecePath: urgence.sourceFilePath ?? null,
      recuLe: now,
      par: qui.uid,
      ...(qui.nom ? { parNom: qui.nom } : {}),
    },
    bailleur: garde(bon.bailleur.trim(), urgence.bailleur),
    residence: garde(bon.residence.trim(), urgence.residence),
    adresse: bon.adresse.rue.trim() ? bon.adresse : urgence.adresse,
    lieuType: bon.lieuType,
    ...(bon.endroit?.trim() ? { endroit: bon.endroit.trim() } : {}),
    locataire: bon.locataire ?? urgence.locataire,
    objet: garde(bon.objet.trim(), urgence.objet),
    dateEmission: bon.dateEmission,
    delaiJours: bon.delaiJours,
    dateEcheance: bon.dateEcheance,
  };
}
