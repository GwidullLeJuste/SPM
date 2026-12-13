/**
 * Régularisation d'un bon : le bailleur renvoie le bon avec d'autres codes BPU.
 * Les lignes de l'attestation liée reprennent les nouveaux codes ; quand le code est dans
 * le BPU, la désignation, l'unité et le prix suivent.
 */
import { normalizeSearch } from "@/lib/annuaire";
import type { Bpu, ReportLine } from "@/types/models";

export type SaisieLigne = { code: string; quantite: string };

const codeNet = (c: string | undefined) =>
  normalizeSearch(c ?? "").replace(/\s+/g, "");

export const saisieDe = (l: ReportLine): SaisieLigne => ({
  code: l.code ?? "",
  quantite: String(l.quantite).replace(".", ","),
});

/** Quantité saisie (virgule acceptée) ; null si illisible */
export function lireQuantiteSaisie(t: string): number | null {
  const n = Number(t.trim().replace(",", "."));
  return Number.isFinite(n) && n > 0 && n <= 10000 ? n : null;
}

/** Ligne du BPU qui porte ce code */
export function ligneBpu(bpu: Bpu | null, code: string) {
  const c = codeNet(code);
  if (!bpu || !c) return null;
  return bpu.lignes.find((l) => codeNet(l.code) === c) ?? null;
}

/** Nouvelles lignes après la saisie (les lignes non touchées restent identiques) */
export function lignesRegularisees(
  lignes: readonly ReportLine[],
  saisie: readonly SaisieLigne[],
  bpu: Bpu | null,
): ReportLine[] {
  return lignes.map((l, i) => {
    const s = saisie[i];
    if (!s) return l;
    const q = lireQuantiteSaisie(s.quantite) ?? l.quantite;
    const code = s.code.trim().toUpperCase();
    if (codeNet(code) === codeNet(l.code)) return { ...l, quantite: q };
    const b = ligneBpu(bpu, code);
    return {
      ...l,
      code: code || undefined,
      quantite: q,
      ...(b
        ? {
            designation: b.designation,
            unite: b.unite,
            prixUnitaireHT: b.prixHT ?? l.prixUnitaireHT,
          }
        : {}),
    };
  });
}

/** Une ligne a-t-elle changé (code, quantité, prix) ? */
export function lignesChangees(
  avant: readonly ReportLine[],
  apres: readonly ReportLine[],
): boolean {
  return avant.some(
    (l, i) =>
      codeNet(l.code) !== codeNet(apres[i]?.code) ||
      l.quantite !== apres[i]?.quantite ||
      l.prixUnitaireHT !== apres[i]?.prixUnitaireHT ||
      l.designation !== apres[i]?.designation,
  );
}
