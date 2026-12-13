/**
 * Appli Apple Watch de SPM Bons. Connectée une fois au compte par l'iPhone, elle
 * fonctionne ensuite seule (Wi-Fi ou cellulaire) : tournée, fiche avec codes d'accès,
 * itinéraire, « Je commence », « Terminé », « Matériel récupéré ».
 * Pas de bon ni de photo sur la montre.
 * @type {import('@bacons/apple-targets/app.plugin').ConfigFunction}
 */
module.exports = () => ({
  type: "watch",
  name: "SPMMontre",
  displayName: "SPM Bons",
  bundleIdentifier: ".watchkitapp",
  deploymentTarget: "10.0",
  icon: "../../assets/images/icon.png",
  colors: { $accent: { color: "#1F3A93", darkColor: "#7C93E0" } },
  frameworks: ["SwiftUI", "WidgetKit", "WatchConnectivity", "MapKit", "CoreLocation"],
  entitlements: {
    // Partagé avec la complication du cadran (jamais de code d'accès dedans)
    "com.apple.security.application-groups": ["group.fr.spm.bons.montre"],
  },
});
