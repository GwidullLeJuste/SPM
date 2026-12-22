/**
 * Montre Wear OS de SPM : copie `montre-wear/` comme module « wear » du projet Android,
 * à côté de l'appli du téléphone (même identifiant, même signature). Il se construit à
 * part (`./gradlew :wear:bundleRelease`, profil EAS « montre »).
 */
const fs = require("fs");
const path = require("path");
const {
  withDangerousMod,
  withProjectBuildGradle,
  withSettingsGradle,
} = require("expo/config-plugins");

// shortcut: même version que le Kotlin du projet (Expo), à suivre aux montées de version
const COMPOSE = "org.jetbrains.kotlin:compose-compiler-gradle-plugin:2.2.10";

module.exports = function withWear(config) {
  config = withSettingsGradle(config, (c) => {
    if (!c.modResults.contents.includes("include ':wear'"))
      c.modResults.contents += "\ninclude ':wear'\n";
    return c;
  });
  config = withProjectBuildGradle(config, (c) => {
    if (!c.modResults.contents.includes(COMPOSE))
      c.modResults.contents = c.modResults.contents.replace(
        /dependencies\s*\{/,
        (debut) => `${debut}\n    classpath('${COMPOSE}')`,
      );
    return c;
  });
  return withDangerousMod(config, [
    "android",
    (c) => {
      const racine = c.modRequest.projectRoot;
      const module = path.join(c.modRequest.platformProjectRoot, "wear");
      fs.cpSync(path.join(racine, "montre-wear"), module, { recursive: true });
      fs.cpSync(
        path.join(racine, "assets/images/icon.png"),
        path.join(module, "src/main/res/drawable/ic_launcher.png"),
      );
      return c;
    },
  ]);
};
