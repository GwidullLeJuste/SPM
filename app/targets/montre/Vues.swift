// Écrans de la montre : tournée, fiche (codes d'accès, itinéraire, actions), matériel.

import CoreLocation
import MapKit
import SwiftUI

struct RacineVue: View {
  @EnvironmentObject var tournee: Tournee
  @State private var onglet = 0
  @State private var chemin: [RdvMontre] = []

  var body: some View {
    Group {
      if tournee.connecte {
        TabView(selection: $onglet) {
          NavigationStack(path: $chemin) { TourneeVue() }.tag(0)
          NavigationStack { MaterielVue() }.tag(1)
        }
        .tabViewStyle(.verticalPage)
      } else {
        ConnexionVue()
      }
    }
    .onOpenURL(perform: ouvrir)
  }

  /// Toucher un widget du cadran : spmmontre://rdv/<bon>, spmmontre://materiel, spmmontre://tournee
  private func ouvrir(_ url: URL) {
    guard url.scheme == "spmmontre", tournee.connecte else { return }
    switch url.host {
    case "materiel":
      onglet = 1
    case "rdv":
      onglet = 0
      let id = url.lastPathComponent
      if let r = tournee.donnees?.rdvs.first(where: { $0.bonId == id && !id.isEmpty }) {
        chemin = [r]
      } else {
        chemin = []
      }
    default:
      onglet = 0
      chemin = []
    }
  }
}

// MARK: Connexion

struct ConnexionVue: View {
  @EnvironmentObject var tournee: Tournee
  @State private var demande = false

  var body: some View {
    ScrollView {
      VStack(spacing: 10) {
        Image(systemName: "iphone.and.arrow.forward")
          .font(.title2)
          .foregroundStyle(.tint)
        Text("Connecter la montre")
          .font(.headline)
        Text("Sur l'iPhone, ouvrez SPM, puis Paramètres et « Connecter la montre ». Ensuite la montre fonctionne seule.")
          .font(.footnote)
          .multilineTextAlignment(.center)
          .foregroundStyle(.secondary)
        Button("Demander à l'iPhone") {
          demande = Liaison.shared.demanderConnexion()
        }
        if demande {
          Text("Demande envoyée.")
            .font(.footnote)
            .foregroundStyle(.secondary)
        }
        if let e = tournee.erreur {
          Text(e).font(.footnote).foregroundStyle(.red).multilineTextAlignment(.center)
        }
      }
      .padding(.horizontal, 4)
    }
    .onAppear { demande = Liaison.shared.demanderConnexion() }
  }
}

// MARK: Tournée

struct TourneeVue: View {
  @EnvironmentObject var tournee: Tournee

  private var jours: [(String, [RdvMontre])] {
    let rdvs = (tournee.donnees?.rdvs ?? []).filter { $0.dateFin > Date() }
    var ordre: [String] = []
    var parJour: [String: [RdvMontre]] = [:]
    for r in rdvs {
      let j = Jours.titre(r.dateDebut)
      if parJour[j] == nil { ordre.append(j) }
      parJour[j, default: []].append(r)
    }
    return ordre.map { ($0, parJour[$0] ?? []) }
  }

  var body: some View {
    List {
      if jours.isEmpty {
        Text(tournee.chargement ? "Chargement…" : "Aucune intervention prévue")
          .foregroundStyle(.secondary)
      }
      ForEach(jours, id: \.0) { jour, rdvs in
        Section(jour) {
          ForEach(rdvs) { r in
            NavigationLink(value: r) { LigneRdv(r: r, bureau: tournee.donnees?.bureau ?? false) }
          }
        }
      }
      PiedDePage()
    }
    .navigationTitle(tournee.donnees?.pour ?? "Tournée")
    .navigationDestination(for: RdvMontre.self) { FicheVue(r: $0) }
    .refreshable { await tournee.rafraichir() }
  }
}

struct LigneRdv: View {
  let r: RdvMontre
  let bureau: Bool

  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      HStack {
        Text(r.heure).font(.headline)
        if r.enCours {
          Text("En cours").font(.caption2.bold()).foregroundStyle(.green)
        }
      }
      Text(r.qui.isEmpty ? r.titre : r.qui).font(.body).lineLimit(2)
      if !r.lieu.isEmpty {
        Text(r.lieu).font(.footnote).foregroundStyle(.secondary).lineLimit(1)
      }
      if bureau && !r.techs.isEmpty {
        Text(r.techs).font(.footnote).foregroundStyle(.secondary).lineLimit(1)
      }
      if !r.materiel.isEmpty {
        Text(r.materiel).font(.caption2).foregroundStyle(Couleurs.ton(r.ton)).lineLimit(2)
      }
    }
    .padding(.vertical, 2)
  }
}

struct PiedDePage: View {
  @EnvironmentObject var tournee: Tournee

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      if let e = tournee.erreur {
        Text(e).font(.footnote).foregroundStyle(.orange)
      }
      if let d = tournee.donnees {
        Text("Mis à jour à \(Date(timeIntervalSince1970: d.majA / 1000).formatted(date: .omitted, time: .shortened))")
          .font(.footnote)
          .foregroundStyle(.secondary)
      }
      Button("Déconnecter la montre", role: .destructive) {
        Task { await tournee.deconnecter() }
      }
      .font(.footnote)
    }
    .listRowBackground(Color.clear)
  }
}

enum Couleurs {
  static func ton(_ t: String) -> Color {
    switch t {
    case "danger": return .red
    case "warning": return .orange
    case "success": return .green
    default: return .secondary
    }
  }
}

// MARK: Fiche

struct FicheVue: View {
  @EnvironmentObject var tournee: Tournee
  @Environment(\.dismiss) private var fermer
  let r: RdvMontre
  @State private var confirmer: String?
  @State private var envoi = false
  @State private var message: String?

  /// Version à jour de ce rendez-vous (après une action)
  private var rdv: RdvMontre {
    tournee.donnees?.rdvs.first { $0.id == r.id } ?? r
  }

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 8) {
        Text(rdv.titre).font(.headline)
        Text("\(Jours.titre(rdv.dateDebut)) à \(rdv.heure)")
          .font(.footnote)
          .foregroundStyle(.secondary)
        if !rdv.qui.isEmpty { Text(rdv.qui).font(.body.bold()) }
        if !rdv.lieu.isEmpty { Text(rdv.lieu).font(.footnote) }
        if !rdv.adresse.isEmpty {
          Text(rdv.adresse).font(.footnote).foregroundStyle(.secondary)
        }
        if !rdv.objet.isEmpty { Text(rdv.objet).font(.footnote) }
        if !rdv.techs.isEmpty {
          Label(rdv.techs, systemImage: "person.2").font(.footnote)
        }
        if !rdv.materiel.isEmpty {
          Label(rdv.materiel, systemImage: "shippingbox")
            .font(.footnote)
            .foregroundStyle(Couleurs.ton(rdv.ton))
        }

        if !rdv.codes.isEmpty || !rdv.notes.isEmpty {
          VStack(alignment: .leading, spacing: 4) {
            Label("Accès", systemImage: "key").font(.footnote.bold())
            ForEach(rdv.codes, id: \.self) { c in
              VStack(alignment: .leading, spacing: 0) {
                Text(c.label).font(.caption2).foregroundStyle(.secondary)
                Text(c.code).font(.title3.monospacedDigit().bold())
              }
            }
            ForEach(rdv.notes, id: \.self) { n in
              Text(n).font(.footnote)
            }
          }
          .padding(8)
          .frame(maxWidth: .infinity, alignment: .leading)
          .background(.orange.opacity(0.18), in: RoundedRectangle(cornerRadius: 10))
        }

        if !rdv.adresse.isEmpty {
          Button {
            Task { await Itineraire.ouvrir(rdv.adresse) }
          } label: {
            Label("Itinéraire", systemImage: "car.fill")
          }
        }
        if rdv.peutCommencer {
          Button {
            confirmer = "commencer"
          } label: {
            Label("Je commence", systemImage: "play.fill")
          }
          .tint(.green)
        }
        if rdv.peutTerminer {
          Button {
            confirmer = "terminer"
          } label: {
            Label("Terminé", systemImage: "checkmark")
          }
          .tint(.blue)
        }
        if envoi { ProgressView() }
        if let m = message {
          Text(m).font(.footnote).foregroundStyle(.orange)
        }
      }
    }
    .navigationTitle(rdv.heure)
    .confirmationDialog(
      confirmer == "terminer" ? "Intervention terminée ?" : "Commencer l'intervention ?",
      isPresented: Binding(get: { confirmer != nil }, set: { if !$0 { confirmer = nil } })
    ) {
      Button(confirmer == "terminer" ? "Terminé" : "Je commence") {
        let type = confirmer ?? ""
        confirmer = nil
        Task {
          envoi = true
          message = await tournee.agir(["type": type, "bonId": rdv.bonId])
          envoi = false
        }
      }
      Button("Annuler", role: .cancel) { confirmer = nil }
    }
  }
}

enum Itineraire {
  /// Ouvre Plans sur la montre, en voiture, vers l'adresse de l'intervention
  @MainActor
  static func ouvrir(_ adresse: String) async {
    guard let p = try? await CLGeocoder().geocodeAddressString(adresse).first else { return }
    let item = MKMapItem(placemark: MKPlacemark(placemark: p))
    item.name = adresse
    item.openInMaps(launchOptions: [MKLaunchOptionsDirectionsModeKey: MKLaunchOptionsDirectionsModeDriving])
  }
}

// MARK: Matériel

struct MaterielVue: View {
  @EnvironmentObject var tournee: Tournee
  @State private var aConfirmer: MaterielMontre?
  @State private var message: String?

  var body: some View {
    List {
      let liste = tournee.donnees?.materiel ?? []
      if liste.isEmpty {
        Text("Rien à récupérer").foregroundStyle(.secondary)
      }
      ForEach(liste) { m in
        VStack(alignment: .leading, spacing: 4) {
          Text(m.quoi).font(.body.bold())
          Text("Chez \(m.chez)").font(.footnote)
          if !m.pour.isEmpty {
            Text(m.pour).font(.caption2).foregroundStyle(.secondary)
          }
          if m.peutRecuperer {
            Button("Récupéré") { aConfirmer = m }
              .tint(.green)
          }
        }
        .padding(.vertical, 2)
      }
      if let message {
        Text(message).font(.footnote).foregroundStyle(.orange)
      }
    }
    .navigationTitle("Matériel")
    .refreshable { await tournee.rafraichir() }
    .confirmationDialog(
      "Matériel récupéré ? Il sera noté avec vous.",
      isPresented: Binding(get: { aConfirmer != nil }, set: { if !$0 { aConfirmer = nil } })
    ) {
      Button("Récupéré") {
        guard let m = aConfirmer else { return }
        aConfirmer = nil
        Task { message = await tournee.agir(["type": "recuperer", "commandeId": m.id]) }
      }
      Button("Annuler", role: .cancel) { aConfirmer = nil }
    }
  }
}
