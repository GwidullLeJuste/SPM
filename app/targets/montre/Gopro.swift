// Déclencher la GoPro depuis la montre, sans l'iPhone (Bluetooth). Pour Ludwig seul : l'onglet
// n'apparaît que si le serveur l'envoie (montreTournee). Aucune photo sur la montre : l'attestation
// (Attestation.swift) retient leur nom et l'iPhone les copie ensuite, ou bouton « GoPro » de SPM.

import SwiftUI
import WatchKit

@MainActor
final class GoproMontre: ObservableObject {
  enum Etat { case arretee, connexion, prete, prise }

  @Published private(set) var etat = Etat.arretee
  @Published private(set) var message: String?
  @Published private(set) var prises = 0
  private var camera: Camera?
  /// Écran quitté pendant une prise : la liaison attend le nom de la photo avant de se couper
  private var aFermer = false

  /// Liaison ouverte dès que l'onglet est affiché, pour que la photo parte tout de suite
  func ouvrir() async {
    aFermer = false
    if let camera, camera.ouverte { return }
    let c = Camera()
    camera = c
    etat = .connexion
    message = nil
    do {
      try await c.connecter()
      if camera === c { etat = .prete }
    } catch { echec(c, error) }
  }

  /// `apres` reçoit le nom de la photo sur la carte, ou nil si la GoPro ne le donne pas
  func photo(_ apres: (String?) async -> Void) async {
    guard etat != .prise, etat != .connexion else { return }
    await ouvrir()
    guard let c = camera, c.ouverte, etat == .prete else { return }
    etat = .prise
    message = nil
    do {
      let nom = try await c.prendrePhoto()
      c.retenir()
      prises += 1
      WKInterfaceDevice.current().play(.success)
      if camera === c { etat = .prete }
      await apres(nom)
      if aFermer { await fermer() }
    } catch { echec(c, error) }
  }

  func fermer() async {
    aFermer = etat == .prise
    if aFermer { return }
    let c = camera
    camera = nil
    etat = .arretee
    message = nil
    await c?.fermer(eteindreWifi: false)
  }

  private func echec(_ c: Camera, _ erreur: Error) {
    guard camera === c else { return }  // onglet quitté entre-temps
    let code = (erreur as? Souci)?.code ?? ""
    // Seule une caméra occupée garde sa liaison : sinon « Réessayer » en ouvre une neuve
    etat = c.ouverte && etat == .prise && code == "occupee" ? .prete : .arretee
    message = Self.texte(code)
    WKInterfaceDevice.current().play(.failure)
    if etat == .arretee || aFermer {
      aFermer = false
      etat = .arretee
      camera = nil
      Task { await c.fermer(eteindreWifi: false) }
    }
  }

  private static func texte(_ code: String) -> String {
    switch code {
    case "bluetooth": return "Bluetooth éteint ou refusé (Réglages de la montre)."
    case "introuvable": return "GoPro introuvable. Allumez-la, puis réessayez."
    case "association":
      return "Première fois : sur la GoPro, ouvrez le menu pour connecter un nouvel appareil, puis réessayez."
    case "perdue": return "Liaison coupée. Réessayez."
    case "occupee": return "La GoPro est occupée. Vérifiez son écran."
    default: return "La GoPro ne répond pas. Réessayez."
    }
  }
}

/// Onglet « GoPro »
struct GoproVue: View {
  let affichee: Bool

  var body: some View {
    ScrollView {
      VStack(spacing: 8) {
        Declencheur(affiche: affichee)
        Text("À joindre dans SPM sur l'iPhone, bouton « GoPro ».")
          .font(.caption2)
          .foregroundStyle(.secondary)
          .multilineTextAlignment(.center)
      }
    }
    .navigationTitle("GoPro")
  }
}

/// Bouton « Photo » : ouvre la liaison dès qu'il est affiché, la coupe quand il ne l'est plus
struct Declencheur: View {
  /// Faux tant que l'onglet n'est que préparé par la pile verticale
  let affiche: Bool
  var apres: (String?) async -> Void = { _ in }
  @StateObject private var gopro = GoproMontre()
  @Environment(\.scenePhase) private var phase

  private var occupee: Bool { gopro.etat == .prise || gopro.etat == .connexion }

  var body: some View {
    VStack(spacing: 8) {
      Button {
        Task { await gopro.photo(apres) }
      } label: {
        VStack(spacing: 4) {
          if occupee {
            ProgressView().tint(.black)
          } else {
            Image(systemName: "camera.fill").font(.title)
          }
          Text(titre).font(.headline)
        }
        .frame(maxWidth: .infinity, minHeight: 84)
      }
      .buttonStyle(.borderedProminent)
      .buttonBorderShape(.roundedRectangle(radius: 24))
      .tint(.white)
      .foregroundStyle(.black)
      .disabled(occupee)
      if let m = gopro.message {
        Text(m).font(.footnote).multilineTextAlignment(.center)
      } else if gopro.prises > 0 {
        Text("\(gopro.prises) photo\(gopro.prises > 1 ? "s" : "") prise\(gopro.prises > 1 ? "s" : "")")
          .font(.footnote)
      }
    }
    .onAppear { suivre(affiche, phase) }
    .onChange(of: affiche) { _, a in suivre(a, phase) }
    .onChange(of: phase) { _, p in suivre(affiche, p) }
    .onDisappear { Task { await gopro.fermer() } }
  }

  /// Poignet baissé un instant (« inactive ») : la liaison reste ouverte
  private func suivre(_ affiche: Bool, _ phase: ScenePhase) {
    if affiche && phase == .active {
      Task { await gopro.ouvrir() }
    } else if !affiche || phase == .background {
      Task { await gopro.fermer() }
    }
  }

  private var titre: String {
    switch gopro.etat {
    case .connexion: return "Connexion…"
    case .prise: return "Photo…"
    default: return gopro.message == nil ? "Photo" : "Réessayer"
    }
  }
}
