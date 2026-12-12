/** Regroupe une liste par mois (« Décembre 2026 »), du mois le plus récent au plus ancien. */
const MOIS = [
  "Janvier",
  "Février",
  "Mars",
  "Avril",
  "Mai",
  "Juin",
  "Juillet",
  "Août",
  "Septembre",
  "Octobre",
  "Novembre",
  "Décembre",
];

export type GroupeMois<T> = { key: string; label: string; items: T[] };

/** Clé « aaaa-mm » d'une date ISO (aaaa-mm-jj) ou d'un horodatage en ms */
export function cleMois(d: string | number | null | undefined): string {
  if (typeof d === "number") {
    const x = new Date(d);
    return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}`;
  }
  return d && /^\d{4}-\d{2}/.test(d) ? d.slice(0, 7) : "";
}

export function libelleMois(cle: string): string {
  if (!cle) return "Sans date";
  const [a, m] = cle.split("-");
  return `${MOIS[Number(m) - 1] ?? m} ${a}`;
}

export function parMois<T>(
  items: readonly T[],
  date: (t: T) => string | number | null | undefined,
): GroupeMois<T>[] {
  const m = new Map<string, T[]>();
  for (const it of items) {
    const k = cleMois(date(it));
    const l = m.get(k);
    if (l) l.push(it);
    else m.set(k, [it]);
  }
  return [...m.entries()]
    .sort(([a], [b]) => (a === "" ? 1 : b === "" ? -1 : b.localeCompare(a)))
    .map(([key, items]) => ({
      key: key || "sans-date",
      label: libelleMois(key),
      items,
    }));
}
