/** Factures et tickets : libellés, montant dû aux ouvriers. */
import type { Expense, ExpenseCategory, ExpenseStatus } from "@/types/models";

export const CATEGORIE_LABELS: Record<ExpenseCategory, string> = {
  materiel: "Fournisseur / matériel",
  carburant: "Essence",
  peage_parking: "Péage / parking",
  repas: "Repas",
  outillage: "Outillage",
  autre: "Autre",
};

export const STATUT_FACTURE: Record<ExpenseStatus, string> = {
  a_traiter: "À traiter",
  valide: "Validée",
  rembourse: "Remboursée",
  refuse: "Refusée",
};

/** Statut affiché : une avance de l'ouvrier est « À rembourser » tant qu'elle n'est pas remboursée. */
export function statutFacture(
  e: Pick<Expense, "paymentMethod" | "status">,
): string {
  if (
    e.paymentMethod === "avance_ouvrier" &&
    (e.status === "a_traiter" || e.status === "valide")
  )
    return "À rembourser";
  return STATUT_FACTURE[e.status];
}

/** Somme due à l'ouvrier pour cette facture (0 si payée avec la carte de l'entreprise ou déjà remboursée). */
export function montantDu(
  e: Pick<Expense, "paymentMethod" | "status" | "montantDu" | "montantTTC"> &
    Partial<Pick<Expense, "nature">>,
): number {
  if (
    e.nature === "bon_livraison" ||
    e.paymentMethod !== "avance_ouvrier" ||
    e.status === "rembourse" ||
    e.status === "refuse"
  )
    return 0;
  return e.montantDu ?? e.montantTTC;
}

/** Ce que l'entreprise doit à chaque ouvrier, du plus grand montant au plus petit. */
export function dettesParOuvrier(
  list: Expense[],
): { authorId: string; nom: string; total: number; nombre: number }[] {
  const m = new Map<
    string,
    { authorId: string; nom: string; total: number; nombre: number }
  >();
  for (const e of list) {
    const du = montantDu(e);
    if (!du) continue;
    const cur = m.get(e.authorId) ?? {
      authorId: e.authorId,
      nom: e.authorName,
      total: 0,
      nombre: 0,
    };
    cur.total = Math.round((cur.total + du) * 100) / 100;
    cur.nombre += 1;
    m.set(e.authorId, cur);
  }
  return [...m.values()].sort((a, b) => b.total - a.total);
}

/** « 12,50 » ou « 12.5 » → 12.5 ; vide ou invalide → null. */
export function parseMontant(t: string): number | null {
  const n = Number(t.replace(/\s/g, "").replace("€", "").replace(",", "."));
  return t.trim() && Number.isFinite(n) && n >= 0
    ? Math.round(n * 100) / 100
    : null;
}

/** Bon de livraison (sans prix) plutôt que facture */
export function estBonLivraison(e: Pick<Expense, "nature">): boolean {
  return e.nature === "bon_livraison";
}

/** « Bon de livraison » ou « Facture » */
export function natureFacture(e: Pick<Expense, "nature">): string {
  return estBonLivraison(e) ? "Bon de livraison" : "Facture";
}
