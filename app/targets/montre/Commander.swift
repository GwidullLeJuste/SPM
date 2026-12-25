// Commander du matériel depuis la montre (option « Apple Watch »), avec du réseau : mêmes types de matériel et
// mêmes champs que l'appli, donnés par le serveur, qui revérifie tout (montreCommande).

import SwiftUI

struct FormulaireCommande: Decodable {
  struct Champ: Decodable, Identifiable {
    struct Si: Decodable {
      let cle: String
      let parmi: [String]
    }
    let cle: String
    let label: String
    /// mm, choix ou texte
    let type: String
    let options: [String]?
    let requis: Bool?
    let placeholder: String?
    let si: Si?
    var id: String { cle }
  }

  struct Modele: Decodable, Identifiable {
    let id: String
    let titre: String
    let champs: [Champ]
    /// Impossible depuis la montre (photo obligatoire) : la raison ; vide sinon
    let refus: String
    let defaut: String
    let conseilles: [String]
  }

  struct Fournisseur: Decodable, Identifiable {
    let id: String
    let nom: String
  }

  let reference: String
  let avecMoi: Bool
  let fournisseurs: [Fournisseur]
  let modeles: [Modele]
}

struct CommandeAttendue: Decodable, Identifiable {
  let id: String
  let quoi: String
  let details: String
  let etat: String
  let statut: String
  let urgent: Bool
  let pour: String
  let par: String
  /// Bouton de l'étape suivante (bureau) ; vide pour un technicien
  let suivante: String
  let supprimable: Bool
}

/// Choix du matériel, puis ses champs
struct CommanderVue: View {
  @EnvironmentObject var tournee: Tournee
  @Environment(\.dismiss) private var fermer
  let r: RdvMontre
  @State private var f: FormulaireCommande?
  @State private var message: String?
  /// Une demande renvoyée ne commande rien deux fois
  @State private var cle = UUID().uuidString

  private var lien: [String: String] {
    r.bonId.isEmpty ? ["type": "evenement", "id": r.evenementId ?? ""] : ["type": "bon", "id": r.bonId]
  }

  var body: some View {
    NavigationStack {
      List {
        if let f {
          ForEach(f.modeles) { m in
            NavigationLink(m.titre) {
              ChampsCommandeVue(f: f, m: m, lien: lien, cle: cle) { fermer() }
            }
          }
        } else if let message {
          Text(message).font(.footnote)
          Button("Réessayer") { Task { await lire() } }
        } else {
          ProgressView().listRowBackground(Color.clear)
        }
      }
      .fondSoir()
      .navigationTitle("Matériel")
    }
    .task { if f == nil { await lire() } }
  }

  private func lire() async {
    message = nil
    let rep = await tournee.lire("montreCommande", ["type": "formulaire", "lien": lien], FormulaireCommande.self)
    f = rep.lu
    message = rep.message
  }
}

struct ChampsCommandeVue: View {
  let f: FormulaireCommande
  let m: FormulaireCommande.Modele
  let lien: [String: String]
  let cle: String
  let fait: () -> Void
  @State private var details: [String: String] = [:]
  @State private var materiel = ""
  @State private var quantite = 1
  @State private var reference: String
  @State private var urgent = false
  @State private var fournisseur: String
  @State private var dispo = ""
  @State private var notes = ""

  init(
    f: FormulaireCommande, m: FormulaireCommande.Modele, lien: [String: String], cle: String,
    fait: @escaping () -> Void
  ) {
    self.f = f
    self.m = m
    self.lien = lien
    self.cle = cle
    self.fait = fait
    _reference = State(initialValue: f.reference)
    _fournisseur = State(initialValue: m.defaut)
  }

  private var champs: [FormulaireCommande.Champ] {
    m.champs.filter { c in c.si.map { $0.parmi.contains(details[$0.cle] ?? "") } ?? true }
  }

  private var fournisseurs: [FormulaireCommande.Fournisseur] {
    m.conseilles.compactMap { id in f.fournisseurs.first { $0.id == id } }
      + f.fournisseurs.filter { !m.conseilles.contains($0.id) }
  }

  private func vide(_ t: String?) -> Bool {
    (t ?? "").trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
  }

  private var manque: [String] {
    var l = champs.filter { $0.requis == true && vide(details[$0.cle]) }.map(\.label)
    if m.id == "autre" && vide(materiel) { l.insert("Matériel", at: 0) }
    if vide(reference) { l.append("Référence") }
    if dispo == "fournisseur" && fournisseur.isEmpty { l.append("Fournisseur") }
    return l
  }

  private func detail(_ c: String) -> Binding<String> {
    Binding(get: { details[c] ?? "" }, set: { details[c] = $0 })
  }

  var body: some View {
    List {
      if !m.refus.isEmpty {
        Text(m.refus).font(.footnote)
      } else {
        if m.id == "autre" { TextField("Matériel", text: $materiel) }
        ForEach(champs) { ligne($0) }
        Stepper(value: $quantite, in: 1...99) { Text("Quantité : \(quantite)").font(.footnote) }
        Picker("Disponibilité", selection: $dispo) {
          Text("À commander").tag("")
          Text("Disponible chez le fournisseur").tag("fournisseur")
          Text("En stock au bureau").tag("bureau")
          if f.avecMoi { Text("Je l'ai avec moi").tag("personne") }
        }
        .pickerStyle(.navigationLink)
        Picker("Fournisseur", selection: $fournisseur) {
          Text("Non précisé").tag("")
          ForEach(fournisseurs) { Text($0.nom).tag($0.id) }
        }
        .pickerStyle(.navigationLink)
        VStack(alignment: .leading, spacing: 2) {
          Text("Référence").font(.caption2).foregroundStyle(.secondary)
          TextField("Locataire ou endroit", text: $reference)
        }
        TextField("Remarque", text: $notes, axis: .vertical)
        Toggle("Urgent", isOn: $urgent)
        Text(manque.isEmpty
          ? (dispo.isEmpty ? "La demande part sans photo. Ajoutez-en depuis l'iPhone si le bureau en a besoin." : "")
          : "À remplir : \(manque.joined(separator: ", "))")
          .font(.footnote)
          .listRowBackground(Color.clear)
        EnvoiAgenda(titre: "Envoyer au bureau", demande: {
          let affiches = Set(champs.map(\.cle))
          var d: [String: Any] = [
            "type": "commander", "cle": cle, "lien": lien, "modele": m.id,
            "details": details.filter { affiches.contains($0.key) && !vide($0.value) },
            "materiel": materiel, "quantite": quantite, "reference": reference, "urgent": urgent,
            "fournisseurId": fournisseur, "notes": notes,
          ]
          if !dispo.isEmpty { d["dispo"] = dispo }
          return d
        }, fait: fait, vers: "montreCommande")
        .disabled(!manque.isEmpty)
      }
    }
    .fondSoir()
    .navigationTitle(m.titre)
  }

  @ViewBuilder
  private func ligne(_ c: FormulaireCommande.Champ) -> some View {
    switch c.type {
    case "choix":
      Picker(c.label, selection: detail(c.cle)) {
        Text("À choisir").tag("")
        ForEach(c.options ?? [], id: \.self) { Text($0).tag($0) }
      }
      .pickerStyle(.navigationLink)
    case "mm":
      NavigationLink {
        PaveNombre(titre: c.label, valeur: detail(c.cle))
      } label: {
        VStack(alignment: .leading, spacing: 2) {
          Text(c.label).font(.caption2).foregroundStyle(.secondary)
          Text(vide(details[c.cle]) ? "À remplir" : "\(details[c.cle] ?? "") mm")
        }
      }
    default:
      VStack(alignment: .leading, spacing: 2) {
        Text(c.label).font(.caption2).foregroundStyle(.secondary)
        TextField(c.placeholder ?? "Dicter", text: detail(c.cle))
      }
    }
  }
}

/// Grandes touches pour une cote : plus sûr que la dictée d'un nombre
struct PaveNombre: View {
  @Environment(\.dismiss) private var fermer
  let titre: String
  @Binding var valeur: String

  private let touches = [["1", "2", "3"], ["4", "5", "6"], ["7", "8", "9"], ["", "0", "⌫"]]

  var body: some View {
    VStack(spacing: 3) {
      Text(valeur.isEmpty ? titre : "\(valeur) mm")
        .font(valeur.isEmpty ? .caption2 : .headline.monospacedDigit())
        .lineLimit(1)
        .minimumScaleFactor(0.6)
      ForEach(touches, id: \.self) { rang in
        HStack(spacing: 3) {
          ForEach(rang, id: \.self) { t in
            Button {
              toucher(t)
            } label: {
              Group {
                if t.isEmpty {
                  Image(systemName: "checkmark")
                } else if t == "⌫" {
                  Image(systemName: "delete.left")
                } else {
                  Text(t)
                }
              }
              .font(.title3)
              .frame(maxWidth: .infinity, maxHeight: .infinity)
              .background(RoundedRectangle(cornerRadius: 10).fill(.white.opacity(0.16)))
            }
            .buttonStyle(.plain)
            .accessibilityLabel(t.isEmpty ? "Valider" : t == "⌫" ? "Effacer" : t)
          }
        }
      }
    }
    .padding(.horizontal, 4)
    .background(FondSoir())
  }

  private func toucher(_ t: String) {
    if t.isEmpty {
      fermer()
    } else if t == "⌫" {
      valeur = String(valeur.dropLast())
    } else if valeur.count < 5 && !(valeur.isEmpty && t == "0") {
      valeur += t
    }
  }
}

/// Demandes pas encore arrivées ; le bureau les fait avancer
struct CommandesVue: View {
  private struct Liste: Decodable { let commandes: [CommandeAttendue] }

  @EnvironmentObject var tournee: Tournee
  @State private var liste: [CommandeAttendue]?
  @State private var message: String?
  @State private var aSupprimer: CommandeAttendue?
  @State private var envoi = false

  var body: some View {
    List {
      if let message { Text(message).font(.footnote) }
      if let liste {
        if liste.isEmpty { Text("Aucune commande en attente").foregroundStyle(.secondary) }
        ForEach(liste) { ligne($0) }
      } else if message == nil {
        ProgressView().listRowBackground(Color.clear)
      }
    }
    .fondSoir()
    .navigationTitle("Commandes")
    .task { await lire() }
    .refreshable { await lire() }
    .confirmationDialog(
      "Supprimer cette demande ?",
      isPresented: Binding(get: { aSupprimer != nil }, set: { if !$0 { aSupprimer = nil } })
    ) {
      Button("Supprimer", role: .destructive) {
        guard let c = aSupprimer else { return }
        aSupprimer = nil
        Task { await envoyer(["type": "supprimer", "commandeId": c.id]) }
      }
      Button("Annuler", role: .cancel) { aSupprimer = nil }
    }
  }

  private func ligne(_ c: CommandeAttendue) -> some View {
    VStack(alignment: .leading, spacing: 4) {
      Text(c.quoi).font(.body.bold())
      Text(c.urgent ? "Urgent, \(c.etat)" : c.etat).font(.footnote)
        .foregroundStyle(Couleurs.ton(c.urgent ? "danger" : ""))
      if !c.details.isEmpty { Text(c.details).font(.footnote) }
      if !c.pour.isEmpty { Text(c.pour).font(.caption2).foregroundStyle(.secondary) }
      if !c.par.isEmpty { Text("Demandé par \(c.par)").font(.caption2).foregroundStyle(.secondary) }
      if !c.suivante.isEmpty {
        Button(c.suivante) {
          Task { await envoyer(["type": "etape", "commandeId": c.id, "avant": c.statut]) }
        }
        .disabled(envoi)
      }
      if c.supprimable {
        Button("Supprimer", role: .destructive) { aSupprimer = c }.disabled(envoi)
      }
    }
    // Deux boutons dans une ligne : chacun répond seul
    .buttonStyle(.bordered)
    .padding(.vertical, 2)
  }

  private func lire() async {
    let rep = await tournee.lire("montreCommande", ["type": "liste"], Liste.self)
    if let l = rep.lu { liste = l.commandes }
    message = rep.message
  }

  private func envoyer(_ d: [String: Any]) async {
    guard !envoi else { return }
    envoi = true
    let r = await tournee.agenda(d, vers: "montreCommande")
    await lire()
    if let m = r.message { message = m }
    envoi = false
  }
}
