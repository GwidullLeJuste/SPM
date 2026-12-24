// Enchaîne Bluetooth, Wi-Fi et copie des photos. Une seule liaison à la fois.
import Foundation

struct Resultat {
  var valeurs: [String: Any] = [:]
  static func erreur(_ e: Error) -> Resultat { Resultat(valeurs: ["erreur": (e as? Souci)?.code ?? "inconnue"]) }
}

@MainActor
final class Lien {
  static let shared = Lien()
  private var camera: Camera?
  private var reseau: Reseau?
  private var ssid: String?
  private var tour = 0
  private var fermeture: Task<Void, Never>?

  /// Trouve la GoPro, rejoint son Wi-Fi et rend la liste brute de ses fichiers.
  func connecter(_ etape: @escaping (String) -> Void) async -> Resultat {
    await fermer()
    tour += 1
    let t = tour
    do {
      let c = Camera()
      camera = c
      etape("recherche")
      try await c.connecter()
      try verifier(t)
      etape("wifi")
      let w = try await c.allumerWifi()
      try verifier(t)
      ssid = w.nom
      try await Reseau.rejoindre(w.nom, w.motDePasse)
      if t != tour { Reseau.quitter(w.nom) }  // fermé pendant la demande d'iOS
      try verifier(t)
      etape("photos")
      let r = Reseau()
      reseau = r
      let json = try await r.premiereListe()
      try verifier(t)
      c.retenir()
      return Resultat(valeurs: ["liste": json])
    } catch {
      guard t == tour else { return .erreur(Souci("annule")) }
      await fermer()
      return .erreur(error)
    }
  }

  func vignette(_ chemin: String) async -> Resultat {
    guard let reseau else { return .erreur(Souci("perdue")) }
    do { return Resultat(valeurs: ["uri": try await reseau.vignette(chemin).absoluteString]) } catch { return .erreur(error) }
  }

  func photo(_ chemin: String) async -> Resultat {
    guard let reseau else { return .erreur(Souci("perdue")) }
    do {
      let p = try await reseau.photo(chemin)
      return Resultat(valeurs: ["uri": p.url.absoluteString, "largeur": p.largeur, "hauteur": p.hauteur])
    } catch { return .erreur(error) }
  }

  /// Quitte le Wi-Fi de la GoPro, l'éteint et coupe le Bluetooth. Sans effet si rien n'est ouvert.
  func fermer() async {
    tour += 1
    let precedente = fermeture
    let (c, r, s) = (camera, reseau, ssid)
    (camera, reseau, ssid) = (nil, nil, nil)
    r?.arreter()
    if let s { Reseau.quitter(s) }
    let f = Task {
      await precedente?.value
      await c?.fermer(eteindreWifi: true)
      if r != nil { Reseau.effacerVignettes() }
    }
    fermeture = f
    await f.value
  }

  private func verifier(_ t: Int) throws { if t != tour { throw Souci("annule") } }
}
