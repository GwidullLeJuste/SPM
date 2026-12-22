/**
 * Qui voit le matériel d'un rendez-vous (logique pure, testée) : les personnes assignées au
 * bon ou à l'événement ; « tous » pour un événement de toute l'équipe (personne d'assigné).
 */
export function equipeRdv(
  assignedTo: readonly unknown[] | null | undefined,
  type: "bon" | "evenement",
): string[] {
  const l = [
    ...new Set(
      (assignedTo ?? []).filter(
        (u): u is string => typeof u === "string" && !!u,
      ),
    ),
  ];
  // 20 au plus : au-delà, les règles bloqueraient toute modification de la commande (F31)
  return l.length ? l.slice(0, 20) : type === "evenement" ? ["tous"] : [];
}

/** Nouvelle équipe si les personnes du rendez-vous ont changé, sinon null. */
export function equipeChangee(
  type: "bon" | "evenement",
  avant: { assignedTo?: unknown[] } | undefined,
  apres: { assignedTo?: unknown[] } | undefined,
): string[] | null {
  if (!apres) return null;
  const a = equipeRdv(avant?.assignedTo, type);
  const b = equipeRdv(apres.assignedTo, type);
  if (avant && a.length === b.length && a.every((u) => b.includes(u)))
    return null;
  return b;
}
