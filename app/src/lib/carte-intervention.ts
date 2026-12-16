/**
 * Contenu de la carte « intervention du moment » (Ma journée) : où aller, ce qu'il y a
 * à faire (objet complet du bon), les consignes à ne pas manquer.
 */

/**
 * « 4 rue des Glycines, Bât 2, Esc 03, RDC, Apt 9 » →
 * voie « 4 rue des Glycines », précisions « Bât 2 · Esc 03 · RDC · Apt 9 »
 */
export function decouperAdresse(rue: string | null | undefined): {
  voie: string;
  precisions: string;
} {
  const parts = (rue ?? "")
    .split(",")
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  return { voie: parts[0] ?? "", precisions: parts.slice(1).join(" · ") };
}

/** Objet complet du bon, sur une ligne propre (espaces et retours à la ligne réduits) */
export function texteAFaire(objet: string | null | undefined): string {
  return (objet ?? "").replace(/\s+/g, " ").trim();
}

/** Consignes : notes du bureau sur le bon, puis notes d'accès de l'annuaire, sans doublon */
export function consignes(
  notesBon: string | null | undefined,
  notesAcces: readonly string[],
): string[] {
  const vues = new Set<string>();
  const out: string[] = [];
  for (const n of [notesBon ?? "", ...notesAcces]) {
    const t = n.replace(/\s+/g, " ").trim();
    const cle = t.toLowerCase();
    if (!t || vues.has(cle)) continue;
    vues.add(cle);
    out.push(t);
  }
  return out;
}
