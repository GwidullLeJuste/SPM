// État de l'appli de la montre : tournée gardée sur la montre (fichier protégé), mise à
// jour par le serveur, et copie sans code ni nom pour les widgets du cadran.

import Foundation
import WatchKit
import WidgetKit

@MainActor
final class Tournee: ObservableObject {
  static let shared = Tournee()
  static let groupe = "group.fr.spm.bons.montre"

  @Published private(set) var donnees: MontreDonnees?
  @Published private(set) var connecte = false
  @Published private(set) var chargement = false
  @Published var erreur: String?
  /// Change à chaque connexion ou déconnexion : une réponse d'avant est ignorée
  private var tour = 0

  private init() {
    donnees = Tournee.lireCache()
    Task {
      connecte = await Session.shared.estConnecte
      if connecte { await rafraichir() }
    }
  }

  // MARK: Connexion

  func connecter(jeton: String, apiKey: String, projet: String, region: String) async {
    do {
      try await Session.shared.connecter(jeton: jeton, apiKey: apiKey, projet: projet, region: region)
      // La tournée d'un autre compte ne reste jamais ; les attestations : Session.connecter
      tour += 1
      donnees = nil
      Tournee.effacerFichiers()
      connecte = true
      erreur = nil
      chargement = false
      await rafraichir()
      planifier()
      await AttestationModele.toutEnvoyer()
    } catch {
      erreur = error.localizedDescription
    }
  }

  /// `effacer` : la personne accepte de perdre ce qui n'est pas envoyé
  func deconnecter(effacer: Bool = false) async {
    tour += 1
    await Session.shared.deconnecter()
    connecte = false
    chargement = false
    donnees = nil
    Tournee.effacerFichiers()
    AttestationModele.toutOublier(effacer: effacer)
    WidgetCenter.shared.reloadAllTimelines()
  }

  // MARK: Données

  func rafraichir() async {
    guard connecte, !chargement else { return }
    let ici = tour
    chargement = true
    defer { if ici == tour { chargement = false } }
    do {
      let d = try await Session.shared.appeler("montreTournee", retour: MontreDonnees.self)
      guard ici == tour else { return }
      donnees = d
      erreur = nil
      Tournee.ecrireCache(d)
      if let uid = await Session.shared.uid { Gardees.noterCompte(uid) }
    } catch ErreurSession.deconnecte(let m) {
      guard ici == tour else { return }
      await deconnecter()
      erreur = m
    } catch {
      guard ici == tour else { return }
      erreur = error.localizedDescription
    }
  }

  /// Envoie une action au serveur ; renvoie le message d'erreur, ou nil si c'est fait
  func agir(_ action: [String: String]) async -> String? {
    do {
      struct Ok: Decodable { let ok: Bool }
      _ = try await Session.shared.appeler("montreAction", action, retour: Ok.self)
      WKInterfaceDevice.current().play(.success)
      await rafraichir()
      return nil
    } catch ErreurSession.deconnecte(let m) {
      await deconnecter()
      return m
    } catch {
      WKInterfaceDevice.current().play(.failure)
      return error.localizedDescription
    }
  }

  /// Mise à jour en arrière-plan toutes les 30 minutes environ (complication à jour), plus tôt si une
  /// attestation attend le réseau
  func planifier() {
    WKApplication.shared().scheduleBackgroundRefresh(
      withPreferredDate: Date().addingTimeInterval(Gardees.enAttente ? 10 * 60 : 30 * 60),
      userInfo: "tournee" as NSString
    ) { _ in }
  }

  // MARK: Fichiers

  private static var dossier: URL {
    let d = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
    try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
    return d
  }
  private static var fichierCache: URL { dossier.appendingPathComponent("tournee.json") }
  private static var fichierCadran: URL? {
    FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: groupe)?
      .appendingPathComponent("cadran.json")
  }

  private static func lireCache() -> MontreDonnees? {
    guard let data = try? Data(contentsOf: fichierCache) else { return nil }
    return try? JSONDecoder().decode(MontreDonnees.self, from: data)
  }

  private static func ecrireCache(_ d: MontreDonnees) {
    // La tournée contient les codes d'accès : fichier chiffré tant que la montre n'a pas
    // été déverrouillée depuis son démarrage
    if let data = try? JSONEncoder().encode(d) {
      try? data.write(to: fichierCache, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }
    // Widgets du cadran : heure, numéro, lieu et matériel seulement
    let cadran = CadranDonnees(
      bureau: d.bureau,
      rdvs: d.rdvs.prefix(20).map {
        RdvCadran(
          bonId: $0.bonId, debut: $0.debut, fin: $0.fin, heure: $0.heure,
          titre: $0.titre, lieu: $0.lieu, enCours: $0.enCours
        )
      },
      materiel: d.materiel.prefix(12).map { MaterielCadran(quoi: $0.quoi, chez: $0.chez) },
      majA: d.majA
    )
    if let url = fichierCadran, let data = try? JSONEncoder().encode(cadran) {
      try? data.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }
    WidgetCenter.shared.reloadAllTimelines()
  }

  private static func effacerFichiers() {
    try? FileManager.default.removeItem(at: fichierCache)
    if let url = fichierCadran { try? FileManager.default.removeItem(at: url) }
  }
}
