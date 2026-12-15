// Widgets SPM pour le cadran et la Smart Stack de l'Apple Watch :
// - « Prochaine intervention » : gros widget du centre, petits ronds, coins, ligne du haut
// - « Ma journée » : interventions qu'il reste aujourd'hui
// - « Matériel » : matériel à récupérer
// - « SPM » : raccourci vers l'appli
// Toucher un widget ouvre l'appli au bon endroit (fiche, tournée ou matériel).

import SwiftUI
import WidgetKit

@main
struct SPMWidgets: WidgetBundle {
  var body: some Widget {
    SPMCadran()
    SPMJournee()
    SPMMateriel()
    SPMOuvrir()
  }
}

// MARK: Prochaine intervention

/// Garde le nom « SPMCadran » : les cadrans déjà réglés gardent le widget
struct SPMCadran: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "SPMCadran", provider: Fournisseur(avecPertinence: true)) { e in
      ProchainVue(entree: e)
    }
    .configurationDisplayName("Prochaine intervention")
    .description("Heure et lieu de la prochaine intervention. Barre de temps quand elle est en cours.")
    .supportedFamilies([.accessoryRectangular, .accessoryCircular, .accessoryCorner, .accessoryInline])
  }
}

struct ProchainVue: View {
  @Environment(\.widgetFamily) private var famille
  let entree: Entree

  var body: some View {
    Group {
      if let r = entree.prochain {
        switch famille {
        case .accessoryRectangular: rectangle(r)
        case .accessoryCircular: rond(r)
        case .accessoryCorner: coin(r)
        default: Text(r.enCours ? "En cours · \(r.ou)" : "\(r.heure) · \(r.ou)")
        }
      } else {
        RienVue(famille: famille)
      }
    }
    .widgetURL(entree.prochain?.lien ?? URL(string: "spmmontre://tournee")!)
    .containerBackground(.fill.tertiary, for: .widget)
  }

  private func rectangle(_ r: RdvCadran) -> some View {
    let reste = entree.restantes.count
    return VStack(alignment: .leading, spacing: 1) {
      HStack(spacing: 4) {
        Image(systemName: r.enCours ? "wrench.and.screwdriver.fill" : "wrench.and.screwdriver")
          .font(.caption2)
        Text(r.enCours ? "En cours" : r.heure)
          .font(.headline)
          .lineLimit(1)
        if !r.enCours {
          Text(r.dateDebut, style: .relative)
            .font(.caption2)
            .foregroundStyle(.secondary)
            .lineLimit(1)
        }
        Spacer(minLength: 0)
        if reste > 1 {
          Text("\(reste)").font(.caption2.bold()).foregroundStyle(.secondary)
        }
      }
      .widgetAccentable()
      Text(r.titre).font(.caption).lineLimit(1)
      if r.enCours {
        ProgressView(timerInterval: r.dateDebut...r.dateFin, countsDown: false) {
          EmptyView()
        } currentValueLabel: {
          EmptyView()
        }
        .tint(.green)
      } else if !r.lieu.isEmpty {
        Text(r.lieu).font(.caption2).foregroundStyle(.secondary).lineLimit(1)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  private func rond(_ r: RdvCadran) -> some View {
    ZStack {
      AccessoryWidgetBackground()
      if r.enCours {
        ProgressView(timerInterval: r.dateDebut...r.dateFin, countsDown: false) {
          EmptyView()
        } currentValueLabel: {
          Image(systemName: "wrench.and.screwdriver.fill")
        }
        .progressViewStyle(.circular)
        .widgetAccentable()
      } else {
        VStack(spacing: 0) {
          Image(systemName: "wrench.and.screwdriver").font(.caption2).widgetAccentable()
          Text(r.heure)
            .font(.system(.caption, design: .rounded).bold())
            .minimumScaleFactor(0.6)
        }
      }
    }
  }

  @ViewBuilder
  private func coin(_ r: RdvCadran) -> some View {
    if r.enCours {
      Image(systemName: "wrench.and.screwdriver.fill")
        .font(.title3)
        .widgetAccentable()
        .widgetLabel {
          ProgressView(timerInterval: r.dateDebut...r.dateFin, countsDown: false) {
            EmptyView()
          } currentValueLabel: {
            EmptyView()
          }
        }
    } else {
      Text(r.heure)
        .font(.system(.body, design: .rounded).bold())
        .widgetCurvesContent()
        .widgetAccentable()
        .widgetLabel { Text(r.ou) }
    }
  }
}

// MARK: Ma journée

struct SPMJournee: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "SPMJournee", provider: Fournisseur()) { e in
      JourneeVue(entree: e)
    }
    .configurationDisplayName("Ma journée")
    .description("Les interventions qu'il reste aujourd'hui.")
    .supportedFamilies([.accessoryRectangular, .accessoryCircular, .accessoryCorner, .accessoryInline])
  }
}

struct JourneeVue: View {
  @Environment(\.widgetFamily) private var famille
  let entree: Entree

  var body: some View {
    let l = entree.restantes
    let n = l.count
    Group {
      switch famille {
      case .accessoryRectangular:
        VStack(alignment: .leading, spacing: 1) {
          Text(n == 0 ? "Journée finie" : "\(n) à faire aujourd'hui")
            .font(.headline)
            .lineLimit(1)
            .minimumScaleFactor(0.7)
            .widgetAccentable()
          if n == 0 {
            Text("Plus rien de prévu").font(.caption).foregroundStyle(.secondary)
          }
          ForEach(Array(l.prefix(2).enumerated()), id: \.offset) { _, r in
            HStack(spacing: 4) {
              Text(r.heure).font(.caption.bold()).foregroundStyle(r.enCours ? Color.green : Color.primary)
              Text(r.ou).font(.caption).lineLimit(1)
            }
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
      case .accessoryCircular:
        ZStack {
          AccessoryWidgetBackground()
          VStack(spacing: -2) {
            Text("\(n)").font(.system(.title2, design: .rounded).bold()).widgetAccentable()
            Text("à faire").font(.system(size: 9))
          }
        }
      case .accessoryCorner:
        Text("\(n)")
          .font(.system(.title3, design: .rounded).bold())
          .widgetCurvesContent()
          .widgetAccentable()
          .widgetLabel { Text("\(n) à faire") }
      default:
        Text(n == 0 ? "SPM · journée finie" : "\(n) intervention\(n > 1 ? "s" : "") à faire")
      }
    }
    .widgetURL(URL(string: "spmmontre://tournee")!)
    .containerBackground(.fill.tertiary, for: .widget)
  }
}

// MARK: Matériel

struct SPMMateriel: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "SPMMateriel", provider: Fournisseur()) { e in
      MaterielWidgetVue(entree: e)
    }
    .configurationDisplayName("Matériel")
    .description("Le matériel à aller chercher chez le fournisseur.")
    .supportedFamilies([.accessoryRectangular, .accessoryCircular, .accessoryCorner, .accessoryInline])
  }
}

struct MaterielWidgetVue: View {
  @Environment(\.widgetFamily) private var famille
  let entree: Entree

  var body: some View {
    let l = entree.donnees.materiel
    let n = l.count
    Group {
      switch famille {
      case .accessoryRectangular:
        VStack(alignment: .leading, spacing: 1) {
          HStack(spacing: 4) {
            Image(systemName: "shippingbox.fill").font(.caption2)
            Text(n == 0 ? "Matériel" : "\(n) à récupérer").font(.headline)
          }
          .widgetAccentable()
          if let m = l.first {
            Text(m.quoi).font(.caption).lineLimit(1)
            Text("Chez \(m.chez)").font(.caption2).foregroundStyle(.secondary).lineLimit(1)
          } else {
            Text("Rien à récupérer").font(.caption).foregroundStyle(.secondary)
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
      case .accessoryCircular:
        ZStack {
          AccessoryWidgetBackground()
          VStack(spacing: 0) {
            Image(systemName: "shippingbox.fill").font(.caption2).widgetAccentable()
            Text("\(n)").font(.system(.title3, design: .rounded).bold())
          }
        }
      case .accessoryCorner:
        Image(systemName: "shippingbox.fill")
          .font(.title3)
          .widgetAccentable()
          .widgetLabel { Text(n == 0 ? "Rien à récupérer" : "\(n) à récupérer") }
      default:
        Text(n == 0 ? "Matériel : rien à récupérer" : "\(n) matériel\(n > 1 ? "s" : "") à récupérer")
      }
    }
    .widgetURL(URL(string: "spmmontre://materiel")!)
    .containerBackground(.fill.tertiary, for: .widget)
  }
}

// MARK: Raccourci

struct SPMOuvrir: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "SPMOuvrir", provider: Fournisseur()) { _ in
      OuvrirVue()
    }
    .configurationDisplayName("SPM")
    .description("Ouvre la tournée d'un geste.")
    .supportedFamilies([.accessoryCircular, .accessoryCorner])
  }
}

struct OuvrirVue: View {
  @Environment(\.widgetFamily) private var famille

  var body: some View {
    Group {
      if famille == .accessoryCorner {
        Image(systemName: "wrench.and.screwdriver.fill")
          .font(.title3)
          .widgetAccentable()
          .widgetLabel { Text("SPM") }
      } else {
        ZStack {
          AccessoryWidgetBackground()
          VStack(spacing: 0) {
            Image(systemName: "wrench.and.screwdriver.fill").font(.title3).widgetAccentable()
            Text("SPM").font(.system(size: 10, weight: .bold, design: .rounded))
          }
        }
      }
    }
    .widgetURL(URL(string: "spmmontre://tournee")!)
    .containerBackground(.fill.tertiary, for: .widget)
  }
}

// MARK: Rien de prévu

struct RienVue: View {
  let famille: WidgetFamily

  var body: some View {
    switch famille {
    case .accessoryInline: Text("SPM · rien de prévu")
    case .accessoryRectangular:
      VStack(alignment: .leading) {
        Text("SPM").font(.headline).widgetAccentable()
        Text("Rien de prévu").font(.caption)
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    case .accessoryCorner:
      Image(systemName: "checkmark").font(.title3).widgetLabel { Text("Rien de prévu") }
    default:
      ZStack {
        AccessoryWidgetBackground()
        Image(systemName: "checkmark").font(.title3)
      }
    }
  }
}
