// Attestations et devis relus sur la montre (option « Apple Watch »), avec du réseau, et marqués envoyés au
// bailleur par le bureau. Rien n'est gardé sur la montre ; le serveur choisit ce que chacun voit (montreDocuments).

import SwiftUI

struct DocumentListe: Decodable, Identifiable {
  let id: String
  let titre: String
  let lieu: String
  let detail: String
  let aRenvoyer: Bool
}

struct GroupeDocuments: Decodable, Identifiable {
  let id: String
  let titre: String
  let total: Int
  let documents: [DocumentListe]
}

struct DocumentLu: Decodable {
  struct Rubrique: Decodable {
    let titre: String
    let texte: String
  }
  let id: String
  let titre: String
  let sous: String
  let etat: String
  let rubriques: [Rubrique]
  /// Millisecondes : Int n'a que 32 bits sur beaucoup de montres
  let version: Int64
  /// « envoyer », « annuler » ou vide
  let action: String
  let surGopro: Int
}

struct DocumentsVue: View {
  private struct Liste: Decodable { let groupes: [GroupeDocuments] }

  @EnvironmentObject var tournee: Tournee
  @State private var genre = "attestation"
  @State private var groupes: [GroupeDocuments]?
  @State private var message: String?

  var body: some View {
    List {
      Picker("Documents", selection: $genre) {
        Text("Attestations").tag("attestation")
        Text("Devis").tag("devis")
      }
      if let message { Text(message).font(.footnote) }
      if let groupes {
        if groupes.isEmpty { Text("Aucun document").foregroundStyle(.secondary) }
        ForEach(groupes) { g in
          Section("\(g.titre) (\(g.total))") {
            ForEach(g.documents) { d in
              NavigationLink { DocumentVue(id: d.id) } label: { ligne(d) }
            }
            if g.total > g.documents.count {
              Text("Les plus anciens sont dans SPM sur l'iPhone.").font(.footnote)
            }
          }
        }
      } else if message == nil {
        ProgressView().listRowBackground(Color.clear)
      }
    }
    .fondSoir()
    .navigationTitle("Documents")
    .task(id: genre) { await lire() }
    .refreshable { await lire() }
    .onChange(of: genre) {
      groupes = nil
      message = nil
    }
  }

  private func ligne(_ d: DocumentListe) -> some View {
    VStack(alignment: .leading, spacing: 2) {
      Text(d.titre).font(.body.bold()).lineLimit(2)
      if d.aRenvoyer { Text("À renvoyer").font(.footnote).foregroundStyle(Couleurs.ton("danger")) }
      if !d.lieu.isEmpty { Text(d.lieu).font(.footnote).lineLimit(2) }
      if !d.detail.isEmpty { Text(d.detail).font(.caption2).foregroundStyle(.secondary) }
    }
    .padding(.vertical, 2)
  }

  private func lire() async {
    let demande = genre
    let rep = await tournee.lire("montreDocuments", ["type": "liste", "genre": demande], Liste.self)
    // L'autre liste a été choisie entre-temps
    guard demande == genre, !Task.isCancelled else { return }
    if let l = rep.lu { groupes = l.groupes }
    message = rep.message
  }
}

struct DocumentVue: View {
  let id: String

  @EnvironmentObject var tournee: Tournee
  @State private var d: DocumentLu?
  @State private var message: String?
  @State private var confirmer = false
  @State private var envoi = false

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 8) {
        if let message { Text(message).font(.footnote) }
        if let d {
          Text(d.titre).font(.headline)
          Text(d.sous).font(.footnote).foregroundStyle(.secondary)
          Text(d.etat).font(.footnote.bold())
          ForEach(d.rubriques.indices, id: \.self) { i in
            VStack(alignment: .leading, spacing: 2) {
              Text(d.rubriques[i].titre).font(.caption2).foregroundStyle(.secondary)
              Text(d.rubriques[i].texte).font(.footnote)
            }
          }
          if !d.action.isEmpty {
            Button(d.action == "envoyer" ? "Marquer comme envoyé" : "Annuler l'envoi") { confirmer = true }
              .disabled(envoi)
          }
        } else if message == nil {
          ProgressView()
        } else {
          Button("Réessayer") { Task { await lire() } }
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    .fondSoir()
    .navigationTitle("Document")
    .task { if d == nil { await lire() } }
    .confirmationDialog(question, isPresented: $confirmer, titleVisibility: .visible) {
      Button(d?.action == "annuler" ? "Annuler l'envoi" : "Marquer envoyé") { Task { await marquer() } }
      Button("Retour", role: .cancel) {}
    }
  }

  private var question: String {
    guard let d else { return "" }
    if d.action == "annuler" { return "Le document revient dans « À envoyer »." }
    if d.surGopro > 0 {
      return "Photos encore sur la GoPro : \(d.surGopro). Le PDF ne les contient pas. Marquer envoyé quand même ?"
    }
    return "Marquer envoyé au bailleur, avec la date d'aujourd'hui ?"
  }

  private func lire() async {
    message = nil
    let rep = await tournee.lire("montreDocuments", ["type": "lire", "id": id], DocumentLu.self)
    if let l = rep.lu { d = l }
    message = rep.message
  }

  private func marquer() async {
    guard let actuel = d, !envoi else { return }
    envoi = true
    let demande: [String: Any] = [
      "type": "envoi", "id": id, "envoye": actuel.action == "envoyer", "version": actuel.version,
    ]
    let r = await tournee.agenda(demande, vers: "montreDocuments")
    await lire()
    if let m = r.message { message = m }
    envoi = false
  }
}
