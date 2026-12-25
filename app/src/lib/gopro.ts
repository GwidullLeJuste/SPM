/**
 * Photos de la GoPro (logique pure) : à qui le bouton est montré, liste envoyée par la
 * caméra, messages. La liaison elle-même est dans src/gopro et modules/spm-gopro.
 */

export type PhotoGopro = {
  /** Dossier et nom sur la carte : « 100GOPRO/GOPR0001.JPG » */
  chemin: string;
  /** Heure donnée par la caméra (secondes), pour le tri seulement */
  prise: number;
};

export type EtapeGopro = "recherche" | "wifi" | "photos";

/**
 * Ludwig seul (demande du 24/12) : jeton « voitPlantages », posé par le serveur sur son
 * compte et sur aucun autre (functions/scripts/voit-plantages.ts).
 */
export function goproPermise(
  user: { voitPlantages?: boolean } | null | undefined,
): boolean {
  return user?.voitPlantages === true;
}

// Même contrôle que GoPro.cheminValide (Protocole.swift)
const CHEMIN = /^\w{1,32}\/\w{1,64}\.jpe?g$/i;

const objet = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" ? (v as Record<string, unknown>) : {};
const tableau = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/**
 * Photos de la carte, la plus récente d'abord. Les vidéos et les noms inattendus sont
 * laissés de côté ; d'une rafale, seule la première photo est montrée.
 */
export function photosDeLaListe(json: string): PhotoGopro[] {
  let racine: unknown;
  try {
    racine = JSON.parse(json);
  } catch {
    return [];
  }
  return tableau(objet(racine).media)
    .map(objet)
    .flatMap((dossier) =>
      tableau(dossier.fs)
        .map(objet)
        .map((f) => ({
          chemin: `${dossier.d}/${f.n}`,
          prise: Number(f.cre) || 0,
        })),
    )
    .filter((p) => CHEMIN.test(p.chemin))
    .sort((a, b) => b.prise - a.prise || b.chemin.localeCompare(a.chemin));
}

export const TEXTE_ETAPE: Record<EtapeGopro, string> = {
  recherche: "Recherche de la GoPro…",
  wifi: "Connexion à la GoPro…",
  photos: "Lecture des photos…",
};

const MESSAGES: Record<string, string> = {
  bluetooth:
    "Le Bluetooth est éteint ou refusé. Activez-le dans les Réglages de l'iPhone, puis réessayez.",
  introuvable:
    "GoPro introuvable. Allumez-la avec son bouton, gardez-la près de l'iPhone, puis réessayez.",
  association:
    "La GoPro n'a pas accepté l'iPhone. La première fois, ouvrez sur la GoPro le menu pour connecter un nouvel appareil, puis réessayez.",
  silence: "La GoPro ne répond pas. Éteignez-la, rallumez-la, puis réessayez.",
  wifi_refuse:
    "Sans ce réseau, les photos ne peuvent pas être copiées. Réessayez et touchez « Rejoindre ».",
  wifi: "L'iPhone n'a pas pu rejoindre la GoPro. Éteignez-la, rallumez-la, puis réessayez.",
  perdue:
    "La liaison avec la GoPro est coupée. Vérifiez que « Réseau local » est autorisé pour SPM dans les Réglages, puis réessayez.",
  photo: "Une photo n'a pas pu être lue sur la GoPro.",
};

export function messageGopro(code: string): string {
  return MESSAGES[code] ?? "La connexion à la GoPro n'a pas marché. Réessayez.";
}

/** Photos prises depuis la montre pour ce document et pas encore copiées ici */
export type PhotoAttendue = { chemin: string; path: string; takenAt?: number };

/**
 * La photo de ce nom sur la carte est-elle bien celle prise depuis la montre ? Une carte effacée
 * ou une autre GoPro reprend les mêmes noms. L'heure de la caméra est locale : un jour d'écart admis.
 */
export function memePhoto(photo: PhotoGopro, takenAt?: number): boolean {
  return !!takenAt && Math.abs(photo.prise * 1000 - takenAt) < 24 * 3600 * 1000;
}

/**
 * Parmi les photos réservées par la montre, celles à copier : nom valable sur la carte et
 * fichier absent du serveur (`presents`).
 */
export function photosACopier(
  photos: readonly { path: string; gopro?: string; takenAt?: number }[],
  presents: ReadonlySet<string>,
): PhotoAttendue[] {
  return photos.flatMap((p) =>
    p.gopro && CHEMIN.test(p.gopro) && !presents.has(p.path)
      ? [{ chemin: p.gopro, path: p.path, takenAt: p.takenAt }]
      : [],
  );
}
