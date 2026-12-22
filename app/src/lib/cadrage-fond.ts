export type Taille = { largeur: number; hauteur: number };
export type Orientation = "portrait" | "paysage";
/**
 * Point de la photo placé au centre de l'écran (0 à 1) et agrandissement.
 * `zoom` 1 : juste assez grand pour remplir l'écran. Sans pixels : le même cadrage va à tous les écrans.
 */
export type Cadre = { x: number; y: number; zoom: number };

export const AUTO: Cadre = { x: 0.5, y: 0.5, zoom: 1 };
export const ZOOM_MAX = 5;

const borner = (n: number, min: number, max: number) =>
  Math.min(max, Math.max(min, n));

export const orientationDe = (e: Taille): Orientation =>
  e.largeur > e.hauteur ? "paysage" : "portrait";

const affichee = (photo: Taille, ecran: Taille, zoom: number): Taille => {
  const echelle =
    zoom *
    Math.max(ecran.largeur / photo.largeur, ecran.hauteur / photo.hauteur);
  return { largeur: photo.largeur * echelle, hauteur: photo.hauteur * echelle };
};

/** Ramène le cadrage dans la photo : aucun bord vide. */
function dansLaPhoto(photo: Taille, ecran: Taille, c: Cadre): Cadre {
  const zoom = borner(c.zoom, 1, ZOOM_MAX);
  const a = affichee(photo, ecran, zoom);
  const mx = Math.min(0.5, ecran.largeur / a.largeur / 2);
  const my = Math.min(0.5, ecran.hauteur / a.hauteur / 2);
  return { x: borner(c.x, mx, 1 - mx), y: borner(c.y, my, 1 - my), zoom };
}

/** Où dessiner la photo pour qu'elle remplisse cet écran. */
export function placer(photo: Taille, ecran: Taille, cadre: Cadre) {
  const c = dansLaPhoto(photo, ecran, cadre);
  const a = affichee(photo, ecran, c.zoom);
  return {
    left: ecran.largeur / 2 - c.x * a.largeur,
    top: ecran.hauteur / 2 - c.y * a.hauteur,
    width: a.largeur,
    height: a.hauteur,
  };
}

/** Glissement du doigt, en pixels de l'écran montré. */
export function deplacer(
  photo: Taille,
  ecran: Taille,
  cadre: Cadre,
  dx: number,
  dy: number,
): Cadre {
  const c = dansLaPhoto(photo, ecran, cadre);
  const a = affichee(photo, ecran, c.zoom);
  return dansLaPhoto(photo, ecran, {
    ...c,
    x: c.x - dx / a.largeur,
    y: c.y - dy / a.hauteur,
  });
}

export const zoomer = (
  photo: Taille,
  ecran: Taille,
  cadre: Cadre,
  zoom: number,
): Cadre =>
  dansLaPhoto(photo, ecran, { ...dansLaPhoto(photo, ecran, cadre), zoom });
