import type { Apparence } from "@/lib/apparence";

export const FONDS_ECRAN = ["soleil", "degrade", "uni", "photo"] as const;
export type FondEcran = (typeof FONDS_ECRAN)[number];

export type Reglages = {
  fondEcran: FondEcran;
  flouPhoto: boolean;
  apparence: Apparence;
};

export const DEFAUT: Reglages = {
  fondEcran: "soleil",
  flouPhoto: true,
  apparence: "auto",
};

/** Réglages gardés sur l'appareil ; tout ce qui est absent ou inattendu reprend le défaut. */
export function lireReglages(texte: string | null): Reglages {
  try {
    const r = JSON.parse(texte ?? "") as Partial<Reglages>;
    return {
      fondEcran: FONDS_ECRAN.includes(r.fondEcran as FondEcran)
        ? (r.fondEcran as FondEcran)
        : DEFAUT.fondEcran,
      flouPhoto:
        typeof r.flouPhoto === "boolean" ? r.flouPhoto : DEFAUT.flouPhoto,
      apparence:
        r.apparence === "clair" || r.apparence === "sombre"
          ? r.apparence
          : DEFAUT.apparence,
    };
  } catch {
    return DEFAUT;
  }
}
