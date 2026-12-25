// Photos de la GoPro, pour les joindre aux attestations, devis, commandes et événements.
//
// Bluetooth : trouver la caméra et allumer son Wi-Fi (GoPro ne donne pas les fichiers en Bluetooth).
// Wi-Fi de la GoPro : rejoint le temps de la copie, puis quitté et éteint.
// Le mot de passe de ce Wi-Fi n'est ni gardé, ni journalisé, ni transmis au JavaScript.
// Le Bluetooth n'est touché qu'à l'ouverture de l'écran GoPro : aucune autorisation demandée avant.

import ExpoModulesCore

public class SpmGoproModule: Module {
  public func definition() -> ModuleDefinition {
    Name("SpmGopro")
    Events("onEtape")

    OnCreate {
      // Restes d'une copie interrompue (appli fermée au mauvais moment)
      Reseau.toutEffacer()
    }

    AsyncFunction("connecter") { () async -> [String: Any] in
      await Lien.shared.connecter { [weak self] etape in
        self?.sendEvent("onEtape", ["etape": etape])
      }.valeurs
    }

    AsyncFunction("vignette") { (chemin: String) async -> [String: Any] in
      await Lien.shared.vignette(chemin).valeurs
    }

    AsyncFunction("photo") { (chemin: String) async -> [String: Any] in
      await Lien.shared.photo(chemin).valeurs
    }

    AsyncFunction("fermer") { () async in
      await Lien.shared.fermer()
    }
  }
}
