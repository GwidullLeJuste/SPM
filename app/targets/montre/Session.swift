// Session Firebase de la montre, sans SDK : API REST d'Authentication et fonctions
// « callable » du serveur (montreTournee, montreAction, montreAttestation). Fonctionne en Wi-Fi ou en
// cellulaire, sans l'iPhone.

import Foundation

enum ErreurSession: LocalizedError {
  case nonConnecte
  case deconnecte(String)
  case serveur(String)
  /// Modifié sur un autre appareil : à relire
  case perimee(String)
  case reseau
  /// Le serveur n'a pas répondu : la demande peut être renvoyée telle quelle
  case occupe

  var errorDescription: String? {
    switch self {
    case .nonConnecte: return "La montre n'est pas connectée."
    case .deconnecte(let m): return m
    case .serveur(let m), .perimee(let m): return m
    case .reseau: return "Pas de connexion. Réessayez en Wi-Fi ou en cellulaire."
    case .occupe: return "Le serveur ne répond pas. Réessayez."
    }
  }

  /// Pas de réponse : la même demande peut repartir plus tard
  static func sansReponse(_ e: Error) -> Bool {
    switch e as? ErreurSession {
    case .reseau, .occupe, .nonConnecte: return true
    default: return false
    }
  }
}

/// Configuration publique de Firebase (la même que l'appli), mise dans l'appli au moment du build par
/// expo-target.config.js. Absente : la montre se connecte par l'iPhone, qui la transmet.
struct ConfigFirebase: Decodable {
  let apiKey: String
  let projet: String
  let region: String

  static let lue: ConfigFirebase? = {
    guard let url = Bundle.main.url(forResource: "firebase", withExtension: "json"),
          let data = try? Data(contentsOf: url)
    else { return nil }
    return try? JSONDecoder().decode(ConfigFirebase.self, from: data)
  }()
}

actor Session {
  static let shared = Session()

  private var ids: Identifiants? = Trousseau.lire()
  private var idToken: String?
  private var expire = Date.distantPast
  /// Change à chaque connexion ou déconnexion : une réponse demandée avant ne touche plus la session
  private var tour = 0

  var estConnecte: Bool { ids != nil }

  /// Compte de la session (« sub » du jeton)
  var uid: String? { idToken.flatMap(Session.uidDe) }

  private static func uidDe(_ jeton: String) -> String? {
    let parties = jeton.split(separator: ".")
    guard parties.count == 3 else { return nil }
    var b64 = parties[1].replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
    while b64.count % 4 != 0 { b64 += "=" }
    guard let data = Data(base64Encoded: b64),
          let o = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
    else { return nil }
    return o["sub"] as? String
  }

  /// Jeton à usage unique transmis par l'iPhone -> session propre à la montre
  func connecter(jeton: String, apiKey: String, projet: String, region: String) async throws {
    let url = URL(string: "https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=\(apiKey)")!
    let rep = try await poster(url, json: ["token": jeton, "returnSecureToken": true])
    guard let id = rep["idToken"] as? String, let refresh = rep["refreshToken"] as? String else {
      throw ErreurSession.serveur(Session.message(rep) ?? "La connexion a échoué.")
    }
    let nouveaux = Identifiants(apiKey: apiKey, projet: projet, region: region, refreshToken: refresh)
    // Plus aucun envoi pour l'ancien compte, et rien de ce qu'il a laissé, avant d'ouvrir la session
    deconnecter()
    let uid = Session.uidDe(id) ?? ""
    await MainActor.run {
      Tournee.shared.oublierActions()
      AttestationModele.toutOublier(effacer: false)
      Gardees.compte(uid)
    }
    tour += 1
    ids = nouveaux
    Trousseau.ecrire(nouveaux)
    idToken = id
    expire = Date().addingTimeInterval(Double(rep["expiresIn"] as? String ?? "3600").map { $0 - 120 } ?? 3000)
  }

  /// Première connexion sans l'iPhone : adresse et mot de passe, envoyés à Google seulement et jamais gardés.
  /// Le serveur donne ensuite le même jeton qu'à l'iPhone, qui ouvre la session propre à la montre.
  func connecter(mail: String, motDePasse: String) async throws {
    guard let c = ConfigFirebase.lue else { throw ErreurSession.nonConnecte }
    let google = URL(string: "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=\(c.apiKey)")!
    let rep = try await poster(google, json: ["email": mail, "password": motDePasse, "returnSecureToken": true])
    guard let id = rep["idToken"] as? String else { throw ErreurSession.serveur(Session.refus(rep)) }
    let serveur = URL(string: "https://\(c.region)-\(c.projet).cloudfunctions.net/montreJeton")!
    let recu = try await poster(serveur, json: ["data": [String: String]()], jeton: id)
    guard let jeton = (recu["result"] as? [String: Any])?["jeton"] as? String else {
      let erreur = recu["error"] as? [String: Any]
      let statut = erreur?["status"] as? String ?? ""
      if ["", "INTERNAL", "UNAVAILABLE", "DEADLINE_EXCEEDED", "RESOURCE_EXHAUSTED"].contains(statut) { throw ErreurSession.occupe }
      throw ErreurSession.serveur(erreur?["message"] as? String ?? "La connexion a échoué.")
    }
    try await connecter(jeton: jeton, apiKey: c.apiKey, projet: c.projet, region: c.region)
  }

  func deconnecter() {
    tour += 1
    ids = nil
    idToken = nil
    expire = .distantPast
    Trousseau.effacer()
  }

  private func jetonValide() async throws -> String {
    if let t = idToken, expire > Date() { return t }
    guard let ids else { throw ErreurSession.nonConnecte }
    let ici = tour
    let url = URL(string: "https://securetoken.googleapis.com/v1/token?key=\(ids.apiKey)")!
    var req = URLRequest(url: url)
    req.httpMethod = "POST"
    req.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
    Session.entetes(&req)
    var permis = CharacterSet.alphanumerics
    permis.insert(charactersIn: "-_.")
    let refresh = ids.refreshToken.addingPercentEncoding(withAllowedCharacters: permis) ?? ""
    let corps = "grant_type=refresh_token&refresh_token=\(refresh)"
    req.httpBody = corps.data(using: .utf8)
    let (data, reponse) = try await Session.envoyer(req)
    guard ici == tour else { throw ErreurSession.nonConnecte }
    let rep = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] ?? [:]
    guard let http = reponse as? HTTPURLResponse else { throw ErreurSession.reseau }
    if http.statusCode == 400 || http.statusCode == 401 || http.statusCode == 403 {
      // Compte désactivé ou supprimé, session révoquée : la montre oublie tout
      deconnecter()
      throw ErreurSession.deconnecte("Session terminée. Reconnectez la montre.")
    }
    guard http.statusCode == 200, let t = rep["id_token"] as? String else {
      throw ErreurSession.occupe
    }
    if let r = rep["refresh_token"] as? String, r != ids.refreshToken {
      var maj = ids
      maj.refreshToken = r
      self.ids = maj
      Trousseau.ecrire(maj)
    }
    idToken = t
    expire = Date().addingTimeInterval(Double(rep["expires_in"] as? String ?? "3600").map { $0 - 120 } ?? 3000)
    return t
  }

  /// Appelle une fonction du serveur et décode `result`
  func appeler<T: Decodable>(_ nom: String, _ donnees: [String: String] = [:], retour: T.Type) async throws -> T {
    try await appeler(nom, corps: JSONSerialization.data(withJSONObject: ["data": donnees]), retour: retour)
  }

  /// `corps` : la demande déjà mise en JSON, sous la clé « data »
  func appeler<T: Decodable>(_ nom: String, corps: Data, retour: T.Type) async throws -> T {
    guard let ids else { throw ErreurSession.nonConnecte }
    let ici = tour
    for essai in 0..<2 {
      let jeton = try await jetonValide()
      guard ici == tour else { throw ErreurSession.nonConnecte }
      let url = URL(string: "https://\(ids.region)-\(ids.projet).cloudfunctions.net/\(nom)")!
      var req = URLRequest(url: url)
      req.httpMethod = "POST"
      req.setValue("application/json", forHTTPHeaderField: "Content-Type")
      req.setValue("Bearer \(jeton)", forHTTPHeaderField: "Authorization")
      req.httpBody = corps
      let (data, reponse) = try await Session.envoyer(req)
      guard ici == tour else { throw ErreurSession.nonConnecte }
      guard let http = reponse as? HTTPURLResponse else { throw ErreurSession.reseau }
      if http.statusCode == 200 {
        return try JSONDecoder().decode(Enveloppe<T>.self, from: data).result
      }
      let rep = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] ?? [:]
      let erreur = rep["error"] as? [String: Any]
      let statut = erreur?["status"] as? String ?? ""
      if statut == "UNAUTHENTICATED" && essai == 0 {
        idToken = nil
        continue
      }
      if statut == "PERMISSION_DENIED" || statut == "UNAUTHENTICATED" {
        deconnecter()
        throw ErreurSession.deconnecte(erreur?["message"] as? String ?? "Accès refusé.")
      }
      if ["", "INTERNAL", "UNAVAILABLE", "DEADLINE_EXCEEDED", "RESOURCE_EXHAUSTED"].contains(statut) { throw ErreurSession.occupe }
      let message = erreur?["message"] as? String ?? "Le serveur ne répond pas."
      throw statut == "ABORTED" ? ErreurSession.perimee(message) : ErreurSession.serveur(message)
    }
    throw ErreurSession.serveur("Le serveur ne répond pas.")
  }

  // MARK: Utilitaires

  private func poster(_ url: URL, json: [String: Any], jeton: String? = nil) async throws -> [String: Any] {
    var req = URLRequest(url: url)
    req.httpMethod = "POST"
    req.setValue("application/json", forHTTPHeaderField: "Content-Type")
    if let jeton {
      req.setValue("Bearer \(jeton)", forHTTPHeaderField: "Authorization")
    } else {
      Session.entetes(&req)
    }
    req.httpBody = try JSONSerialization.data(withJSONObject: json)
    let (data, _) = try await Session.envoyer(req)
    return (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] ?? [:]
  }

  /// Si la clé d'API est limitée aux applis Apple, Google vérifie cet identifiant
  private static func entetes(_ req: inout URLRequest) {
    if let id = Bundle.main.bundleIdentifier {
      req.setValue(id, forHTTPHeaderField: "X-Ios-Bundle-Identifier")
    }
  }

  private static func envoyer(_ req: URLRequest) async throws -> (Data, URLResponse) {
    var r = req
    // Au-delà, la saisie est gardée sur la montre et repart plus tard
    r.timeoutInterval = 20
    do {
      return try await URLSession.shared.data(for: r)
    } catch {
      throw ErreurSession.reseau
    }
  }

  /// Mêmes phrases que l'appli ; on ne dit pas si l'adresse existe
  private static func refus(_ rep: [String: Any]) -> String {
    let code = (rep["error"] as? [String: Any])?["message"] as? String ?? ""
    if code.hasPrefix("TOO_MANY_ATTEMPTS") { return "Trop d'essais. Attendez quelques minutes." }
    if code.hasPrefix("USER_DISABLED") { return "Compte désactivé." }
    if ["INVALID_LOGIN_CREDENTIALS", "INVALID_PASSWORD", "EMAIL_NOT_FOUND", "INVALID_EMAIL"].contains(where: code.hasPrefix) {
      return "Adresse ou mot de passe incorrect."
    }
    return "Connexion impossible. Réessayez, ou connectez la montre depuis l'iPhone."
  }

  private static func message(_ rep: [String: Any]) -> String? {
    ((rep["error"] as? [String: Any])?["message"] as? String).map { _ in
      "La connexion a échoué. Recommencez."
    }
  }
}

/// Réponse d'une fonction du serveur (Swift interdit ce type à l'intérieur d'une fonction générique)
private struct Enveloppe<T: Decodable>: Decodable {
  let result: T
}
