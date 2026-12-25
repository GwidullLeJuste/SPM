// Agenda depuis la montre (option « Apple Watch »), avec du réseau : planifier ou déplacer un rendez-vous,
// ajouter un événement, créer une urgence. Le serveur revérifie tout (montreAgenda).

import SwiftUI
import WatchKit

/// Date, durée et personnes d'un rendez-vous
struct Creneau {
  var debut: Date
  var duree = 60
  var qui: Set<String> = []

  /// Prochaine demi-heure
  static var prochain: Date {
    let pas = 1800.0
    return Date(timeIntervalSince1970: (Date().timeIntervalSince1970 / pas).rounded(.up) * pas)
  }

  init(debut: Date = Creneau.prochain, duree: Int = 60, qui: [String] = []) {
    self.debut = debut
    self.duree = duree
    self.qui = Set(qui)
    let choix = [30, 60, 120, 240]
    durees = choix.contains(duree) ? choix : ([duree] + choix).sorted()
  }

  /// Durées proposées, dont celle du rendez-vous déplacé
  let durees: [Int]

  static func titre(_ minutes: Int) -> String {
    if minutes == 240 { return "½ journée" }
    if minutes < 60 { return "\(minutes) min" }
    return minutes % 60 == 0 ? "\(minutes / 60) h" : "\(minutes / 60) h \(minutes % 60)"
  }

  /// `equipe` vide : technicien, il ne planifie que lui-même
  func champs(_ equipe: [Personne]) -> [String: Any] {
    var c: [String: Any] = ["debut": Int64((debut.timeIntervalSince1970 / 60).rounded(.down)) * 60_000, "duree": duree]
    if !equipe.isEmpty { c["qui"] = qui.sorted() }
    return c
  }
}

struct ChoixCreneau: View {
  @EnvironmentObject var tournee: Tournee
  @Binding var c: Creneau
  var personnes = true

  var body: some View {
    DatePicker(
      "Quand", selection: $c.debut, in: Calendar.current.startOfDay(for: Date())...,
      displayedComponents: [.date, .hourAndMinute]
    )
    Picker("Durée", selection: $c.duree) {
      ForEach(c.durees, id: \.self) { Text(Creneau.titre($0)).tag($0) }
    }
    .pickerStyle(.navigationLink)
    if personnes {
      ForEach(tournee.donnees?.equipe ?? []) { p in
        Toggle(p.nom, isOn: Binding(
          get: { c.qui.contains(p.uid) },
          set: { if $0 { c.qui.insert(p.uid) } else { c.qui.remove(p.uid) } }
        ))
      }
    }
  }
}

/// Envoie la demande, puis ferme l'écran ; un avertissement du serveur (déjà pris à cette heure) reste à lire
struct EnvoiAgenda: View {
  @EnvironmentObject var tournee: Tournee
  @Environment(\.dismiss) private var fermer
  let titre: String
  let demande: () -> [String: Any]
  var fait: () -> Void = {}
  /// Fonction du serveur
  var vers = "montreAgenda"
  @State private var envoi = false
  @State private var message: String?
  @State private var enregistre = false

  var body: some View {
    VStack(spacing: 6) {
      if let message { Text(message).font(.footnote).multilineTextAlignment(.center) }
      Button {
        if enregistre { fermer() } else { Task { await envoyer() } }
      } label: {
        Group {
          if envoi { ProgressView().tint(.black) } else { Text(enregistre ? "D'accord" : titre).font(.headline) }
        }
        .frame(maxWidth: .infinity)
      }
      .buttonStyle(.borderedProminent)
      .tint(.white)
      .foregroundStyle(.black)
      .disabled(envoi)
    }
    .listRowBackground(Color.clear)
  }

  private func envoyer() async {
    guard !envoi else { return }
    envoi = true
    let r = await tournee.agenda(demande(), vers: vers)
    envoi = false
    message = r.message
    guard r.ok else { return }
    enregistre = true
    fait()
    if r.message == nil { fermer() }
  }
}

/// Planifier ou déplacer : un bon, ou un événement de l'agenda
struct PlanifierVue: View {
  @EnvironmentObject var tournee: Tournee
  /// Tel qu'à l'ouverture : la tournée relue entre-temps ne cache pas un changement fait ailleurs
  @State private var r: RdvMontre
  let fait: () -> Void
  @State private var c: Creneau

  init(r: RdvMontre, fait: @escaping () -> Void) {
    _r = State(initialValue: r)
    self.fait = fait
    _c = State(initialValue: r.heure.isEmpty
      ? Creneau(qui: r.assignes ?? [])
      : Creneau(debut: r.dateDebut, duree: max(5, Int((r.fin - r.debut) / 60_000)), qui: r.assignes ?? []))
  }

  var body: some View {
    NavigationStack {
      List {
        ChoixCreneau(c: $c, personnes: !r.bonId.isEmpty)
        EnvoiAgenda(titre: "Enregistrer", demande: {
          if r.bonId.isEmpty {
            var d = c.champs([])
            d.merge(["type": "deplacer", "evenementId": r.evenementId ?? "", "avant": r.avant]) { $1 }
            return d
          }
          var d = c.champs(tournee.donnees?.equipe ?? [])
          d.merge(["type": "planifier", "bonId": r.bonId, "avant": r.avant, "avantQui": r.assignes ?? []]) { $1 }
          return d
        }, fait: fait)
      }
      .fondSoir()
      .navigationTitle(r.heure.isEmpty ? "Planifier" : "Déplacer")
    }
  }
}

/// Nouvel événement de l'agenda, sans bon
struct EvenementVue: View {
  @EnvironmentObject var tournee: Tournee
  @State private var titre = ""
  @State private var lieu = ""
  @State private var tous = false
  @State private var c = Creneau()
  /// Une demande renvoyée ne crée rien deux fois
  @State private var cle = UUID().uuidString

  private var pret: Bool {
    !titre.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
      && (tous || !c.qui.isEmpty || (tournee.donnees?.equipe ?? []).isEmpty)
  }

  var body: some View {
    NavigationStack {
      List {
        TextField("Titre", text: $titre)
        TextField("Lieu", text: $lieu)
        Toggle("Toute l'équipe", isOn: $tous)
        ChoixCreneau(c: $c, personnes: !tous)
        EnvoiAgenda(titre: "Ajouter", demande: {
          var d = c.champs(tournee.donnees?.equipe ?? [])
          d.merge(["type": "evenement", "cle": cle, "titre": titre, "lieu": lieu, "tous": tous]) { $1 }
          return d
        })
        .disabled(!pret)
        Text("Urgence ou intervention : cherchez le locataire ou la résidence, puis touchez « Urgence ».")
          .font(.footnote)
          .listRowBackground(Color.clear)
      }
      .fondSoir()
      .navigationTitle("Événement")
    }
  }
}

/// Urgence sans bon, chez un locataire ou dans une résidence de l'annuaire
struct UrgenceVue: View {
  @EnvironmentObject var tournee: Tournee
  let contact: ContactMontre
  @State private var objet = ""
  @State private var avecRdv = true
  @State private var c = Creneau()
  @State private var cle = UUID().uuidString

  var body: some View {
    NavigationStack {
      List {
        Text(contact.nom).font(.headline).listRowBackground(Color.clear)
        TextField("Dicter le problème", text: $objet, axis: .vertical)
        Toggle("Avec un rendez-vous", isOn: $avecRdv)
        if avecRdv { ChoixCreneau(c: $c) }
        EnvoiAgenda(titre: "Créer l'urgence", demande: {
          var d: [String: Any] = avecRdv ? c.champs(tournee.donnees?.equipe ?? []) : [:]
          d.merge(["type": "urgence", "cle": cle, "contactId": contact.id, "objet": objet]) { $1 }
          return d
        })
        .disabled(objet.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
      }
      .fondSoir()
      .navigationTitle("Urgence")
    }
  }
}

/// « Planifier », « Déplacer », « Retirer » sur une fiche
struct BoutonsAgenda: View {
  @EnvironmentObject var tournee: Tournee
  let r: RdvMontre
  /// Fiche à fermer : ce qu'elle montre a changé
  let fermer: () -> Void
  @State private var planifier = false
  @State private var retirer = false
  @State private var change = false
  @State private var message: String?
  @State private var envoi = false

  private var evenement: Bool { r.bonId.isEmpty }

  var body: some View {
    VStack(spacing: 6) {
      Button {
        planifier = true
      } label: {
        Label(r.heure.isEmpty ? "Planifier" : "Déplacer", systemImage: "calendar").frame(maxWidth: .infinity)
      }
      .sheet(isPresented: $planifier, onDismiss: { if change { fermer() } }) {
        PlanifierVue(r: r) { change = true }
      }
      if !r.heure.isEmpty {
        Button(role: .destructive) {
          retirer = true
        } label: {
          Label(evenement ? "Supprimer" : "Retirer du planning", systemImage: "calendar.badge.minus")
            .frame(maxWidth: .infinity)
        }
        .disabled(envoi)
        .confirmationDialog(
          evenement ? "Supprimer cet événement ?" : "Le bon retournera dans « À planifier ».",
          isPresented: $retirer
        ) {
          Button(evenement ? "Supprimer" : "Retirer", role: .destructive) { Task { await enlever() } }
          Button("Annuler", role: .cancel) {}
        }
      }
      if let message { Text(message).font(.footnote) }
    }
  }

  private func enlever() async {
    envoi = true
    let d: [String: Any] = evenement
      ? ["type": "supprimer", "evenementId": r.evenementId ?? "", "avant": r.avant]
      : ["type": "retirer", "bonId": r.bonId, "avant": r.avant]
    let rep = await tournee.agenda(d)
    envoi = false
    message = rep.message
    if rep.ok { fermer() }
  }
}
