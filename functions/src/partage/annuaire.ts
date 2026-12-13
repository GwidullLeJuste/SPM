// Copie générée depuis app/src par functions/scripts/partage.js : ne pas modifier ici.
/**
 * Annuaire : conversion de l'ancien « Annuaire SPM » (page web, tableau DATA) en fiches Contact,
 * recherche et tri. Les données réelles ne sont jamais dans le dépôt : elles sont chargées
 * à l'exécution (démo : fichier annuaire/annuaire.json servi avec l'appli).
 */
import type {
  AccessCode,
  Contact,
  ContactCategory,
  ContactDoc,
  ContactPhone,
  ContactRef,
} from "./models";

/** Fiche telle qu'enregistrée dans l'ancien annuaire. */
export interface LegacyEntry {
  cat: string;
  n: string;
  sub?: string;
  addr?: string;
  nav?: string;
  tels?: { l: string; n: string }[];
  mail?: string;
  b?: string;
  codes?: { l: string; c: string }[];
  docs?: { t: string; n: string; d?: string; o?: string; f: string }[];
  bons?: { t: string; n: string; o?: string }[];
  /** Fournisseur : modèles de commande (id) → « defaut » ou « propose » */
  cmd?: Record<string, "defaut" | "propose">;
}

export const CATEGORIES: ContactCategory[] = [
  "Locataires",
  "Résidences",
  "Gestionnaires",
  "Fournisseurs",
  "BPU",
];

/** Minuscules sans accents, pour la recherche. */
export function normalizeSearch(
  ...parts: (string | undefined | null)[]
): string {
  return parts
    .filter(Boolean)
    .join(" ")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

/** « 12 av X, 06400 Cannes » → « Cannes » */
export function villeOf(adresse: string): string {
  const m = adresse.match(/\b\d{5}\s+([^,]+?)\s*$/);
  if (m) return m[1].trim();
  const parts = adresse.split(",");
  return parts.length > 1 ? parts[parts.length - 1].trim() : "";
}

/** « 29/10/2026 » → « 2026-10-29 » */
function isoDate(d?: string): string | undefined {
  const m = d?.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : undefined;
}

function docType(t: string): ContactDoc["type"] {
  return t === "BT" || t === "Devis" || t === "BPU" ? t : "Autre";
}

/** Résidence citée dans la fiche d'un locataire : « … · Résidence Les Pins · … » */
function residenceOf(sub: string): string | undefined {
  const m = sub.match(/R[ée]sidence\s+([^·(]+?)\s*(?:·|\(|$)/);
  return m ? m[1].trim() : undefined;
}

/** Identifiant stable (même fiche → même id d'un import à l'autre). */
function stableId(e: LegacyEntry, i: number): string {
  let h = 2166136261;
  for (const ch of `${e.cat}|${e.n}|${e.addr || e.nav || ""}|${e.sub ?? ""}`) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return `an-${(h >>> 0).toString(36)}-${i}`;
}

export function contactSearchText(
  c: Pick<
    Contact,
    | "nom"
    | "sub"
    | "adresse"
    | "ville"
    | "bailleur"
    | "residence"
    | "tels"
    | "mail"
    | "codes"
    | "docs"
    | "bons"
  >,
): string {
  return normalizeSearch(
    c.nom,
    c.sub,
    c.adresse,
    c.ville,
    c.bailleur,
    c.residence,
    c.mail,
    ...c.tels.map((t) => `${t.numero} ${t.numero.replace(/\s/g, "")}`),
    ...c.codes.map((k) => `${k.label} ${k.code}`),
    ...c.docs.map(
      (d) => `${d.numero} ${d.numero.replace(/\D/g, "")} ${d.objet ?? ""}`,
    ),
    ...(c.bons ?? []).map((b) => `${b.numero} ${b.numero.replace(/\D/g, "")}`),
  );
}

/**
 * Convertit l'ancien annuaire. `docsBase` préfixe le chemin des PDF (ex. « annuaire/ »).
 * Jamais d'attestation dans l'annuaire : elles sont ignorées.
 */
export function fromLegacy(
  entries: LegacyEntry[],
  docsBase = "annuaire/",
  now = Date.now(),
): Contact[] {
  return entries
    .filter((e) => (CATEGORIES as string[]).includes(e.cat) && e.n)
    .map((e, i) => {
      const adresse = (e.addr || e.nav || "").trim();
      const tels: ContactPhone[] = (e.tels ?? [])
        .filter((t) => t.n)
        .map((t) => ({ label: t.l || "Appeler", numero: t.n }));
      const codes: AccessCode[] = (e.codes ?? [])
        .filter((k) => k.c)
        .map((k) => ({ label: k.l || "Code", code: k.c }));
      const docs: ContactDoc[] = (e.docs ?? [])
        .filter((d) => d.f && !/attestation/i.test(`${d.t} ${d.n}`))
        .map((d) => ({
          type: docType(d.t),
          numero: d.n,
          date: isoDate(d.d),
          objet: d.o || undefined,
          storagePath: docsBase + d.f,
        }));
      const bons: ContactRef[] = (e.bons ?? []).map((b) => ({
        type: b.t,
        numero: b.n,
        objet: b.o?.replace(/^\(|\)$/g, "") || undefined,
      }));
      const sub = e.sub ?? "";
      const c: Contact = {
        id: stableId(e, i),
        cat: e.cat as ContactCategory,
        nom: e.n.trim(),
        sub,
        adresse,
        ville: villeOf(adresse),
        bailleur: e.b && e.b !== "Tous" ? e.b : undefined,
        residence:
          e.cat === "Locataires"
            ? residenceOf(sub)
            : e.cat === "Résidences"
              ? e.n.trim()
              : undefined,
        tels,
        mail: e.mail || undefined,
        codes,
        docs,
        bons: bons.length ? bons : undefined,
        ...(e.cat === "Fournisseurs" && e.cmd && Object.keys(e.cmd).length
          ? { commande: { ...e.cmd } }
          : {}),
        searchText: "",
        createdAt: now,
        updatedAt: now,
      };
      c.searchText = contactSearchText(c);
      return c;
    });
}

/** Filtre : tous les mots de la recherche doivent apparaître dans la fiche. */
export function filterContacts(
  list: Contact[],
  opts: { q?: string; cat?: ContactCategory | null; bailleur?: string | null },
): Contact[] {
  const words = normalizeSearch(opts.q ?? "")
    .split(/\s+/)
    .filter(Boolean);
  return list.filter(
    (c) =>
      (!opts.cat || c.cat === opts.cat) &&
      (!opts.bailleur || !c.bailleur || c.bailleur === opts.bailleur) &&
      words.every((w) => c.searchText.includes(w)),
  );
}

/** Tri : par nom, sans tenir compte des civilités. */
export function sortContacts(list: Contact[]): Contact[] {
  const key = (c: Contact) =>
    normalizeSearch(
      c.nom.replace(/^(M\.? ou Mme|M\. et Mme|Mme|M\.|Mlle)\s+/i, ""),
    );
  return [...list].sort((a, b) => key(a).localeCompare(key(b), "fr"));
}
