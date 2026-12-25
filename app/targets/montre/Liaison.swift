// Liaison avec l'iPhone : se connecter au compte (ou s'en déconnecter), et savoir si l'appli SPM y est.

import Foundation
import WatchConnectivity

final class Liaison: NSObject, WCSessionDelegate {
  static let shared = Liaison()

  func activer() {
    guard WCSession.isSupported() else { return }
    let s = WCSession.default
    s.delegate = self
    s.activate()
  }

  /// Demande à l'iPhone (appli ouverte, à portée) de connecter la montre
  func demanderConnexion() -> Bool {
    let s = WCSession.default
    guard s.activationState == .activated, s.isReachable else { return false }
    s.sendMessage(["type": "demandeConnexion"], replyHandler: nil, errorHandler: nil)
    return true
  }

  private func recevoir(_ m: [String: Any]) {
    let type = m["type"] as? String
    if type == "deconnexion" {
      Task { @MainActor in await Tournee.shared.deconnecter() }
      return
    }
    guard type == "connexion",
          let jeton = m["jeton"] as? String,
          let apiKey = m["apiKey"] as? String,
          let projet = m["projet"] as? String,
          let region = m["region"] as? String
    else { return }
    Task { @MainActor in
      await Tournee.shared.connecter(jeton: jeton, apiKey: apiKey, projet: projet, region: region)
    }
  }

  func session(_ session: WCSession, activationDidCompleteWith state: WCSessionActivationState, error: Error?) {
    signalerAppli(session)
  }

  /// L'appli SPM installée ou retirée de l'iPhone
  func sessionCompanionAppInstalledDidChange(_ session: WCSession) {
    signalerAppli(session)
  }

  private func signalerAppli(_ session: WCSession) {
    let installee = session.activationState == .activated && session.isCompanionAppInstalled
    Task { @MainActor in Tournee.shared.noterAppliIphone(installee) }
  }

  func session(_ session: WCSession, didReceiveMessage message: [String: Any]) {
    recevoir(message)
  }

  func session(_ session: WCSession, didReceiveUserInfo userInfo: [String: Any] = [:]) {
    recevoir(userInfo)
  }
}
