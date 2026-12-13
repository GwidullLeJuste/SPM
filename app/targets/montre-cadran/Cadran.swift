// Complication du cadran : heure et lieu de la prochaine intervention.
// Lit la copie préparée par l'appli de la montre (App Group), sans code ni nom.

import SwiftUI
import WidgetKit

struct RdvCadran: Codable {
  let debut: Double
  let fin: Double
  let heure: String
  let titre: String
  let lieu: String
  let enCours: Bool

  var dateFin: Date { Date(timeIntervalSince1970: fin / 1000) }
}

struct Entree: TimelineEntry {
  let date: Date
  let rdv: RdvCadran?
}

struct Fournisseur: TimelineProvider {
  private func liste() -> [RdvCadran] {
    guard let url = FileManager.default
      .containerURL(forSecurityApplicationGroupIdentifier: "group.fr.spm.bons.montre")?
      .appendingPathComponent("cadran.json"),
      let data = try? Data(contentsOf: url),
      let l = try? JSONDecoder().decode([RdvCadran].self, from: data)
    else { return [] }
    return l.sorted { $0.debut < $1.debut }
  }

  private func prochain(_ l: [RdvCadran], a date: Date) -> RdvCadran? {
    l.first { $0.dateFin > date }
  }

  func placeholder(in context: Context) -> Entree {
    Entree(date: Date(), rdv: RdvCadran(debut: 0, fin: 0, heure: "14:30", titre: "BT", lieu: "Nice", enCours: false))
  }

  func getSnapshot(in context: Context, completion: @escaping (Entree) -> Void) {
    completion(Entree(date: Date(), rdv: prochain(liste(), a: Date())))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<Entree>) -> Void) {
    let l = liste()
    let maintenant = Date()
    // Une entrée maintenant, puis à la fin de chaque rendez-vous
    var dates = [maintenant]
    dates += l.map(\.dateFin).filter { $0 > maintenant }.prefix(10)
    let entrees = dates.map { d in Entree(date: d, rdv: prochain(l, a: d)) }
    completion(Timeline(entries: entrees, policy: .after(maintenant.addingTimeInterval(30 * 60))))
  }
}

struct CadranVue: View {
  @Environment(\.widgetFamily) private var famille
  let entree: Entree

  var body: some View {
    Group {
      if let r = entree.rdv {
        switch famille {
        case .accessoryCircular:
          VStack(spacing: 0) {
            Image(systemName: r.enCours ? "wrench.and.screwdriver.fill" : "wrench.and.screwdriver")
              .font(.caption2)
            Text(r.heure).font(.system(.caption, design: .rounded).bold()).minimumScaleFactor(0.6)
          }
        case .accessoryInline:
          Text("\(r.heure) · \(r.lieu.isEmpty ? r.titre : r.lieu)")
        case .accessoryCorner:
          Text(r.heure)
            .widgetCurvesContent()
            .widgetLabel { Text(r.lieu.isEmpty ? r.titre : r.lieu) }
        default:
          VStack(alignment: .leading, spacing: 1) {
            Text(r.enCours ? "En cours · \(r.heure)" : r.heure)
              .font(.headline)
              .widgetAccentable()
            Text(r.titre).font(.caption).lineLimit(1)
            if !r.lieu.isEmpty {
              Text(r.lieu).font(.caption2).foregroundStyle(.secondary).lineLimit(1)
            }
          }
          .frame(maxWidth: .infinity, alignment: .leading)
        }
      } else {
        switch famille {
        case .accessoryInline: Text("SPM · rien de prévu")
        case .accessoryRectangular:
          VStack(alignment: .leading) {
            Text("SPM Bons").font(.headline)
            Text("Rien de prévu").font(.caption)
          }
          .frame(maxWidth: .infinity, alignment: .leading)
        default: Image(systemName: "checkmark")
        }
      }
    }
    .containerBackground(.fill.tertiary, for: .widget)
  }
}

@main
struct SPMCadran: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "SPMCadran", provider: Fournisseur()) { entree in
      CadranVue(entree: entree)
    }
    .configurationDisplayName("Prochaine intervention")
    .description("L'heure et le lieu de votre prochaine intervention.")
    .supportedFamilies([.accessoryCircular, .accessoryRectangular, .accessoryInline, .accessoryCorner])
  }
}
