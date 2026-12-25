// Copie générée depuis app/src par functions/scripts/partage.js : ne pas modifier ici.
/**
 * Onglet Documents (attestations, devis) : ordre des groupes selon le rôle,
 * textes d'une ligne et changement d'état « envoyé au bailleur ».
 * Fonctions pures (sans Firebase), testées dans documents-envoi.test.ts.
 */
import type { Report } from "./models";

/** Champs à écrire pour marquer un document envoyé (ou annuler l'envoi). */
type PatchEnvoi = Pick<Report, "status" | "envoyeLe" | "aRenvoyer">;

/**
 * Marquer envoyé : date d'envoi et plus rien « à renvoyer ».
 * Annuler l'envoi : le document revient dans « À envoyer ».
 */
export function patchEnvoi(
  envoye: boolean,
  maintenant: number = Date.now(),
): Partial<PatchEnvoi> {
  return envoye
    ? { status: "envoye", envoyeLe: maintenant, aRenvoyer: null }
    : { status: "finalise", envoyeLe: null };
}

export type IdGroupe = "brouillons" | "a-envoyer" | "envoyes";

type GroupeDocuments = {
  id: IdGroupe;
  titre: string;
  /** Ouvert à l'arrivée sur l'écran */
  ouvert: boolean;
};

/**
 * Ordre des groupes :
 * - patron et secrétaires : « À envoyer » d'abord et ouvert (leur travail), puis Brouillons, Envoyés replié ;
 * - technicien : « Brouillons » d'abord et ouvert (ses documents à finir).
 */
export function groupesDocuments(editeur: boolean): GroupeDocuments[] {
  return editeur
    ? [
        { id: "a-envoyer", titre: "À envoyer", ouvert: true },
        { id: "brouillons", titre: "Brouillons", ouvert: false },
        { id: "envoyes", titre: "Envoyés", ouvert: false },
      ]
    : [
        { id: "brouillons", titre: "Brouillons", ouvert: true },
        { id: "a-envoyer", titre: "À envoyer", ouvert: false },
        { id: "envoyes", titre: "Envoyés", ouvert: false },
      ];
}

/** Groupe d'un document selon son état. */
export function groupeDe(r: Pick<Report, "status">): IdGroupe {
  if (r.status === "brouillon") return "brouillons";
  if (r.status === "finalise") return "a-envoyer";
  return "envoyes";
}

/** Champs utiles d'un document (tous facultatifs : ancien document, logement vide…) */
type LigneSource = {
  locataire?: { nom?: string } | null;
  residence?: string;
  adresse?: { rue?: string; ville?: string };
};

/** Qui et où : le locataire (ou, à défaut, la résidence / la rue). */
export function titreDocument(r: LigneSource): string {
  return (
    r.locataire?.nom?.trim() ||
    r.residence?.trim() ||
    r.adresse?.rue?.trim() ||
    "Sans nom"
  );
}

/** Lieu : résidence et ville, sans répéter ce qui est déjà dans le titre. */
export function lieuDocument(r: LigneSource): string {
  const titre = titreDocument(r);
  return [r.residence?.trim(), r.adresse?.ville?.trim()]
    .filter((x): x is string => !!x && x !== titre)
    .join(", ");
}

/** Ajoute ou retire un identifiant d'une sélection (nouvel ensemble). */
export function basculer(selection: ReadonlySet<string>, id: string) {
  const n = new Set(selection);
  if (n.has(id)) n.delete(id);
  else n.add(id);
  return n;
}

/** « 1 document », « 3 documents » */
export const nbDocuments = (n: number) => `${n} document${n > 1 ? "s" : ""}`;
