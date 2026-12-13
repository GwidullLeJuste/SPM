/**
 * Itinéraire vers une adresse avec l'application GPS du téléphone
 * (Plans, Google Maps, Waze…).
 * - Android : le lien geo: fait apparaître le choix du système, avec les applis installées.
 * - iPhone : choix entre Plans et les applis détectées (Google Maps, Waze).
 * - Web : choix dans l'app ; les liens universels ouvrent l'appli si elle est installée.
 * L'ouverture est dans lib/contact-actions.
 */
export type GpsApp = "plans" | "google" | "waze";
export type ItineraryChoice = { app: GpsApp; label: string; url: string };

export const GPS_LABELS: Record<GpsApp, string> = {
  plans: "Plans",
  google: "Google Maps",
  waze: "Waze",
};

/** Schémas à déclarer (LSApplicationQueriesSchemes) pour tester leur présence sur iPhone. */
export const IOS_SCHEMES: Record<Exclude<GpsApp, "plans">, string> = {
  google: "comgooglemaps://",
  waze: "waze://",
};

export function itineraryUrl(
  app: GpsApp,
  adresse: string,
  target: "ios" | "android" | "web",
): string {
  const q = encodeURIComponent(adresse.trim());
  switch (app) {
    case "plans":
      return target === "ios"
        ? `maps://?daddr=${q}`
        : `https://maps.apple.com/?daddr=${q}`;
    case "google":
      return target === "ios"
        ? `comgooglemaps://?daddr=${q}&directionsmode=driving`
        : `https://www.google.com/maps/dir/?api=1&destination=${q}`;
    case "waze":
      return `https://waze.com/ul?q=${q}&navigate=yes`;
  }
}

/** Lien Android : le système propose toutes les applis de navigation installées. */
export function androidGeoUrl(adresse: string): string {
  return `geo:0,0?q=${encodeURIComponent(adresse.trim())}`;
}

/** Choix proposés. `apple` : appareil Apple (Plans présent). */
export function itineraryChoices(
  adresse: string,
  target: "ios" | "web",
  opts: { apple: boolean; installed?: Partial<Record<GpsApp, boolean>> },
): ItineraryChoice[] {
  const apps: GpsApp[] =
    target === "ios"
      ? [
          "plans",
          ...(["google", "waze"] as const).filter((a) => opts.installed?.[a]),
        ]
      : [...(opts.apple ? (["plans"] as const) : []), "google", "waze"];
  return apps.map((app) => ({
    app,
    label: GPS_LABELS[app],
    url: itineraryUrl(app, adresse, target),
  }));
}
