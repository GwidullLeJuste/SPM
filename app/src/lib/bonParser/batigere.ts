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
 *
 * Autre modèle (agence PACA) :
 *   DEMANDE DE TRAVAUX 2025 - 1290
 *   Travaux à réaliser entre le 01/07/2025 et le 29/07/2025
 *   LIEU DE L'INTERVENTION : M DUPONT JEAN / Ens:0003\Eta:02\Porte C023 / 29 RUE … / 06300 NICE
 *   Tél portable : 06 …   Demandeur : M DUPONT JEAN
 *   DEMANDE : … ; MOTIF : (réclamation du locataire) ; COMPLEMENT TECHNIQUE : (travail à faire)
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
    doc.n.match(
      /DEMANDE DE TRAVAUX[\s\S]{0,40}?\b(20\d\d)\s?[-/]\s?(\d{2,6})\b/,
    ) ??
    doc.n.match(/\bDT\s*[:N°O]*\s*(20\d\d)\s?[-/ ]\s?(\d{2,6})\b/) ??
    (fileName
      ? norm(fileName).match(/DT[\s_-]*(20\d\d)[\s_-]+(\d{2,6})/)
      : null);
  if (num) d.numeroBon = `DT${num[1]}-${num[2]}`;
  else d.warnings.push("Numéro de la DT illisible");

  // Période : « entre le 06/10/2026 et le 03/11/2026 »
  // (sur la photo, « entre le » peut être sur la ligne au-dessus des dates)
  const entre =
    doc.n.match(/ENTRE LE\s*([0-9O./-]{8,10})\s*ET LE\s*([0-9O./-]{8,10})/) ??
    (/ENTRE LE/.test(doc.n)
      ? doc.n.match(
          /([0-9O]{2}\/[0-9O]{2}\/[0-9O]{4})\s*ET LE\s*([0-9O./-]{8,10})/,
        )
      : null);
  const dates = entre ? findDates(`${entre[1]} ${entre[2]}`) : [];
  if (dates[0]) d.dateEmission = dates[0];
  if (dates[1]) d.dateEcheance = dates[1];
  if (!d.dateEmission) {
    const crea = doc.n.match(/CREATION DT[\s\S]{0,120}?(\d{2}\/\d{2}\/\d{4})/);
    if (crea) d.dateEmission = findDates(crea[1])[0];
  }
  if (!d.dateEmission) {
    // cadre « VALIDATION » en bas : « Validé : 01/07/2025 - 12h05 » (pas « Saisie le » = date de l'appel)
    const val = doc.n.match(
      /(?:VALIDE|SAISIE)\s*:\s*([0-9O]{2}\/[0-9O]{2}\/[0-9O]{4})/,
    );
    if (val) d.dateEmission = findDates(val[1])[0];
  }
  if (!d.dateEmission) d.warnings.push("Date de la DT illisible");

  // Lieu de l'intervention : rangées sous le titre (la colonne « Fournisseur » = SPM est ignorée)
  const lieuRow = doc.rows.findIndex((r) =>
    /LIEU DE L.?INTERVENTION|LIEU D.?INTERVENTION/.test(r.n),
  );
  if (lieuRow >= 0) {
    const complement: string[] = [];
    const ruePieces: string[] = [];
    let occupant = "";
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
      if (!occupant && !ruePieces.length && CIVILITY_RE.test(t)) {
        occupant = t;
        continue;
      }
      const esc = n.match(/ESC\s*:?\s*(\w+)/);
      const etg = n.match(/(?:^|[^A-Z])ETA(?:GE)?\s*:?\s*(\d+)/);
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
    if (occupant) {
      // téléphone : « Tél portable », sinon « Tél personnel », dans le bloc du lieu
      const tels: { kind: string; tel: string }[] = [];
      for (const r of doc.rows.slice(lieuRow + 1, lieuRow + 14)) {
        const m = r.text.match(
          /T[EÉ]L\.?\s*(PORTABLE|PERSONNEL|BUREAU)\s*:?(.*)/i,
        );
        const v = m?.[2].split(/R[EÉ]F|BORDEREAU|MONTANT|MARCH/i)[0];
        const tel = v ? findPhones(v)[0] : undefined;
        if (m && tel) tels.push({ kind: norm(m[1]), tel });
      }
      const tel =
        tels.find((x) => x.kind === "PORTABLE") ??
        tels.find((x) => x.kind === "PERSONNEL") ??
        tels[0];
      d.locataire = { nom: formatPersonName(occupant), telephone: tel?.tel };
    }
  }
  if (!d.adresse?.ville) d.warnings.push("Ville d'intervention illisible");

  // Objet : MOTIF, sinon DEMANDE, sinon l'objet du mail « DT 2026-1805 — … »
  const after = (label: string) =>
    trimJunk(
      doc.fullText.match(new RegExp(`${label}\\s*:\\s*([^\\n|]+)`, "i"))?.[1] ??
        "",
    );
  // « COMPLEMENT TECHNIQUE » : ce que le bailleur demande de faire (sur plusieurs lignes)
  const complementTech = (() => {
    const i = doc.rows.findIndex((r) => /COMPLEMENT/.test(r.n));
    if (i < 0) return "";
    const parts: string[] = [];
    for (const r of doc.rows.slice(i, i + 8)) {
      if (
        parts.length &&
        /MONTANT ESTIMATIF|DISPONIBILITE|^CLES|GARDIEN|SIGNATURE|N.?OUBLIEZ/.test(
          r.n,
        )
      )
        break;
      const t = r.text
        .replace(/COMPL[EÉ]MENT\s*(TECHNIQUE)?\s*:?/i, "")
        .replace(/^\s*TECHNIQUE\s*:?/i, "")
        .split(/MONTANT ESTIMATIF/i)[0];
      if (trimJunk(t)) parts.push(trimJunk(t));
    }
    return parts.join(" ");
  })();
  const demande = after("DEMANDE");
  const titre = doc.fullText.match(
    /DT\s*20\d\d\s?-\s?\d+\s*[-—–]+\s*([^\n]+(?:\n[^\n]+)?)/,
  );
  const objet =
    complementTech ||
    after("MOTIF") ||
    demande ||
    (titre ? trimJunk(titre[1].replace(/\n/g, " ")) : "");
  if (objet) d.objet = objet.charAt(0).toUpperCase() + objet.slice(1);
  else d.warnings.push("Objet de l'intervention illisible");

  // Occupant (s'il n'est pas déjà en tête du lieu de l'intervention)
  const occ = doc.n.match(/(?:OCCUPANT|LOCATAIRE|CLIENT)\s*:\s*([^\n|]{3,50})/);
  if (!d.locataire && occ && CIVILITY_RE.test(occ[1])) {
    const phones = findPhones(
      doc.rowOf(doc.findLabel(["OCCUPANT", "LOCATAIRE", "CLIENT"])!.line).text,
    );
    d.locataire = {
      nom: formatPersonName(trimJunk(occ[1])),
      telephone: phones[0],
    };
  }

  // Un locataire nommé (même pour son box ou son garage) : logement occupé
  d.lieuType = d.locataire
    ? "logement_occupe"
    : guessLieuType([d.objet, demande], false);
  if (d.lieuType && d.lieuType !== "logement_occupe")
    d.locataire = d.locataire ?? null;
  return d;
}
