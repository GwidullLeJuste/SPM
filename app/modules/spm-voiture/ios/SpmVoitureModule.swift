// Numéros du bouton « Appeler » de CarPlay, rangés dans l'App Group des widgets
// (lus par CarPlaySceneDelegate, jamais affichés).
import ExpoModulesCore

public class SpmVoitureModule: Module {
  public func definition() -> ModuleDefinition {
    Name("SpmVoiture")

    Function("telephones") { (json: String) in
      guard let groupe = Bundle.main.object(forInfoDictionaryKey: "ExpoWidgetsAppGroupIdentifier") as? String else {
        return
      }
      UserDefaults(suiteName: groupe)?.set(json, forKey: "spm_voiture_telephones")
    }
  }
}
