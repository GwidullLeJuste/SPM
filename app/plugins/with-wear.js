/**
 * Montre Wear OS et Android TV de SPM : copie `montre-wear/` (module « wear ») et
 * `tele-android/` (module « tele ») dans le projet Android, à côté de l'appli du téléphone
 * (même identifiant, même signature). Chacun se construit à part (profils EAS « montre »
 * et « tele »).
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
    for (const m of ["wear", "tele"])
      if (!c.modResults.contents.includes(`include ':${m}'`))
        c.modResults.contents += `\ninclude ':${m}'\n`;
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
      for (const [source, nom] of [
        ["montre-wear", "wear"],
        ["tele-android", "tele"],
      ]) {
        const module = path.join(c.modRequest.platformProjectRoot, nom);
        fs.cpSync(path.join(racine, source), module, { recursive: true });
        const images = path.join(module, "src/main/res/drawable");
        fs.mkdirSync(images, { recursive: true });
        const icone = path.join(racine, "assets/images/icon.png");
        fs.cpSync(icone, path.join(images, "ic_launcher.png"));
      }
      // La télé appelle le serveur du même projet Firebase que l'appli
      const projet = process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID ?? "";
      const valeurs = path.join(
        c.modRequest.platformProjectRoot,
        "tele/src/main/res/values",
      );
      fs.mkdirSync(valeurs, { recursive: true });
      fs.writeFileSync(
        path.join(valeurs, "spm.xml"),
        `<resources><string name="spm_projet" translatable="false">${projet.replace(/[^a-z0-9-]/g, "")}</string></resources>\n`,
      );
      return c;
    },
  ]);
};
