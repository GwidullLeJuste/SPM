/**
 * Lecture d'un « BON DE TRAVAUX » Erilia (PDF texte ou scan lu par OCR).
 *
 * Repères de la mise en page :
 *   BON DE TRAVAUX  N° 2026 124020
 *   SERVICE  AGENCE …   ÉMETTEUR NOM PRENOM   Tél …
 *   LOCALISATION  (occupant éventuel)   ADRESSE  6 AVENUE …
 *   Programme 58  LES LOGIS DE LA MER          06800 CAGNES SUR MER
 *   Tranche … Ensemble A  Escalier 00  Étage 04
 *   Logement 24  Module E…                      Tél. personnel / mobile …
 *   Commentaire : …
 *   DÉLAI D'EXÉCUTION 5 JOURS   PÉRIODE DU 26-10-2026 AU 30-10-2026
 *   ARTICLE  DÉSIGNATION …
 */
import { type Draft, guessLieuType, joinUnique, newDraft } from "./common";
import type { Doc, DocLine } from "./layout";
import {
  CIVILITY_RE,
  extractCpVille,
  findDates,
  findPhones,
  formatPersonName,
  norm,
  titleCase,
  trimJunk,
} from "./normalize";

/** Adresse de SPM (destinataire) : jamais l'adresse d'intervention. */
const SELF_RE = /GAI+RAUT|METAL+ERIE|METTAL|\bSPM\b|PROVENCALE/;

function numero(doc: Doc, fileName?: string): string | undefined {
  const m =
    (fileName ? norm(fileName).match(/(20\d\d)[\s_-]?(\d{6})(?!\d)/) : null) ??
    doc.n.match(/BON DE TRAVAUX[^\n]{0,40}?(20\d\d)\s?(\d{6})(?!\d)/) ??
    doc.n.match(/\bN\D{0,3}(20\d\d)\s(\d{6})(?!\d)/);
  return m ? `BT ${m[1]} ${m[2]}` : undefined;
}

/** Valeur « Ensemble » : BATA → A, BAT2 → 2, BAT → rien. */
function cleanBat(v: string | undefined): string | undefined {
  if (!v) return undefined;
  const t = v.replace(/^BAT/, "");
  return t || undefined;
}

/** Texte en majuscules (commentaire libre du gestionnaire), pas une désignation du BPU. */
function isUpperFreeText(t: string): boolean {
  const letters = t.replace(/[^A-Za-zÀ-ÿ]/g, "");
  if (letters.length < 8) return false;
  const upper = letters.replace(/[^A-ZÀ-Ý]/g, "").length;
  return upper / letters.length > 0.8;
}

/** Ligne (texte d'une colonne) commençant par un libellé, avec le reste. */
function labelled(
  doc: Doc,
  re: RegExp,
  from = 0,
): { line: DocLine; rest: string } | undefined {
  for (const l of doc.lines) {
    if (l.i < from) continue;
    const m = l.n.match(re);
    if (m && m.index !== undefined && m.index <= 3)
      return { line: l, rest: trimJunk(l.text.slice(m.index + m[0].length)) };
  }
  return undefined;
}

export function parseErilia(doc: Doc, fileName?: string): Draft {
  const d = newDraft("Erilia");
  d.numeroBon = numero(doc, fileName);
  if (!d.numeroBon) d.warnings.push("Numéro du bon illisible");

  // ----- Service / émetteur (gestionnaire) -----
  const serviceRow = doc.rows.find(
    (r) => /\bSERVICE\b/.test(r.n) && /EMETTEUR|AGENCE/.test(r.n),
  );
  const emetteur = labelled(doc, /EMETTEUR\s*/);
  const emetteurPhones = findPhones(
    emetteur ? doc.rowOf(emetteur.line).text : (serviceRow?.text ?? ""),
  );

  // ----- Zone d'adresse : entre la ligne SERVICE et le tableau des articles -----
  // En-tête (agence, SPM, marché, Récl. Tech., fax) : jamais l'adresse d'intervention
  let headerEnd = -1;
  doc.rows.slice(0, 30).forEach((r) => {
    if (/\bFAX\b|RECL\.? ?TECH|^OBJET\b|PROVENANCE|MARCHE N/.test(r.n))
      headerEnd = r.i;
  });
  const startRow = Math.max(
    headerEnd + 1,
    serviceRow
      ? serviceRow.i + 1
      : Math.max(
          0,
          doc.rows.findIndex((r) => /LOCALISATION|ADRESSE\s+\d/.test(r.n)),
        ),
  );
  let endRow = doc.rows.findIndex(
    (r, i) =>
      i > startRow &&
      /DELAI D.?EXECUTION|^ARTICLE|\bARTICLE\b.*\bUNITE\b|COMMENTAIRE/.test(
        r.n,
      ),
  );
  if (endRow < 0) endRow = Math.min(doc.rows.length, startRow + 8);
  const zone = doc.rows.slice(startRow, endRow);

  // Code postal + ville d'intervention (pas celui de SPM ni de l'agence)
  let cpRow = -1;
  for (const r of zone) {
    for (const l of r.lines) {
      if (SELF_RE.test(l.n)) continue;
      const cp = extractCpVille(l.text);
      if (cp && !/^(06100 NICE)$/.test(`${cp.codePostal} ${norm(cp.ville)}`)) {
        d.adresse = { codePostal: cp.codePostal, ville: cp.ville };
        cpRow = r.i;
        // Rue : libellé ADRESSE, sinon la ligne au-dessus dans la même colonne
        const adr = labelled(doc, /ADRESSE\s*/, zone[0]?.lines[0]?.i ?? 0);
        let rue = adr && adr.line.row < r.i + 1 ? adr.rest : "";
        if (!rue) {
          const above =
            doc.rows[r.i - 1]?.lines.filter(
              (o) => o.x + o.w > l.x - doc.lineHeight * 2 && !SELF_RE.test(o.n),
            ) ?? [];
          rue = trimJunk(
            above
              .map((o) => o.text)
              .join(" ")
              .replace(/^.*?ADRESSE\s*/i, ""),
          );
        }
        // Une ligne OCR peut coller programme et rue : on garde la partie qui ressemble à une voie
        const street = rue.match(
          /\d+\s*(?:(?:BIS|TER)\s+)?(?:RUE|AV|AVENUE|BD|BOULEVARD|CHEMIN|IMPASSE|ALLEE|ALLÉE|PLACE|ROUTE|TRAVERSE|QUAI|SQUARE|MONTEE|MONTÉE|COURS|PROMENADE)\b.*$/i,
        );
        if (street) rue = street[0];
        // « 8IMPASSE » : l'OCR a collé le numéro à la voie
        rue = rue.replace(/^(\d+)(?=[A-Z]{2,})/i, "$1 ");
        if (rue && CIVILITY_RE.test(rue)) {
          // l'OCR a pris le nom de l'occupant pour la rue
          d.locataire = { nom: formatPersonName(rue) };
          rue = "";
        }
        if (rue) d.adresse.rue = titleCase(rue, { street: true });
        break;
      }
    }
    if (cpRow >= 0) break;
  }
  if (!d.adresse?.ville) d.warnings.push("Ville d'intervention illisible");

  // ----- Programme = résidence -----
  const prog = labelled(doc, /PROGRAM+E\s*/, zone[0]?.lines[0]?.i ?? 0);
  if (prog) {
    // « 77 LES JARDINS » ; l'OCR peut mettre le nom à part (même rangée) ou coller la ville
    let rest = prog.rest;
    if (/^\d*$/.test(rest.trim()))
      rest = `${rest} ${doc.rightOf(prog.line)[0]?.text ?? ""}`;
    rest = rest.replace(/\s+(?:0[1-9]|[1-8]\d|9[0-8])\s?\d{3}\s+[A-Z].*$/i, "");
    const m = rest.trim().match(/^(?:\d{1,5}\s+)?(.+)$/);
    const name = m ? trimJunk(m[1]) : "";
    let resName = name.split(/\s{2,}/)[0];
    const streetIdx = resName.search(
      /\s\d+\s*(?:(?:BIS|TER)\s+)?(RUE|AV|AVENUE|BD|BOULEVARD|CHEMIN|IMPASSE|ALLEE|ALLÉE|PLACE|ROUTE|TRAVERSE|QUAI|SQUARE|MONTEE|COURS|PROMENADE)\b/i,
    );
    if (streetIdx > 0) {
      if (!d.adresse?.rue)
        d.adresse = {
          ...d.adresse,
          ville: d.adresse?.ville ?? "",
          rue: titleCase(
            resName.slice(streetIdx + 1).replace(/^(\d+)(?=[A-Z]{2,})/i, "$1 "),
            { street: true },
          ),
        };
      resName = resName.slice(0, streetIdx);
    }
    resName = resName.replace(/^R[EÉ]SIDENCE\s+/i, "");
    if (resName && !extractCpVille(resName)) d.residence = titleCase(resName);
  }

  // ----- Bâtiment / escalier / étage / logement → complément d'adresse -----
  const zoneText = zone.map((r) => r.n).join("\n");
  const pick = (re: RegExp) => {
    const m = zoneText.match(re);
    const v = m?.[1]?.trim();
    return v &&
      /[A-Z0-9]/.test(v) &&
      !/^(MODULE|ESCALIER|ETAGE|LOGEMENT|TEL)$/.test(v)
      ? v
      : undefined;
  };
  const bat = cleanBat(pick(/ENSEMBLE\s+([A-Z0-9]{1,4})\b/));
  const esc = pick(/ESCALIER\s+([A-Z0-9]{1,3})\b/);
  const etage = pick(/ETAGE\s+(\d{1,2})\b/);
  const lgt = pick(/LOGEMENT\s+(\d{1,5}[A-Z]?)\b/);
  // Module : référence Erilia du logement (ex. E10000147L), avec au moins un chiffre
  const mod = pick(/MODULE\s+([A-Z0-9]{4,15})\b/);
  const module = mod && /\d/.test(mod) ? mod : undefined;
  const complement = [
    bat && `Bât ${bat}`,
    esc && esc !== "00" && `Esc ${esc}`,
    etage && (/^0+$/.test(etage) ? "RDC" : `Étage ${Number(etage)}`),
    lgt && `Apt ${lgt}`,
    module && `Module ${module}`,
  ]
    .filter(Boolean)
    .join(", ");
  if (complement)
    d.adresse = {
      ...d.adresse,
      rue: [d.adresse?.rue, complement].filter(Boolean).join(", "),
    };

  // ----- Occupant -----
  let occupant: string | undefined;
  for (const r of zone) {
    for (const l of r.lines) {
      // « LOCALISATION ADRESSE | M. OU MME … » quand l'OCR colle les deux colonnes
      const t = trimJunk(
        l.text
          .replace(/^.*?LOCALISATION\s*/i, "")
          .replace(/^\W*ADRESSE\W*/i, ""),
      );
      if (CIVILITY_RE.test(t) && !/EMETTEUR/.test(l.n)) {
        occupant = t.split(/\s{2,}|\s+ADRESSE\b/i)[0];
        break;
      }
    }
    if (occupant) break;
  }
  if (!occupant) {
    // Tableau « RÉFÉRENCES OCCUPANT » : « L0000000 NOM PRENOM »
    const m = doc.n.match(
      /\bL\d{6,8}\s+([A-Z][A-Z' -]{3,40}?)(?:\s{2,}|\s+MONTANT|\s+\d|$)/m,
    );
    if (m) occupant = m[1];
  }
  const tenantPhones = findPhones(
    zone
      .filter(
        (r) =>
          /TEL\.?\s*(PERSONNEL|MOBILE|PORTABLE|DOMICILE)/.test(r.n) ||
          /\bTEL\b/.test(r.n),
      )
      .map((r) => r.text)
      .join("\n"),
  ).filter((p) => !emetteurPhones.includes(p));
  if (!tenantPhones.length) {
    // Scan : le n° peut être séparé de son libellé → premier portable après l'en-tête,
    // hors gestionnaire
    const mobiles = findPhones(
      doc.rows
        .filter((r) => r.i > headerEnd && !/EMETTEUR|SERVICE|FAX/.test(r.n))
        .map((r) => r.text)
        .join("\n"),
    ).filter(
      (p) => /^0[67]/.test(p.replace(/\D/g, "")) && !emetteurPhones.includes(p),
    );
    tenantPhones.push(...mobiles);
  }
  if (occupant) {
    d.locataire = {
      nom: formatPersonName(trimJunk(occupant)),
      telephone: tenantPhones[0],
    };
  }

  // ----- Objet : commentaire, sinon désignations des articles -----
  const comRow = doc.rows.findIndex((r) =>
    /^COMMENTAIRE\b|\bCOMMENTAIRE\s*:/.test(r.n),
  );
  let commentaire = "";
  if (comRow >= 0) {
    const parts = [
      doc.rows[comRow].text.replace(/^.*?Commentaire\s*:?\s*/i, ""),
    ];
    for (let i = comRow + 1; i < Math.min(doc.rows.length, comRow + 3); i++) {
      const n = doc.rows[i].n;
      if (/RECLAMATION|DELAI|ARTICLE|PERIODE/.test(n)) break;
      parts.push(doc.rows[i].text);
    }
    commentaire = trimJunk(parts.join(" ").replace(/\s{2,}/g, " "));
  }
  // Bloc des articles : entre l'en-tête du tableau (ou la ligne « Réclamation n° ») et les totaux
  let artRow = doc.rows.findIndex(
    (r) => /DESIGNATION/.test(r.n) && /UNITE|QUANTITE|PRIX/.test(r.n),
  );
  if (artRow < 0) artRow = doc.rows.findIndex((r) => /RECLAMATION N/.test(r.n));
  if (artRow < 0) artRow = endRow - 1;
  const designations: string[] = [];
  const freeText: string[] = [];
  for (let i = artRow + 1; i < Math.min(doc.rows.length, artRow + 18); i++) {
    const r = doc.rows[i];
    if (/DESIGNATION|UNITE|QUANTITE/.test(r.n)) continue; // en-tête du tableau
    if (
      /TOTAL|AFFECTATION|STRUCTURE ET SCHEMA|[CG]ODES? STRUCTURE|T\.?V\.?A|BUDGET|MONTANT/.test(
        r.n,
      )
    )
      break;
    const raw = r.text.replace(/\s{2,}/g, " ");
    // « SE3-23 Fourniture et pose … FOR 1,00 40,00 44,00 » → texte sans code ni montants
    const t = trimJunk(
      raw
        .replace(/^[A-Z]{2,3}\d{1,2}(-?[A-Z0-9]{1,3})?\b/i, "")
        .replace(/\s+(FOR|U|ML|M2|H|ENS|FF)\s+\d+[,.]\d{2}.*$/i, "")
        .replace(/(\s+\d+[,.]\d{2}){1,4}\s*$/, ""),
    );
    if (t.length <= 3 || !/[a-zA-Z]{3}/.test(t) || /^[\d\s,.]+$/.test(t))
      continue;
    if (isUpperFreeText(t)) {
      if (!freeText.some((f) => norm(f) === norm(t))) freeText.push(t);
    } else if (!/^D[EÉ]PLACEMENT SUR SITE$/i.test(t)) designations.push(t);
  }
  const usable = (s: string) =>
    s.length > 3 &&
    findPhones(s).join("").replace(/\D/g, "").length <
      s.replace(/\D/g, "").length + 1 &&
    /[a-zA-Z]{4}/.test(s);
  const objet =
    (commentaire && usable(commentaire) ? commentaire : "") ||
    freeText.slice(0, 3).join(" ") ||
    joinUnique(designations.slice(0, 2), " – ");
  if (objet) d.objet = objet.charAt(0).toUpperCase() + objet.slice(1);
  else d.warnings.push("Objet de l'intervention illisible");

  // ----- Délai et période -----
  const delai = doc.n.match(/DELAI D.?EXECUTION\D{0,6}(\d{1,3})\s*JOURS?/);
  if (delai) d.delaiJours = Number(delai[1]);
  const periode = doc.n.match(
    /PERIODE DU\s*([0-9OD./-]{8,10})\s*AU\s*([0-9OD./-]{8,10})/,
  );
  const dates = periode ? findDates(`${periode[1]} ${periode[2]}`) : [];
  if (dates.length >= 1) d.dateEmission = dates[0];
  if (dates.length >= 2) d.dateEcheance = dates[1];

  // ----- Type de lieu -----
  d.lieuType = guessLieuType(
    [d.objet, designations.join(" ")],
    Boolean(d.locataire),
  );
  // Un locataire nommé : logement occupé (même si l'objet parle de porte d'entrée, box…)
  if (d.locataire?.nom) d.lieuType = "logement_occupe";
  if (!d.locataire && d.lieuType === "logement_occupe") d.lieuType = undefined;
  if (d.lieuType && d.lieuType !== "logement_occupe")
    d.locataire = d.locataire ?? null;

  return d;
}
