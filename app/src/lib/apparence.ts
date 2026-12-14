/**
 * Mode clair ou sombre de l'appli, choisi dans les Paramètres (défaut : sombre).
 * Ne suit plus le réglage du téléphone. Sur iPhone et Android, l'appli entière
 * (claviers, alertes, sélecteurs de date) passe dans le mode choisi.
 */
import { Appearance, Platform } from "react-native";

export type Apparence = "sombre" | "clair";

let courante: Apparence = "sombre";
const ecouteurs = new Set<() => void>();

export function appliquerApparence(apparence: Apparence) {
  courante = apparence;
  if (Platform.OS !== "web") {
    Appearance.setColorScheme(apparence === "sombre" ? "dark" : "light");
  }
  ecouteurs.forEach((ecouteur) => ecouteur());
}

export function lireApparence(): Apparence {
  return courante;
}

export function ecouterApparence(ecouteur: () => void) {
  ecouteurs.add(ecouteur);
  return () => {
    ecouteurs.delete(ecouteur);
  };
}

// Dès le démarrage : sombre, en attendant le choix mémorisé sur l'appareil
appliquerApparence("sombre");
