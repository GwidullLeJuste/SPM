/**
 * Mode clair ou sombre : suit le téléphone par défaut ; « clair » ou « sombre » peut être
 * imposé dans les Paramètres (claviers, alertes et sélecteurs de date compris).
 */
import { Appearance, Platform } from "react-native";

export type Apparence = "auto" | "sombre" | "clair";

let courante: Apparence = "auto";
const ecouteurs = new Set<() => void>();

export function appliquerApparence(apparence: Apparence) {
  courante = apparence;
  if (Platform.OS !== "web") {
    Appearance.setColorScheme(
      apparence === "auto"
        ? "unspecified"
        : apparence === "sombre"
          ? "dark"
          : "light",
    );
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
