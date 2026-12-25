// Recherche d'un bon ou d'une fiche de l'annuaire (option « Apple Watch »), avec du réseau.

import SwiftUI

struct RechercheVue: View {
  @EnvironmentObject var tournee: Tournee
  @State private var mots = ""
  @State private var trouve: Trouvailles?
  @State private var message: String?
  @State private var envoi = false
  /// Mots de la liste affichée
  @State private var cherche = ""

  var body: some View {
    List {
      TextField("Nom, n°, adresse", text: $mots)
        .onSubmit { Task { await chercher() } }
        .listRowBackground(FondCarte())
      if (trouve == nil || mots.isEmpty) && !envoi {
        NavigationLink { DocumentsVue() } label: { Label("Attestations et devis", systemImage: "doc.text") }
          .listRowBackground(FondCarte())
      }
      if envoi { ProgressView().listRowBackground(Color.clear) }
      if let message {
        Text(message).font(.footnote).listRowBackground(Color.clear)
      }
      if let t = trouve {
        if t.bons.isEmpty && t.contacts.isEmpty {
          Text("Rien trouvé. Essayez un seul mot.").font(.footnote).listRowBackground(Color.clear)
        }
        if !t.bons.isEmpty {
          Section("Bons") {
            ForEach(t.bons) { b in
              NavigationLink(value: b) { ligne(b.titre, b.qui, [b.etat ?? "", b.lieu]) }
                .listRowBackground(FondCarte())
            }
          }
        }
        if !t.contacts.isEmpty {
          Section("Annuaire") {
            ForEach(t.contacts) { c in
              NavigationLink(value: c) { ligne(c.nom, c.sub, [c.adresse]) }
                .listRowBackground(FondCarte())
            }
          }
        }
        if t.plus {
          Text("Il y en a d'autres. Ajoutez un mot.").font(.footnote).listRowBackground(Color.clear)
        }
      }
    }
    .navigationTitle("Chercher")
    // La tournée est relue après chaque action : les bons trouvés aussi
    .onChange(of: tournee.donnees?.majA) {
      if trouve != nil && !envoi { Task { await relire() } }
    }
    .navigationDestination(for: RdvMontre.self) { FicheVue(r: $0).fondSoir() }
    .navigationDestination(for: ContactMontre.self) { ContactVue(c: $0).fondSoir() }
  }

  private func ligne(_ titre: String, _ sous: String, _ details: [String]) -> some View {
    VStack(alignment: .leading, spacing: 2) {
      Text(titre).font(.body.bold()).lineLimit(2)
      if !sous.isEmpty { Text(sous).font(.footnote).lineLimit(2) }
      let fin = details.filter { !$0.isEmpty }.joined(separator: " · ")
      if !fin.isEmpty { Text(fin).font(.caption2).foregroundStyle(.secondary).lineLimit(2) }
    }
    .padding(.vertical, 2)
  }

  private func chercher() async {
    let q = mots.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !q.isEmpty, !envoi else { return }
    envoi = true
    cherche = q
    message = nil
    trouve = nil
    let r = await tournee.chercher(q)
    trouve = r.trouve
    message = r.message
    envoi = false
  }

  private func relire() async {
    let q = cherche
    if let t = await tournee.chercher(q).trouve, q == cherche, !envoi { trouve = t }
  }
}

struct ContactVue: View {
  let c: ContactMontre
  @State private var urgence = false

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 8) {
        Text(c.nom).font(.headline)
        if !c.sub.isEmpty { Text(c.sub).font(.footnote).foregroundStyle(.secondary) }
        ForEach(c.tels, id: \.self) { t in
          VStack(alignment: .leading, spacing: 4) {
            Text([t.label, t.numero].filter { !$0.isEmpty }.joined(separator: " · ")).font(.footnote)
            BoutonsTelephone(tel: t.tel)
          }
        }
        if !c.adresse.isEmpty {
          Text(c.adresse).font(.footnote)
          BoutonYAller(adresse: c.adresse)
        }
        if c.cat == "Locataires" || c.cat == "Résidences" {
          Button {
            urgence = true
          } label: {
            Label("Urgence", systemImage: "exclamationmark.triangle").frame(maxWidth: .infinity)
          }
          .sheet(isPresented: $urgence) { UrgenceVue(contact: c) }
        }
        if !c.codes.isEmpty || !c.note.isEmpty {
          CarteAcces(codes: c.codes, notes: c.note.isEmpty ? [] : [c.note])
        }
        if !c.mail.isEmpty { Text(c.mail).font(.footnote).foregroundStyle(.secondary) }
      }
    }
    .navigationTitle(c.cat)
  }
}
