// Données reçues du serveur (fonction montreTournee) : voir app/src/lib/montre.ts.

import Foundation

struct CodeAcces: Codable, Hashable {
  let label: String
  let code: String
}

struct RdvMontre: Codable, Hashable, Identifiable {
  let bonId: String
  let debut: Double
  let fin: Double
  let heure: String
  let titre: String
  let lieu: String
  let qui: String
  let objet: String
  let adresse: String
  let techs: String
  let materiel: String
  let ton: String
  let statut: String
  let codes: [CodeAcces]
  let notes: [String]
  let peutCommencer: Bool
  let peutTerminer: Bool
  /// Absent des anciennes tournées gardées sur la montre
  let telephone: String?
  /// Qui peut signer (option « Apple Watch ») : l'attestation peut commencer sans réseau
  let signataires: [Attestation.Signataire]?
  /// Bon trouvé par la recherche : son statut écrit (« Facturé ») ; absent dans la tournée
  let etat: String?
  /// Événement de l'agenda, sans bon
  let evenementId: String?
  /// Rendez-vous modifiable par la personne (option « Apple Watch »)
  let planifiable: Bool?
  let assignes: [String]?

  /// Début affiché, que le serveur compare au sien (0 : pas de rendez-vous)
  /// Int64 : sur beaucoup de montres, Int n'a que 32 bits et ces millisecondes le feraient planter
  var avant: Int64 { heure.isEmpty ? 0 : Int64(debut) }
  /// `heure` vide : bon sans rendez-vous
  var quand: String { heure.isEmpty ? "Pas de rendez-vous" : "\(Jours.titre(dateDebut)) à \(heure)" }
  var id: String { bonId.isEmpty ? evenementId ?? "\(titre)-\(debut)" : bonId }
  var dateDebut: Date { Date(timeIntervalSince1970: debut / 1000) }
  var dateFin: Date { Date(timeIntervalSince1970: fin / 1000) }
  var enCours: Bool { statut == "en_cours" }
}

/// Fiche de l'annuaire (app/src/lib/montre-recherche.ts)
struct ContactMontre: Decodable, Hashable, Identifiable {
  struct Tel: Decodable, Hashable {
    let label: String
    let numero: String
    let tel: String
  }

  let id: String
  let nom: String
  let cat: String
  let sub: String
  let adresse: String
  let mail: String
  let tels: [Tel]
  let codes: [CodeAcces]
  let note: String
}

struct Trouvailles: Decodable {
  let bons: [RdvMontre]
  let contacts: [ContactMontre]
  /// Il y en a d'autres : préciser la recherche
  let plus: Bool
}

struct MaterielMontre: Codable, Hashable, Identifiable {
  let id: String
  let quoi: String
  let chez: String
  let pour: String
  let peutRecuperer: Bool
}

struct MontreDonnees: Codable {
  let pour: String
  let bureau: Bool
  let rdvs: [RdvMontre]
  let materiel: [MaterielMontre]
  let majA: Double
  /// Option « Apple Watch » du compte : attestation sur la montre ; absent des anciennes tournées gardées
  let complete: Bool?
  /// Onglet « GoPro » (Ludwig seul) ; absent pour les autres et des anciennes tournées gardées.
  /// Montré seulement si l'appli SPM est aussi sur l'iPhone (`Tournee.goproVisible`)
  let gopro: Bool?
  /// Personnes à choisir pour un rendez-vous (bureau) ; vide pour un technicien
  let equipe: [Personne]?
}

struct Personne: Codable, Hashable, Identifiable {
  let uid: String
  let nom: String
  var id: String { uid }
}

/// Ce que les widgets du cadran affichent : jamais de code, de téléphone ni de nom
struct RdvCadran: Codable {
  let bonId: String
  let debut: Double
  let fin: Double
  let heure: String
  let titre: String
  let lieu: String
  let enCours: Bool
}

/// Matériel à récupérer, pour le widget « Matériel » (objet et fournisseur seulement)
struct MaterielCadran: Codable {
  let quoi: String
  let chez: String
}

/// Fichier partagé avec les widgets (App Group) : cadran.json
struct CadranDonnees: Codable {
  let bureau: Bool
  let rdvs: [RdvCadran]
  let materiel: [MaterielCadran]
  let majA: Double
}

enum Jours {
  private static let format: DateFormatter = {
    let f = DateFormatter()
    f.locale = Locale(identifier: "fr_FR")
    f.dateFormat = "EEEE d MMMM"
    return f
  }()

  static func titre(_ d: Date) -> String {
    let cal = Calendar.current
    if cal.isDateInToday(d) { return "Aujourd'hui" }
    if cal.isDateInTomorrow(d) { return "Demain" }
    return format.string(from: d).capitalized(with: Locale(identifier: "fr_FR"))
  }
}
