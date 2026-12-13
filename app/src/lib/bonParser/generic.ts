/**
 * Lecture « au mieux » d'un bon d'un autre bailleur (CDC Habitat, Côte d'Azur Habitat,
 * Métropole Nice…) : numéro, adresse, occupant, téléphone, objet, dates, à partir des libellés usuels.
 */
import {
  type Draft,
  guessLieuType,
  newDraft,
  splitAddressBlock,
} from "./common";
import type { Doc } from "./layout";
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

const SELF_RE = /GAIRAUT|METALLERIE|METTALERIE|\bSPM\b/;

export function parseGeneric(
  doc: Doc,
  bailleur: string | undefined,
  fileName?: string,
): Draft {
  const d = newDraft(bailleur);

  // Numéro : « Bon de commande / Ordre de service / Bon de travaux / Demande n° XXX »
  const num =
    doc.n.match(
      /(?:BON DE (?:COMMANDE|TRAVAUX)|ORDRE DE SERVICE|O\.?S\.?|DEMANDE(?: D.INTERVENTION)?|INTERVENTION|COMMANDE)\s*(?:N[°O]|NO|NUMERO)\s*:?\s*([A-Z]{0,4}[-\s]?\d[\d\s/-]{3,16}\d)/,
    ) ??
    doc.n.match(/\bN[°O]\s*:?\s*([A-Z]{0,4}[-\s]?\d[\d/-]{4,14})/) ??
    (fileName
      ? norm(fileName).match(/([A-Z]{1,4}[\s_-]?\d{2,4}[\s_-]?\d{3,7})/)
      : null);
  if (num) d.numeroBon = num[1].replace(/\s+/g, " ").trim();
  else d.warnings.push("Numéro du bon illisible");

  // Adresse : libellé « Adresse / Lieu d'intervention / Localisation », sinon premier CP qui n'est pas SPM
  const label = doc.findLabel([
    "LIEU D'INTERVENTION",
    "ADRESSE DU LOGEMENT",
    "ADRESSE INTERVENTION",
    "LOCALISATION",
    "ADRESSE",
  ]);
  if (label) {
    const items = [
      label.rest,
      ...doc.below(label.line, { maxRows: 4, slack: 200 }).map((l) => l.text),
    ].filter((t) => t && !SELF_RE.test(norm(t)));
    const a = splitAddressBlock(items);
    if (a.ville)
      d.adresse = {
        rue: a.rue ? titleCase(a.rue, { street: true }) : "",
        codePostal: a.codePostal,
        ville: a.ville,
      };
    if (a.occupant) d.locataire = { nom: formatPersonName(a.occupant) };
  }
  if (!d.adresse?.ville) {
    const rows = doc.rows.filter((r) => !SELF_RE.test(r.n));
    for (let k = rows.length > 6 ? 4 : 0; k < rows.length; k++) {
      const cp = extractCpVille(rows[k].text);
      if (cp) {
        const prev = rows[k - 1]?.text.split(/\s{2,}/).pop() ?? "";
        d.adresse = {
          rue: titleCase(trimJunk(prev), { street: true }),
          codePostal: cp.codePostal,
          ville: cp.ville,
        };
        break;
      }
    }
  }
  if (!d.adresse?.ville) d.warnings.push("Ville d'intervention illisible");

  // Résidence
  const res = doc.n.match(
    /(?:RESIDENCE|PROGRAMME|GROUPE|ENSEMBLE IMMOBILIER)\s*:?\s*(?:\d{1,5}\s+)?([A-Z][A-Z' -]{2,40})/,
  );
  if (res) d.residence = titleCase(trimJunk(res[1].split(/\s{2,}/)[0]));

  // Occupant
  if (!d.locataire) {
    const occ = doc.n.match(
      /(?:OCCUPANT|LOCATAIRE|RESIDENT|CLIENT|NOM)\s*:?\s*((?:MME|MR|M\.|MONSIEUR|MADAME|MLLE)\s[^\n]{2,40})/,
    );
    if (occ && CIVILITY_RE.test(occ[1]))
      d.locataire = {
        nom: formatPersonName(trimJunk(occ[1].split(/\s{2,}|\bTEL/)[0])),
      };
  }
  if (d.locataire) {
    const telRow = doc.rows.find(
      (r) =>
        /\b(TEL|PORTABLE|MOBILE)\b/.test(r.n) &&
        !SELF_RE.test(r.n) &&
        !/AGENCE|FAX|EMETTEUR|GESTIONNAIRE/.test(r.n),
    );
    d.locataire.telephone = telRow ? findPhones(telRow.text)[0] : undefined;
  }

  // Objet
  const objet = doc.fullText.match(
    /(?:OBJET|MOTIF|NATURE DES TRAVAUX|DESCRIPTION|TRAVAUX [AÀ] R[EÉ]ALISER|D[EÉ]SIGNATION)\s*:?\s*([^\n]{4,200})/i,
  );
  if (objet) {
    const t = trimJunk(objet[1]);
    d.objet = t.charAt(0).toUpperCase() + t.slice(1);
  } else d.warnings.push("Objet de l'intervention illisible");

  // Dates et délai
  const delai = doc.n.match(
    /DELAI(?: D.?EXECUTION| D.?INTERVENTION)?\s*:?\s*(\d{1,3})\s*J/,
  );
  if (delai) d.delaiJours = Number(delai[1]);
  const emis = doc.n.match(
    /(?:DATE D.?EMISSION|EMIS LE|DATE DE CREATION|DATE DE LA DEMANDE|DATE)\s*:?\s*([0-9O./-]{8,10})/,
  );
  if (emis) d.dateEmission = findDates(emis[1])[0];
  const avant = doc.n.match(
    /(?:A REALISER AVANT LE|AVANT LE|DATE LIMITE|ECHEANCE)\s*:?\s*([0-9O./-]{8,10})/,
  );
  if (avant) d.dateEcheance = findDates(avant[1])[0];
  if (!d.dateEmission) d.dateEmission = findDates(doc.fullText)[0];

  d.lieuType = guessLieuType([d.objet], Boolean(d.locataire));
  if (d.lieuType && d.lieuType !== "logement_occupe")
    d.locataire = d.locataire ?? null;
  return d;
}
