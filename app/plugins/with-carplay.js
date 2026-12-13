/**
 * Écran CarPlay de SPM Bons (catégorie « Driving Task »).
 *
 * - Ajoute la scène CarPlay à l'Info.plist et le fichier CarPlaySceneDelegate.swift au projet iOS.
 * - L'entitlement « com.apple.developer.carplay-driving-task » n'est ajouté que si
 *   l'option `entitlement` vaut true : sans l'accord d'Apple sur le compte développeur,
 *   la signature de l'appli échouerait. Tant qu'il manque, la scène reste sans effet.
 */
const fs = require("fs");
const path = require("path");
const {
  IOSConfig,
  withDangerousMod,
  withEntitlementsPlist,
  withInfoPlist,
  withXcodeProject,
} = require("expo/config-plugins");

const FICHIER = "CarPlaySceneDelegate.swift";
const ROLE = "CPTemplateApplicationSceneSessionRoleApplication";

function withCarPlay(config, options = {}) {
  config = withInfoPlist(config, (c) => {
    const manifeste = c.modResults.UIApplicationSceneManifest ?? {};
    // CarPlay ouvre une seconde scène à côté de celle du téléphone.
    manifeste.UIApplicationSupportsMultipleScenes = true;
    const scenes = manifeste.UISceneConfigurations ?? {};
    scenes[ROLE] = [
      {
        UISceneClassName: "CPTemplateApplicationScene",
        UISceneConfigurationName: "CarPlay",
        UISceneDelegateClassName: "$(PRODUCT_MODULE_NAME).CarPlaySceneDelegate",
      },
    ];
    manifeste.UISceneConfigurations = scenes;
    c.modResults.UIApplicationSceneManifest = manifeste;
    return c;
  });

  config = withDangerousMod(config, [
    "ios",
    (c) => {
      const nom = IOSConfig.XcodeUtils.getProjectName(c.modRequest.projectRoot);
      const dest = path.join(c.modRequest.platformProjectRoot, nom, FICHIER);
      fs.copyFileSync(path.join(__dirname, "carplay", FICHIER), dest);
      return c;
    },
  ]);

  config = withXcodeProject(config, (c) => {
    const nom = IOSConfig.XcodeUtils.getProjectName(c.modRequest.projectRoot);
    const chemin = `${nom}/${FICHIER}`;
    if (!c.modResults.hasFile(chemin)) {
      IOSConfig.XcodeUtils.addBuildSourceFileToGroup({
        filepath: chemin,
        groupName: nom,
        project: c.modResults,
      });
    }
    return c;
  });

  if (options.entitlement) {
    config = withEntitlementsPlist(config, (c) => {
      c.modResults["com.apple.developer.carplay-driving-task"] = true;
      return c;
    });
  }
  return config;
}

module.exports = withCarPlay;
