/**
 * Widgets du cadran de l'Apple Watch (prochaine intervention, ma journée, matériel, raccourci).
 * Ni code d'accès, ni téléphone, ni nom du locataire (visible par tous sur le cadran).
 * @type {import('@bacons/apple-targets/app.plugin').ConfigFunction}
 */
module.exports = () => ({
  type: "watch-widget",
  name: "SPMCadran",
  displayName: "SPM",
  bundleIdentifier: ".watchkitapp.cadran",
  deploymentTarget: "10.0",
  colors: {
    $accent: { color: "#1F3A93", darkColor: "#7C93E0" },
    $widgetBackground: { color: "#000000", darkColor: "#000000" },
  },
  entitlements: {
    "com.apple.security.application-groups": ["group.fr.spm.bons.montre"],
  },
});
