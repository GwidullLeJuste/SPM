// Toute l'attestation depuis la montre, sans l'iPhone (Ludwig seul) : textes dictés, codes, photos
// GoPro, avis, signatures, validation. Le document reste sur le serveur (montreAttestation) : la
// montre envoie une demande à la fois et reçoit l'attestation à jour, sans prix ni signature.

import SwiftUI
import WatchKit

struct Attestation: Decodable {
  struct Ligne: Decodable {
    let code: String
    let designation: String
    let quantite: Double
    let unite: String
  }
  struct Photo: Decodable {
    let chemin: String
    let categorie: String
  }
  struct Signataire: Decodable, Hashable {
    let cle: String
    let libelle: String
    let nom: String
  }

  let id: String
  let version: Double
  let date: String
  let validee: Bool
  let constat: String
  let travaux: String
  let defauts: String
  let aReprendre: Bool
  let reste: String
  let lignes: [Ligne]
  let photos: [Photo]
  let note: Int
  let avis: String
  let signataires: [Signataire]
  let signePar: String
  let jaiSigne: Bool
  let manques: [String]
}

struct CodeBpu: Decodable, Hashable {
  let code: String
  let designation: String
  let unite: String
}

/// Photo prise dont le nom n'est pas encore au serveur (pas de réseau)
struct PhotoEnAttente: Codable {
  let categorie: String
  let nom: String
  /// Attestation où elle a été prise ; id vide tant que le serveur ne l'a pas créée
  let id: String
  let date: String

  func pour(_ a: Attestation?) -> Bool { id.isEmpty ? date == a?.date : id == a?.id }
}

/// Gardées sur la montre, par bon : rien n'est perdu si l'écran ou SPM se ferme
enum PhotosEnAttente {
  private static let cle = "spm.attestation.photos"

  private static var toutes: [String: [PhotoEnAttente]] {
    UserDefaults.standard.data(forKey: cle)
      .flatMap { try? JSONDecoder().decode([String: [PhotoEnAttente]].self, from: $0) } ?? [:]
  }

  static func lire(_ bonId: String) -> [PhotoEnAttente] { toutes[bonId] ?? [] }

  static func ecrire(_ bonId: String, _ photos: [PhotoEnAttente]) {
    var t = toutes
    t[bonId] = photos.isEmpty ? nil : photos
    UserDefaults.standard.set(try? JSONEncoder().encode(t), forKey: cle)
  }

  static func effacer() { UserDefaults.standard.removeObject(forKey: cle) }
}

@MainActor
final class AttestationModele: ObservableObject {
  let bonId: String
  @Published private(set) var a: Attestation?
  @Published private(set) var envoi = false
  @Published var message: String?
  @Published private(set) var photosEnAttente: [PhotoEnAttente] {
    didSet { PhotosEnAttente.ecrire(bonId, photosEnAttente) }
  }

  init(bonId: String) {
    self.bonId = bonId
    photosEnAttente = PhotosEnAttente.lire(bonId)
  }

  func ouvrir() async {
    if await demander("ouvrir"), a?.validee == false { await envoyerPhotos() }
  }

  /// Vrai si le serveur a enregistré ; sinon `message` dit pourquoi et rien n'est perdu à l'écran
  @discardableResult
  func demander(_ type: String, _ champs: [String: Any] = [:]) async -> Bool {
    guard let nouvelle = await appeler(type, champs, retour: Attestation.self) else { return false }
    a = nouvelle
    if type != "ouvrir" { WKInterfaceDevice.current().play(type == "valider" ? .success : .click) }
    return true
  }

  func chercher(_ mots: String) async -> [CodeBpu]? {
    struct Reponse: Decodable { let codes: [CodeBpu] }
    return await appeler("chercher", ["mots": mots], retour: Reponse.self)?.codes
  }

  func photoPrise(_ categorie: String, _ nom: String?) async {
    guard let nom else {
      message = "Photo prise, mais cette GoPro ne donne pas son nom. Joignez-la depuis l'iPhone avant de valider."
      return
    }
    photosEnAttente.append(PhotoEnAttente(categorie: categorie, nom: nom, id: a?.id ?? "", date: a?.date ?? ""))
    await envoyerPhotos()
  }

  /// À envoyer dans cette attestation
  var aEnvoyer: [PhotoEnAttente] { photosEnAttente.filter { $0.pour(a) } }
  /// Restées d'une autre attestation du même bon : jamais ajoutées ici sans le demander
  var autres: [PhotoEnAttente] { photosEnAttente.filter { !$0.pour(a) } }

  func envoyerPhotos() async {
    while let p = aEnvoyer.first {
      guard await demander("photo", ["categorie": p.categorie, "gopro": p.nom]) else { return }
      photosEnAttente.removeAll { $0.nom == p.nom && $0.id == p.id }
    }
  }

  func ajouterAutres() async {
    photosEnAttente = photosEnAttente.map {
      PhotoEnAttente(categorie: $0.categorie, nom: $0.nom, id: a?.id ?? "", date: a?.date ?? "")
    }
    await envoyerPhotos()
  }

  func oublierAutres() { photosEnAttente = aEnvoyer }

  private func appeler<T: Decodable>(_ type: String, _ champs: [String: Any], retour: T.Type) async -> T? {
    guard !envoi else { return nil }
    envoi = true
    defer { envoi = false }
    message = nil
    var donnees = champs
    donnees["type"] = type
    donnees["bonId"] = bonId
    donnees["id"] = a?.id ?? ""
    donnees["version"] = a?.version ?? 0
    do {
      let corps = try JSONSerialization.data(withJSONObject: ["data": donnees])
      return try await Session.shared.appeler("montreAttestation", corps: corps, retour: retour)
    } catch ErreurSession.deconnecte(let m) {
      await Tournee.shared.deconnecter()
      Tournee.shared.erreur = m
    } catch ErreurSession.perimee(let m) {
      // Relue tout de suite : la personne voit ce qui a changé avant de recommencer
      if let relue = try? await relire() { a = relue }
      message = m
      WKInterfaceDevice.current().play(.failure)
    } catch {
      message = error.localizedDescription
      WKInterfaceDevice.current().play(.failure)
    }
    return nil
  }

  private func relire() async throws -> Attestation {
    let corps = try JSONSerialization.data(withJSONObject: ["data": ["type": "ouvrir", "bonId": bonId, "id": a?.id ?? ""]])
    return try await Session.shared.appeler("montreAttestation", corps: corps, retour: Attestation.self)
  }
}

enum Etape: String, Identifiable, Hashable {
  case constat, etat, codes, travaux, defauts, photos, signature, maSignature
  var id: String { rawValue }

  /// Où remplir ce que le serveur dit manquer (attestationManques)
  init?(manque: String) {
    switch manque {
    case "le constat": self = .constat
    case "ce qui reste à faire": self = .etat
    case "le compte-rendu": self = .travaux
    case "la signature", "le nom du signataire": self = .signature
    case "votre signature": self = .maSignature
    default: return nil
    }
  }

  var action: String {
    switch self {
    case .constat: return "Dicter le constat"
    case .etat: return "Dire ce qui reste"
    case .travaux: return "Dicter les travaux"
    case .signature: return "Faire signer"
    case .maSignature: return "Signer"
    default: return "Continuer"
    }
  }
}

// MARK: Sommaire

struct AttestationVue: View {
  @EnvironmentObject var tournee: Tournee
  @Environment(\.dismiss) private var fermer
  @StateObject private var m: AttestationModele
  @State private var etape: Etape?
  @State private var confirmer = false

  init(bonId: String) { _m = StateObject(wrappedValue: AttestationModele(bonId: bonId)) }

  var body: some View {
    NavigationStack {
      Group {
        if let a = m.a {
          if a.validee { fin(a) } else { sommaire(a) }
        } else {
          VStack(spacing: 10) {
            if let e = m.message {
              Text(e).font(.footnote).multilineTextAlignment(.center)
              Button("Réessayer") { Task { await m.ouvrir() } }
            } else {
              ProgressView()
            }
          }
          .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
      }
      .fondSoir()
      .navigationTitle("Attestation")
      .navigationDestination(item: $etape) { e in
        ecran(e).fondSoir()
      }
    }
    .task { if m.a == nil { await m.ouvrir() } }
    // Déconnectée en cours de route : rien ne reste affiché
    .onChange(of: tournee.connecte) { _, c in if !c { fermer() } }
  }

  @ViewBuilder
  private func ecran(_ e: Etape) -> some View {
    switch e {
    case .constat: TexteVue(m: m, champ: "constat", titre: "Constat", depart: m.a?.constat ?? "")
    case .travaux: TexteVue(m: m, champ: "travaux", titre: "Travaux", depart: m.a?.travaux ?? "")
    case .defauts: TexteVue(m: m, champ: "defauts", titre: "Défauts", depart: m.a?.defauts ?? "")
    case .etat: EtatVue(m: m)
    case .codes: CodesVue(m: m)
    case .photos: PhotosVue(m: m)
    case .signature: SignatairesVue(m: m)
    case .maSignature: MaSignatureVue(m: m)
    }
  }

  private func sommaire(_ a: Attestation) -> some View {
    let suivante = a.manques.compactMap(Etape.init(manque:)).first
    return List {
      if let e = suivante {
        bouton(e.action, "arrow.right") { etape = e }
      } else if a.manques.isEmpty {
        bouton(m.aEnvoyer.isEmpty ? "Valider" : "Envoyer les photos", "checkmark") {
          if m.aEnvoyer.isEmpty { confirmer = true } else { Task { await m.envoyerPhotos() } }
        }
      } else {
        Text("Il manque \(a.manques.joined(separator: ", ")).").font(.footnote)
      }
      Group {
        if let e = m.message { Text(e) }
        Text("Intervention du \(a.date.split(separator: "-").reversed().joined(separator: "/"))")
      }
      .font(.footnote)
      .listRowBackground(Color.clear)
      if !m.autres.isEmpty {
        Section {
          Text("\(m.autres.count) photo(s) d'une autre intervention sur ce bon, pas encore enregistrée(s).").font(.footnote)
          Button("Les ajouter ici") { Task { await m.ajouterAutres() } }
          Button("Les oublier", role: .destructive) { m.oublierAutres() }
        }
      }
      ligne(.constat, "Constat", a.constat)
      ligne(.etat, "Intervention", a.aReprendre ? "À reprendre. \(a.reste)" : "Terminée")
      ligne(.codes, "Codes BPU", a.lignes.map { $0.code.isEmpty ? $0.designation : $0.code }.joined(separator: ", "))
      ligne(.travaux, "Travaux réalisés", a.travaux)
      ligne(.photos, "Photos GoPro", a.photos.isEmpty ? "" : "\(a.photos.count) dans l'attestation")
      ligne(.defauts, "Défauts déjà présents", a.defauts)
      ligne(.signature, "Signature sur place", a.signePar)
      ligne(.maSignature, "Ma signature", a.jaiSigne ? "Signé" : "")
    }
    .disabled(m.envoi)
    .confirmationDialog(
      a.photos.isEmpty
        ? "Valider sans photo ? L'attestation sera verrouillée." : "Valider l'attestation ? Elle sera verrouillée.",
      isPresented: $confirmer
    ) {
      Button(a.photos.isEmpty ? "Valider sans photo" : "Valider") {
        Task { if await m.demander("valider") { await tournee.rafraichir() } }
      }
      Button("Annuler", role: .cancel) {}
    }
  }

  private func bouton(_ titre: String, _ image: String, _ action: @escaping () -> Void) -> some View {
    Button(action: action) {
      HStack {
        if m.envoi { ProgressView().tint(.black).frame(width: 24) } else { Image(systemName: image) }
        Text(titre).font(.headline)
      }
      .frame(maxWidth: .infinity, minHeight: 52)
      .foregroundStyle(.black)
    }
    .listRowBackground(RoundedRectangle(cornerRadius: 16).fill(.white))
  }

  private func ligne(_ e: Etape, _ titre: String, _ valeur: String) -> some View {
    Button {
      etape = e
    } label: {
      HStack {
        VStack(alignment: .leading, spacing: 2) {
          Text(titre).font(.body.bold())
          Text(valeur.isEmpty ? "À remplir" : valeur)
            .font(.footnote)
            .foregroundStyle(.secondary)
            .lineLimit(2)
        }
        Spacer(minLength: 4)
        if !valeur.isEmpty { Image(systemName: "checkmark").accessibilityLabel("Rempli") }
      }
      .frame(minHeight: 52)
    }
    .listRowBackground(FondCarte())
  }

  private func fin(_ a: Attestation) -> some View {
    ScrollView {
      VStack(spacing: 10) {
        Image(systemName: "checkmark.circle.fill").font(.largeTitle)
        Text("Attestation validée").font(.headline)
        Text(
          a.photos.isEmpty
            ? "Le PDF est préparé par SPM."
            : "Photos : ouvrez l'attestation dans SPM sur l'iPhone, près de la GoPro. Le PDF se refera avec elles."
        )
        .font(.footnote)
        .multilineTextAlignment(.center)
        if !m.photosEnAttente.isEmpty {
          Text("\(m.photosEnAttente.count) photo(s) prise(s) sans réseau ne sont pas dans l'attestation. Joignez-les depuis l'iPhone.")
            .font(.footnote.bold())
            .multilineTextAlignment(.center)
        }
        Button("Fermer") { fermer() }
      }
    }
  }
}

// MARK: Textes

/// Toucher le texte ouvre la saisie de la montre (dictée, clavier)
struct TexteVue: View {
  @ObservedObject var m: AttestationModele
  @Environment(\.dismiss) private var fermer
  let champ: String
  let titre: String
  /// Texte à l'ouverture de l'écran : gardé même si l'attestation est relue entre-temps
  @State private var depart: String
  @State private var texte: String

  init(m: AttestationModele, champ: String, titre: String, depart: String) {
    self.m = m
    self.champ = champ
    self.titre = titre
    _depart = State(initialValue: depart)
    _texte = State(initialValue: depart)
  }

  /// Texte écrit entre-temps sur un autre appareil : montré avant d'être remplacé
  private var ailleurs: String? {
    guard let a = m.a else { return nil }
    let t = champ == "constat" ? a.constat : champ == "travaux" ? a.travaux : a.defauts
    return t == depart || t == texte ? nil : t
  }

  var body: some View {
    ScrollView {
      VStack(spacing: 8) {
        TextField("Toucher pour dicter", text: $texte, axis: .vertical)
        if let t = ailleurs {
          Text(t.isEmpty ? "Effacé sur un autre appareil." : "Écrit sur un autre appareil : \(t)")
            .font(.footnote)
          Button("Garder ce texte") { fermer() }
        }
        BoutonEnregistrer(m: m) {
          if await m.demander("texte", ["champ": champ, "texte": texte]) { fermer() }
        }
        .disabled(texte == depart)
      }
    }
    .navigationTitle(titre)
  }
}

struct BoutonEnregistrer: View {
  @ObservedObject var m: AttestationModele
  var titre = "Enregistrer"
  let action: () async -> Void

  var body: some View {
    VStack(spacing: 6) {
      Button {
        Task { await action() }
      } label: {
        Group {
          if m.envoi { ProgressView().tint(.black) } else { Text(titre).font(.headline) }
        }
        .frame(maxWidth: .infinity)
      }
      .buttonStyle(.borderedProminent)
      .tint(.white)
      .foregroundStyle(.black)
      .disabled(m.envoi)
      if let e = m.message { Text(e).font(.footnote).multilineTextAlignment(.center) }
    }
  }
}

struct EtatVue: View {
  @ObservedObject var m: AttestationModele
  @Environment(\.dismiss) private var fermer
  @State private var reste = ""

  var body: some View {
    ScrollView {
      VStack(spacing: 8) {
        choix("Terminée", m.a?.aReprendre == false) {
          if await m.demander("etat", ["aReprendre": false]) { fermer() }
        }
        choix("À reprendre", m.a?.aReprendre == true) {
          await m.demander("etat", ["aReprendre": true])
        }
        if m.a?.aReprendre == true {
          TextField("Ce qui reste à faire", text: $reste, axis: .vertical)
          BoutonEnregistrer(m: m) {
            if await m.demander("texte", ["champ": "reste", "texte": reste]) { fermer() }
          }
          .disabled(reste.isEmpty)
        } else if let e = m.message {
          Text(e).font(.footnote).multilineTextAlignment(.center)
        }
      }
    }
    .navigationTitle("Intervention")
    .onAppear { reste = m.a?.reste ?? "" }
  }

  private func choix(_ titre: String, _ choisi: Bool, _ action: @escaping () async -> Void) -> some View {
    Button {
      Task { await action() }
    } label: {
      HStack {
        Text(titre)
        Spacer()
        if choisi { Image(systemName: "checkmark") }
      }
    }
    .disabled(m.envoi)
    .accessibilityAddTraits(choisi ? .isSelected : [])
  }
}

// MARK: Codes BPU

struct CodesVue: View {
  @ObservedObject var m: AttestationModele
  @State private var mots = ""
  @State private var trouves: [CodeBpu]?

  var body: some View {
    List {
      TextField("Chercher un code", text: $mots)
        .onSubmit { chercher() }
      if let e = m.message { Text(e).font(.footnote).listRowBackground(Color.clear) }
      if let trouves {
        if trouves.isEmpty { Text("Aucun code trouvé").font(.footnote) }
        ForEach(trouves, id: \.self) { c in
          Button {
            Task {
              if await m.demander("code", ["code": c.code]) {
                self.trouves = nil
                mots = ""
              }
            }
          } label: {
            Label {
              VStack(alignment: .leading) {
                Text(c.code).font(.body.bold())
                Text(c.designation).font(.footnote).lineLimit(3)
              }
            } icon: {
              Image(systemName: "plus")
            }
          }
          .listRowBackground(FondCarte())
        }
      }
      ForEach(Array((m.a?.lignes ?? []).enumerated()), id: \.offset) { rang, l in
        VStack(alignment: .leading, spacing: 4) {
          Text(l.code).font(.body.bold())
          Text(l.designation).font(.footnote).lineLimit(3)
          HStack {
            quantite("minus", "Un de moins", rang, max(0, l.quantite - 1))
            Text("\(l.quantite.formatted()) \(l.unite)").frame(maxWidth: .infinity)
            quantite("plus", "Un de plus", rang, l.quantite + 1)
          }
        }
        .listRowBackground(FondCarte())
      }
    }
    .disabled(m.envoi)
    .navigationTitle("Codes BPU")
  }

  /// À zéro, la ligne est retirée
  private func quantite(_ image: String, _ nom: String, _ rang: Int, _ q: Double) -> some View {
    Button {
      Task { await m.demander("quantite", ["rang": rang, "quantite": q]) }
    } label: {
      Image(systemName: image).frame(width: 44, height: 44)
    }
    .buttonStyle(.plain)
    .accessibilityLabel(nom)
  }

  private func chercher() {
    guard !mots.isEmpty else { return }
    Task { trouves = await m.chercher(mots) }
  }
}

// MARK: Photos

struct PhotosVue: View {
  @ObservedObject var m: AttestationModele
  @State private var categorie = "avant"

  private static let titres = [("avant", "Avant"), ("apres", "Après"), ("defaut", "Défaut")]

  var body: some View {
    ScrollView {
      VStack(spacing: 8) {
        // Sur le même écran : en changer ne coupe pas la liaison avec la GoPro
        HStack(spacing: 4) {
          ForEach(Self.titres, id: \.0) { cle, titre in
            Button {
              categorie = cle
            } label: {
              Text(titre)
                .font(.footnote.bold())
                .frame(maxWidth: .infinity, minHeight: 44)
                .foregroundStyle(categorie == cle ? .black : .white)
                .background(.white.opacity(categorie == cle ? 1 : 0.14), in: RoundedRectangle(cornerRadius: 12))
            }
            .buttonStyle(.plain)
            .accessibilityAddTraits(categorie == cle ? .isSelected : [])
          }
        }
        // La catégorie est celle du moment où l'on touche, même si on en change pendant la prise
        Declencheur(affiche: true, apres: { [categorie] nom in await m.photoPrise(categorie, nom) })
        if let e = m.message { Text(e).font(.footnote).multilineTextAlignment(.center) }
        if !m.aEnvoyer.isEmpty {
          Button("Envoyer \(m.aEnvoyer.count) photo(s)") { Task { await m.envoyerPhotos() } }
            .disabled(m.envoi)
        }
        ForEach(Self.titres, id: \.0) { cle, titre in
          let prises = (m.a?.photos ?? []).filter { $0.categorie == cle }
          if let derniere = prises.last {
            HStack {
              Text("\(titre) : \(prises.count)").frame(maxWidth: .infinity, alignment: .leading)
              Button {
                Task { await m.demander("retirerPhoto", ["chemin": derniere.chemin]) }
              } label: {
                Image(systemName: "arrow.uturn.backward")
              }
              .fixedSize()
              .disabled(m.envoi)
              .accessibilityLabel("Retirer la dernière photo \(titre)")
            }
          }
        }
      }
    }
    .navigationTitle("Photos")
  }
}

// MARK: Signatures

struct SignatairesVue: View {
  @ObservedObject var m: AttestationModele
  @Environment(\.dismiss) private var fermer
  @State private var choisi: Attestation.Signataire?
  @State private var nom = ""
  @State private var signer = false
  @State private var note = 0
  @State private var avis = ""

  private var nomFinal: String { nom.trimmingCharacters(in: .whitespacesAndNewlines) }

  var body: some View {
    ScrollView {
      VStack(spacing: 8) {
        ForEach(m.a?.signataires ?? [], id: \.self) { s in
          Button {
            choisir(s)
          } label: {
            HStack {
              Text(s.libelle)
              Spacer()
              if choisi == s { Image(systemName: "checkmark") }
            }
          }
          .accessibilityAddTraits(choisi == s ? .isSelected : [])
        }
        TextField("Nom", text: $nom)
        if choisi?.cle == "locataire" { avisDuLocataire }
        BoutonEnregistrer(m: m, titre: "Faire signer") {
          // Avis d'abord : le locataire le donne avant de signer (comme sur l'iPhone)
          if choisi?.cle == "locataire", note != m.a?.note || avis != m.a?.avis {
            guard await m.demander("avis", ["note": note, "texte": avis]) else { return }
          }
          signer = true
        }
        .disabled(nomFinal.isEmpty)
      }
    }
    .navigationTitle("Signature")
    .onAppear {
      guard choisi == nil, let a = m.a else { return }
      note = a.note
      avis = a.avis
      if let s = a.signataires.first { choisir(s) }
    }
    .fullScreenCover(isPresented: $signer) {
      SignatureVue(m: m, qui: choisi?.cle ?? "autre", nom: nomFinal) { fermer() }
    }
  }

  private var avisDuLocataire: some View {
    VStack(spacing: 6) {
      HStack(spacing: 2) {
        ForEach(1...5, id: \.self) { n in
          Button {
            note = note == n ? 0 : n
          } label: {
            Image(systemName: n <= note ? "star.fill" : "star")
              .font(.title3)
              .frame(maxWidth: .infinity, minHeight: 44)
          }
          .buttonStyle(.plain)
          .accessibilityLabel("\(n) sur 5")
        }
      }
      TextField("Avis (facultatif)", text: $avis, axis: .vertical)
    }
  }

  private func choisir(_ s: Attestation.Signataire) {
    choisi = s
    nom = s.nom
  }
}

struct MaSignatureVue: View {
  @ObservedObject var m: AttestationModele
  @Environment(\.dismiss) private var fermer
  @State private var signer = false

  var body: some View {
    VStack(spacing: 10) {
      Text(m.a?.jaiSigne == true ? "Vous avez signé." : "Signez comme intervenant.")
      BoutonEnregistrer(m: m, titre: m.a?.jaiSigne == true ? "Signer à nouveau" : "Signer") { signer = true }
    }
    .navigationTitle("Ma signature")
    .fullScreenCover(isPresented: $signer) {
      SignatureVue(m: m, qui: "intervenant", nom: "") { fermer() }
    }
  }
}

/// Signature au doigt, en plein écran. Les points partent au serveur, qui en fait l'image.
struct SignatureVue: View {
  @ObservedObject var m: AttestationModele
  @Environment(\.dismiss) private var fermer
  let qui: String
  let nom: String
  let signe: () -> Void
  @State private var traits: [[CGPoint]] = []
  @State private var enCours = false
  /// Revient à faux même si watchOS interrompt le geste : les boutons réapparaissent toujours
  @GestureState private var doigtPose = false
  @State private var taille = CGSize.zero

  /// Un simple appui n'est pas une signature (le serveur le refuse aussi)
  private var assez: Bool { traits.reduce(0) { $0 + $1.count } >= 5 }

  var body: some View {
    NavigationStack {
      GeometryReader { g in
        Canvas { dessin, _ in
          for t in traits {
            var p = Path()
            p.addLines(t)
            dessin.stroke(p, with: .color(.black), style: StrokeStyle(lineWidth: 2.5, lineCap: .round, lineJoin: .round))
          }
        }
        .background(.white)
        .contentShape(Rectangle())
        .gesture(
          DragGesture(minimumDistance: 0)
            .updating($doigtPose) { _, pose, _ in pose = true }
            .onChanged { v in
              if enCours { traits[traits.count - 1].append(v.location) } else { traits.append([v.location]) }
              enCours = true
              taille = g.size
            }
        )
        .onChange(of: doigtPose) { _, pose in if !pose { enCours = false } }
        .accessibilityLabel("Zone de signature")
      }
      // Tout l'écran, bords compris. Ce qui est posé dessus s'efface pendant qu'on signe
      .ignoresSafeArea()
      .overlay {
        if traits.isEmpty || m.message != nil {
          Text(m.message ?? (nom.isEmpty ? "Signez ici" : "Signez ici\n\(nom)"))
            .font(.footnote)
            .foregroundStyle(.black.opacity(0.6))
            .multilineTextAlignment(.center)
            .opacity(enCours ? 0 : 1)
            .allowsHitTesting(false)
        }
      }
      .overlay(alignment: .bottomTrailing) {
        if assez {
          Button {
            Task { await envoyer() }
          } label: {
            Group {
              if m.envoi { ProgressView().tint(.white) } else { Image(systemName: "checkmark").font(.title3.bold()) }
            }
            .foregroundStyle(.white)
            .frame(width: 52, height: 52)
            .background(.black, in: Circle())
          }
          .buttonStyle(.plain)
          .disabled(m.envoi)
          .opacity(enCours ? 0 : 1)
          .accessibilityLabel("Enregistrer la signature")
        }
      }
      .toolbar {
        ToolbarItem(placement: .cancellationAction) {
          Button {
            if traits.isEmpty { fermer() } else { traits = [] }
          } label: {
            Image(systemName: traits.isEmpty ? "xmark" : "arrow.counterclockwise").foregroundStyle(.black)
          }
          .disabled(m.envoi)
          .opacity(enCours ? 0 : 1)
          .accessibilityLabel(traits.isEmpty ? "Fermer" : "Recommencer")
        }
      }
    }
    .interactiveDismissDisabled()
  }

  private func envoyer() async {
    // Doublé : même finesse de trait que sur l'iPhone une fois dans le PDF
    let points = traits.map { t in t.flatMap { [Double($0.x) * 2, Double($0.y) * 2] } }
    let trace: [String: Any] = [
      "largeur": Double(taille.width) * 2, "hauteur": Double(taille.height) * 2, "traits": points,
    ]
    if await m.demander("signer", ["qui": qui, "nom": nom, "trace": trace]) {
      fermer()
      signe()
    }
  }
}
