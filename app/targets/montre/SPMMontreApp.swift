// Appli Apple Watch de SPM.

import SwiftUI
import WatchKit

@main
struct SPMMontreApp: App {
  @StateObject private var tournee = Tournee.shared
  @Environment(\.scenePhase) private var phase

  init() {
    Liaison.shared.activer()
    RetourReseau.shared.suivre()
  }

  var body: some Scene {
    WindowGroup {
      RacineVue()
        .environmentObject(tournee)
        .onChange(of: phase) { _, nouvelle in
          if nouvelle == .active {
            Task { await AttestationModele.toutEnvoyer() }
            Task {
              await tournee.envoyerActions()
              await tournee.rafraichir()
            }
          }
        }
    }
    .backgroundTask(.appRefresh("tournee")) {
      await Tournee.shared.envoyerActions()
      await AttestationModele.toutEnvoyer()
      await Tournee.shared.rafraichir()
      await Tournee.shared.planifier()
    }
  }
}
