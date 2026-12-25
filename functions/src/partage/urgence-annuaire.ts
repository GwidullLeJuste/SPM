// Copie générée depuis app/src par functions/scripts/partage.js : ne pas modifier ici.
/**
 * Urgence sans bon : pré-remplir la saisie depuis l'annuaire.
 * - recherche : on tape un bout du nom du locataire, de la résidence ou du téléphone ;
 * - mail ou SMS collé : on y cherche les téléphones, locataires et résidences déjà connus
 *   (plus le code postal, la ville, la rue, le bâtiment et le logement s'ils y sont écrits).
 * Règles simples, sans IA, sur l'appareil. Fonctions pures : rien n'est écrit ici.
 */
import type { Contact, LieuType } from "./models";

import { contactSearchText, normalizeSearch } from "./annuaire";
import { lireBatLogt } from "./batiment-logement";
import { mobileFirst, nameKey, residenceKey } from "./gestionnaire";

/** Ce qu'une fiche de l'annuaire remplit dans l'urgence */
export type Remplissage = {
  contactId: string;
  cat: "Locataires" | "Résidences";
  /** Nom affiché dans la liste (« Mme Fournier Laura ») */
  titre: string;
  /** Ligne d'aide (« Les Mimosas · Cannes ») */
  detail: string;
  bailleur: string;
  residence: string;
  rue: string;
  codePostal: string;
  ville: string;
  lieu: LieuType;
  locNom: string;
  locTel: string;
};

/** « 12 av X, Bât B, 06400 Cannes » → rue « 12 av X, Bât B », « 06400 », « Cannes » */
export function decouperAdresse(adresse: string | undefined): {
  rue: string;
  codePostal: string;
  ville: string;
} {
  const a = (adresse ?? "").trim();
  const m = a.match(/^(.*?)[,\s]*\b(\d{5})\s+([^,]+?)\s*$/);
  if (m) return { rue: m[1].trim(), codePostal: m[2], ville: m[3].trim() };
  return { rue: a, codePostal: "", ville: "" };
}

const chiffres = (t: string | undefined) =>
  (t ?? "").replace(/\D/g, "").replace(/^33(?=\d{9}$)/, "0");

/** « 0612345678 » → « 06 12 34 56 78 » */
export function formatTel(t: string): string {
  const d = chiffres(t);
  return d.length === 10 ? d.replace(/(\d{2})(?=\d)/g, "$1 ") : t.trim();
}

function residenceDe(c: Contact, contacts: Contact[]): Contact | undefined {
  if (c.residenceContactId) {
    const r = contacts.find((x) => x.id === c.residenceContactId);
    if (r) return r;
  }
  const k = residenceKey(c.residence);
  if (!k) return undefined;
  return contacts.find(
    (x) => x.cat === "Résidences" && residenceKey(x.nom) === k,
  );
}

/** Champs de l'urgence remplis par une fiche locataire ou résidence */
export function remplissagePour(
  c: Contact,
  contacts: Contact[],
): Remplissage | null {
  if (c.cat !== "Locataires" && c.cat !== "Résidences") return null;
  const adr = decouperAdresse(c.adresse);
  const ville = adr.ville || c.ville || "";
  if (c.cat === "Résidences") {
    return {
      contactId: c.id,
      cat: c.cat,
      titre: c.nom,
      detail: ["Résidence", ville].filter(Boolean).join(" · "),
      bailleur: c.bailleur ?? "",
      residence: c.nom,
      rue: adr.rue,
      codePostal: adr.codePostal,
      ville,
      lieu: "parties_communes",
      locNom: "",
      locTel: "",
    };
  }
  const res = residenceDe(c, contacts);
  const residence = c.residence || res?.nom || "";
  return {
    contactId: c.id,
    cat: c.cat,
    titre: c.nom,
    detail: [residence, ville].filter(Boolean).join(" · ") || "Locataire",
    bailleur: c.bailleur || res?.bailleur || "",
    residence,
    rue: adr.rue,
    codePostal: adr.codePostal,
    ville,
    lieu: "logement_occupe",
    locNom: c.nom,
    locTel: formatTel(mobileFirst(c.tels) ?? ""),
  };
}

const utiles = (contacts: Contact[]) =>
  contacts.filter((c) => c.cat === "Locataires" || c.cat === "Résidences");

const texteDe = (c: Contact) => c.searchText || contactSearchText(c);

/**
 * Locataires et résidences qui correspondent à ce qu'on tape (tous les mots, ou les
 * chiffres d'un téléphone). Les noms qui commencent par la recherche d'abord.
 */
export function chercherDansAnnuaire(
  q: string,
  contacts: Contact[] | undefined,
  max = 6,
): Remplissage[] {
  const list = contacts ?? [];
  const mots = normalizeSearch(q).split(/\s+/).filter(Boolean);
  const num = q.replace(/[\s.-]/g, "");
  const parTel = /^\+?\d{4,}$/.test(num) ? chiffres(num) : "";
  if (!parTel && mots.join("").length < 2) return [];
  const trouves: { c: Contact; score: number }[] = [];
  for (const c of utiles(list)) {
    let score = 0;
    if (parTel) {
      if (c.tels.some((t) => chiffres(t.numero).includes(parTel))) score = 3;
    } else if (mots.every((m) => texteDe(c).includes(m))) {
      const nom = normalizeSearch(c.nom);
      const sansCivilite = nom.replace(
        /^(m\.? ou mme|m\. et mme|mme|m\.|mlle)\s+/,
        "",
      );
      score = sansCivilite.startsWith(mots[0])
        ? 4
        : mots.every((m) => nom.includes(m))
          ? 3
          : 1;
      if (c.cat === "Locataires") score += 0.5;
    }
    if (score) trouves.push({ c, score });
  }
  return trouves
    .sort((a, b) => b.score - a.score || a.c.nom.localeCompare(b.c.nom, "fr"))
    .slice(0, max)
    .map((t) => remplissagePour(t.c, list))
    .filter((r): r is Remplissage => !!r);
}

/* ------------------------------------------------------------------ */
/* Mail ou SMS collé                                                    */
/* ------------------------------------------------------------------ */

export type LectureSms = {
  /** Fiches reconnues, la plus probable d'abord */
  propositions: Remplissage[];
  /** La première est nettement la bonne : on la reprend sans demander */
  sure: boolean;
  /** Téléphone écrit dans le message mais inconnu de l'annuaire (hors signature) */
  telInconnu: string;
  /** Nom du locataire écrit dans le message (« M. Fortas ») */
  nomLu: string;
  /** « partie commune » écrit dans le message */
  communs: boolean;
  /** Lus dans le texte (servent quand aucune fiche n'est reconnue) */
  bailleur: string;
  rue: string;
  codePostal: string;
  ville: string;
  /** « Bâtiment B / Appartement n° 34 » écrit dans le message */
  batLogt: string;
  /** La demande (objet du mail, sinon le texte entre « Bonjour » et la formule de fin) */
  objet: string;
};

const CIVILITES = new Set([
  "m",
  "mr",
  "mme",
  "mlle",
  "monsieur",
  "madame",
  "mademoiselle",
  "ou",
  "et",
]);

/** Mots qui ne comptent pas pour reconnaître une rue ou une résidence */
const VIDES = new Set([
  "de",
  "du",
  "des",
  "la",
  "le",
  "les",
  "l",
  "d",
  "residence",
  "res",
]);

const ABREV: Record<string, string> = {
  bd: "boulevard",
  bld: "boulevard",
  av: "avenue",
  ave: "avenue",
  ch: "chemin",
  chem: "chemin",
  rte: "route",
  pl: "place",
  imp: "impasse",
  all: "allee",
  st: "saint",
  ste: "sainte",
};

/** Texte en mots simples, entouré d'espaces pour chercher des mots entiers */
const mots = (s: string | undefined | null) =>
  ` ${normalizeSearch(s ?? "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()} `;

/** Mots simples, abréviations développées, petits mots retirés (rues, résidences, villes) */
const cle = (s: string | undefined | null) =>
  ` ${mots(s)
    .trim()
    .split(" ")
    .map((w) => ABREV[w] ?? w)
    .filter((w) => w && !VIDES.has(w))
    .join(" ")} `;

const contient = (texte: string, k: string) =>
  !!k.trim() && texte.includes(` ${k.trim()} `);

/** « 54 Bd Gorbella » → « boulevard gorbella » (numéro à part) */
function cleRue(rue: string): { num: string; rue: string } {
  const premier = rue.split(",")[0] ?? "";
  const m = premier.trim().match(/^(\d{1,4})\s*(?:bis|ter)?\s*,?\s*(.*)$/i);
  return m
    ? { num: m[1], rue: cle(m[2]).trim() }
    : { num: "", rue: cle(premier).trim() };
}

/** Lignes de signature (gestionnaire, agence) : leur téléphone et leur adresse ne sont pas ceux du locataire */
const RE_SIGNATURE =
  /gestionnaire d.immeubles?|gestionnaire (?:de |technique|patrimoine)|responsable de secteur|charg[ée]e? de (?:secteur|clientele|clientèle|gestion)|direction (?:inter)?r[ée]gionale|dir\.? r[ée]gionale|agence de |assistante? (?:de gestion|technique)/i;
const RE_DEBUT_MESSAGE =
  /^\s*(bonjour|bonsoir|de\s*:|from\s*:|envoy[ée]|objet\s*:|le .+ a [ée]crit)/i;

/**
 * Efface les signatures : la ligne repérée, celle du dessus (le nom du gestionnaire) et les
 * 5 suivantes, jusqu'au message suivant.
 */
export function sansSignatures(texte: string): string {
  const lignes = texte.split(/\r?\n/);
  let reste = 0;
  const out = lignes.map((l) => {
    if (RE_SIGNATURE.test(l)) reste = 6;
    else if (RE_DEBUT_MESSAGE.test(l)) reste = 0;
    if (reste > 0) {
      reste--;
      return "";
    }
    return l;
  });
  // Nom au-dessus de la fonction (« Vincent VIAZZI » / « Gestionnaire d'immeubles »)
  lignes.forEach((l, i) => {
    if (!RE_SIGNATURE.test(l) || i === 0) return;
    const j = out[i - 1].trim() ? i - 1 : i - 2;
    if (j >= 0 && out[j].trim().split(/\s+/).length <= 4 && !/\d/.test(out[j]))
      out[j] = "";
  });
  return out.join("\n");
}

const RE_TEL = /(?:\+33\s?|0033\s?|\b0)[1-9](?:[\s.-]?\d{2}){4}\b/g;
const TYPES_RUE =
  "rue|avenue|av|bd|boulevard|chemin|ch|all[ée]e|impasse|place|pl|route|rte|traverse|quai|cours|square|esplanade|mont[ée]e|parc";
const RE_RUE = new RegExp(
  `\\b(\\d{1,4})\\s?(bis|ter)?,?[ \\t]+(${TYPES_RUE})\\.?[ \\t]+((?:(?:d'|l'|de|du|des|la|le|les|saint|sainte)[ \\t]*|[A-ZÀ-Ý0-9][\\wÀ-ÿ'’-]*[ \\t]*){1,6})`,
  "i",
);
const RE_CP_VILLE = /\b(0[1-9]|[1-8]\d|9[0-5])(\d{3})[ \t]+([^\n,;()]+)/;

/** « ST LAURENT DU VAR » → « Saint Laurent du Var » */
function villeLisible(v: string): string {
  const w = v.trim().split(/\s+/).slice(0, 5);
  return w
    .map((x, i) => {
      const n = x.toLowerCase();
      if (n === "st") return "Saint";
      if (n === "ste") return "Sainte";
      if (
        i > 0 &&
        ["de", "du", "des", "la", "le", "les", "sur", "en"].includes(n)
      )
        return n;
      return n.charAt(0).toUpperCase() + n.slice(1);
    })
    .join(" ");
}

/** Bailleur cité dans le message : nom complet, ou sigle (« CDC ») */
function bailleurDans(texte: string, bailleurs: readonly string[]): string {
  for (const b of bailleurs) {
    const premier = b.split(/\s+/)[0];
    const sigle = /^[A-Z]{2,}$/.test(premier) ? premier : "";
    if (contient(texte, mots(b)) || (sigle && contient(texte, mots(sigle))))
      return b;
  }
  return "";
}

/** Ville connue de l'annuaire citée dans le message */
function villeDans(texteCle: string, contacts: Contact[]): string {
  const villes = new Map<string, string>();
  for (const c of contacts) {
    const v = (c.ville || decouperAdresse(c.adresse).ville).trim();
    if (v) villes.set(cle(v), v);
  }
  // les plus longues d'abord (« Le Cannet » avant « Cannet »)
  const tri = [...villes.entries()].sort((a, b) => b[0].length - a[0].length);
  return tri.find(([k]) => contient(texteCle, k))?.[1] ?? "";
}

/** La demande : objet du mail (« RE: … »), sinon le texte entre « Bonjour » et la formule de fin */
export function objetDuMessage(texte: string): string {
  const lignes = texte
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const court = (s: string) => {
    const t = s.replace(/\s+/g, " ").trim();
    return t.length > 250 ? `${t.slice(0, 250).replace(/\s+\S*$/, "")}…` : t;
  };
  const iSujet = lignes.findIndex((l) => /^(re|tr|fwd?|fw|objet)\s*:/i.test(l));
  if (iSujet >= 0) {
    // Objet sur plusieurs lignes (capture d'écran) : la ligne finit par « - » ou « : »,
    // ou la suivante commence par une minuscule
    const sujet = [lignes[iSujet]];
    for (const l of lignes.slice(iSujet + 1, iSujet + 3)) {
      const avant = sujet[sujet.length - 1];
      if (/[-:,–]$/.test(avant) || /^[a-zà-ÿ]/.test(l)) sujet.push(l);
      else break;
    }
    return court(
      sujet.join(" ").replace(/^((re|tr|fwd?|fw|objet)\s*:\s*)+/i, ""),
    );
  }
  const debut = lignes.findIndex((l) => /^(bonjour|bonsoir|salut)\b/i.test(l));
  if (debut >= 0) {
    const fin =
      /^(bien [àa]|cordialement|bien cordialement|bonne (journ|soir)|dans l.attente|je (t|vous).en remercie|merci( d.avance| par avance)?[ ,.!]*$)/i;
    const corps: string[] = [];
    // « Bonjour Philippe, le locataire… » : la suite de la ligne compte
    const reste = lignes[debut].replace(
      /^(bonjour|bonsoir|salut)[^,]*,?\s*/i,
      "",
    );
    if (reste) corps.push(reste);
    for (const l of lignes.slice(debut + 1)) {
      if (fin.test(l)) break;
      corps.push(l);
    }
    if (corps.length) return court(corps.join(" "));
  }
  return court(texte);
}

/** « M. FORTAS », « Mr DUCROZET » → « M. Fortas », « M. Ducrozet » */
function nomDans(texte: string): string {
  const m = texte.match(
    /(?:^|[^\p{L}])(M\.|Mr\.?|Mme|Mlle|Monsieur|Madame)[ \t]+([A-ZÀ-Ý][A-Za-zÀ-ÿ'-]{1,})(?:[ \t]+([A-ZÀ-Ý][a-zà-ÿ'-]+))?/u,
  );
  if (!m) return "";
  const civ = /^(mme|madame)$/i.test(m[1])
    ? "Mme"
    : /^(mlle)$/i.test(m[1])
      ? "Mlle"
      : "M.";
  const joli = (s: string) =>
    s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
  return [civ, joli(m[2]), m[3] ? joli(m[3]) : ""].filter(Boolean).join(" ");
}

/** N° de bons cités (« BT 2026-95576 », « RT 2026_3359904 ») : chiffres seuls */
const numerosDans = (texte: string) =>
  [
    ...texte.matchAll(/\b(?:BT|RT|bon)\s*n?°?\s*:?\s*([\d][\d _/-]{4,}\d)/gi),
  ].map((m) => m[1].replace(/\D/g, ""));

/**
 * Lit un mail ou un SMS collé : téléphones, n° de bons, locataires, résidences et
 * gestionnaires connus ; sinon ville, code postal, rue, bâtiment, logement et nom écrits
 * dans le message (hors signature). `bailleurs` : noms proposés dans la saisie.
 */
export function lireSms(
  sms: string,
  contacts: Contact[] | undefined,
  bailleurs: readonly string[] = [],
): LectureSms {
  const tous = contacts ?? [];
  const list = utiles(tous);
  const propre = sansSignatures(sms);
  const texte = mots(sms);
  /** Sans les signatures : pour les noms (celui du gestionnaire n'est pas un locataire) */
  const textePropre = mots(propre);
  const texteCle = cle(propre);
  const tels = [...sms.matchAll(RE_TEL)].map((m) => chiffres(m[0]));
  const telsPropres = [...propre.matchAll(RE_TEL)].map((m) => chiffres(m[0]));
  const numeros = numerosDans(sms);
  const cp = propre.match(RE_CP_VILLE);
  const ville =
    villeDans(texteCle, list) || (cp ? villeLisible(cp[3]) : "") || "";
  const villeCle = cle(ville);

  const scores = new Map<string, number>();
  const ajouter = (id: string, n: number) =>
    scores.set(id, (scores.get(id) ?? 0) + n);

  // Résidences citées (nom, ou rue de la fiche)
  const residencesCitees = new Set<string>();
  const ruesCitees = new Set<string>();
  for (const c of list) {
    const r = cleRue(decouperAdresse(c.adresse).rue);
    const rueCitee = r.rue.split(" ").length >= 2 && contient(texteCle, r.rue);
    const memeNumero =
      rueCitee && !!r.num && contient(texteCle, `${r.num} ${r.rue}`);
    if (c.cat !== "Résidences") {
      if (memeNumero) ruesCitees.add(c.id);
      continue;
    }
    const k = cle(residenceKey(c.nom)).trim();
    if (k.length >= 3 && contient(texteCle, k)) {
      residencesCitees.add(residenceKey(c.nom));
      ajouter(c.id, 4);
    }
    if (rueCitee) {
      residencesCitees.add(residenceKey(c.nom));
      ajouter(c.id, memeNumero ? 5 : 3);
    }
  }

  for (const c of list) {
    // Téléphone ou n° de bon connus : les pistes les plus sûres
    if (tels.some((t) => c.tels.some((x) => chiffres(x.numero) === t)))
      ajouter(c.id, 10);
    if (
      numeros.length &&
      [...c.docs, ...(c.bons ?? [])].some((d) =>
        numeros.includes(d.numero.replace(/\D/g, "")),
      )
    )
      ajouter(c.id, 8);
    const adr = decouperAdresse(c.adresse);
    const memeVille = villeCle.trim() && cle(adr.ville || c.ville) === villeCle;
    if (c.cat === "Résidences") {
      if (scores.has(c.id) && memeVille) ajouter(c.id, 1);
      continue;
    }
    // Nom du locataire : tous ses mots, ou un seul précédé d'une civilité
    const parts = nameKey(c.nom)
      .split(" ")
      .filter((p) => p.length >= 3 && !CIVILITES.has(p));
    const vus = parts.filter((p) => contient(textePropre, p));
    if (vus.length) {
      if (vus.length === parts.length && parts.length >= 2) ajouter(c.id, 6);
      else {
        const avecCivilite = vus.some((p) =>
          /\b(m|mr|mme|mlle|monsieur|madame) $/.test(
            textePropre.slice(0, textePropre.indexOf(` ${p} `) + 1),
          ),
        );
        // Un nom seul (sans « M. », « Mme ») ne suffit pas : il faut un autre indice
        ajouter(c.id, avecCivilite ? 4 : 1);
      }
    }
    if (!scores.has(c.id)) continue;
    if (residencesCitees.has(residenceKey(c.residence))) ajouter(c.id, 3);
    if (ruesCitees.has(c.id)) ajouter(c.id, 1);
    if (memeVille) ajouter(c.id, 1);
  }

  const classes = [...scores.entries()]
    .filter(([, s]) => s >= 3)
    .sort((a, b) => b[1] - a[1]);
  const bl = lireBatLogt(propre);
  const batLogt = [bl.batiment, bl.logement].filter(Boolean).join(" / ");
  const propositions = classes
    .map(([id]) => list.find((c) => c.id === id))
    .filter((c): c is Contact => !!c)
    .map((c) => remplissagePour(c, list))
    .filter((r): r is Remplissage => !!r)
    .map((r) =>
      // Résidence : le bâtiment et le logement écrits dans le message complètent l'adresse
      r.cat === "Résidences" && batLogt
        ? {
            ...r,
            rue: [r.rue, batLogt].filter(Boolean).join(", "),
            lieu: bl.logement ? ("logement_occupe" as const) : r.lieu,
          }
        : r,
    );
  const [premier, second] = classes;
  const sure =
    !!premier && premier[1] >= 5 && (!second || premier[1] - second[1] >= 3);

  // Téléphones connus de l'annuaire (gestionnaires, fournisseurs…) : jamais le locataire
  const connus = new Set(
    tous.flatMap((c) => c.tels.map((t) => chiffres(t.numero))),
  );
  const inconnus = telsPropres.filter((t) => !connus.has(t));
  const telInconnu =
    inconnus.find((t) => /^0[67]/.test(t)) ?? inconnus[0] ?? "";

  // Bailleur : écrit dans le message, sinon celui du gestionnaire reconnu (nom ou téléphone)
  const gestionnaire = tous.find(
    (c) =>
      c.cat === "Gestionnaires" &&
      !!c.bailleur &&
      (c.tels.some((t) => tels.includes(chiffres(t.numero))) ||
        (nameKey(c.nom)
          .split(" ")
          .filter((p) => p.length >= 3).length >= 2 &&
          nameKey(c.nom)
            .split(" ")
            .filter((p) => p.length >= 3)
            .every((p) => contient(texte, p)))),
  );
  const bailleur =
    bailleurDans(texte, bailleurs) || gestionnaire?.bailleur || "";

  const rueLue = propre.match(RE_RUE);
  // Rue coupée en fin de ligne (« 8 rue Boissy » / « d'Anglas afin… ») : on recolle la suite
  const suiteRue =
    rueLue?.index != null
      ? (propre
          .slice(rueLue.index + rueLue[0].length)
          .match(
            /^[ \t]*\n[ \t]*((?:d['’]|de |du |des |l['’])\p{Lu}[\p{L}'’-]*)/u,
          )?.[1] ?? "")
      : "";
  return {
    propositions,
    sure,
    telInconnu: telInconnu ? formatTel(telInconnu) : "",
    nomLu: nomDans(propre),
    communs: /\bparties?\s+communes?\b/i.test(propre),
    bailleur,
    rue: rueLue
      ? `${rueLue[1]}${rueLue[2] ? ` ${rueLue[2]}` : ""} ${rueLue[3]} ${rueLue[4]} ${suiteRue}`
          .replace(/\s+/g, " ")
          .trim()
      : "",
    codePostal: cp ? `${cp[1]}${cp[2]}` : "",
    ville,
    batLogt,
    objet: objetDuMessage(sms),
  };
}
