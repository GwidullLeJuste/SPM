// Copie générée depuis app/src par functions/scripts/partage.js : ne pas modifier ici.
/**
 * Historique d'une attestation (choix de Ludwig 24/12) : la personne qui l'a faite peut la
 * corriger et la revalider (photos oubliées, texte…) sans laisser d'ancienne version ; une autre
 * personne qui la modifie fait une nouvelle version, et l'ancienne reste. Les devis gardent tout.
 */
import type { Report } from "./models";

type Doc = Pick<
  Report,
  "type" | "authorId" | "updatedBy" | "contenuPar" | "versionValidee"
>;

/** Dernière personne à avoir changé le contenu (marquer « envoyé » ne compte pas) */
const auteurDe = (r: Doc) => r.contenuPar ?? r.updatedBy ?? r.authorId;

/** L'état d'avant doit-il rester dans l'historique quand `uid` modifie le document ? */
export const ancienneAGarder = (r: Doc, uid: string): boolean =>
  r.type !== "attestation" || auteurDe(r) !== uid;

/**
 * À écrire avec une modification du contenu : `uid` en devient l'auteur. La version validée par
 * quelqu'un d'autre n'est alors plus jamais remplacée.
 */
export const devientAuteur = (
  r: Doc,
  uid: string,
): Pick<Report, "contenuPar" | "versionValidee"> =>
  r.type !== "attestation" || r.contenuPar === uid
    ? {}
    : { contenuPar: uid, versionValidee: null };

/** Validation en cours : qui, quand, et l'id à donner à la version si elle est nouvelle */
export type Validation = {
  uid: string;
  nom: string;
  le: number;
  nouvelle: string;
};

/**
 * Suivi écrit à la validation, d'après le document tel qu'il est au serveur : la même personne
 * remplace sa version, sinon c'en est une nouvelle, numérotée. Déjà envoyé : à renvoyer.
 * Un envoi rejoué (réponse perdue) redonne le même résultat.
 */
export function suiteValidation(
  r: Doc & Pick<Report, "valideLe" | "revision" | "envoyeLe">,
  v: Validation,
): Partial<Report> {
  const attestation = r.type === "attestation";
  const versionValidee =
    (attestation && r.contenuPar === v.uid && r.versionValidee) || v.nouvelle;
  const dejaValide = !!(r.valideLe || r.revision);
  return {
    ...(attestation ? { contenuPar: v.uid, versionValidee } : {}),
    ...(dejaValide && (!attestation || r.versionValidee !== versionValidee)
      ? {
          revision: { n: (r.revision?.n ?? 1) + 1, le: v.le, parNom: v.nom },
        }
      : {}),
    ...(dejaValide && r.envoyeLe
      ? {
          aRenvoyer: {
            motif: "Modifié après l'envoi.",
            le: v.le,
            envoyeLe: r.envoyeLe,
          },
        }
      : {}),
  };
}
