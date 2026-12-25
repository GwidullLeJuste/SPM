// Écrans de la montre : tournée, fiche (codes d'accès, itinéraire, actions), matériel.

import CoreLocation
import MapKit
import SwiftUI
import WatchKit

struct RacineVue: View {
  @EnvironmentObject var tournee: Tournee
  @State private var onglet = 0
  @State private var chemin: [RdvMontre] = []

  var body: some View {
    Group {
      if tournee.connecte {
        TabView(selection: $onglet) {
          NavigationStack(path: $chemin) { TourneeVue().fondSoir() }.tag(0)
          NavigationStack { MaterielVue().fondSoir() }.tag(1)
          if tournee.donnees?.complete == true {
            // Un autre compte ne revoit jamais les résultats du précédent
            NavigationStack { RechercheVue().fondSoir() }.id(tournee.tour).tag(3)
          }
          if tournee.donnees?.gopro == true {
            NavigationStack { GoproVue(affichee: onglet == 2).fondSoir() }.tag(2)
          }
        }
        .tabViewStyle(.verticalPage)
      } else {
        ConnexionVue().fondSoir()
      }
    }
    .onOpenURL(perform: ouvrir)
    .alert(
      "Action non enregistrée",
      isPresented: Binding(get: { tournee.refus != nil }, set: { if !$0 { tournee.refusLu() } })
    ) {
      Button("Compris") { tournee.refusLu() }
    } message: {
      Text(tournee.refus ?? "")
    }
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
  @State private var seule = false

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
        if ConfigFirebase.lue != nil {
          Button("Sans l'iPhone") {
            tournee.erreur = nil
            seule = true
          }
        }
        if let e = tournee.erreur {
          Text(e).font(.footnote).foregroundStyle(.red).multilineTextAlignment(.center)
        }
      }
      .padding(.horizontal, 4)
    }
    .onAppear { demande = Liaison.shared.demanderConnexion() }
    .sheet(isPresented: $seule) { ConnexionSeuleVue() }
  }
}

/// Première connexion sans l'iPhone : l'adresse et le mot de passe de SPM
struct ConnexionSeuleVue: View {
  @EnvironmentObject var tournee: Tournee
  @State private var mail = ""
  @State private var motDePasse = ""
  @State private var envoi = false

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 8) {
        TextField("Adresse e-mail", text: $mail)
          .textContentType(.username)
          .textInputAutocapitalization(.never)
          .autocorrectionDisabled()
        SecureField("Mot de passe", text: $motDePasse)
          .textContentType(.password)
        Button {
          Task { await connecter() }
        } label: {
          if envoi { ProgressView() } else { Text("Se connecter").frame(maxWidth: .infinity) }
        }
        .disabled(envoi || mail.isEmpty || motDePasse.isEmpty)
        if let e = tournee.erreur { Text(e).font(.footnote).foregroundStyle(.red) }
        Text("Les mêmes que dans SPM. La montre ne garde pas le mot de passe.")
          .font(.caption2)
          .foregroundStyle(.secondary)
      }
    }
    .navigationTitle("Connexion")
  }

  private func connecter() async {
    guard !envoi else { return }
    envoi = true
    tournee.erreur = nil
    // Une adresse dictée arrive souvent avec des espaces
    await tournee.connecter(mail: mail.filter { !$0.isWhitespace }, motDePasse: motDePasse)
    // Refus ou réseau coupé : il reste dans le champ, jamais ailleurs
    if tournee.connecte { motDePasse = "" }
    envoi = false
  }
}

// MARK: Tournée

struct TourneeVue: View {
  @EnvironmentObject var tournee: Tournee
  @State private var nouveau = false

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
              .listRowBackground(FondCarte())
          }
        }
      }
      PiedDePage()
    }
    .navigationTitle(tournee.donnees?.pour ?? "Tournée")
    .toolbar {
      if tournee.donnees?.complete == true {
        ToolbarItem(placement: .topBarTrailing) {
          Button { nouveau = true } label: { Label("Ajouter un événement", systemImage: "plus") }
        }
      }
    }
    .sheet(isPresented: $nouveau) { EvenementVue() }
    .navigationDestination(for: RdvMontre.self) { FicheVue(r: $0).fondSoir() }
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
          Text("En cours").font(.caption2.bold())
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
      if r.enCours {
        ProgressView(timerInterval: r.dateDebut...max(r.dateFin, r.dateDebut), countsDown: false) {
          EmptyView()
        } currentValueLabel: {
          EmptyView()
        }
        .tint(.white)
      }
    }
    .padding(.vertical, 2)
  }
}

struct PiedDePage: View {
  @EnvironmentObject var tournee: Tournee
  @State private var confirmer = false

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      if let e = tournee.erreur {
        Text(e).font(.footnote).foregroundStyle(.white)
      }
      if let d = tournee.donnees {
        Text("Mis à jour à \(Date(timeIntervalSince1970: d.majA / 1000).formatted(date: .omitted, time: .shortened))")
          .font(.footnote)
          .foregroundStyle(.secondary)
      }
      Button("Déconnecter la montre", role: .destructive) {
        if Gardees.aPerdre { confirmer = true } else { Task { await tournee.deconnecter(effacer: true) } }
      }
      .font(.footnote)
      .confirmationDialog(
        "Tout n'est pas encore envoyé. Déconnecter effacera ce qui attend, signatures comprises.",
        isPresented: $confirmer
      ) {
        Button("Déconnecter et effacer", role: .destructive) { Task { await tournee.deconnecter(effacer: true) } }
        Button("Annuler", role: .cancel) {}
      }
    }
    .listRowBackground(Color.clear)
  }
}

// MARK: Aspect (noir et blanc sur fond coucher de soleil, rouge pour l'alerte seulement)

enum Couleurs {
  static func ton(_ t: String) -> Color {
    t == "danger" ? Color(red: 1, green: 0.6, blue: 0.56) : .white.opacity(0.75)
  }
}

struct FondSoir: View {
  var body: some View {
    LinearGradient(
      colors: [hexa(0xC77F68), hexa(0x7D5A73), hexa(0x2B3F5C), hexa(0x121B2A)],
      startPoint: .top, endPoint: .bottom
    )
    .ignoresSafeArea()
  }

  private func hexa(_ v: UInt32) -> Color {
    Color(
      red: Double((v >> 16) & 0xFF) / 255, green: Double((v >> 8) & 0xFF) / 255,
      blue: Double(v & 0xFF) / 255
    )
  }
}

/// Carte en verre clair
struct FondCarte: View {
  var body: some View {
    RoundedRectangle(cornerRadius: 16).fill(.white.opacity(0.14))
  }
}

extension View {
  func fondSoir() -> some View {
    scrollContentBackground(.hidden).background(FondSoir())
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
  @State private var attestation = false
  @State private var devis = false
  @State private var commander = false
  /// Action faite ici : un bon trouvé par la recherche n'est pas relu
  @State private var fait: String?

  /// Version à jour de ce rendez-vous (après une action)
  private var rdv: RdvMontre {
    tournee.donnees?.rdvs.first { $0.id == r.id } ?? r
  }

  /// « Je commence » ou « Terminé » fait sans réseau, pas encore envoyé
  private var attente: String? { rdv.bonId.isEmpty ? nil : tournee.attente(rdv.bonId) }

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 8) {
        Text(rdv.titre).font(.headline)
        if let etat = rdv.etat, fait == nil { Text(etat).font(.footnote.bold()) }
        Text(rdv.quand)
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

        if !rdv.adresse.isEmpty {
          BoutonYAller(adresse: rdv.adresse)
        }
        if let tel = rdv.telephone, !tel.isEmpty {
          BoutonsTelephone(tel: tel)
        }

        if !rdv.codes.isEmpty || !rdv.notes.isEmpty {
          CarteAcces(codes: rdv.codes, notes: rdv.notes)
        }

        // Option « Apple Watch » du compte ; le serveur revérifie (montreAttestation)
        // Bon trouvé par la recherche : seulement si la personne y est prévue (signataires)
        if tournee.donnees?.complete == true && !rdv.bonId.isEmpty && (rdv.etat == nil || rdv.signataires != nil) {
          Button {
            attestation = true
          } label: {
            Label("Attestation", systemImage: "doc.text").frame(maxWidth: .infinity)
          }
          Button {
            devis = true
          } label: {
            Label("Devis", systemImage: "eurosign").frame(maxWidth: .infinity)
          }
        }
        if tournee.donnees?.complete == true && (!rdv.bonId.isEmpty || rdv.evenementId != nil) {
          Button {
            commander = true
          } label: {
            Label("Commander", systemImage: "shippingbox").frame(maxWidth: .infinity)
          }
        }
        if attente != nil {
          Text("« \(attente == "commencer" ? "Je commence" : "Terminé") » est gardé sur la montre. L'envoi se fera au retour du réseau.")
            .font(.footnote)
        }
        if rdv.peutCommencer && attente == nil && fait == nil {
          Button {
            confirmer = "commencer"
          } label: {
            Label("Je commence", systemImage: "play.fill")
          }
        }
        if (rdv.peutTerminer && attente == nil && fait != "terminer") || attente == "commencer"
          || (fait == "commencer" && attente == nil) {
          Button {
            confirmer = "terminer"
          } label: {
            Label("Terminé", systemImage: "checkmark")
          }
        }
        if rdv.planifiable == true && tournee.donnees?.complete == true && attente == nil && fait == nil {
          BoutonsAgenda(r: rdv) { fermer() }
        }
        if envoi { ProgressView() }
        if let m = message {
          Text(m).font(.footnote).foregroundStyle(.white)
        }
      }
    }
    .navigationTitle(rdv.heure.isEmpty ? "Bon" : rdv.heure)
    .sheet(isPresented: $commander) { CommanderVue(r: rdv) }
    .fullScreenCover(isPresented: $devis) { AttestationVue(rdv: rdv, devis: true) }
    .fullScreenCover(isPresented: $attestation) { AttestationVue(rdv: rdv) }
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
          if message == nil { fait = type }
          envoi = false
        }
      }
      Button("Annuler", role: .cancel) { confirmer = nil }
    }
  }
}

/// Ouvre Téléphone ou Messages de la montre : rien ne part sans un appui là-bas
struct BoutonsTelephone: View {
  let tel: String

  var body: some View {
    HStack(spacing: 6) {
      bouton("tel:\(tel)", "Appeler", "phone.fill")
      bouton("sms:\(tel)", "SMS", "message.fill")
    }
  }

  private func bouton(_ lien: String, _ titre: String, _ image: String) -> some View {
    Button {
      if let url = URL(string: lien) { WKApplication.shared().openSystemURL(url) }
    } label: {
      VStack(spacing: 2) {
        Image(systemName: image)
        Text(titre).font(.caption2)
      }
      .frame(maxWidth: .infinity)
    }
  }
}

struct BoutonYAller: View {
  let adresse: String

  var body: some View {
    Button {
      Task { await Itineraire.ouvrir(adresse) }
    } label: {
      Label("Y aller", systemImage: "location.fill").frame(maxWidth: .infinity)
    }
    .buttonStyle(.borderedProminent)
    .tint(.white)
    .foregroundStyle(.black)
  }
}

struct CarteAcces: View {
  let codes: [CodeAcces]
  let notes: [String]

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      Label("Accès", systemImage: "key").font(.footnote.bold())
      ForEach(codes, id: \.self) { c in
        VStack(alignment: .leading, spacing: 0) {
          Text(c.label).font(.caption2).foregroundStyle(.secondary)
          Text(c.code).font(.title3.monospacedDigit().bold())
        }
      }
      ForEach(notes, id: \.self) { n in
        Text(n).font(.footnote)
      }
    }
    .padding(8)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(FondCarte())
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
          if tournee.attente(m.id) != nil {
            Text("Récupéré, envoi au retour du réseau").font(.footnote)
          } else if m.peutRecuperer {
            Button("Récupéré") { aConfirmer = m }
            }
        }
        .padding(.vertical, 2)
      }
      if let message {
        Text(message).font(.footnote).foregroundStyle(.white)
      }
      if tournee.donnees?.complete == true {
        NavigationLink { CommandesVue() } label: { Label("Commandes en attente", systemImage: "shippingbox") }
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
