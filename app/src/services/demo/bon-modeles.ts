/**
 * MODE DÉMO — document d'origine d'un bon : copie de la mise en page du bon du bailleur
 * (Erilia « BON DE TRAVAUX », CDC Habitat « Bon de Commande », Batigère « DEMANDE DE TRAVAUX »),
 * remplie avec les données inventées du bon. Dessinée en SVG (image A4) à l'ouverture.
 * Pas de logo : seulement la mise en page et les textes.
 */
import type { Entreprise } from "@/constants/entreprise";
import type { ReportLine, WorkOrder } from "@/types/models";

import { travailPour } from "./seed";

export interface BonModeleCtx {
  entreprise: Entreprise;
  gestionnaire?: { nom: string; tel?: string; mail?: string };
}

/* ------------------------------------------------------------------ */
/* Outils de dessin                                                    */
/* ------------------------------------------------------------------ */

const W = 1190;
const H = 1684;
const FONT = "Helvetica, Arial, sans-serif";

const esc = (v: unknown) =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

type TOpts = {
  size?: number;
  bold?: boolean;
  anchor?: "start" | "middle" | "end";
  fill?: string;
  italic?: boolean;
  mono?: boolean;
};

class Page {
  private out: string[] = [];
  text(x: number, y: number, s: string, o: TOpts = {}) {
    if (!s) return;
    this.out.push(
      `<text x="${x}" y="${y}" font-family="${o.mono ? "Courier New, monospace" : FONT}" font-size="${o.size ?? 15}"${o.bold ? ' font-weight="bold"' : ""}${o.italic ? ' font-style="italic"' : ""}${o.anchor ? ` text-anchor="${o.anchor}"` : ""} fill="${o.fill ?? "#111"}" xml:space="preserve">${esc(s)}</text>`,
    );
  }
  /** Texte sur plusieurs lignes ; renvoie l'ordonnée sous le bloc. */
  para(x: number, y: number, s: string, maxChars: number, o: TOpts = {}) {
    const lh = Math.round((o.size ?? 15) * 1.3);
    for (const l of wrap(s, maxChars)) {
      this.text(x, y, l, o);
      y += lh;
    }
    return y;
  }
  rect(
    x: number,
    y: number,
    w: number,
    h: number,
    o: { fill?: string; stroke?: string; sw?: number } = {},
  ) {
    this.out.push(
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${o.fill ?? "none"}" stroke="${o.stroke ?? "none"}" stroke-width="${o.sw ?? 1.2}"/>`,
    );
  }
  line(x1: number, y1: number, x2: number, y2: number, color = "#444") {
    this.out.push(
      `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="1.2"/>`,
    );
  }
  raw(s: string) {
    this.out.push(s);
  }
  svg(): string {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#fff"/>${this.out.join("")}</svg>`;
  }
}

function wrap(s: string, maxChars: number): string[] {
  const lines: string[] = [];
  for (const para of s.split("\n")) {
    let cur = "";
    for (const w of para.split(/\s+/).filter(Boolean)) {
      if (cur && (cur + " " + w).length > maxChars) {
        lines.push(cur);
        cur = w;
      } else cur = cur ? `${cur} ${w}` : w;
    }
    lines.push(cur);
  }
  return lines;
}

/** Hasard reproductible propre à chaque bon (même document à chaque ouverture). */
function rngFor(id: string) {
  let h = 2166136261;
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  let a = h >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    int: (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1)),
  };
}

const pad = (n: number, w: number) => String(n).padStart(w, "0");
const eur = (n: number) =>
  n.toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const qte = (n: number) => eur(n);
/** « 2026-12-03 » → « 03/12/2026 » (sep « / ») ou « 03-12-2026 » */
const dateFr = (iso: string | undefined | null, sep = "/") =>
  iso ? iso.slice(0, 10).split("-").reverse().join(sep) : "";
const sansAccents = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");
const upper = (s: string) => sansAccents(s).toUpperCase();

/** Morceaux de l'adresse écrite par la démo : « 12 rue X, Bât A, Esc 02, Étage 3, Apt 14 ». */
function partsOf(wo: WorkOrder) {
  const parts = wo.adresse.rue.split(", ");
  const find = (re: RegExp) => {
    for (const p of parts) {
      const m = p.match(re);
      if (m) return m[1] ?? m[0];
    }
    return undefined;
  };
  const etageRaw = find(/^(RDC)$/) ?? find(/^Étage (\d+)$/);
  return {
    rue: parts[0] ?? "",
    bat: find(/^Bât (\S+)$/),
    esc: find(/^Esc (\S+)$/),
    etage: etageRaw === "RDC" ? 0 : etageRaw ? Number(etageRaw) : undefined,
    apt: find(/^Apt (\S+)$/),
    porte: find(/^Porte (\S+)$/),
  };
}

/** « M. Martin Claire » → « M. MARTIN CLAIRE » ; « Mme … » → « MME … » */
const nomMaj = (nom: string) => upper(nom).replace(/^M\. /, "M. ");

function lignesDe(wo: WorkOrder): ReportLine[] {
  return (
    travailPour(wo.objet)?.lignes() ?? [
      {
        code: "ME2-6",
        designation: "Révision, mise en jeu et ajustement d'un ouvrant",
        quantite: 1,
        unite: "u",
        prixUnitaireHT: 86,
      },
    ]
  );
}

function adresseEntreprise(e: Entreprise): string[] {
  const lignes = (e.adresse ?? "")
    .split(/\n|,\s*(?=\d{5}\b)/)
    .map((l) => l.trim())
    .filter(Boolean);
  return lignes.length ? lignes : ["1 RUE DE L'EXEMPLE", "06100 NICE"];
}

/* ------------------------------------------------------------------ */
/* Erilia — BON DE TRAVAUX                                             */
/* ------------------------------------------------------------------ */

function erilia(wo: WorkOrder, ctx: BonModeleCtx): string {
  const p = new Page();
  const r = rngFor(wo.id);
  const a = partsOf(wo);
  const L = 60;
  const R = 1130;
  const M = 600;
  const num = wo.numeroBon.replace(/^BT\s*/i, "");
  const agence = upper(wo.adresse.ville).replace(/ LA BOCCA$/, "");
  const recl = `${num.slice(0, 4)}/${pad(3_300_000 + r.int(0, 99_999), 7)}`;
  const gris = "#e4e4e4";

  // En-tête
  p.rect(L, 30, R - L, 68, { fill: gris, stroke: "#333" });
  p.text(W / 2, 80, "ERILIA", { size: 40, anchor: "middle" });
  p.text(1060, 76, "PAGE N°   1", { size: 15, anchor: "end" });

  // Expéditeur
  p.rect(L, 98, M - L, 180, { stroke: "#333" });
  p.text((L + M) / 2, 118, "NOM ET ADRESSE DE L'EXPÉDITEUR", {
    size: 15,
    bold: true,
    anchor: "middle",
  });
  p.text(80, 142, "ERILIA", { size: 19 });
  p.text(80, 166, `AGENCE ${agence}`, { size: 19 });
  p.text(80, 190, "10, avenue des Essais", { size: 15 });
  p.text(80, 212, `${wo.adresse.codePostal ?? "06000"} ${agence}`, {
    size: 19,
  });
  p.text(
    80,
    236,
    `Tél :  04 00 00 ${pad(r.int(10, 99), 2)} ${pad(r.int(10, 99), 2)}`,
    { size: 19 },
  );
  p.text(80, 256, "Rcs :  000000000RCS Marseille     Siret  00000000000000", {
    size: 13,
  });
  p.text(80, 273, "No Intracommunautaire  FR00000000000", { size: 13 });

  // N° du bon
  p.rect(M, 98, R - M, 67, { fill: "#eeeeee", stroke: "#333" });
  p.text(620, 142, "BON DE TRAVAUX", { size: 30 });
  p.text(R - 8, 142, `N°  ${num.replace(" ", "  ")}`, {
    size: 22,
    anchor: "end",
  });

  // Fournisseur (SPM)
  p.rect(M, 165, R - M, 223, { stroke: "#333" });
  const adr = adresseEntreprise(ctx.entreprise);
  p.text(660, 228, "SPM/SOC PROV DE METALLERIE", { size: 19 });
  adr
    .slice(0, 2)
    .forEach((l, i) => p.text(660, 273 + i * 45, upper(l), { size: 19 }));
  p.text(784, 382, "Fax", { size: 14, bold: true });
  p.text(
    828,
    382,
    `04 00 00 ${pad(r.int(10, 99), 2)} ${pad(r.int(10, 99), 2)}`,
    { size: 14 },
  );

  // Références
  p.rect(L, 278, M - L, 110, { stroke: "#333" });
  const refs: [string, string][] = [
    ["Réf. fournisseur", "F  /  0000"],
    ["Marché n°", `${num.slice(0, 4)}   000   0   0`],
    ["Provenance", ""],
    ["Objet", `Récl. Tech. n° ${recl}`],
  ];
  refs.forEach(([k, v], i) => {
    p.text(68, 297 + i * 22, k, { size: 15, bold: true });
    p.text(213, 297 + i * 22, v, { size: 16 });
  });

  // Service / émetteur
  p.rect(L, 388, R - L, 22, { stroke: "#333" });
  p.text(68, 405, "SERVICE", { size: 17, bold: true });
  p.text(213, 405, `AGENCE ${agence}`, { size: 17 });
  p.text(560, 405, "ÉMETTEUR", { size: 17, bold: true });
  p.text(660, 405, upper(ctx.gestionnaire?.nom ?? "GESTIONNAIRE"), {
    size: 17,
  });
  p.text(930, 405, "Tél", { size: 15, bold: true });
  p.text(962, 405, (ctx.gestionnaire?.tel ?? "0400000000").replace(/\s/g, ""), {
    size: 15,
  });

  // Localisation / adresse
  p.rect(L, 410, R - L, 135, { stroke: "#333" });
  p.rect(L, 413, 120, 20, { fill: gris });
  p.text(68, 429, "LOCALISATION", { size: 13, bold: true });
  p.rect(548, 413, 90, 20, { fill: gris });
  p.text(558, 429, "ADRESSE", { size: 13, bold: true });
  const prog = 1000 + r.int(0, 899);
  p.text(68, 452, "Programme", { size: 15, bold: true });
  p.text(157, 452, `${prog}   ${upper(wo.residence)}`, { size: 15 });
  p.text(68, 474, "Tranche", { size: 15, bold: true });
  p.text(157, 474, "TLO1", { size: 15 });
  p.text(213, 474, "Ensemble", { size: 15, bold: true });
  p.text(302, 474, `BAT${a.bat ? " " + a.bat : ""}`, { size: 15 });
  p.text(358, 474, "Escalier", { size: 15, bold: true });
  p.text(425, 474, a.esc ?? "00", { size: 15 });
  p.text(459, 474, "Étage", { size: 15, bold: true });
  p.text(515, 474, pad(a.etage ?? 0, 2), { size: 15 });
  const logement = a.apt ?? String(r.int(1, 200));
  const module = `E${prog}${pad(Number(logement) || 0, 4)}L`;
  p.text(68, 496, "Logement", { size: 15, bold: true });
  p.text(157, 496, logement, { size: 15 });
  p.text(213, 496, "Module", { size: 15, bold: true });
  p.text(280, 496, module, { size: 15 });
  let y = 432;
  if (wo.locataire?.nom) {
    p.text(650, y, nomMaj(wo.locataire.nom), { size: 15, bold: true });
    y += 22;
  } else {
    p.text(650, y, "PARTIES COMMUNES", { size: 15, bold: true });
    y += 22;
  }
  p.text(650, y, upper(a.rue), { size: 15, bold: true });
  p.text(
    650,
    y + 22,
    `${wo.adresse.codePostal ?? ""} ${upper(wo.adresse.ville)}`,
    { size: 15, bold: true },
  );
  if (wo.locataire?.telephone) {
    p.text(828, 498, "Tél.  mobile", { size: 15, bold: true });
    p.text(R - 8, 498, wo.locataire.telephone.replace(/\s/g, ""), {
      size: 15,
      anchor: "end",
    });
  }
  p.text(W / 2 - 50, 541, `Réclamation n°  ${recl.replace("/", "  ")}  1`, {
    size: 13,
    bold: true,
    anchor: "middle",
  });

  // Délai / période
  p.rect(L, 567, R - L, 22, { fill: gris });
  p.text(158, 585, "DÉLAI  D'EXÉCUTION", { size: 17, bold: true });
  p.text(366, 585, `${wo.delaiJours ?? 15}    JOURS`, { size: 17, bold: true });
  p.text(594, 585, "PÉRIODE  DU", { size: 17, bold: true });
  p.text(726, 585, dateFr(wo.dateEmission, "-"), { size: 17 });
  p.text(828, 585, "AU", { size: 17, bold: true });
  p.text(872, 585, dateFr(wo.dateEcheance ?? wo.dateEmission, "-"), {
    size: 17,
  });

  // Articles
  const lignes = lignesDe(wo);
  const top = 612;
  p.rect(L, top, R - L, 24, { fill: gris });
  const cols = { art: 80, des: 180, un: 610, q: 680, pu: 835, ttc: 1055 };
  p.text(cols.art, top + 18, "ARTICLE", { size: 15, bold: true });
  p.text(365, top + 18, "DÉSIGNATION", {
    size: 15,
    bold: true,
    anchor: "middle",
  });
  p.text(cols.un, top + 18, "UNITÉ", { size: 15, bold: true });
  p.text(cols.q - 5, top + 18, "QUANTITÉ", { size: 15, bold: true });
  p.text(785, top + 18, "PRIX  UNITAIRE  H.T.", { size: 15, bold: true });
  p.text(cols.ttc + 2, top + 18, "TOTAL  T.T.C.", {
    size: 15,
    bold: true,
    anchor: "end",
  });
  const comment = upper(wo.objet);
  y = top + 58;
  let totalHT = 0;
  for (const l of lignes) {
    const ht = l.quantite * l.prixUnitaireHT;
    totalHT += ht;
    p.text(68, y, l.code ?? "", { size: 17 });
    p.text(cols.un + 5, y, "FOR", { size: 17 });
    p.text(cols.q + 15, y, qte(l.quantite), { size: 17 });
    p.text(cols.pu + 20, y, eur(l.prixUnitaireHT), { size: 17, anchor: "end" });
    p.text(cols.ttc, y, eur(ht * 1.1), { size: 17, anchor: "end" });
    y = p.para(cols.des, y, l.designation, 45, { size: 17 });
    y = p.para(cols.des, y, comment, 50, { size: 17 });
    y += 4;
  }
  const tableEnd = Math.max(y, top + 220);
  p.rect(L, top, R - L, tableEnd - top, { stroke: "#333" });

  // Totaux
  const tv = totalHT * 0.1;
  p.rect(L, tableEnd, R - L, 68, { stroke: "#333" });
  p.rect(L, tableEnd, R - L, 22, { fill: gris });
  p.rect(L, tableEnd + 44, R - L, 24, { fill: gris });
  p.text(80, tableEnd + 18, "TOTAL  H.T.", { size: 17, bold: true });
  p.text(R - 8, tableEnd + 18, eur(totalHT), { size: 17, anchor: "end" });
  p.text(80, tableEnd + 40, "T.V.A.", { size: 17, bold: true });
  p.text(222, tableEnd + 40, "10,00 %", { size: 17 });
  p.text(R - 8, tableEnd + 40, eur(tv), { size: 17, anchor: "end" });
  p.text(80, tableEnd + 63, "TOTAL  T.T.C.", { size: 17, bold: true });
  p.text(R - 8, tableEnd + 63, eur(totalHT + tv), {
    size: 17,
    bold: true,
    anchor: "end",
  });

  // Affectations
  let ay = tableEnd + 90;
  const affect = (
    titre: string,
    entetes: [number, string][],
    valeurs: [number, string][],
  ) => {
    p.rect(L, ay, R - L, 68, { stroke: "#333" });
    p.rect(L, ay, 232, 22, { fill: gris });
    p.text(68, ay + 17, titre, { size: 15, bold: true });
    entetes.forEach(([x, t]) =>
      p.text(x, ay + 40, t, { size: 13, bold: true }),
    );
    valeurs.forEach(([x, t]) => p.text(x, ay + 62, t, { size: 14 }));
    ay += 90;
  };
  const ttc = eur(totalHT + tv);
  affect(
    "AFFECTATION BUDGÉTAIRE",
    [
      [79, "CODE BUDGET"],
      [213, "RUBRIQUE"],
      [347, "INSTANCES"],
      [583, "LIBELLÉ DU POSTE BUDGÉTAIRE"],
      [828, "COMPTE"],
      [950, "MONTANT  H.T.R."],
    ],
    [
      [106, "1  ECNI"],
      [302, agence.replace(/\W/g, "").slice(0, 4)],
      [403, `${agence.replace(/\W/g, "").slice(0, 3)}1`],
      [515, "ENT. COURANT NON INDIVIDUALISE"],
      [828, "61510000"],
      [1040, ttc],
    ],
  );
  affect(
    "AFFECTATION ANALYTIQUE",
    [
      [79, "CODE BUDGET"],
      [247, "RÉFÉRENCES PATRIMOINE"],
      [549, "RÉFÉRENCES OCCUPANT"],
      [950, "MONTANT  H.T.R."],
    ],
    [
      [95, "1  ECNI"],
      [247, `${prog}  TLO1   BAT   ${a.esc ?? "00"}   ${module}`],
      [
        549,
        wo.locataire?.nom
          ? `L ${pad(2_200_000 + r.int(0, 99_999), 7)}  ${nomMaj(wo.locataire.nom).replace(/^(M\.|MME|MLLE) /, "")}`
          : "",
      ],
      [1040, ttc],
    ],
  );
  p.rect(L, ay, R - L, 22, { fill: "#eeeeee", stroke: "#333" });
  p.text(
    W / 2,
    ay + 18,
    `Voir en page 2 la suite du BON DE TRAVAUX N°  ${num.replace(" ", "  ")}`,
    { size: 18, anchor: "middle" },
  );
  return p.svg();
}

/* ------------------------------------------------------------------ */
/* CDC Habitat — Bon de Commande                                       */
/* ------------------------------------------------------------------ */

function cdc(wo: WorkOrder, ctx: BonModeleCtx): string {
  const p = new Page();
  const r = rngFor(wo.id);
  const a = partsOf(wo);
  const L = 63;
  const R = 1132;
  const gris = "#c8c8c8";
  const g = ctx.gestionnaire;
  const gNom = g?.nom ?? "Gestionnaire";
  const [prenom, ...reste] = gNom.split(" ");
  const gNomCdc =
    `${upper(reste.join(" ") || prenom)} ${reste.length ? prenom : ""}`.trim();
  const login = `M${upper(reste.join("") || prenom).slice(0, 7)}`;

  // En-tête (sans logo : nom du bailleur en texte)
  p.text(L, 85, "CDC HABITAT", { size: 30, bold: true, fill: "#111" });
  p.text(L + 2, 108, "social", { size: 20, fill: "#666" });
  p.text(600, 102, "Bon de Commande", {
    size: 30,
    bold: true,
    anchor: "middle",
  });
  p.text(600, 138, `N° ${wo.numeroBon}`, {
    size: 30,
    bold: true,
    anchor: "middle",
  });
  p.text(600, 174, `du ${dateFr(wo.dateEmission)}`, {
    size: 30,
    bold: true,
    anchor: "middle",
  });
  p.text(1138, 156, "Page 1/1", { size: 20, anchor: "end" });
  p.text(1138, 172, `Editée par ${login}`, { size: 10, anchor: "end" });

  // Facturation + contact
  p.rect(L, 198, 375, 234, { stroke: "#999" });
  p.line(L, 345, L + 375, 345, "#999");
  const fact: [string, boolean][] = [
    ["Adresse de  facturation :", false],
    ["CDC Habitat Social", true],
    ["SIRET : 000000000 00000", true],
    ["Comptabilité Fournisseurs", true],
    ["10 avenue de l'Exemple", true],
    ["TSA 00000", true],
    ["75000 Paris CEDEX 13", true],
  ];
  fact.forEach(([t, b], i) =>
    p.text(67, 216 + i * 21, t, { size: 16, bold: b }),
  );
  p.text(67, 360, "Contact :", { size: 16, bold: true });
  p.text(191, 360, gNomCdc, { size: 16 });
  p.text(67, 383, "Mail:", { size: 16 });
  p.text(191, 383, g?.mail ?? "", { size: 16 });

  // Fournisseur (SPM)
  const adr = adresseEntreprise(ctx.entreprise);
  p.text(585, 314, "SARL SOCIETE PROVENCALE DE METALLERIE", {
    size: 20,
    bold: true,
  });
  adr
    .slice(0, 2)
    .forEach((l, i) =>
      p.text(585, 362 + i * 43, upper(l), { size: 20, bold: true }),
    );
  if (ctx.entreprise.email)
    p.text(585, 449, `mail : ${ctx.entreprise.email}`, { size: 16 });
  if (ctx.entreprise.telFacturation)
    p.text(585, 471, `Tél : ${ctx.entreprise.telFacturation}`, { size: 16 });
  if (ctx.entreprise.telIntervention)
    p.text(585, 493, `Portable : ${ctx.entreprise.telIntervention}`, {
      size: 16,
    });

  p.text(
    67,
    449,
    `Travaux à réaliser pour le ${dateFr(wo.dateEcheance ?? wo.dateEmission)}`,
    { size: 16 },
  );
  p.text(
    67,
    471,
    `Marché n°0${pad(r.int(10_000, 99_999), 5)}/T${pad(r.int(10, 60), 2)}/001`,
    { size: 16 },
  );
  p.text(
    316,
    471,
    `Référence GIE-${wo.dateEmission.slice(0, 4)}-${pad(r.int(1, 12), 2)}-R${pad(r.int(1, 20), 2)}-P`,
    { size: 16 },
  );

  // Remarque du gestionnaire
  const objetMin = wo.objet.charAt(0).toLowerCase() + wo.objet.slice(1);
  p.text(71, 536, ` - ${objetMin}`, { size: 16 });

  // Lieu
  const communes = wo.lieuType === "parties_communes";
  const progCode = `0F01-${r.int(100, 999)}${String.fromCharCode(65 + r.int(0, 5))}`;
  p.rect(L, 563, 520, 22, { fill: gris });
  p.text(
    67,
    580,
    `Prestation Parties ${communes ? "Communes" : "Privatives"}`,
    { size: 16, bold: true },
  );
  p.rect(L, 585, R - L, 110, { stroke: "#999" });
  p.text(67, 602, `${upper(wo.residence)} (${progCode}-01-0${a.bat ?? "A"})`, {
    size: 16,
  });
  p.text(
    67,
    624,
    `RES ${upper(wo.residence).replace(/^(RESIDENCE|LES|LE|LA) /, "")}${a.bat ? ` BAT ${a.bat}` : ""} ${upper(a.rue)}`,
    { size: 16 },
  );
  p.text(67, 646, `${wo.adresse.codePostal ?? ""} ${upper(wo.adresse.ville)}`, {
    size: 16,
  });
  if (!communes) {
    const et = a.etage ?? 0;
    const etTxt =
      et === 0
        ? "Rez-de-chaussée"
        : `${pad(et, 2)}${et === 1 ? "er" : "ème"} étage`;
    p.text(
      67,
      668,
      `Appartement n°0${pad(r.int(10_000, 99_999), 5)}, porte n°${a.porte ?? a.apt ?? r.int(1, 40)}, ${etTxt}, Type ${r.int(2, 5)}`,
      { size: 16 },
    );
  }
  if (wo.locataire?.nom) {
    const n = wo.locataire.nom.replace(
      /^(M\.|Mme|Mlle)\s+(\S+)/,
      (_m, c, nom) => `${upper(c === "M." ? "M" : c)} ${upper(nom)}`,
    );
    p.text(
      585,
      602,
      `Occupant actuel : ${n} (${r.int(100_000, 199_999)}/${pad(r.int(1, 99), 2)})`,
      { size: 16 },
    );
    if (wo.locataire.telephone)
      p.text(
        585,
        668,
        `Tél. : 04 00 00 ${pad(r.int(10, 99), 2)} ${pad(r.int(10, 99), 2)} - Portable : ${wo.locataire.telephone}`,
        { size: 13 },
      );
  }

  // Prestation
  const lignes = lignesDe(wo);
  const l0 = lignes[0];
  const t = travailPour(wo.objet);
  const codeCdc = `${/VOLET|STORE/i.test(l0.designation) ? "FER" : /SERRURE|CYLINDRE|CLE|CLÉ/i.test(l0.designation) ? "SER" : "MEX"}${r.int(100, 399)}`;
  const totalHT = lignes.reduce((s, l) => s + l.quantite * l.prixUnitaireHT, 0);
  const pu = totalHT / l0.quantite;
  const top = 715;
  p.rect(L, top, R - L, 22, { fill: gris });
  p.text(67, top + 18, "Prestation", { size: 16, bold: true });
  p.text(697, top + 18, "P.U.HT (€)", { size: 16, bold: true, anchor: "end" });
  p.text(772, top + 18, "Quantité", { size: 16, bold: true });
  p.text(970, top + 18, "Montant HT (€)", {
    size: 16,
    bold: true,
    anchor: "end",
  });
  p.text(1128, top + 18, "TVA  (€)", { size: 16, bold: true, anchor: "end" });
  p.text(67, top + 40, `${progCode} ${upper(wo.residence)}`, {
    size: 16,
    bold: true,
  });
  p.text(67, top + 62, `${upper(l0.designation)} (${codeCdc})`.slice(0, 52), {
    size: 16,
    bold: true,
  });
  p.text(697, top + 62, eur(pu), { size: 16, bold: true, anchor: "end" });
  p.text(837, top + 62, `${qte(l0.quantite)} U`, {
    size: 16,
    bold: true,
    anchor: "end",
  });
  p.text(970, top + 62, eur(totalHT), { size: 16, bold: true, anchor: "end" });
  p.text(1128, top + 62, eur(totalHT * 0.1), {
    size: 16,
    bold: true,
    anchor: "end",
  });
  const desc = `${l0.designation} (U)  Comprenant :  ${t?.travaux ?? ""}  Toutes sujétions de mise en oeuvre.  Si nécessaire, établissement d'un rapport et/ou devis dans les 48 heures.`;
  let y = p.para(67, top + 84, desc, 118, { size: 16 });
  const bas = Math.max(y, top + 175);
  p.rect(L, top + 22, R - L, bas - top - 22, { stroke: "#999" });

  // Totaux
  const ty = Math.max(1087, bas + 40);
  p.rect(700, ty, R - 700, 110, { stroke: "#999" });
  p.text(704, ty + 17, "Total HT", { size: 16 });
  p.text(1130, ty + 17, `${eur(totalHT)} €`, { size: 16, anchor: "end" });
  p.text(704, ty + 39, "Total TVA", { size: 16 });
  p.text(912, ty + 39, "10,00 %", { size: 16 });
  p.text(1130, ty + 39, `${eur(totalHT * 0.1)} €`, { size: 16, anchor: "end" });
  p.line(975, ty + 88, 1132, ty + 88, "#111");
  p.line(975, ty + 91, 1132, ty + 91, "#111");
  p.text(704, ty + 104, "TOTAL TTC", { size: 16, bold: true });
  p.text(1130, ty + 104, `${eur(totalHT * 1.1)} €`, {
    size: 16,
    bold: true,
    anchor: "end",
  });
  p.text(461, ty + 39, "Virements Centralisés", { size: 16 });
  p.text(461, ty + 60, "Paiement 60 jours à date facture", { size: 16 });

  // Mentions (texte d'exemple)
  y = ty + 150;
  p.para(
    67,
    y,
    "CDC Habitat Social atteste que l'immeuble objet des travaux de la présente commande est achevé depuis plus de deux ans et est à usage d'habitation. Le taux de TVA à appliquer sur les prestations est de 10,00 %.",
    95,
    { size: 12 },
  );
  p.text(916, y + 28, "Signataire", { size: 16, bold: true, anchor: "middle" });
  p.text(916, y + 49, gNomCdc, { size: 16, bold: true, anchor: "middle" });
  y += 82;
  y =
    p.para(
      67,
      y,
      "A défaut de mention contraire, l'engagement ci-mentionné devra être exécuté par défaut dans un délai de 2 mois à compter de la date d'émission. A défaut, l'engagement sera frappé de caducité.",
      140,
      { size: 14 },
    ) + 14;
  y =
    p.para(
      67,
      y,
      "La facture, libellée au nom de CDC Habitat Social, devra être transmise par voie dématérialisée pour paiement, après réception du bon de facturation édité lorsque l'ordonnateur réceptionne la commande.",
      140,
      { size: 14 },
    ) + 14;
  p.para(67, y, "Document de démonstration : données inventées.", 140, {
    size: 13,
    italic: true,
    fill: "#666",
  });
  return p.svg();
}

/* ------------------------------------------------------------------ */
/* Batigère — DEMANDE DE TRAVAUX                                       */
/* ------------------------------------------------------------------ */

function categorieBatigere(objet: string, communes: boolean): string {
  const n = upper(objet);
  if (/GARAGE|BOX|PARKING/.test(n))
    return "Parking / garage / Porte de garage / Serrure / Ne ferme plus";
  if (/VOLET/.test(n))
    return "Menuiserie extérieure / Volet roulant / Mécanisme / Volet bloqué";
  if (/FENETRE|CREMONE|POIGNEE|ENTREE D.AIR/.test(n))
    return "Menuiserie extérieure / Fenêtre / Quincaillerie / Ne ferme plus";
  if (/SERRURE|CYLINDRE|CLE/.test(n))
    return communes
      ? "Parties communes / Contrôle d'accès / Serrure / Hors service"
      : "Menuiserie intérieure / Porte palière / Serrure / Serrure bloquée";
  if (/FERME-PORTE|HALL|PORTAIL|VITRAGE/.test(n))
    return "Parties communes / Porte d'accès / Fermeture / Hors service";
  return communes
    ? "Parties communes / Menuiserie / Divers / Réparation"
    : "Menuiserie intérieure / Divers / Réparation";
}

function batigere(wo: WorkOrder, ctx: BonModeleCtx): string {
  const p = new Page();
  const r = rngFor(wo.id);
  const a = partsOf(wo);
  const L = 38;
  const R = 1131;
  const m = wo.numeroBon.match(/(\d{4})-(\d+)/);
  const annee = m?.[1] ?? wo.dateEmission.slice(0, 4);
  const numero = m?.[2] ?? wo.numeroBon;
  const t = travailPour(wo.objet);
  const communes = wo.lieuType === "parties_communes";
  const g = ctx.gestionnaire;
  const gNom = upper(g?.nom ?? "Gestionnaire")
    .split(" ")
    .reverse()
    .join(" ");
  const gris = "#6e6e6e";
  const saisie = (() => {
    const d = new Date(`${wo.dateEmission}T12:00:00`);
    d.setDate(d.getDate() - r.int(2, 9));
    return d.toISOString().slice(0, 10);
  })();
  const transmis = (() => {
    const d = new Date(`${wo.dateEmission}T12:00:00`);
    d.setDate(d.getDate() + r.int(0, 3));
    return d.toISOString().slice(0, 10);
  })();

  // En-tête (sans logo)
  p.text(175, 200, "Batigère Habitat", { size: 21, bold: true });
  p.text(175, 228, "AGENCE PACA", { size: 15 });
  p.text(175, 259, "1 boulevard des Essais", { size: 15 });
  p.text(175, 275, "06000 NICE", { size: 15 });
  p.rect(752, 178, 380, 108, { fill: gris });
  p.text(942, 224, "DEMANDE DE TRAVAUX", {
    size: 27,
    bold: true,
    anchor: "middle",
    fill: "#fff",
  });
  p.text(942, 254, `${annee} - ${numero}`, {
    size: 27,
    bold: true,
    anchor: "middle",
    fill: "#fff",
  });

  // Chronologie
  p.rect(43, 318, 1083, 67, { fill: "#f0f0f0", stroke: "#aaa" });
  const tri = (x: number) =>
    p.raw(`<polygon points="${x},338 ${x + 20},351 ${x},364" fill="#777"/>`);
  [372, 600, 836].forEach(tri);
  p.text(
    193,
    341,
    `Attente associée n° ${annee}-0000${pad(r.int(10_000, 99_999), 5)}`,
    { size: 14, anchor: "middle" },
  );
  p.text(
    193,
    357,
    `Saisie le ${dateFr(saisie)} ${r.int(8, 17)}h${pad(r.int(0, 59), 2)}`,
    { size: 14, anchor: "middle" },
  );
  p.text(193, 373, "CLIENT - Appel téléphonique", {
    size: 14,
    anchor: "middle",
  });
  p.text(496, 349, "Création DT", { size: 14, anchor: "middle" });
  p.text(496, 365, dateFr(wo.dateEmission), { size: 14, anchor: "middle" });
  p.text(727, 341, "Transmission DT", { size: 14, anchor: "middle" });
  p.text(
    727,
    357,
    `${dateFr(transmis)} - ${r.int(8, 17)}h${pad(r.int(0, 59), 2)}`,
    { size: 14, anchor: "middle" },
  );
  p.text(727, 373, "Dématérialisée", { size: 14, anchor: "middle" });
  p.text(1003, 349, "Travaux à réaliser entre le", {
    size: 14,
    anchor: "middle",
  });
  p.text(
    1003,
    365,
    `${dateFr(wo.dateEmission)} et le ${dateFr(wo.dateEcheance ?? wo.dateEmission)}`,
    { size: 14, anchor: "middle" },
  );

  // Lieu de l'intervention / fournisseur
  p.line(595, 403, 595, 735, "#999");
  p.text(325, 418, "LIEU DE L'INTERVENTION", {
    size: 15,
    bold: true,
    anchor: "middle",
  });
  p.text(885, 418, "FOURNISSEUR", { size: 15, bold: true, anchor: "middle" });
  let y = 470;
  const ens = pad(
    a.bat && /^[A-Z]$/.test(a.bat) ? a.bat.charCodeAt(0) - 64 : r.int(1, 9),
    4,
  );
  const lieuLignes = [
    wo.locataire?.nom
      ? nomMaj(wo.locataire.nom).replace(/^M\. /, "M ")
      : "PARTIES COMMUNES",
    `Ens:${ens}\\Eta:${pad(a.etage ?? 0, 2)}\\Porte ${a.porte ?? `C${pad(r.int(1, 99), 3)}`}`,
    upper(a.rue),
    upper(wo.adresse.ville),
    `${wo.adresse.codePostal ?? ""} ${upper(wo.adresse.ville)}`,
  ];
  lieuLignes.forEach((l) => {
    p.text(51, y, l, { size: 16 });
    y += 17;
  });
  p.text(50, 563, "Tél personnel :", { size: 14 });
  p.text(50, 585, "Tél portable :", { size: 14 });
  if (wo.locataire?.telephone)
    p.text(163, 585, wo.locataire.telephone, { size: 14 });
  p.text(50, 607, "Tél bureau :", { size: 14 });
  const adr = adresseEntreprise(ctx.entreprise);
  p.text(638, 470, "STE PROVENCALE DE METALLERIE", { size: 16 });
  p.text(638, 487, upper(adr[0]), { size: 16 });
  p.text(638, 523, upper(adr[1] ?? ""), { size: 16 });
  p.text(638, 562, "Réf fournisseur : F/00", { size: 14 });
  p.text(908, 562, "Marché:", { size: 14 });
  p.text(638, 579, "Bordereau :", { size: 14 });
  p.text(
    638,
    598,
    "Montant inférieur à 570.00 €TTC : les travaux sont à exécuter,",
    { size: 12, fill: "#555" },
  );
  p.text(638, 612, "sinon appelez votre correspondant.", {
    size: 12,
    fill: "#555",
  });
  p.text(51, 648, "Demandeur connecté à l'espace client", {
    size: 14,
    italic: true,
  });
  p.text(640, 648, "Vous êtes connecté à l'espace fournisseur", {
    size: 14,
    italic: true,
  });

  p.rect(38, 663, 522, 70, { stroke: "#555" });
  const demandeur = wo.locataire?.nom
    ? nomMaj(wo.locataire.nom).replace(/^M\. /, "M ")
    : gNom;
  const mod = `${pad(r.int(2_400_000_000, 2_599_999_999), 10)}`;
  p.text(54, 683, `Demandeur : ${demandeur}`, { size: 14 });
  p.text(54, 704, `Mod. demandeur : ${mod}`, { size: 14 });
  p.text(307, 704, `Mod. localisation : ${mod}`, { size: 14 });
  p.text(54, 725, `Contrat : L/${pad(r.int(8_000_000, 8_999_999), 7)}`, {
    size: 14,
  });
  p.text(
    307,
    725,
    `P. ${r.int(1000, 3999)} - T. 01 - E. ${pad(Number(ens) || 1, 2)}`,
    { size: 14 },
  );
  p.rect(624, 663, 503, 70, { stroke: "#555" });
  p.text(640, 683, "Votre correspondant:", { size: 14, bold: true });
  p.text(640, 704, `${gNom} -`, { size: 14 });
  if (g?.mail) p.text(640, 725, g.mail, { size: 14 });

  // Intervention
  const top = 764;
  p.rect(L, top, R - L, 470, { stroke: "#555" });
  p.text(584, top + 17, "INTERVENTION", {
    size: 15,
    bold: true,
    anchor: "middle",
  });
  p.text(55, top + 61, "DEMANDE :", { size: 13, bold: true });
  p.text(177, top + 61, categorieBatigere(wo.objet, communes), {
    size: 14,
    bold: true,
  });
  p.text(55, top + 87, "MOTIF :", { size: 13, bold: true });
  const motif = wo.locataire?.nom
    ? `Le locataire signale : ${(t?.constat ?? wo.objet).replace(/^./, (c) => c.toLowerCase())} Demande une intervention rapide.`
    : `Signalé par le gardien : ${(t?.constat ?? wo.objet).replace(/^./, (c) => c.toLowerCase())}`;
  p.para(177, top + 87, motif, 140, { size: 14 });
  p.text(58, top + 198, "COMPLEMENT", { size: 14, bold: true });
  p.text(58, top + 214, "TECHNIQUE :", { size: 14, bold: true });
  const comp = `Merci d'intervenir : ${wo.objet.charAt(0).toLowerCase()}${wo.objet.slice(1)}. ${t?.travaux ?? ""} Merci de nous retourner le bon signé.`;
  p.para(198, top + 214, comp, 135, { size: 14 });
  p.rect(760, top + 365, 369, 20, { stroke: "#555" });
  p.text(763, top + 381, "Montant estimatif des travaux:", {
    size: 14,
    bold: true,
  });
  p.text(1126, top + 381, "0,00 €TTC", { size: 14, bold: true, anchor: "end" });
  p.text(57, top + 416, "DISPONIBILITE CLIENT :", { size: 13, bold: true });
  p.text(58, top + 455, "CLÉS :", { size: 13, bold: true });
  p.text(391, top + 455, "GARDIEN :", { size: 14, bold: true });
  p.text(468, top + 455, "Voir avec le gardien de la résidence", { size: 14 });
  p.rect(L, top + 470, R - L, 26, { fill: gris });
  p.text(
    584,
    top + 489,
    "N'oubliez pas de programmer votre intervention dans votre espace fournisseur",
    { size: 14, anchor: "middle", fill: "#fff" },
  );

  // Signatures
  const s = 1277;
  p.rect(L, s, R - L, 184, { stroke: "#555" });
  p.text(257, s + 26, "Signature fournisseur", {
    size: 15,
    bold: true,
    anchor: "middle",
  });
  p.text(584, s + 26, "Date", { size: 15, anchor: "middle" });
  p.text(584, s + 70, "____/____/______", { size: 15, anchor: "middle" });
  p.text(911, s + 26, "Signature client", {
    size: 15,
    bold: true,
    anchor: "middle",
  });
  p.text(907, s + 104, "Votre problème est-il résolu ?", {
    size: 14,
    anchor: "middle",
  });
  p.rect(L, s + 140, 513, 44, { fill: gris });
  p.text(
    55,
    s + 160,
    "La réalisation de votre intervention est à signaler dans votre espace",
    { size: 14, fill: "#fff" },
  );
  p.text(55, s + 176, "fournisseur", { size: 14, fill: "#fff" });
  p.rect(618, s + 140, 513, 44, { fill: gris });
  p.text(
    636,
    s + 160,
    "Une enquête de satisfaction est à votre disposition sur votre espace",
    { size: 14, fill: "#fff" },
  );
  p.text(636, s + 176, "client", { size: 14, fill: "#fff" });
  p.text(1116, 1491, "Page 1/2", { size: 14, anchor: "end" });

  // Validation
  p.rect(71, 1560, 593, 55, { stroke: "#333" });
  p.rect(71, 1560, 593, 17, { fill: "#e4e4e4", stroke: "#333" });
  p.text(367, 1573, "VALIDATION", {
    size: 12,
    bold: true,
    anchor: "middle",
    mono: true,
  });
  p.text(
    76,
    1592,
    `Saisie :  ${dateFr(wo.dateEmission)} - 12h00m00  /  ${gNom}`,
    { size: 14, bold: true, mono: true },
  );
  p.text(
    76,
    1610,
    `Validé :  ${dateFr(wo.dateEmission)} - 12h05m59  /  ${gNom}`,
    { size: 14, bold: true, mono: true },
  );
  return p.svg();
}

/* ------------------------------------------------------------------ */

/** Copie du bon d'origine (image SVG) ; null si le bailleur n'a pas de modèle. */
export function bonModeleSvg(wo: WorkOrder, ctx: BonModeleCtx): string | null {
  if (wo.bailleur === "Erilia") return erilia(wo, ctx);
  if (wo.bailleur === "CDC Habitat") return cdc(wo, ctx);
  if (wo.bailleur === "Batigère") return batigere(wo, ctx);
  return null;
}
