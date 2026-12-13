/**
 * Lecture d'une « DT » (demande de travaux) Batigère.
 *
 * Repères :
 *   DT 2026-1805 …
 *   Travaux à réaliser entre le 06/10/2026 et le 03/11/2026
 *   LIEU DE L'INTERVENTION        FOURNISSEUR
 *   Esc : 06 | Etage : 00 | Porte : 0126
 *   AVENUE DES CIGALES
 *   06510 CARROS
 *   DEMANDE : Parking / garage / … ;  MOTIF : …
 *   Occupant / Locataire / Client : …   Tél …
 */
import { type Draft, guessLieuType, newDraft } from "./common";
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

const SELF_RE = /GAI+RAUT|METAL+ERIE|METTAL|\bSPM\b|PROVENCALE|06100 NICE/;

export function parseBatigere(doc: Doc, fileName?: string): Draft {
  const d = newDraft("Batigère");

  const num =
    doc.n.match(/\bDT\s*[:N°O]*\s*(20\d\d)\s?[-/ ]\s?(\d{2,6})\b/) ??
    (fileName
      ? norm(fileName).match(/DT[\s_-]*(20\d\d)[\s_-]+(\d{2,6})/)
      : null);
  if (num) d.numeroBon = `DT${num[1]}-${num[2]}`;
  else d.warnings.push("Numéro de la DT illisible");

  // Période : « entre le 06/10/2026 et le 03/11/2026 »
  const entre = doc.n.match(
    /ENTRE LE\s*([0-9O./-]{8,10})\s*ET LE\s*([0-9O./-]{8,10})/,
  );
  const dates = entre ? findDates(`${entre[1]} ${entre[2]}`) : [];
  if (dates[0]) d.dateEmission = dates[0];
  if (dates[1]) d.dateEcheance = dates[1];
  if (!d.dateEmission) {
    const crea = doc.n.match(/CREATION DT[\s\S]{0,120}?(\d{2}\/\d{2}\/\d{4})/);
    if (crea) d.dateEmission = findDates(crea[1])[0];
  }

  // Lieu de l'intervention : rangées sous le titre (la colonne « Fournisseur » = SPM est ignorée)
  const lieuRow = doc.rows.findIndex((r) =>
    /LIEU DE L.?INTERVENTION|LIEU D.?INTERVENTION/.test(r.n),
  );
  if (lieuRow >= 0) {
    const complement: string[] = [];
    const ruePieces: string[] = [];
    for (const r of doc.rows.slice(lieuRow + 1, lieuRow + 8)) {
      // on coupe la partie « fournisseur » éventuellement collée sur la même ligne
      let t = r.text;
      const self = norm(t).search(
        /\b\d{1,3}\s+(AV|AVENUE)\s+DE\s+GAI+RAUT|STE PROVENCALE|\b06100 NICE\b/,
      );
      if (self > 0) t = t.slice(0, self);
      else if (self === 0) continue;
      t = trimJunk(t.split(/\s{2,}/)[0]);
      const n = norm(t);
      if (!t) continue;
      if (/^REF|MARCHE|BORDEREAU|MONTANT/.test(n)) break;
      const cp = extractCpVille(t);
      if (cp && !SELF_RE.test(n)) {
        d.adresse = {
          ...d.adresse,
          codePostal: cp.codePostal,
          ville: cp.ville,
        };
        break;
      }
      const esc = n.match(/ESC\s*:?\s*(\w+)/);
      const etg = n.match(/ETAGE\s*:?\s*(\d+)/);
      const porte = n.match(/PORTE\s*:?\s*(\w+)/);
      if (esc || etg || porte) {
        if (esc && esc[1] !== "00") complement.push(`Esc ${esc[1]}`);
        if (etg)
          complement.push(
            /^0+$/.test(etg[1]) ? "RDC" : `Étage ${Number(etg[1])}`,
          );
        if (porte)
          complement.push(`Porte ${porte[1].replace(/^0+(?=\d)/, "")}`);
        continue;
      }
      if (
        /\d|RUE|AVENUE|\bAV\b|\bBD\b|BOULEVARD|CHEMIN|ALLEE|IMPASSE|PLACE|ROUTE|RESIDENCE|TRAVERSE/.test(
          n,
        )
      ) {
        ruePieces.push(trimJunk(t.replace(/^-\s*/, "")));
      }
    }
    const rue = [
      ruePieces.map((p) => titleCase(p, { street: true })).join(" "),
      ...complement,
    ]
      .filter(Boolean)
      .join(", ");
    if (rue || d.adresse?.ville)
      d.adresse = { ...d.adresse, rue, ville: d.adresse?.ville ?? "" };
  }
  if (!d.adresse?.ville) d.warnings.push("Ville d'intervention illisible");

  // Objet : MOTIF, sinon DEMANDE, sinon l'objet du mail « DT 2026-1805 — … »
  const after = (label: string) =>
    trimJunk(
      doc.fullText.match(new RegExp(`${label}\\s*:\\s*([^\\n|]+)`, "i"))?.[1] ??
        "",
    );
  const demande = after("DEMANDE");
  const titre = doc.fullText.match(
    /DT\s*20\d\d\s?-\s?\d+\s*[-—–]+\s*([^\n]+(?:\n[^\n]+)?)/,
  );
  const objet =
    after("MOTIF") ||
    demande ||
    (titre ? trimJunk(titre[1].replace(/\n/g, " ")) : "");
  if (objet) d.objet = objet.charAt(0).toUpperCase() + objet.slice(1);
  else d.warnings.push("Objet de l'intervention illisible");

  // Occupant
  const occ = doc.n.match(/(?:OCCUPANT|LOCATAIRE|CLIENT)\s*:\s*([^\n|]{3,50})/);
  if (occ && CIVILITY_RE.test(occ[1])) {
    const phones = findPhones(
      doc.rowOf(doc.findLabel(["OCCUPANT", "LOCATAIRE", "CLIENT"])!.line).text,
    );
    d.locataire = {
      nom: formatPersonName(trimJunk(occ[1])),
      telephone: phones[0],
    };
  }

  d.lieuType = guessLieuType([d.objet, demande], Boolean(d.locataire));
  if (d.lieuType && d.lieuType !== "logement_occupe")
    d.locataire = d.locataire ?? null;
  return d;
}
