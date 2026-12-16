/**
 * Logique du mode hors connexion, sans accès au téléphone (testée) : opérations en
 * attente d'envoi et leur effet sur les données gardées sur le téléphone.
 */
export type Donnees = Record<string, unknown>;

export type OpDoc = {
  id: string;
  cree: number;
  type: "set" | "update" | "delete";
  /** « reports/abc » */
  chemin: string;
  data?: Donnees;
  merge?: boolean;
  /**
   * Mise à jour vérifiée : valeurs que la personne avait sous les yeux pour les champs
   * modifiés. Au moment d'écrire, un champ changé ailleurs entre-temps n'est pas écrasé
   * (voir lib/conflits).
   */
  garde?: Donnees;
  /** Création seulement si le document n'existe pas encore (jamais d'écrasement) */
  nouveau?: boolean;
  /** En cas de conflit, la version perdue est gardée dans `<chemin>/versions` */
  perdu?: { uid: string; nom: string };
};

export type OpFichier = {
  id: string;
  cree: number;
  type: "fichier";
  /** chemin dans le stockage en ligne */
  chemin: string;
  /** copie locale (dossier privé de l'application) */
  local: string;
  contentType: string;
};

export type Op = OpDoc | OpFichier;

/** Collections où un document créé sans réseau apparaît aussi dans les listes */
const AJOUT_LISTES = new Set(["reports", "expenses", "commandes"]);

export function decouper(chemin: string): { collection: string; id: string } {
  const i = chemin.lastIndexOf("/");
  return { collection: chemin.slice(0, i), id: chemin.slice(i + 1) };
}

/** Applique une mise à jour (clés « a.b » comprises) à un objet, sans le modifier. */
export function fusionner(base: Donnees, patch: Donnees): Donnees {
  const out: Donnees = { ...base };
  for (const [k, v] of Object.entries(patch)) {
    if (!k.includes(".")) {
      out[k] = v;
      continue;
    }
    const [tete, ...reste] = k.split(".");
    const sous =
      out[tete] && typeof out[tete] === "object" && !Array.isArray(out[tete])
        ? (out[tete] as Donnees)
        : {};
    out[tete] = fusionner(sous, { [reste.join(".")]: v });
  }
  return out;
}

/** Effet d'une opération sur un document (null = absent / supprimé). */
export function appliquerDoc<T extends Donnees>(
  doc: T | null,
  op: OpDoc,
  id: string,
): T | null {
  if (op.type === "delete") return null;
  if (op.type === "set")
    return (
      op.merge && doc
        ? fusionner(doc, op.data ?? {})
        : { ...(op.data ?? {}), id }
    ) as T;
  return doc ? (fusionner(doc, op.data ?? {}) as T) : null;
}

const opsDocs = (ops: readonly Op[]) =>
  ops.filter((o): o is OpDoc => o.type !== "fichier");

/** Un document gardé, avec les modifications pas encore envoyées. */
export function avecEnAttenteDoc<T extends Donnees>(
  collection: string,
  id: string,
  doc: T | null,
  ops: readonly Op[],
): T | null {
  let d = doc;
  for (const op of opsDocs(ops)) {
    if (op.chemin === `${collection}/${id}`) d = appliquerDoc(d, op, id);
  }
  return d;
}

/** Une liste gardée, avec les modifications pas encore envoyées. */
export function avecEnAttenteListe<T extends Donnees & { id: string }>(
  collection: string,
  liste: readonly T[],
  ops: readonly Op[],
): T[] {
  let out = [...liste];
  for (const op of opsDocs(ops)) {
    const { collection: c, id } = decouper(op.chemin);
    if (c !== collection) continue;
    const i = out.findIndex((x) => x.id === id);
    if (i >= 0) {
      const d = appliquerDoc(out[i], op, id);
      out = d
        ? out.map((x, k) => (k === i ? (d as T) : x))
        : out.filter((_, k) => k !== i);
    } else if (op.type === "set" && AJOUT_LISTES.has(collection)) {
      out = [{ ...(op.data ?? {}), id } as T, ...out];
    }
  }
  return out;
}

/** Données « vides » : une liste vide ou un document absent. */
export const estVide = (v: unknown) =>
  v == null || (Array.isArray(v) && v.length === 0);

/**
 * Données à afficher : celles du serveur si on est en ligne ; hors ligne, celles du
 * téléphone tant que le serveur n'a rien d'autre à proposer qu'un résultat vide.
 */
export function choisir<T>(
  serveur: T,
  garde: T | undefined,
  enLigne: boolean,
): { valeur: T; aGarder: boolean } {
  if (!enLigne && estVide(serveur) && garde !== undefined && !estVide(garde))
    return { valeur: garde, aGarder: false };
  return { valeur: serveur, aGarder: true };
}

/** Erreur définitive (droits, document disparu, données refusées) : on n'essaie plus. */
export function erreurDefinitive(code: string | undefined): boolean {
  return [
    "permission-denied",
    "not-found",
    "invalid-argument",
    "failed-precondition",
    "storage/unauthorized",
    "storage/invalid-argument",
  ].includes(code ?? "");
}

/** Texte du bandeau : null quand tout est envoyé et qu'on est en ligne. */
export function texteBandeau(
  enLigne: boolean,
  enAttente: number,
): string | null {
  const n =
    enAttente > 1
      ? `${enAttente} modifications en attente d'envoi`
      : enAttente === 1
        ? "1 modification en attente d'envoi"
        : "";
  if (!enLigne)
    return n
      ? `Hors connexion · ${n}`
      : "Hors connexion · tout est enregistré sur le téléphone";
  return enAttente ? `Envoi en cours · ${n}` : null;
}
