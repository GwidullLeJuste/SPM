// Wi-Fi de la GoPro : le rejoindre, lire la liste, copier les photos, le quitter.
import Foundation
import ImageIO
import NetworkExtension

@MainActor
final class Reseau: NSObject, URLSessionTaskDelegate {
  private static let base = "http://10.5.5.9:8080"
  private static let tailleMax: Int64 = 60_000_000
  private nonisolated static let dossier = FileManager.default.temporaryDirectory.appendingPathComponent("spm-gopro")

  private var arrete = false
  private var enCours = 0

  // Wi-Fi seulement : sinon l'iPhone chercherait la GoPro par la 5G. Rien n'est gardé en cache
  private lazy var session: URLSession = {
    let c = URLSessionConfiguration.ephemeral
    c.allowsCellularAccess = false
    c.timeoutIntervalForRequest = 15
    c.timeoutIntervalForResource = 120
    return URLSession(configuration: c, delegate: self, delegateQueue: nil)
  }()

  // MARK: Wi-Fi

  static func rejoindre(_ nom: String, _ motDePasse: String) async throws {
    // iOS refuse (et peut planter) avec un nom ou un mot de passe hors limites
    guard (1...32).contains(nom.utf8.count), (8...63).contains(motDePasse.utf8.count) else { throw Souci("wifi") }
    let c = NEHotspotConfiguration(ssid: nom, passphrase: motDePasse, isWEP: false)
    // Une fois : iOS quitte ce Wi-Fi dès que SPM passe en arrière-plan
    c.joinOnce = true
    do {
      try await NEHotspotConfigurationManager.shared.apply(c)
    } catch let e as NSError where e.domain == NEHotspotConfigurationErrorDomain {
      if e.code == NEHotspotConfigurationError.alreadyAssociated.rawValue { return }
      throw Souci(e.code == NEHotspotConfigurationError.userDenied.rawValue ? "wifi_refuse" : "wifi")
    }
  }

  static func quitter(_ nom: String) {
    NEHotspotConfigurationManager.shared.removeConfiguration(forSSID: nom)
  }

  // MARK: Fichiers

  func liste() async throws -> String {
    let u = try await copier("/gopro/media/list", vers: "vignettes")
    defer { try? FileManager.default.removeItem(at: u) }
    return String(decoding: try Data(contentsOf: u), as: UTF8.self)
  }

  /// La GoPro met quelques secondes à répondre après la connexion.
  func premiereListe() async throws -> String {
    var essais = 0
    while true {
      do { return try await liste() } catch {
        essais += 1
        if essais >= 8 || error as? Souci == Souci("annule") { throw error }
        try await Task.sleep(for: .seconds(2))
      }
    }
  }

  func vignette(_ chemin: String) async throws -> URL {
    guard GoPro.cheminValide(chemin) else { throw Souci("photo") }
    return try await copier("/gopro/media/thumbnail?path=\(chemin)", vers: "vignettes")
  }

  func photo(_ chemin: String) async throws -> (url: URL, largeur: Int, hauteur: Int) {
    guard GoPro.cheminValide(chemin) else { throw Souci("photo") }
    let u = try await copier("/videos/DCIM/\(chemin)", vers: "photos")
    guard let s = CGImageSourceCreateWithURL(u as CFURL, nil),
      let p = CGImageSourceCopyPropertiesAtIndex(s, 0, nil) as? [CFString: Any],
      let l = p[kCGImagePropertyPixelWidth] as? Int, let h = p[kCGImagePropertyPixelHeight] as? Int
    else {
      try? FileManager.default.removeItem(at: u)
      throw Souci("photo")
    }
    // Photo tournée d'un quart de tour : largeur et hauteur échangées à l'écran
    let tournee = (p[kCGImagePropertyOrientation] as? Int ?? 1) >= 5
    return (u, tournee ? h : l, tournee ? l : h)
  }

  /// Annule les copies. La session n'est fermée qu'une fois vide : iOS fait planter l'appli
  /// si une copie démarre sur une session déjà fermée.
  func arreter() {
    arrete = true
    session.getAllTasks { $0.forEach { $0.cancel() } }
    if enCours == 0 { session.finishTasksAndInvalidate() }
  }

  nonisolated static func effacerVignettes() { try? FileManager.default.removeItem(at: dossier.appendingPathComponent("vignettes")) }
  nonisolated static func toutEffacer() { try? FileManager.default.removeItem(at: dossier) }

  private func copier(_ chemin: String, vers sous: String) async throws -> URL {
    guard let url = URL(string: Self.base + chemin) else { throw Souci("photo") }
    guard !arrete else { throw Souci("annule") }
    enCours += 1
    defer {
      enCours -= 1
      if arrete, enCours == 0 { session.finishTasksAndInvalidate() }
    }
    do {
      let (recu, reponse) = try await session.download(from: url)
      defer { try? FileManager.default.removeItem(at: recu) }
      guard !arrete else { throw Souci("annule") }
      let taille = (try FileManager.default.attributesOfItem(atPath: recu.path)[.size] as? NSNumber)?.int64Value ?? 0
      guard (reponse as? HTTPURLResponse)?.statusCode == 200, taille > 0, taille <= Self.tailleMax else {
        throw Souci("photo")
      }
      let d = Self.dossier.appendingPathComponent(sous)
      try FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
      let cible = d.appendingPathComponent("\(UUID().uuidString).jpg")
      try FileManager.default.moveItem(at: recu, to: cible)
      return cible
    } catch let e as Souci {
      throw e
    } catch {
      throw Souci((error as? URLError)?.code == .cancelled ? "annule" : "perdue")
    }
  }

  // La GoPro ne redirige jamais : aucune autre adresse n'est suivie
  nonisolated func urlSession(
    _ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void
  ) {
    completionHandler(nil)
  }
}
