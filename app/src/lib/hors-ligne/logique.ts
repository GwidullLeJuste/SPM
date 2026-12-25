/**
 * Logique du mode hors connexion, sans accès au téléphone (testée) : opérations en
 * attente d'envoi et leur effet sur les données gardées sur le téléphone.
 */

import type { Validation } from "@/lib/historique-attestation";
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
  /** Création : autres chemins du même document (id d'une version d'avant) à vérifier aussi */
  aussi?: { chemin: string; si: Donnees }[];
  /** En cas de conflit, la version perdue est gardée dans `<chemin>/versions` */
  perdu?: { uid: string; nom: string };
  /** Attestation validée : suivi et version décidés dans la transaction (lib/historique-attestation) */
  validation?: Validation;
  /** Lignes d'un document changées : en transaction, avec leurs prix rangés à part (lib/prix) */
  prix?: boolean;
  /**
   * Écrite seulement si le document a encore ces valeurs sur le serveur (ex. créé par ce
   * téléphone) ; sinon rien n'est écrit.
   */
  condition?: Donnees;
  /** Autre document (« workOrders/b1 ») dont les opérations plus anciennes doivent arriver d'abord */
  apres?: string;
  /** Listes fusionnées en cas de changement ailleurs (au lieu d'un conflit), ex. ["assignedTo"] */
  fusion?: string[];
  /** Compte qui a fait la modification : seul ce compte l'envoie */
  uid?: string;
  /** Essais déjà faits (transaction gênée par d'autres écritures) */
  essais?: number;
};

export type OpFichier = {
  id: string;
  cree: number;
  type: "fichier";
  /** chemin dans le stockage en ligne */
  chemin: string;
  /**
   * copie locale : chemin relatif au dossier Documents de l'application (anciennes
   * entrées : adresse complète, qui change sur iPhone après une mise à jour de l'appli)
   */
  local: string;
  contentType: string;
  /** Compte qui a ajouté le fichier : seul ce compte l'envoie */
  uid?: string;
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
function appliquerDoc<T extends Donnees>(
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
const estVide = (v: unknown) =>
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

/** Essais d'une transaction gênée (failed-precondition) avant de la juger refusée */
export const ESSAIS_TRANSACTION = 5;

/**
 * Erreur définitive (droits, document disparu, données refusées) : on n'essaie plus.
 * Une transaction qui a épuisé ses essais parce que d'autres écrivaient en même temps
 * finit aussi en `failed-precondition` : passagère, réessayée (au plus ESSAIS_TRANSACTION fois).
 */
export function erreurDefinitive(
  code: string | undefined,
  o?: { transaction?: boolean; essais?: number },
): boolean {
  if (code === "failed-precondition" && o?.transaction)
    return (o.essais ?? 0) >= ESSAIS_TRANSACTION;
  return [
    "permission-denied",
    "not-found",
    "invalid-argument",
    "failed-precondition",
    "storage/unauthorized",
    "storage/invalid-argument",
  ].includes(code ?? "");
}

/** Même valeur, sans tenir compte des majuscules ni des espaces autour (n° de bon…). */
export function memeValeur(a: unknown, b: unknown): boolean {
  const n = (v: unknown) => (typeof v === "string" ? v.trim().toLowerCase() : v);
  return n(a) === n(b);
}

/** Opération écrite par une transaction (création sans écrasement, mise à jour vérifiée…). */
export function verifiee(o: Op): boolean {
  return (
    o.type !== "fichier" &&
    !!(
      o.nouveau ||
      o.prix ||
      o.condition ||
      o.validation ||
      (o.garde && Object.keys(o.garde).length)
    )
  );
}

/**
 * L'opération doit attendre qu'une opération plus ancienne du même document soit arrivée
 * au serveur : sinon une mise à jour partirait avant la création (« not-found », perdue),
 * ou une transaction lirait le serveur sans les changements d'avant.
 */
export function doitAttendre(ops: readonly Op[], op: OpDoc): boolean {
  const i = ops.findIndex((o) => o.id === op.id);
  const avant = i < 0 ? ops : ops.slice(0, i);
  return avant.some(
    (o) =>
      o.type !== "fichier" &&
      ((o.chemin === op.chemin && (verifiee(o) || verifiee(op))) ||
        (!!op.apres && o.chemin === op.apres)),
  );
}

/** Opérations du compte connecté (celles d'un autre compte restent de côté, ni envoyées ni montrées). */
export function opsDe<T extends Op>(ops: readonly T[], uid: string | null | undefined): T[] {
  return uid ? ops.filter((o) => o.uid === uid) : [];
}

/**
 * Opérations d'avant cette version (sans compte) : rattachées au compte resté connecté au
 * démarrage de l'appli (la session qui les a faites). Si personne n'était connecté, elles
 * restent de côté : jamais envoyées avec le compte de quelqu'un d'autre.
 */
export function adopterAnciennes<T extends Op>(
  ops: readonly T[],
  uidAuDemarrage: string | null,
): T[] {
  if (!uidAuDemarrage) return [...ops];
  return ops.map((o) => (o.uid ? o : { ...o, uid: uidAuDemarrage }));
}

/** Chemin à garder pour un fichier en attente : relatif au dossier Documents de l'appli. */
export function cheminRelatif(uri: string, dossierDocuments: string): string {
  const base = dossierDocuments.endsWith("/") ? dossierDocuments : `${dossierDocuments}/`;
  return uri.startsWith(base) ? uri.slice(base.length) : uri;
}

/**
 * Adresses où chercher un fichier en attente. Chemin relatif : sous le dossier Documents
 * actuel. Adresse complète (anciennes entrées) : telle quelle, puis le même nom dans le
 * dossier des fichiers en attente actuel (sur iPhone, le dossier change après une mise à jour).
 */
export function candidatsFichier(local: string, dossierDocuments: string): string[] {
  const base = dossierDocuments.endsWith("/") ? dossierDocuments : `${dossierDocuments}/`;
  if (!/^[a-z][a-z0-9+.-]*:|^\//i.test(local)) return [`${base}${local}`];
  const nom = local.split("/").pop() ?? "";
  return [local, ...(nom ? [`${base}hors-ligne/fichiers/${nom}`] : [])];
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
