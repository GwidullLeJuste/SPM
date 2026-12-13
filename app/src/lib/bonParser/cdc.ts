/**
 * Lecture d'un « Bon de Commande » CDC Habitat.
 *
 * Repères :
 *   Bon de Commande  N° F01/Y00000  du 07/12/2026
 *   Travaux à réaliser entre le 07/12/2026 et le 09/12/2026
 *   Prestation Parties Privatives (ou Communes)
 *     RÉSIDENCE (code programme)            Occupant actuel : MME NOM Prénom (réf)
 *     NOM BAT 4  PLACE X
 *     06340 VILLE
 *     Appartement n°…, porte n°25, 02ème étage, Type 3      Portable : 06 …
 *   Prestation | P.U.HT | Quantité | …
 *     code programme / désignation (code BPU) / description … Délai d'intervention : sous 48 heures.
 *     Condition d'intervention : logement occupé.
 */
import type { LieuType } from "@/types/models";

import { type Draft, guessLieuType, newDraft } from "./common";
import type { Doc } from "./layout";
import {
  extractCpVille,
  findDates,
  findPhones,
  formatPersonName,
  norm,
  titleCase,
  trimJunk,
} from "./normalize";

/** Coupe la colonne de droite (occupant, téléphone) collée sur la même ligne. */
const RIGHT_COL =
  /\s*\b(OCCUPANT|PORTABLE|MOBILE|T[EÉ]L[EÉ]?PHONE|T[EÉ]L)\b.*$/i;

/** « 02ème étage » → « Étage 2 », « 00 » → RDC */
function etage(s: string): string | undefined {
  const m = norm(s).match(
    /(\d{1,2})\s*(?:EME|E|ER|ERE)?\s*ETAGE|ETAGE\s*:?\s*(\d{1,2})|\b(RDC|REZ\W*DE\W*CHAUSSEE)\b/,
  );
  if (!m) return undefined;
  if (m[3]) return "RDC";
  const n = Number(m[1] ?? m[2]);
  return n === 0 ? "RDC" : `Étage ${n}`;
}

export function parseCdc(doc: Doc): Draft {
  const d = newDraft("CDC Habitat");
  const full = doc.n;

  // ----- N° et date du bon -----
  const num =
    full.match(
      /BON DE COMMANDE[\s\S]{0,40}?N\s*[°O0]?\s*:?\s*([A-Z0-9]{2,4}\s?\/\s?[A-Z0-9]{4,10})/,
    ) ?? full.match(/\b(F\d{2}\s?\/\s?[A-Z]\d{4,8})\b/);
  if (num) d.numeroBon = num[1].replace(/\s/g, "").replace(/^FO/, "F0");
  else d.warnings.push("Numéro du bon de commande illisible");
  const du = full.match(
    /BON DE COMMANDE[\s\S]{0,80}?\bDU\s*([0-9O]{2}[./-][0-9O]{2}[./-][0-9O]{4})/,
  );
  if (du) d.dateEmission = findDates(du[1].replace(/O/g, "0"))[0];

  // ----- Période : « entre le … et le … » -----
  const entre = full.match(
    /ENTRE LE\s*([0-9O./-]{8,10})\s*ET LE\s*([0-9O./-]{8,10})/,
  );
  if (entre) {
    const dates = findDates(`${entre[1]} ${entre[2]}`.replace(/O/g, "0"));
    if (!d.dateEmission && dates[0]) d.dateEmission = dates[0];
    if (dates[1]) d.dateEcheance = dates[1];
  }
  // « Travaux à réaliser pour le 13/11/2026 »
  const pour = full.match(
    /REALISER\s*POUR LE\s*([0-9O]{2}[./-][0-9O]{2}[./-][0-9O]{4})/,
  );
  if (!d.dateEcheance && pour)
    d.dateEcheance = findDates(pour[1].replace(/O/g, "0"))[0];

  // ----- Lieu : bloc « Prestation Parties Privatives / Communes » -----
  let start = doc.rows.findIndex((r) =>
    /PRESTATIONS?\s+PARTIES?\s+(PRIVATIVES?|COMMUNES?)/.test(r.n),
  );
  if (start < 0) {
    // Titre sur fond gris parfois perdu à l'OCR : on repart de la ligne « Occupant actuel »
    // ou de celle qui porte le code programme « (0F01-…) »
    const anchor = doc.rows.findIndex((r) =>
      /OCCUPANT ACTUEL|\(\s*[0O]F\d{2}-/.test(r.n),
    );
    if (anchor >= 0) start = anchor - 1;
  }
  const communes = start >= 0 && /PARTIES?\s+COMMUNES?/.test(doc.rows[start].n);
  const table = doc.rows.findIndex(
    (r, i) =>
      i > start &&
      /^PRESTATION\b/.test(r.n) &&
      /P\.?\s?U|QUANTITE|MONTANT/.test(r.n),
  );
  const zone =
    start >= 0
      ? doc.rows.slice(start + 1, table > start ? table : start + 8)
      : [];

  const ruePieces: string[] = [];
  const complement: string[] = [];
  for (const r of zone) {
    // Occupant et téléphone (colonne de droite)
    const occ = r.text.match(
      /OCCUPANT(?:\s+ACTUEL)?\s*:?\s*(.+?)(?:\s*\(.*)?$/i,
    );
    if (occ && !d.locataire) {
      const nom = trimJunk(occ[1].split(/\s{2,}/)[0]);
      if (nom.length > 2) d.locataire = { nom: formatPersonName(nom) };
    }
    // le portable en priorité, sinon le premier n° après « Tél »
    const after = (re: RegExp) => {
      const i = r.text.search(re);
      return i >= 0 ? findPhones(r.text.slice(i))[0] : undefined;
    };
    const tel = after(/PORTABLE|MOBILE/i) ?? after(/T[EÉ]L/i);
    if (/PORTABLE|MOBILE|T[EÉ]L/i.test(r.text) && tel) {
      d.locataire = {
        nom: d.locataire?.nom ?? "",
        telephone: d.locataire?.telephone ?? tel,
      };
    }

    const left = trimJunk(r.text.replace(RIGHT_COL, "").split(/\s{3,}/)[0]);
    const n = norm(left);
    if (!left || /^(ADRESSE|CONTACT|MAIL|MARCHE)/.test(n)) continue;
    const cp = extractCpVille(left);
    if (cp && !d.adresse?.ville && cp.index < 3) {
      d.adresse = { ...d.adresse, codePostal: cp.codePostal, ville: cp.ville };
      continue;
    }
    if (
      /\b(APPARTEMENT|APPT|LOGEMENT|PORTE|ETAGE|LOCAL|CAVE|GARAGE|PARKING)\b/.test(
        n,
      ) &&
      /\d/.test(n)
    ) {
      const porte = n.match(/PORTE\s*N?\s*[°O]?\s*(\w+)/);
      if (porte) complement.push(`Porte ${porte[1].replace(/^0+(?=\d)/, "")}`);
      const e = etage(left);
      if (e) complement.push(e);
      if (!porte && !e) complement.push(titleCase(left));
      continue;
    }
    if (!d.residence && /\([^)]*\d[^)]*\)/.test(left)) {
      // « LA CONDAMINE 1 ET 2 (0F01-893C-01-04) » : nom de la résidence + code programme
      d.residence = titleCase(trimJunk(left.replace(/\(.*$/, "")));
      continue;
    }
    if (!d.adresse?.ville) ruePieces.push(left);
  }

  // « LES PINS BAT 4 PLACE X » → bâtiment + voie
  let rue = "";
  for (const p of ruePieces) {
    const m = p.match(
      /^(.*?)\s*\bBAT(?:IMENT)?\.?\s*([A-Z0-9]{1,3})\b\s*(.*)$/i,
    );
    if (m) {
      if (m[3]) rue = rue || titleCase(trimJunk(m[3]), { street: true });
      complement.unshift(
        trimJunk(
          `${m[1] ? titleCase(m[1]) + " " : ""}Bât ${m[2].toUpperCase()}`,
        ),
      );
    } else if (!rue) rue = titleCase(p, { street: true });
    else complement.unshift(titleCase(p));
  }
  if (!d.residence && ruePieces.length > 1 && !/\d/.test(ruePieces[0]))
    d.residence = titleCase(ruePieces[0]);
  const fullRue = [rue, ...complement].filter(Boolean).join(", ");
  if (fullRue) d.adresse = { ...d.adresse, rue: fullRue };
  if (!d.adresse?.ville) d.warnings.push("Adresse d’intervention illisible");
  if (d.locataire && !d.locataire.nom) d.locataire = undefined;

  // ----- Remarque du gestionnaire (« - révision 2 volets, salon cuisine ») -----
  // entre la ligne « Marché / Référence » (et les coordonnées SPM à droite) et le bloc du lieu
  let remarque = "";
  const marche = doc.rows.findLastIndex(
    (r, i) => i < start && /REALISER|MARCHE\s*N/.test(r.n),
  );
  if (marche >= 0 && start > marche) {
    const parts: string[] = [];
    for (const r of doc.rows.slice(marche + 1, start)) {
      const t = trimJunk(
        r.text
          .replace(
            /\s*\b(MAIL|T[EÉ]L|PORTABLE|MARCH[EÉ]|R[EÉ]F[EÉ]RENCE)(?![A-Za-z]).*$/i,
            "",
          )
          .split(/\s{3,}/)[0],
      );
      if (t && /[A-Za-z]{3}/.test(t)) parts.push(t);
    }
    remarque = parts
      .join(" ")
      .replace(/\s+([,.;])/g, "$1")
      .replace(/([,;])(?=\S)/g, "$1 ");
  }

  // ----- Objet : remarque, sinon description de la prestation, sinon sa désignation -----
  const lines = table >= 0 ? doc.rows.slice(table + 1, table + 12) : [];
  let designation = "";
  const desc: string[] = [];
  for (const r of lines) {
    if (
      /^(TOTAL|VIREMENTS?|PAIEMENT|CDC HABITAT SOCIAL ATTESTE|SIGNATAIRE)/.test(
        r.n,
      )
    )
      break;
    const t = trimJunk(r.text.replace(/\s+\d[\d\s]*[,.]\d{2}\b.*$/, ""));
    if (!t) continue;
    if (/^[0O]F\d{2}-/.test(r.n)) continue; // code programme
    if (!designation && /\([A-Z]{2,4}\d{2,4}\)/.test(r.n)) {
      designation = t.replace(/\s*\([A-Z]{2,4}\d{2,4}\)\s*$/i, "");
      continue;
    }
    desc.push(t);
  }
  const description = desc.join(" ");
  const cut = description.search(
    /D[ée]lai\s*d.?\s*i\s*n\s*t\s*e\s*r\s*v\s*e\s*n\s*t\s*i\s*o\s*n|Condition\s*d.?\s*intervention/i,
  );
  const travaux = trimJunk(
    (cut >= 0 ? description.slice(0, cut) : description)
      .replace(/([a-zé)])([A-Z])/g, "$1. $2")
      .replace(/[\s.]+$/, ""),
  );
  d.objet =
    remarque.length > 5
      ? remarque.charAt(0).toUpperCase() + remarque.slice(1)
      : travaux.length > 5
        ? travaux
        : designation
          ? titleCase(designation)
          : undefined;
  if (!d.objet) d.warnings.push("Objet de l’intervention non trouvé");

  // ----- Délai : « sous 48 heures » / « sous 8 jours » -----
  const delai = norm(description).match(
    /DELAI\s*D.?\s*I\s*N\s*T\s*E\s*R\s*V\s*E\s*N\s*T\s*I\s*O\s*N\s*:?\s*SOUS\s*(\d{1,3})\s*(H|HEURES?|J|JOURS?)\b/,
  );
  if (delai) {
    const v = Number(delai[1]);
    d.delaiJours = delai[2].startsWith("H")
      ? Math.max(1, Math.ceil(v / 24))
      : v;
  }

  // ----- Type de lieu : « Condition d'intervention : logement occupé / vacant » -----
  const cond = norm(description).match(
    /CONDITION\s*D.?\s*INTERVENTION\s*:?\s*([A-Z ]{4,30})/,
  );
  let lieu: LieuType | undefined;
  if (communes) lieu = "parties_communes";
  else if (cond && /VACANT|VIDE|LIBRE/.test(cond[1])) lieu = "logement_vide";
  else if (cond && /OCCUPE/.test(cond[1])) lieu = "logement_occupe";
  // Un locataire nommé : logement occupé
  d.lieuType = d.locataire?.nom
    ? "logement_occupe"
    : (lieu ?? guessLieuType([d.objet, designation], false));
  return d;
}
