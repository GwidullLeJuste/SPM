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

  var id: String { bonId.isEmpty ? "\(titre)-\(debut)" : bonId }
  var dateDebut: Date { Date(timeIntervalSince1970: debut / 1000) }
  var dateFin: Date { Date(timeIntervalSince1970: fin / 1000) }
  var enCours: Bool { statut == "en_cours" }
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
}

/// Ce que la complication du cadran affiche : jamais de code, de téléphone ni de nom
struct RdvCadran: Codable {
  let debut: Double
  let fin: Double
  let heure: String
  let titre: String
  let lieu: String
  let enCours: Bool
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
