const fs = require("node:fs");
const path = require("node:path");

/**
 * Configuration publique de Firebase, pour se connecter sur la montre sans l'iPhone (Session.swift).
 * Tout fichier de ce dossier part dans l'appli de la montre. Sans ces variables : connexion par l'iPhone.
 */
function ecrireConfig() {
  const apiKey = process.env.EXPO_PUBLIC_FIREBASE_API_KEY;
  const projet = process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID;
  if (!apiKey || !projet) return;
  fs.writeFileSync(path.join(__dirname, "firebase.json"), JSON.stringify({ apiKey, projet, region: "europe-west1" }));
}

/**
 * Appli Apple Watch de SPM. Connectée une fois au compte (par l'iPhone, ou sur la montre), elle
 * fonctionne ensuite seule (Wi-Fi ou cellulaire) : tournée, fiche avec codes d'accès,
 * itinéraire, « Je commence », « Terminé », « Matériel récupéré ».
 * Pas de bon ni de photo sur la montre. Onglet « GoPro » (Ludwig seul) : déclenche la caméra.
 * @type {import('@bacons/apple-targets/app.plugin').ConfigFunction}
 */
module.exports = () => (ecrireConfig(), {
  type: "watch",
  name: "SPMMontre",
  displayName: "SPM",
  bundleIdentifier: ".watchkitapp",
  deploymentTarget: "10.0",
  icon: "../../assets/images/icon.png",
  colors: { $accent: { color: "#1F3A93", darkColor: "#7C93E0" } },
  frameworks: ["SwiftUI", "WidgetKit", "WatchConnectivity", "MapKit", "CoreLocation", "CoreBluetooth", "Network"],
  entitlements: {
    // Partagé avec la complication du cadran (jamais de code d'accès dedans)
    "com.apple.security.application-groups": ["group.fr.spm.bons.montre"],
  },
});
