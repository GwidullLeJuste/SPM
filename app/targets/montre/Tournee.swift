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
  /// L'appli SPM est sur l'iPhone jumelé : c'est elle qui copie les photos de la GoPro
  @Published private(set) var appliIphone = false
  /// Onglet et photos GoPro : compte de Ludwig (serveur) et appli SPM sur l'iPhone
  var goproVisible: Bool { donnees?.gopro == true && appliIphone }
  /// Change à chaque connexion ou déconnexion : une réponse d'avant est ignorée
  private(set) var tour = 0

  private init() {
    donnees = Tournee.lireCache()
    Task {
      connecte = await Session.shared.estConnecte
      if connecte { await rafraichir() }
    }
  }

  func noterAppliIphone(_ installee: Bool) { appliIphone = installee }

  // MARK: Connexion

  func connecter(jeton: String, apiKey: String, projet: String, region: String) async {
    await ouvrir { try await Session.shared.connecter(jeton: jeton, apiKey: apiKey, projet: projet, region: region) }
  }

  /// Sans l'iPhone
  func connecter(mail: String, motDePasse: String) async {
    await ouvrir { try await Session.shared.connecter(mail: mail, motDePasse: motDePasse) }
  }

  private func ouvrir(_ session: () async throws -> Void) async {
    do {
      try await session()
      // La tournée d'un autre compte ne reste jamais ; les attestations : Session.connecter
      tour += 1
      donnees = nil
      Tournee.effacerFichiers()
      connecte = true
      erreur = nil
      chargement = false
      actions = ActionsGardees.lire()
      refus = ActionsGardees.refus
      await envoyerActions()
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
    oublierActions()
    WidgetCenter.shared.reloadAllTimelines()
  }

  /// Avant d'ouvrir une autre session (Session.connecter) : plus rien de l'ancienne en mémoire
  func oublierActions() {
    tour += 1
    actions = []
    refus = nil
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

  private struct Ok: Decodable { let ok: Bool }

  /// Envoie une action au serveur ; renvoie le message d'erreur, ou nil si c'est fait ou gardé
  func agir(_ action: [String: String]) async -> String? {
    // Toujours dans l'ordre : « Terminé » ne passe pas avant un « Je commence » qui attend
    guard actions.isEmpty else { return garder(action) }
    let ici = tour
    let deconnectee = "Action non enregistrée : la montre a été déconnectée."
    do {
      _ = try await Session.shared.appeler("montreAction", action, retour: Ok.self)
      WKInterfaceDevice.current().play(.success)
      await rafraichir()
      return nil
    } catch ErreurSession.reseau {
      return ici == tour ? garder(action) : deconnectee
    } catch ErreurSession.occupe {
      return ici == tour ? garder(action) : deconnectee
    } catch ErreurSession.deconnecte(let m) {
      guard ici == tour else { return m }
      await deconnecter()
      return m
    } catch {
      WKInterfaceDevice.current().play(.failure)
      return error.localizedDescription
    }
  }

  /// Bons et annuaire : jamais gardés sur la montre
  func chercher(_ q: String) async -> (trouve: Trouvailles?, message: String?) {
    let ici = tour
    do {
      let t = try await Session.shared.appeler("montreRecherche", ["q": q], retour: Trouvailles.self)
      return ici == tour ? (t, nil) : (nil, nil)
    } catch ErreurSession.deconnecte(let m) {
      if ici == tour {
        await deconnecter()
        erreur = m
      }
      return (nil, m)
    } catch {
      return (nil, error.localizedDescription)
    }
  }

  /// Lecture avec du réseau, jamais gardée sur la montre
  func lire<T: Decodable>(_ fonction: String, _ demande: [String: Any], _ type: T.Type) async -> (lu: T?, message: String?) {
    let ici = tour
    do {
      let corps = try JSONSerialization.data(withJSONObject: ["data": demande])
      let t = try await Session.shared.appeler(fonction, corps: corps, retour: T.self)
      return ici == tour ? (t, nil) : (nil, nil)
    } catch ErreurSession.deconnecte(let m) {
      if ici == tour {
        await deconnecter()
        erreur = m
      }
      return (nil, m)
    } catch {
      return (nil, error.localizedDescription)
    }
  }

  /// Rendez-vous, événement, urgence, commande. `message` : le refus, ou l'avertissement d'une demande enregistrée
  func agenda(_ demande: [String: Any], vers: String = "montreAgenda") async -> (ok: Bool, message: String?) {
    struct Reponse: Decodable { let alerte: String? }
    let ici = tour
    do {
      let corps = try JSONSerialization.data(withJSONObject: ["data": demande])
      let r = try await Session.shared.appeler(vers, corps: corps, retour: Reponse.self)
      WKInterfaceDevice.current().play(.success)
      await rafraichir()
      return (true, r.alerte?.isEmpty == false ? r.alerte : nil)
    } catch ErreurSession.deconnecte(let m) {
      if ici == tour {
        await deconnecter()
        erreur = m
      }
      return (false, m)
    } catch ErreurSession.perimee {
      await rafraichir()
      switch vers {
      case "montreAgenda": return (false, "Ce rendez-vous a changé sur un autre appareil. Revenez en arrière et rouvrez-le.")
      case "montreDocuments": return (false, "Ce document a changé sur un autre appareil. Relisez-le avant de recommencer.")
      default: return (false, "Cette commande a changé sur un autre appareil. Relisez-la avant de recommencer.")
      }
    } catch {
      WKInterfaceDevice.current().play(.failure)
      // Enregistrée peut-être : fermer l'écran et recommencer la ferait deux fois
      if ErreurSession.sansReponse(error) {
        return (false, "Réponse non reçue. Réessayez ici : si vous fermez, vérifiez d'abord que rien n'est enregistré.")
      }
      return (false, error.localizedDescription)
    }
  }

  // MARK: Actions gardées sans réseau

  /// « Je commence », « Terminé », « Récupéré » faits sans réseau, dans l'ordre
  @Published private(set) var actions: [[String: String]] = ActionsGardees.lire()
  /// Actions refusées par le serveur : affichées jusqu'à ce que la personne ait lu
  @Published private(set) var refus: String? = ActionsGardees.refus
  private var envoiActions = false

  func refusLu() {
    refus = nil
    ActionsGardees.refus = nil
  }

  /// Dernière action qui attend pour ce bon ou cette commande
  func attente(_ id: String) -> String? {
    actions.last { $0["bonId"] == id || $0["commandeId"] == id }?["type"]
  }

  private func garder(_ action: [String: String]) -> String? {
    actions.append(action.merging(["le": String(Date().timeIntervalSince1970)]) { $1 })
    ActionsGardees.ecrire(actions)
    WKInterfaceDevice.current().play(.click)
    planifier()
    // Le serveur n'a peut-être eu qu'un raté : nouvel essai tout de suite, sans attendre le retour du réseau
    Task {
      try? await Task.sleep(for: .seconds(5))
      await envoyerActions()
    }
    return nil
  }

  /// Le serveur revérifie chaque action : refusée (bon modifié entre-temps), elle est retirée et dite
  func envoyerActions() async {
    guard connecte, !envoiActions, !actions.isEmpty else { return }
    let ici = tour
    envoiActions = true
    defer { envoiActions = false }
    var refusee = false
    while let action = actions.first {
      var non: String?
      do {
        if ActionsGardees.ancienne(action) { throw ErreurSession.serveur("elle date de plus de 7 jours.") }
        _ = try await Session.shared.appeler("montreAction", action.filter { $0.key != "le" }, retour: Ok.self)
      } catch ErreurSession.deconnecte(let m) {
        guard ici == tour else { return }
        await deconnecter()
        erreur = m
        return
      } catch ErreurSession.serveur(let m) {
        non = "« \(ActionsGardees.titre(action)) » n'a pas été enregistré : \(m)"
      } catch {
        return
      }
      guard ici == tour, !actions.isEmpty else { return }
      actions.removeFirst()
      ActionsGardees.ecrire(actions)
      if let non {
        refusee = true
        refus = [refus, non].compactMap { $0 }.joined(separator: "\n")
        ActionsGardees.refus = refus
      }
    }
    WKInterfaceDevice.current().play(refusee ? .failure : .success)
    await rafraichir()
  }

  /// Mise à jour en arrière-plan toutes les 30 minutes environ (complication à jour), plus tôt si une
  /// attestation attend le réseau
  func planifier() {
    WKApplication.shared().scheduleBackgroundRefresh(
      withPreferredDate: Date().addingTimeInterval(Gardees.enAttente || !actions.isEmpty ? 10 * 60 : 30 * 60),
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

/// Actions faites sans réseau (types et identifiants seulement). Même durée de vie que les attestations
/// gardées (Gardees) : effacées par une déconnexion demandée ou un autre compte.
enum ActionsGardees {
  private static let cle = "spm.actions"
  private static let cleRefus = "spm.actions.refus"

  static func lire() -> [[String: String]] {
    UserDefaults.standard.array(forKey: cle) as? [[String: String]] ?? []
  }

  static func ecrire(_ a: [[String: String]]) {
    if a.isEmpty { effacer() } else { UserDefaults.standard.set(a, forKey: cle) }
  }

  static func effacer() {
    UserDefaults.standard.removeObject(forKey: cle)
  }

  /// Refus pas encore lu par la personne
  static var refus: String? {
    get { UserDefaults.standard.string(forKey: cleRefus) }
    set { UserDefaults.standard.set(newValue, forKey: cleRefus) }
  }

  /// Le bon a pu changer depuis : plus de 7 jours, l'action n'est plus envoyée
  static func ancienne(_ a: [String: String]) -> Bool {
    Date().timeIntervalSince1970 - (Double(a["le"] ?? "") ?? 0) > 7 * 86_400
  }

  static func titre(_ a: [String: String]) -> String {
    switch a["type"] {
    case "commencer": return "Je commence"
    case "terminer": return "Terminé"
    default: return "Récupéré"
    }
  }
}
