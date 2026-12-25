// L'attestation continue sans réseau : chaque saisie (texte, quantité, avis, signature) est d'abord
// gardée sur la montre, puis envoyée dans l'ordre, tout de suite ou au retour du réseau. Chaque saisie
// a sa clé : renvoyée après une coupure, le serveur ne l'enregistre pas deux fois. Rien n'est supprimé
// sans que la personne le demande. La validation, elle, demande du réseau.

import Combine
import Foundation
import Network
import WatchKit

struct Attestation: Codable {
  struct Ligne: Codable {
    let code: String
    let designation: String
    var quantite: Double
    let unite: String
  }
  struct Photo: Codable {
    let chemin: String
    let categorie: String
  }
  struct Signataire: Codable, Hashable {
    let cle: String
    let libelle: String
    let nom: String
  }

  let id: String
  let version: Double
  let date: String
  let validee: Bool
  var constat: String
  var travaux: String
  var defauts: String
  var aReprendre: Bool
  var reste: String
  var lignes: [Ligne]
  var photos: [Photo]
  var note: Int
  var avis: String
  let signataires: [Signataire]
  var signePar: String
  var jaiSigne: Bool
  var manques: [String]
  /// Numéro d'un devis, donné par le serveur au premier enregistrement
  var numero: String?
}

struct CodeBpu: Decodable, Hashable {
  let code: String
  let designation: String
  let unite: String
}

/// Photo prise dont le nom n'est pas encore au serveur (pas de réseau)
struct PhotoEnAttente: Codable {
  let categorie: String
  let nom: String
  /// Attestation où elle a été prise ; id vide tant que le serveur ne l'a pas créée
  let id: String
  let date: String
  /// Heure de la prise ; absente des photos gardées par une ancienne version
  var le: Double?

  func pour(_ a: Attestation?) -> Bool { id.isEmpty ? date == a?.date : id == a?.id }
}

/// Une saisie qui attend d'être enregistrée par le serveur
struct Saisie: Codable {
  let cle: String
  let type: String
  /// Champs de la demande, en JSON
  let champs: Data
  let le: Double

  init(_ type: String, _ champs: [String: Any]) {
    cle = UUID().uuidString
    self.type = type
    self.champs = (try? JSONSerialization.data(withJSONObject: champs)) ?? Data()
    le = (Date().timeIntervalSince1970 * 1000).rounded()
  }

  var valeurs: [String: Any] { (try? JSONSerialization.jsonObject(with: champs)) as? [String: Any] ?? [:] }

  var titre: String {
    let v = valeurs
    switch type {
    case "texte":
      switch v["champ"] as? String {
      case "constat": return "Constat"
      case "travaux": return "Travaux"
      case "defauts": return "Défauts"
      default: return "Ce qui reste"
      }
    case "etat": return "Intervention"
    case "code", "quantite": return "Code \(v["code"] as? String ?? "")"
    case "avis": return "Avis"
    case "signer": return v["qui"] as? String == "intervenant" ? "Votre signature" : "Signature de \(v["nom"] as? String ?? "")"
    default: return "Photo"
    }
  }

  /// Montre la saisie à l'écran avant que le serveur l'ait reçue
  func appliquer(_ a: inout Attestation) {
    let v = valeurs
    let texte = v["texte"] as? String ?? ""
    switch type {
    case "texte":
      switch v["champ"] as? String {
      case "constat": a.constat = texte
      case "travaux": a.travaux = texte
      case "defauts": a.defauts = texte
      default: a.reste = texte
      }
    case "etat":
      a.aReprendre = v["aReprendre"] as? Bool ?? false
      if !a.aReprendre { a.reste = "" }
    case "code":
      let code = v["code"] as? String ?? ""
      if let i = a.lignes.firstIndex(where: { $0.code == code }) {
        a.lignes[i].quantite += 1
      } else {
        a.lignes.append(
          .init(code: code, designation: v["designation"] as? String ?? "", quantite: 1, unite: v["unite"] as? String ?? ""))
      }
    case "quantite":
      let code = v["code"] as? String ?? ""
      let rang = v["rang"] as? Int ?? -1
      let q = v["quantite"] as? Double ?? 0
      let ici = a.lignes.indices.contains(rang) && (code.isEmpty || a.lignes[rang].code == code)
      guard let i = ici ? rang : a.lignes.firstIndex(where: { !code.isEmpty && $0.code == code }) else { return }
      if q > 0 { a.lignes[i].quantite = q } else { a.lignes.remove(at: i) }
    case "retirerPhoto":
      a.photos.removeAll { $0.chemin == v["chemin"] as? String }
    case "avis":
      a.note = v["note"] as? Int ?? 0
      a.avis = texte
    case "signer":
      if v["qui"] as? String == "intervenant" { a.jaiSigne = true } else { a.signePar = v["nom"] as? String ?? "" }
    default: break
    }
  }
}

extension Attestation {
  /// Commencée sans réseau, avec ce que la tournée sait du rendez-vous. Le serveur la crée à l'envoi.
  init(sansReseau r: RdvMontre, devis: Bool = false) {
    id = ""
    version = 0
    date = Self.jour(devis ? Date() : r.dateDebut)
    validee = false
    constat = r.objet
    travaux = ""
    defauts = ""
    aReprendre = false
    reste = ""
    lignes = []
    photos = []
    note = 0
    avis = ""
    signataires = r.signataires ?? [Signataire(cle: "autre", libelle: "Une autre personne", nom: "")]
    signePar = ""
    jaiSigne = false
    manques = []
    manques = manquesIci(devis: devis)
  }

  static func jour(_ d: Date) -> String {
    let f = DateFormatter()
    f.locale = Locale(identifier: "en_US_POSIX")
    f.timeZone = TimeZone(identifier: "Europe/Paris")
    f.dateFormat = "yyyy-MM-dd"
    return f.string(from: d)
  }

  /// Mêmes contrôles et mêmes mots que le serveur (attestationManques), qui revérifie à la validation
  func manquesIci(devis: Bool) -> [String] {
    func vide(_ t: String) -> Bool { t.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }
    var l: [String] = []
    if devis {
      if vide(constat) { l.append("le constat") }
      if vide(travaux) { l.append("les travaux proposés") }
      if lignes.isEmpty { l.append("au moins une ligne de prix") }
      if photos.isEmpty { l.append("au moins une photo") }
      return l
    }
    if aReprendre && vide(reste) { l.append("ce qui reste à faire") }
    if vide(constat) { l.append("le constat") }
    if vide(travaux) { l.append("le compte-rendu") }
    if photos.isEmpty { l.append("au moins une photo") }
    if signePar.isEmpty { l.append("la signature") }
    if !jaiSigne { l.append("votre signature") }
    return l
  }
}

/// Envoi arrêté : la personne décide. Gardé avec le reste : SPM fermé, rien ne part sans sa réponse.
struct Pause: Codable {
  let titre: String
  let message: String
  /// Attestation modifiée sur un autre appareil entre-temps
  let ailleurs: Bool
  /// Photo refusée (son nom), sinon c'est la première saisie de la file
  var photo: String?
}

/// Ce que la montre garde pour l'attestation ou le devis d'un bon
struct Garde: Codable {
  /// Dernière attestation reçue du serveur, ou commencée sans réseau
  var base: Attestation?
  var file: [Saisie] = []
  var photos: [PhotoEnAttente] = []
  var pause: Pause?
  var maj = Date()

  /// Photos de cette attestation, tant qu'elle n'est pas validée
  var photosAEnvoyer: [PhotoEnAttente] { base?.validee == false ? photos.filter { $0.pour(base) } : [] }
}

/// Un seul fichier, chiffré tant que la montre n'a pas été déverrouillée depuis son démarrage (comme la
/// tournée) : il contient des textes et des signatures. Effacé quand la personne déconnecte la montre, ou
/// si un autre compte s'y connecte. Session coupée par le serveur ou depuis l'iPhone : gardé 7 jours pour
/// le même compte.
enum Gardees {
  private static let fichier: URL = {
    let d = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
    try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
    return d.appendingPathComponent("attestations.json")
  }()
  private static let anciennesPhotos = "spm.attestation.photos"
  private static let cleCompte = "spm.attestation.compte"
  private static var illisible: URL { fichier.appendingPathExtension("illisible") }

  /// Compte connecté : ce qu'un autre a laissé est effacé avant tout
  static func compte(_ uid: String) {
    if UserDefaults.standard.string(forKey: cleCompte) != uid { effacer() }
    UserDefaults.standard.set(uid, forKey: cleCompte)
  }

  /// Montre connectée avant que le compte soit noté
  static func noterCompte(_ uid: String) {
    if UserDefaults.standard.string(forKey: cleCompte) == nil { UserDefaults.standard.set(uid, forKey: cleCompte) }
  }

  /// Montre restée déconnectée : rien n'est gardé plus de 7 jours
  static func effacerAnciennes() {
    let limite = Date().addingTimeInterval(-7 * 86_400)
    let actions = ActionsGardees.lire()
    if !actions.isEmpty && actions.allSatisfy(ActionsGardees.ancienne) { ActionsGardees.effacer() }
    let t = toutes()
    if !t.isEmpty && t.values.allSatisfy({ $0.maj < limite }) { effacer() }
    let mis = try? FileManager.default.attributesOfItem(atPath: illisible.path)[.modificationDate] as? Date
    if let mis, mis < limite { try? FileManager.default.removeItem(at: illisible) }
  }

  static func toutes() -> [String: Garde] {
    if let data = try? Data(contentsOf: fichier) {
      if let t = try? JSONDecoder().decode([String: Garde].self, from: data) { return t }
      // Mis de côté plutôt qu'écrasé
      try? FileManager.default.removeItem(at: illisible)
      try? FileManager.default.moveItem(at: fichier, to: illisible)
      return [:]
    }
    // Photos en attente d'une version précédente de l'appli
    let photos = UserDefaults.standard.data(forKey: anciennesPhotos)
      .flatMap { try? JSONDecoder().decode([String: [PhotoEnAttente]].self, from: $0) } ?? [:]
    return photos.mapValues { Garde(photos: $0) }
  }

  /// Faux si la montre n'a pas pu écrire (mémoire pleine) : la personne doit le savoir
  static func ecrire(_ cle: String, _ g: Garde) -> Bool {
    var t = toutes()
    t[cle] = g
    // Rien à envoyer et pas rouverte depuis 3 jours : oubliée
    t = t.filter { !$0.value.file.isEmpty || !$0.value.photos.isEmpty || $0.value.maj > Date().addingTimeInterval(-3 * 86_400) }
    guard let data = try? JSONEncoder().encode(t),
          (try? data.write(to: fichier, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])) != nil
    else { return false }
    UserDefaults.standard.removeObject(forKey: anciennesPhotos)
    return true
  }

  static func effacer() {
    try? FileManager.default.removeItem(at: fichier)
    try? FileManager.default.removeItem(at: illisible)
    ActionsGardees.effacer()
    ActionsGardees.refus = nil
    UserDefaults.standard.removeObject(forKey: anciennesPhotos)
  }

  static var enAttenteDe: [String] {
    toutes().filter { !$0.value.file.isEmpty || !$0.value.photosAEnvoyer.isEmpty }.map(\.key)
  }
  static var enAttente: Bool { !enAttenteDe.isEmpty }
  /// Serait perdu en déconnectant la montre
  static var aPerdre: Bool { !ActionsGardees.lire().isEmpty || toutes().values.contains { !$0.file.isEmpty || !$0.photos.isEmpty } }
}

/// Réseau revenu pendant que SPM est ouvert : ce qui attend part tout de suite
final class RetourReseau {
  static let shared = RetourReseau()
  private let suivi = NWPathMonitor()

  func suivre() {
    suivi.pathUpdateHandler = { chemin in
      guard chemin.status == .satisfied else { return }
      Task { await AttestationModele.toutEnvoyer() }
      Task { await Tournee.shared.envoyerActions() }
    }
    suivi.start(queue: DispatchQueue(label: "spm.reseau"))
  }
}

@MainActor
final class AttestationModele: ObservableObject {
  /// Clé du fichier gardé : le bon, ou « devis: » et le bon
  private let cleGarde: String
  let bonId: String
  let devis: Bool
  private var rdv: RdvMontre?
  @Published private var garde: Garde
  @Published private(set) var envoi = false
  @Published private(set) var ouverture = false
  @Published var message: String?
  /// Montre déconnectée : plus rien n'est gardé, même par un envoi en cours
  private var oubliee = false
  /// Dernière saisie refusée alors que la personne était encore sur son écran
  private var refusee: String?
  /// Erreurs du serveur à la suite : après 5, la personne est prévenue au lieu d'attendre sans fin
  private var pannes = 0

  var pause: Pause? { garde.pause }

  // MARK: Un modèle par document, partagé entre l'écran et l'envoi automatique

  private static var ouverts: [String: AttestationModele] = [:]

  static func de(_ bonId: String, _ rdv: RdvMontre, devis: Bool) -> AttestationModele {
    de(cle: devis ? prefixeDevis + bonId : bonId, rdv)
  }

  private static let prefixeDevis = "devis:"

  private static func de(cle: String, _ rdv: RdvMontre? = nil) -> AttestationModele {
    let m = ouverts[cle] ?? AttestationModele(cle)
    ouverts[cle] = m
    if let rdv { m.rdv = rdv }
    return m
  }

  static func toutEnvoyer() async {
    guard await Session.shared.estConnecte else { return Gardees.effacerAnciennes() }
    for cle in Gardees.enAttenteDe {
      let m = de(cle: cle)
      if m.pause == nil { await m.toutEnvoyer() }
    }
  }

  /// Montre déconnectée. `effacer` : demandé par la personne ; sinon ce qui attend repart si le même
  /// compte se reconnecte.
  static func toutOublier(effacer: Bool) {
    for m in ouverts.values {
      m.oubliee = true
      m.garde = Garde()
    }
    ouverts = [:]
    if effacer { Gardees.effacer() }
  }

  private init(_ cle: String) {
    cleGarde = cle
    devis = cle.hasPrefix(Self.prefixeDevis)
    bonId = devis ? String(cle.dropFirst(Self.prefixeDevis.count)) : cle
    garde = Gardees.toutes()[cle] ?? Garde()
  }

  // MARK: Ce que l'écran montre

  /// L'attestation du serveur, avec les saisies qui attendent
  var a: Attestation? {
    guard var a = garde.base else { return nil }
    guard !garde.file.isEmpty else { return a }
    for s in garde.file { s.appliquer(&a) }
    a.manques = a.manquesIci(devis: devis)
    return a
  }

  var photosEnAttente: [PhotoEnAttente] { garde.photos }
  /// À envoyer dans cette attestation
  var aEnvoyer: [PhotoEnAttente] { garde.photosAEnvoyer }
  /// Restées d'une autre attestation du même bon : jamais ajoutées ici sans le demander
  var autres: [PhotoEnAttente] { garde.photos.filter { !$0.pour(garde.base) } }
  var enAttente: Int { garde.file.count + aEnvoyer.count }

  /// Garde sur la montre ; faux si l'écriture a échoué
  @discardableResult
  private func changer(_ f: (inout Garde) -> Void) -> Bool {
    guard !oubliee else { return false }
    f(&garde)
    garde.maj = Date()
    return Gardees.ecrire(cleGarde, garde)
  }

  // MARK: Actions

  func ouvrir() async {
    guard !envoi else { return }
    if !garde.file.isEmpty {
      await toutEnvoyer()
      return
    }
    envoi = true
    ouverture = true
    message = nil
    do {
      // Sans id : le serveur choisit l'attestation du jour, comme à la première ouverture
      let recue = try await poster("ouvrir", [:], neuve: true, retour: Attestation.self)
      changer { $0.base = recue }
    } catch {
      if ErreurSession.sansReponse(error) { ouvrirSansReseau() } else { await echec(error) }
    }
    ouverture = false
    envoi = false
    if a?.validee == false { await toutEnvoyer() }
  }

  private func ouvrirSansReseau() {
    guard let rdv else { return }
    // Celle déjà reçue, sauf si elle est d'une visite précédente et terminée
    if let b = garde.base, !b.validee || devis || b.date == Attestation.jour(rdv.dateDebut) { return }
    changer { $0.base = Attestation(sansReseau: rdv, devis: devis) }
  }

  /// Vrai si la saisie est enregistrée, ou gardée sur la montre en attendant le réseau.
  /// Sinon `message` dit pourquoi, et la saisie reste à l'écran.
  @discardableResult
  func demander(_ type: String, _ champs: [String: Any] = [:]) async -> Bool {
    // Mêmes limites que le serveur, dites tout de suite : sans réseau, le refus viendrait trop tard
    let max = type == "avis" ? 500 : 5000
    if (champs["texte"] as? String ?? "").utf16.count > max || (champs["nom"] as? String ?? "").utf16.count > 120 {
      message = "Texte trop long. Raccourcissez-le."
      WKInterfaceDevice.current().play(.failure)
      return false
    }
    let s = Saisie(type, champs)
    let seule = garde.file.isEmpty && !envoi
    message = nil
    guard changer({ $0.file.append(s) }) else {
      if !oubliee { garde.file.removeAll { $0.cle == s.cle } }
      message = "La montre n'a pas pu garder la saisie. Recommencez."
      WKInterfaceDevice.current().play(.failure)
      return false
    }
    // D'autres saisies attendent déjà : ne pas faire patienter à chaque fois
    guard seule else {
      WKInterfaceDevice.current().play(.click)
      if pause == nil { Task { await toutEnvoyer() } }
      return true
    }
    await toutEnvoyer(immediate: s.cle)
    let ok = !oubliee && refusee != s.cle
    if ok { WKInterfaceDevice.current().play(.click) }
    return ok
  }

  /// Envoie dans l'ordre et s'arrête à la première qui ne passe pas.
  /// `immediate` : saisie que la personne vient de faire ; refusée, elle reste à l'écran et n'attend pas.
  func toutEnvoyer(immediate: String? = nil) async {
    guard !envoi, pause == nil, !oubliee else { return }
    let attendaient = enAttente > 0 && immediate == nil
    envoi = true
    defer { envoi = false }
    while let s = garde.file.first {
      do {
        let recue = try await poster(s.type, s.valeurs, cle: s.cle, le: s.le, retour: Attestation.self)
        changer {
          $0.base = recue
          $0.file.removeAll { $0.cle == s.cle }
        }
        pannes = 0
      } catch {
        if attendre(error) { return }
        // Refusée pour de bon, et encore à l'écran. Sans réponse claire ou session coupée : gardée
        var perdue = ErreurSession.sansReponse(error)
        if case ErreurSession.deconnecte = error { perdue = true }
        if s.cle == immediate && !perdue {
          refusee = s.cle
          changer { $0.file.removeAll { $0.cle == s.cle } }
        }
        await echec(error, s.cle == immediate && !perdue ? nil : s.titre)
        return
      }
    }
    var relue = false
    while let p = aEnvoyer.first {
      do {
        let recue = try await poster(
          "photo", ["categorie": p.categorie, "gopro": p.nom], le: p.le, retour: Attestation.self)
        changer {
          $0.base = recue
          $0.photos.removeAll { $0.nom == p.nom && $0.id == p.id }
        }
        pannes = 0
      } catch {
        if attendre(error) { return }
        // Une photo s'ajoute sans rien remplacer : relue, puis renvoyée une fois
        if case ErreurSession.perimee = error, !relue, let recue = try? await relire() {
          relue = true
          changer { $0.base = recue }
          continue
        }
        await echec(error, "Photo", photo: p.nom)
        return
      }
    }
    if attendaient { WKInterfaceDevice.current().play(.success) }
  }

  func valider() async -> Bool {
    guard !envoi, enAttente == 0 else { return false }
    envoi = true
    defer { envoi = false }
    message = nil
    // Un « Terminé » gardé, envoyé après la validation, changerait le statut du bon
    await Tournee.shared.envoyerActions()
    if let refus = Tournee.shared.refus {
      message = refus
      Tournee.shared.refusLu()
      return false
    }
    guard enAttente == 0 else { return false }
    guard devis || Tournee.shared.attente(bonId) == nil else {
      message = "« Je commence » ou « Terminé » attend encore le réseau. Réessayez dans un instant."
      return false
    }
    do {
      let recue = try await poster("valider", [:], retour: Attestation.self)
      changer { $0.base = recue }
      WKInterfaceDevice.current().play(.success)
      return true
    } catch {
      await echec(error)
      return false
    }
  }

  func chercher(_ mots: String) async -> [CodeBpu]? {
    struct Reponse: Decodable { let codes: [CodeBpu] }
    guard !envoi else { return nil }
    envoi = true
    defer { envoi = false }
    message = nil
    do {
      return try await poster("chercher", ["mots": mots], retour: Reponse.self).codes
    } catch {
      await echec(error)
      return nil
    }
  }

  // MARK: Envoi arrêté

  func reprendre() async {
    guard !envoi else { return }
    changer { $0.pause = nil }
    pannes = 0
    await toutEnvoyer()
  }

  /// Modifiée ailleurs : tout ce qui attend. Refusée : la saisie refusée seulement, les autres partent.
  func supprimer() async {
    guard let p = pause, !envoi else { return }
    changer {
      if let photo = p.photo {
        $0.photos.removeAll { $0.nom == photo }
      } else if p.ailleurs {
        $0.file = []
      } else if !$0.file.isEmpty {
        $0.file.removeFirst()
      }
    }
    await reprendre()
  }

  // MARK: Photos

  func photoPrise(_ categorie: String, _ nom: String?) async {
    guard let nom else {
      message = "Photo prise, mais cette GoPro ne donne pas son nom. Joignez-la depuis l'iPhone avant de valider."
      return
    }
    let p = PhotoEnAttente(
      categorie: categorie, nom: nom, id: garde.base?.id ?? "", date: garde.base?.date ?? "",
      le: (Date().timeIntervalSince1970 * 1000).rounded())
    message = nil
    if !changer({ $0.photos.append(p) }) && !oubliee {
      message = "La montre n'a pas pu garder cette photo. Joignez-la depuis l'iPhone."
    }
    await toutEnvoyer()
  }

  func ajouterAutres() async {
    let (id, date) = (garde.base?.id ?? "", garde.base?.date ?? "")
    changer {
      $0.photos = $0.photos.map { PhotoEnAttente(categorie: $0.categorie, nom: $0.nom, id: id, date: date, le: $0.le) }
    }
    await toutEnvoyer()
  }

  func oublierAutres() {
    let ici = aEnvoyer
    changer { $0.photos = ici }
  }

  // MARK: Serveur

  /// Vrai si l'envoi doit seulement attendre et recommencer plus tard
  private func attendre(_ e: Error) -> Bool {
    guard ErreurSession.sansReponse(e) else { return false }
    if case ErreurSession.occupe = e { pannes += 1 } else { pannes = 0 }
    guard pannes < 5 else { return false }
    Tournee.shared.planifier()
    return true
  }

  private func poster<T: Decodable>(
    _ type: String, _ champs: [String: Any], neuve: Bool = false, cle: String? = nil, le: Double? = nil,
    retour: T.Type
  ) async throws -> T {
    var donnees = champs
    donnees["type"] = type
    donnees["bonId"] = bonId
    if devis { donnees["genre"] = "devis" }
    donnees["id"] = neuve ? "" : garde.base?.id ?? ""
    donnees["version"] = neuve ? 0 : garde.base?.version ?? 0
    if let cle { donnees["cle"] = cle }
    if let le { donnees["le"] = le }
    let corps = try JSONSerialization.data(withJSONObject: ["data": donnees])
    return try await Session.shared.appeler("montreAttestation", corps: corps, retour: retour)
  }

  /// `titre` : ce qui attendait ; l'envoi s'arrête et la personne décide
  private func echec(_ erreur: Error, _ titre: String? = nil, photo: String? = nil) async {
    if case ErreurSession.deconnecte(let m) = erreur {
      await Tournee.shared.deconnecter()
      Tournee.shared.erreur = m
      return
    }
    var ailleurs = false
    if case ErreurSession.perimee = erreur {
      ailleurs = true
      // Relue tout de suite : la personne voit ce qui a changé avant de recommencer
      do {
        let relue = try await relire()
        changer { $0.base = relue }
      } catch ErreurSession.deconnecte(let m) {
        await Tournee.shared.deconnecter()
        Tournee.shared.erreur = m
        return
      } catch {}
    }
    if let titre {
      let p = Pause(titre: titre, message: erreur.localizedDescription, ailleurs: ailleurs && photo == nil, photo: photo)
      changer { $0.pause = p }
    } else {
      message = erreur.localizedDescription
    }
    WKInterfaceDevice.current().play(.failure)
  }

  private func relire() async throws -> Attestation {
    try await poster("ouvrir", [:], retour: Attestation.self)
  }
}
