/**
 * Heures de début notées sur l'appareil en appuyant sur « Je commence » (par bon),
 * enregistrées sous la clé `spm-debuts-intervention`. Seule la dernière semaine est gardée.
 */
export const CLE_DEBUTS = "spm-debuts-intervention";

const SEMAINE = 7 * 24 * 3600_000;

export type Debuts = Readonly<Record<string, number>>;

/** Ajoute (ou remplace) l'heure de début d'un bon et oublie celles de plus d'une semaine */
export function noterDebut(debuts: Debuts, id: string, heure: number): Debuts {
  const limite = heure - SEMAINE;
  return Object.fromEntries(
    Object.entries({ ...debuts, [id]: heure }).filter(([, h]) => h > limite),
  );
}

/** Relit la valeur enregistrée ; tout ce qui n'est pas une heure est ignoré */
export function lireDebuts(brut: string | null | undefined): Debuts {
  if (!brut) return {};
  try {
    const v: unknown = JSON.parse(brut);
    if (!v || typeof v !== "object" || Array.isArray(v)) return {};
    return Object.fromEntries(
      Object.entries(v as Record<string, unknown>).filter(
        (e): e is [string, number] =>
          typeof e[1] === "number" && Number.isFinite(e[1]),
      ),
    );
  } catch {
    return {};
  }
}
