/** Découpe une liste en groupes (ordre des éléments conservé), triés par `ordre` puis par libellé. */
export type Groupe<T> = { key: string; label: string; items: T[] };

export function grouper<T>(
  items: readonly T[],
  cle: (t: T) => { key: string; label: string; ordre?: string | number },
): Groupe<T>[] {
  const m = new Map<string, Groupe<T> & { ordre: string | number }>();
  for (const it of items) {
    const c = cle(it);
    const g = m.get(c.key);
    if (g) g.items.push(it);
    else
      m.set(c.key, {
        key: c.key,
        label: c.label,
        ordre: c.ordre ?? c.label,
        items: [it],
      });
  }
  return [...m.values()]
    .sort((a, b) =>
      typeof a.ordre === "number" && typeof b.ordre === "number"
        ? a.ordre - b.ordre
        : String(a.ordre).localeCompare(String(b.ordre), "fr"),
    )
    .map(({ key, label, items }) => ({ key, label, items }));
}
