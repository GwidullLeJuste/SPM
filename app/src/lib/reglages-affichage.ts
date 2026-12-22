import type { Apparence } from "@/lib/apparence";
import { ZOOM_MAX, type Cadre } from "@/lib/cadrage-fond";

export const FONDS_ECRAN = ["soleil", "degrade", "uni", "photo"] as const;
export type FondEcran = (typeof FONDS_ECRAN)[number];

/** Cadrage choisi pour une photo : un par sens de l'écran ; null = elle remplit l'écran toute seule. */
export type CadragePhoto = {
  /** Nom du fichier : le cadrage ne sert jamais à une autre photo */
  photo: string;
  largeur: number;
  hauteur: number;
  portrait: Cadre | null;
  paysage: Cadre | null;
};

export type Reglages = {
  fondEcran: FondEcran;
  flouPhoto: boolean;
  apparence: Apparence;
  cadrage: CadragePhoto | null;
};

export const DEFAUT: Reglages = {
  fondEcran: "soleil",
  flouPhoto: true,
  apparence: "auto",
  cadrage: null,
};

export const nomPhoto = (uri: string) => uri.slice(uri.lastIndexOf("/") + 1);

/** Le cadrage, seulement s'il a été fait pour cette photo. */
export const cadrageDe = (c: CadragePhoto | null, uri: string | null) =>
  c && uri && c.photo === nomPhoto(uri) ? c : null;

const entre = (n: unknown, min: number, max: number) =>
  typeof n === "number" && n >= min && n <= max;

function lireCadre(c: Cadre | null | undefined): Cadre | null {
  return c && entre(c.x, 0, 1) && entre(c.y, 0, 1) && entre(c.zoom, 1, ZOOM_MAX)
    ? { x: c.x, y: c.y, zoom: c.zoom }
    : null;
}

function lireCadrage(
  c: Partial<CadragePhoto> | null | undefined,
): CadragePhoto | null {
  if (
    !c ||
    typeof c.photo !== "string" ||
    !entre(c.largeur, 1, 1e5) ||
    !entre(c.hauteur, 1, 1e5)
  )
    return null;
  return {
    photo: c.photo,
    largeur: c.largeur as number,
    hauteur: c.hauteur as number,
    portrait: lireCadre(c.portrait),
    paysage: lireCadre(c.paysage),
  };
}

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
      cadrage: lireCadrage(r.cadrage),
    };
  } catch {
    return DEFAUT;
  }
}
