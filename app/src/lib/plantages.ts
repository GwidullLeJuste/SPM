/**
 * Suivi des plantages (sans service extérieur) : logique pure. Un plantage part dans
 * `plantages/{id}`, lu par Ludwig seul (voir services/plantages.ts). Rien du
 * contenu des documents ni des formulaires : le nom et le message de l'erreur (nettoyés),
 * le début de la pile, l'écran (sans les identifiants) et une empreinte pour regrouper.
 */
import type { DetailsPlantage, SourcePlantage } from "@/types/models";

export const PLANTAGE_MESSAGE_MAX = 500;
export const PLANTAGE_PILE_LIGNES = 15;
export const PLANTAGE_PILE_MAX = 3000;
export const PLANTAGE_ECRAN_MAX = 200;
/** Même plantage : au plus un envoi par jour et par téléphone */
export const PLANTAGE_DELAI_MS = 24 * 3600 * 1000;
/** Au plus 10 envois par jour et par téléphone */
export const PLANTAGES_PAR_JOUR = 10;

export type { SourcePlantage };
type Plantage = DetailsPlantage;

/** Un plantage par empreinte : le plus récent, et combien de fois il est arrivé. */
export function regrouperPlantages<
  T extends {
    createdAt: number;
    statut: string;
    plantage: { empreinte: string };
  },
>(l: T[]): { dernier: T; fois: number; ouverts: number }[] {
  const m = new Map<string, { dernier: T; fois: number; ouverts: number }>();
  for (const p of l) {
    const g = m.get(p.plantage.empreinte);
    const ouvert = p.statut === "nouveau" ? 1 : 0;
    if (!g)
      m.set(p.plantage.empreinte, { dernier: p, fois: 1, ouverts: ouvert });
    else {
      g.fois++;
      g.ouverts += ouvert;
      if (p.createdAt > g.dernier.createdAt) g.dernier = p;
    }
  }
  return [...m.values()].sort(
    (a, b) => b.dernier.createdAt - a.dernier.createdAt,
  );
}

/** Ce que le téléphone retient pour limiter les envois. */
export interface EtatEnvois {
  /** empreinte -> dernier envoi (ms) */
  derniers: Record<string, number>;
  /** dates (ms) des envois des dernières 24 h */
  envois: number[];
}

export const ETAT_VIDE: EtatEnvois = { derniers: {}, envois: [] };

const couper = (s: string, max: number) =>
  s.length > max ? `${s.slice(0, max - 1)}…` : s;

/**
 * Retire du message ce qui pourrait être une donnée personnelle : adresses e-mail,
 * numéros (téléphone, n° de bon…), textes entre guillemets (valeurs saisies).
 */
export function nettoyerMessage(m: string): string {
  return couper(
    m
      .replace(/[^\s@"'«»]+@[^\s@"'«»]+/g, "[e-mail]")
      .replace(/(["'«])[^"'«»\n]{1,200}(["'»])/g, "$1…$2")
      .replace(/\+?\d[\d .-]{4,}\d/g, "[n°]")
      .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ")
      .trim(),
    PLANTAGE_MESSAGE_MAX,
  );
}

/** Une ligne de pile sans paramètres d'adresse (`?…`, `#…`), qui peuvent porter un jeton. */
function ligneDePile(l: string): string {
  return couper(
    l
      .replace(/\?[^\s:)]*/g, "")
      .replace(/#[^\s:)]*/g, "")
      .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ")
      .trim(),
    200,
  );
}

/** Lignes de la pile (sans la première, qui répète le message). */
export function nettoyerPile(
  stack: string | undefined,
  message: string,
): string {
  const lignes = (stack ?? "").split("\n").map((l) => l.trim());
  const debut =
    lignes.length && message && lignes[0].includes(message.slice(0, 40))
      ? 1
      : 0;
  return couper(
    lignes
      .slice(debut)
      .filter(Boolean)
      .slice(0, PLANTAGE_PILE_LIGNES)
      .map(ligneDePile)
      .join("\n"),
    PLANTAGE_PILE_MAX,
  );
}

/**
 * Chemin de l'écran sans identifiants : `/bons/bt-lp-1234` → `/bons/:id`. Un segment est un
 * identifiant s'il contient un chiffre ou s'il est long ; les paramètres sont retirés.
 */
export function ecranSansId(chemin: string | null | undefined): string {
  const c = String(chemin ?? "").split(/[?#]/)[0];
  if (!c) return "?";
  const s = c
    .split("/")
    .map((seg) =>
      !seg ||
      /^\(.*\)$/.test(seg) ||
      (/^[a-z-]{1,30}$/.test(seg) && !/\d/.test(seg))
        ? seg
        : ":id",
    )
    .join("/");
  return couper(s, PLANTAGE_ECRAN_MAX);
}

/** Empreinte courte (FNV-1a 32 bits, deux passes) : même erreur au même endroit. */
export function empreinte(texte: string): string {
  const fnv = (graine: number) => {
    let h = graine >>> 0;
    for (let i = 0; i < texte.length; i++) {
      h ^= texte.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(16).padStart(8, "0");
  };
  return fnv(0x811c9dc5) + fnv(0x01234567);
}

/** Message utilisable d'une valeur lancée (pas toujours une Error). */
function versErreur(e: unknown): {
  nom: string;
  message: string;
  stack?: string;
} {
  if (e instanceof Error)
    return {
      nom: e.name || "Error",
      message: String(e.message ?? ""),
      stack: e.stack,
    };
  if (e && typeof e === "object") {
    const o = e as { name?: unknown; message?: unknown; stack?: unknown };
    return {
      nom: typeof o.name === "string" ? o.name : "Erreur",
      message: typeof o.message === "string" ? o.message : "(sans message)",
      stack: typeof o.stack === "string" ? o.stack : undefined,
    };
  }
  // Valeur brute (texte, nombre) : on n'en garde pas le contenu, qui peut être une donnée
  return { nom: "Erreur", message: `valeur ${typeof e} lancée` };
}

/** Texte et détails à envoyer pour cette erreur. */
export function decrirePlantage(
  e: unknown,
  ecran: string | null | undefined,
  source: SourcePlantage,
): { texte: string; plantage: Plantage } {
  const { nom, message, stack } = versErreur(e);
  const n = couper(nom.replace(/[^\w.$ -]/g, "").trim() || "Erreur", 60);
  const m = nettoyerMessage(message) || "(sans message)";
  const pile = nettoyerPile(stack, message);
  const haut = pile.split("\n")[0] ?? "";
  // Le haut de la pile sans ligne:colonne (qui bouge à chaque version) pour regrouper
  const cadre = haut.replace(/:\d+(:\d+)?\)?$/, "");
  return {
    texte: couper(`${n}: ${m}`, PLANTAGE_MESSAGE_MAX + 62),
    plantage: {
      nom: n,
      pile,
      ecran: ecranSansId(ecran),
      empreinte: empreinte(`${n}|${m}|${cadre}`),
      source,
    },
  };
}

/** Peut-on envoyer ce plantage maintenant ? Renvoie aussi l'état à garder. */
export function autoriserEnvoi(
  etat: EtatEnvois | undefined,
  emp: string,
  maintenant: number,
): { ok: boolean; etat: EtatEnvois } {
  const depuis = maintenant - PLANTAGE_DELAI_MS;
  const derniers: Record<string, number> = {};
  for (const [k, v] of Object.entries(etat?.derniers ?? {}))
    if (typeof v === "number" && v > depuis && v <= maintenant) derniers[k] = v;
  const envois = (Array.isArray(etat?.envois) ? etat.envois : []).filter(
    (v) => typeof v === "number" && v > depuis && v <= maintenant,
  );
  if (derniers[emp] !== undefined || envois.length >= PLANTAGES_PAR_JOUR)
    return { ok: false, etat: { derniers, envois } };
  return {
    ok: true,
    etat: {
      derniers: { ...derniers, [emp]: maintenant },
      envois: [...envois, maintenant],
    },
  };
}
