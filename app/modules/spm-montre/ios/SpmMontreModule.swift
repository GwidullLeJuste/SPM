// Liaison iPhone -> Apple Watch (WatchConnectivity).
//
// L'iPhone ne sert qu'à connecter la montre : il lui transmet un jeton à usage unique
// (fourni par la fonction serveur montreJeton) et la configuration Firebase publique.
// Ensuite la montre fonctionne seule, en Wi-Fi ou en cellulaire.
// Le canal WatchConnectivity est chiffré entre l'iPhone et sa montre jumelée.

import ExpoModulesCore
import WatchConnectivity

public class SpmMontreModule: Module {
  public func definition() -> ModuleDefinition {
    Name("SpmMontre")
    Events("onDemandeConnexion")

    OnCreate {
      Liaison.shared.surDemande = { [weak self] in
        self?.sendEvent("onDemandeConnexion", [:])
      }
      Liaison.shared.activer()
    }

    /// Une montre jumelée, avec l'appli SPM Bons installée
    Function("disponible") { () -> Bool in
      Liaison.shared.disponible()
    }

    AsyncFunction("connecter") { (jeton: String, apiKey: String, projet: String, region: String) in
      try Liaison.shared.envoyer([
        "type": "connexion",
        "jeton": jeton,
        "apiKey": apiKey,
        "projet": projet,
        "region": region,
      ])
    }

    AsyncFunction("deconnecter") {
      try Liaison.shared.envoyer(["type": "deconnexion"])
    }
  }
}

enum ErreurMontre: Error {
  case indisponible
}

final class Liaison: NSObject, WCSessionDelegate {
  static let shared = Liaison()
  var surDemande: (() -> Void)?

  private var session: WCSession? { WCSession.isSupported() ? WCSession.default : nil }

  func activer() {
    guard let s = session else { return }
    if s.delegate !== self { s.delegate = self }
    if s.activationState != .activated { s.activate() }
  }

  func disponible() -> Bool {
    guard let s = session, s.activationState == .activated else { return false }
    return s.isPaired && s.isWatchAppInstalled
  }

  /// Message immédiat si la montre est joignable, sinon remis dès qu'elle l'est
  func envoyer(_ message: [String: Any]) throws {
    guard let s = session, s.activationState == .activated, s.isPaired, s.isWatchAppInstalled else {
      throw ErreurMontre.indisponible
    }
    if s.isReachable {
      s.sendMessage(message, replyHandler: nil) { _ in
        s.transferUserInfo(message)
      }
    } else {
      s.transferUserInfo(message)
    }
  }

  // MARK: WCSessionDelegate

  func session(_ session: WCSession, activationDidCompleteWith state: WCSessionActivationState, error: Error?) {}
  func sessionDidBecomeInactive(_ session: WCSession) {}
  func sessionDidDeactivate(_ session: WCSession) {
    // Changement de montre : on se réactive pour la nouvelle
    session.activate()
  }

  func session(_ session: WCSession, didReceiveMessage message: [String: Any]) {
    if message["type"] as? String == "demandeConnexion" { surDemande?() }
  }

  func session(_ session: WCSession, didReceiveUserInfo userInfo: [String: Any] = [:]) {
    if userInfo["type"] as? String == "demandeConnexion" { surDemande?() }
  }
}
