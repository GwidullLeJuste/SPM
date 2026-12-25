// Copie générée depuis app/src par functions/scripts/partage.js : ne pas modifier ici.
/**
 * Choix du BPU pour une attestation et recherche des pièces / prestations.
 * Erilia : nouveau BPU (2027) partout, sauf l'Agence Azur Esterel (ancien BPU).
 */
import type { Bpu, BpuLine, Contact, ReportLine } from "./models";

import { normalizeSearch } from "./annuaire";

/** Agence citée dans la fiche résidence (« Erilia Agence Cannes · … » → « Cannes »). */
export function agenceOf(
  residence: Pick<Contact, "sub"> | null | undefined,
): string | null {
  const m = residence?.sub?.match(/Agence\s+([^·(\n]+)/i);
  return m ? m[1].trim() : null;
}

/** BPU du bailleur ; pour Erilia, l'ancien seulement pour l'Agence Azur Esterel. */
export function bpuPourBon(
  bailleur: string,
  agence: string | null,
  bpus: Bpu[],
): Bpu | null {
  const b = normalizeSearch(bailleur);
  const list = bpus.filter((x) => normalizeSearch(x.bailleur) === b);
  if (!list.length) return null;
  if (b === "erilia") {
    const ancien = /azur\s*-?\s*esterel/.test(normalizeSearch(agence));
    return (
      list.find((x) =>
        (ancien ? /ancien/ : /2027|nouveau/).test(
          normalizeSearch(`${x.id} ${x.nom}`),
        ),
      ) ?? list[0]
    );
  }
  return list[0];
}

/** Lignes du BPU correspondant à la recherche (code ou mots de la désignation, sans accents). */
export function searchBpu(lignes: BpuLine[], q: string, max = 60): BpuLine[] {
  const words = normalizeSearch(q).split(/\s+/).filter(Boolean);
  if (!words.length) return lignes.slice(0, max);
  const code = normalizeSearch(q).replace(/\s+/g, "");
  const scored: { l: BpuLine; s: number }[] = [];
  for (const l of lignes) {
    const c = normalizeSearch(l.code);
    const text = normalizeSearch(l.code, l.designation, l.section);
    let s = 0;
    if (c && c === code) s = 100;
    else if (c && c.startsWith(code)) s = 50;
    else if (words.every((w) => text.includes(w))) s = 10;
    if (s) scored.push({ l, s });
  }
  return scored
    .sort((a, b) => b.s - a.s)
    .slice(0, max)
    .map((x) => x.l);
}

/** Ligne d'attestation à partir d'une ligne du BPU (quantité 1). */
export function lineFromBpu(l: BpuLine): ReportLine {
  return {
    code: l.code || undefined,
    designation: l.designation,
    quantite: 1,
    unite: l.unite,
    prixUnitaireHT: l.prixHT ?? 0,
  };
}
