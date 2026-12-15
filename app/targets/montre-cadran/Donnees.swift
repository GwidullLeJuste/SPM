// Données des widgets du cadran : copie préparée par l'appli de la montre (App Group),
// sans code d'accès, sans téléphone et sans nom de locataire (visible par tous).

import Foundation
import WidgetKit

struct RdvCadran: Codable {
  var bonId: String = ""
  let debut: Double
  let fin: Double
  let heure: String
  let titre: String
  let lieu: String
  let enCours: Bool

  var dateDebut: Date { Date(timeIntervalSince1970: debut / 1000) }
  var dateFin: Date { Date(timeIntervalSince1970: fin / 1000) }
  /// Lieu, ou numéro du bon s'il n'y a pas de lieu
  var ou: String { lieu.isEmpty ? titre : lieu }
  var lien: URL {
    URL(string: bonId.isEmpty ? "spmmontre://tournee" : "spmmontre://rdv/\(bonId)")!
  }

  enum CodingKeys: String, CodingKey { case bonId, debut, fin, heure, titre, lieu, enCours }

  init(bonId: String = "", debut: Double, fin: Double, heure: String, titre: String, lieu: String, enCours: Bool) {
    self.bonId = bonId
    self.debut = debut
    self.fin = fin
    self.heure = heure
    self.titre = titre
    self.lieu = lieu
    self.enCours = enCours
  }

  init(from decoder: Decoder) throws {
    let c = try decoder.container(keyedBy: CodingKeys.self)
    bonId = try c.decodeIfPresent(String.self, forKey: .bonId) ?? ""
    debut = try c.decode(Double.self, forKey: .debut)
    fin = try c.decode(Double.self, forKey: .fin)
    heure = try c.decode(String.self, forKey: .heure)
    titre = try c.decode(String.self, forKey: .titre)
    lieu = try c.decode(String.self, forKey: .lieu)
    enCours = try c.decode(Bool.self, forKey: .enCours)
  }
}

struct MaterielCadran: Codable {
  let quoi: String
  let chez: String
}

struct CadranDonnees: Codable {
  var bureau = false
  var rdvs: [RdvCadran] = []
  var materiel: [MaterielCadran] = []
  var majA: Double = 0
}

enum Partage {
  static let groupe = "group.fr.spm.bons.montre"

  /// Lit cadran.json (ancien format : simple liste de rendez-vous)
  static func lire() -> CadranDonnees {
    guard let url = FileManager.default
      .containerURL(forSecurityApplicationGroupIdentifier: groupe)?
      .appendingPathComponent("cadran.json"),
      let data = try? Data(contentsOf: url)
    else { return CadranDonnees() }
    var d: CadranDonnees
    if let v = try? JSONDecoder().decode(CadranDonnees.self, from: data) {
      d = v
    } else if let l = try? JSONDecoder().decode([RdvCadran].self, from: data) {
      d = CadranDonnees(rdvs: l)
    } else {
      return CadranDonnees()
    }
    d.rdvs.sort { $0.debut < $1.debut }
    return d
  }

  /// Exemple affiché dans la galerie des widgets et pendant le chargement
  static let exemple: CadranDonnees = {
    let maintenant = Date().timeIntervalSince1970 * 1000
    let h = 3_600_000.0
    return CadranDonnees(
      bureau: false,
      rdvs: [
        RdvCadran(debut: maintenant + 0.5 * h, fin: maintenant + 1.5 * h, heure: "10:30",
                  titre: "BT 2026 143893", lieu: "Le Clos des Oliviers · Nice", enCours: false),
        RdvCadran(debut: maintenant + 2 * h, fin: maintenant + 3 * h, heure: "12:00",
                  titre: "BT 2026 143902", lieu: "Les Mimosas · Cagnes", enCours: false),
        RdvCadran(debut: maintenant + 4 * h, fin: maintenant + 5 * h, heure: "14:00",
                  titre: "BT 2026 143911", lieu: "Résidence Azur · Nice", enCours: false),
      ],
      materiel: [MaterielCadran(quoi: "Mitigeur douche × 2", chez: "Cedeo Nice")],
      majA: maintenant
    )
  }()
}

extension CadranDonnees {
  /// Prochaine intervention (ou celle en cours) à cette date
  func prochain(a date: Date) -> RdvCadran? {
    rdvs.first { $0.dateFin > date }
  }

  /// Interventions de la journée pas encore finies à cette date
  func restantes(a date: Date) -> [RdvCadran] {
    rdvs.filter { Calendar.current.isDate($0.dateDebut, inSameDayAs: date) && $0.dateFin > date }
  }

  /// Dates où l'affichage change : maintenant, 1 h avant, début et fin de chaque intervention
  func changements(depuis maintenant: Date) -> [Date] {
    var dates = Set([maintenant])
    for r in rdvs.prefix(12) {
      for d in [r.dateDebut.addingTimeInterval(-3600), r.dateDebut, r.dateFin] where d > maintenant {
        dates.insert(d)
      }
    }
    // Minuit : le compte de la journée repart
    if let minuit = Calendar.current.nextDate(
      after: maintenant, matching: DateComponents(hour: 0, minute: 0), matchingPolicy: .nextTime)
    {
      dates.insert(minuit)
    }
    return dates.sorted().prefix(40).map { $0 }
  }
}

struct Entree: TimelineEntry {
  let date: Date
  let donnees: CadranDonnees
  var relevance: TimelineEntryRelevance? = nil

  var prochain: RdvCadran? { donnees.prochain(a: date) }
  var restantes: [RdvCadran] { donnees.restantes(a: date) }
}

/// Un seul fournisseur pour tous les widgets : mis à jour à chaque début ou fin
/// d'intervention, et par l'appli à chaque nouvelle tournée.
struct Fournisseur: TimelineProvider {
  /// Pour la Smart Stack : remonte le widget 1 h avant une intervention et pendant
  var avecPertinence = false

  func placeholder(in context: Context) -> Entree {
    Entree(date: Date(), donnees: Partage.exemple)
  }

  func getSnapshot(in context: Context, completion: @escaping (Entree) -> Void) {
    let d = Partage.lire()
    completion(Entree(date: Date(), donnees: context.isPreview && d.rdvs.isEmpty ? Partage.exemple : d))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<Entree>) -> Void) {
    let d = Partage.lire()
    let maintenant = Date()
    let entrees = d.changements(depuis: maintenant).map { date in
      Entree(date: date, donnees: d, relevance: avecPertinence ? pertinence(d, a: date) : nil)
    }
    completion(Timeline(entries: entrees, policy: .after(maintenant.addingTimeInterval(30 * 60))))
  }

  private func pertinence(_ d: CadranDonnees, a date: Date) -> TimelineEntryRelevance {
    guard let r = d.prochain(a: date) else { return TimelineEntryRelevance(score: 0) }
    if r.enCours || r.dateDebut <= date {
      return TimelineEntryRelevance(score: 100, duration: r.dateFin.timeIntervalSince(date))
    }
    if r.dateDebut.timeIntervalSince(date) <= 3600 {
      return TimelineEntryRelevance(score: 80, duration: r.dateDebut.timeIntervalSince(date))
    }
    return TimelineEntryRelevance(score: 10)
  }
}
