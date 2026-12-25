// Toute l'attestation depuis la montre, sans l'iPhone (option « Apple Watch » du compte ; GoPro : Ludwig seul) : textes dictés, codes, photos
// GoPro, avis, signatures, validation. Le document reste sur le serveur (montreAttestation), sans prix
// ni image de signature ici. Sans réseau, les saisies attendent sur la montre : AttestationGardee.swift.

import SwiftUI
import WatchKit

enum Etape: String, Identifiable, Hashable {
  case constat, etat, codes, travaux, defauts, photos, signature, maSignature
  var id: String { rawValue }

  /// Où remplir ce que le serveur dit manquer (attestationManques)
  /// Photo manquante : prise ici seulement avec la GoPro, sinon depuis l'iPhone
  init?(manque: String, gopro: Bool = false) {
    switch manque {
    case "au moins une photo":
      if !gopro { return nil }
      self = .photos
    case "le constat": self = .constat
    case "ce qui reste à faire": self = .etat
    case "le compte-rendu", "les travaux proposés": self = .travaux
    case "au moins une ligne de prix": self = .codes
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
    case .codes: return "Chercher un code"
    case .signature: return "Faire signer"
    case .maSignature: return "Signer"
    case .photos: return "Prendre une photo"
    default: return "Continuer"
    }
  }
}

// MARK: Sommaire (attestation, ou devis : sans signature, avis ni défauts)

struct AttestationVue: View {
  @EnvironmentObject var tournee: Tournee
  @Environment(\.dismiss) private var fermer
  @StateObject private var m: AttestationModele
  @State private var etape: Etape?
  @State private var confirmer = false

  init(rdv: RdvMontre, devis: Bool = false) {
    _m = StateObject(wrappedValue: AttestationModele.de(rdv.bonId, rdv, devis: devis))
  }

  var body: some View {
    NavigationStack {
      Group {
        if let a = m.a, !m.ouverture {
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
      .navigationTitle(m.devis ? "Devis" : "Attestation")
      .navigationDestination(item: $etape) { e in
        ecran(e).fondSoir()
      }
    }
    .task { await m.ouvrir() }
    // Déconnectée en cours de route : rien ne reste affiché
    .onChange(of: tournee.connecte) { _, c in if !c { fermer() } }
  }

  @ViewBuilder
  private func ecran(_ e: Etape) -> some View {
    switch e {
    case .constat: TexteVue(m: m, champ: "constat", titre: "Constat", depart: m.a?.constat ?? "")
    case .travaux: TexteVue(m: m, champ: "travaux", titre: m.devis ? "Travaux proposés" : "Travaux", depart: m.a?.travaux ?? "")
    case .defauts: TexteVue(m: m, champ: "defauts", titre: "Défauts", depart: m.a?.defauts ?? "")
    case .etat: EtatVue(m: m)
    case .codes: CodesVue(m: m)
    case .photos: PhotosVue(m: m)
    case .signature: SignatairesVue(m: m)
    case .maSignature: MaSignatureVue(m: m)
    }
  }

  private func sommaire(_ a: Attestation) -> some View {
    let gopro = tournee.donnees?.gopro == true
    // Photo prise sans réseau, pas encore envoyée : elle compte (envoyée avant la validation)
    let manques = m.aEnvoyer.isEmpty ? a.manques : a.manques.filter { $0 != "au moins une photo" }
    let suivante = manques.compactMap { Etape(manque: $0, gopro: gopro) }.first
    return List {
      if let e = suivante {
        bouton(e.action, "arrow.right") { etape = e }
      } else if manques.isEmpty {
        bouton(m.enAttente == 0 ? "Valider" : "Tout envoyer", "checkmark") {
          if m.enAttente == 0 { confirmer = true } else { Task { await m.toutEnvoyer() } }
        }
        .disabled(m.pause != nil)
      } else {
        Text("Il manque \(manques.joined(separator: ", ")).\(manques.contains("au moins une photo") && !gopro ? " Ajoutez la photo depuis l'iPhone." : "")").font(.footnote)
      }
      Group {
        if let e = m.message { Text(e) }
        if let n = a.numero, !n.isEmpty { Text("Devis \(n)") }
        Text("\(m.devis ? "Devis" : "Intervention") du \(a.date.split(separator: "-").reversed().joined(separator: "/"))")
      }
      .font(.footnote)
      .listRowBackground(Color.clear)
      GardeVue(m: m)
      if !m.autres.isEmpty {
        Section {
          Text("\(m.autres.count) photo(s) d'une autre intervention sur ce bon, pas encore enregistrée(s).").font(.footnote)
          Button("Les ajouter ici") { Task { await m.ajouterAutres() } }
          Button("Les oublier", role: .destructive) { m.oublierAutres() }
        }
      }
      ligne(.constat, "Constat", a.constat)
      if !m.devis { ligne(.etat, "Intervention", a.aReprendre ? "À reprendre. \(a.reste)" : "Terminée") }
      ligne(.codes, "Codes BPU", a.lignes.map { $0.code.isEmpty ? $0.designation : $0.code }.joined(separator: ", "))
      ligne(.travaux, m.devis ? "Travaux proposés" : "Travaux réalisés", a.travaux)
      if tournee.donnees?.gopro == true { ligne(.photos, "Photos GoPro", a.photos.isEmpty ? "" : "\(a.photos.count) \(m.devis ? "dans le devis" : "dans l'attestation")") }
      if !m.devis {
        ligne(.defauts, "Défauts déjà présents", a.defauts)
        ligne(.signature, "Signature sur place", a.signePar)
        ligne(.maSignature, "Ma signature", a.jaiSigne ? "Signé" : "")
      }
    }
    .disabled(m.envoi)
    .confirmationDialog(
      "Valider ? \(m.devis ? "Le devis sera verrouillé." : "L'attestation sera verrouillée.")",
      isPresented: $confirmer
    ) {
      Button("Valider") {
        Task { if await m.valider() { await tournee.rafraichir() } }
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
        Text(m.devis ? "Devis \(a.numero ?? "") validé" : "Attestation validée").font(.headline)
        Text(
          a.photos.isEmpty
            ? "Le PDF est préparé par SPM."
            : "Photos : ouvrez le document dans SPM sur l'iPhone, près de la GoPro. Le PDF se refera avec elles."
        )
        .font(.footnote)
        .multilineTextAlignment(.center)
        GardeVue(m: m)
        if !m.photosEnAttente.isEmpty {
          Text("\(m.photosEnAttente.count) photo(s) prise(s) sans réseau ne sont pas dans le document. Joignez-les depuis l'iPhone.")
            .font(.footnote.bold())
            .multilineTextAlignment(.center)
        }
        Button("Fermer") { fermer() }
      }
    }
  }
}

/// Ce qui attend sur la montre, et ce que la personne doit décider
struct GardeVue: View {
  @ObservedObject var m: AttestationModele
  @State private var effacer = false

  var body: some View {
    if let p = m.pause {
      VStack(alignment: .leading, spacing: 8) {
        Text(p.ailleurs
          ? "Modifiée sur un autre appareil. Ce que vous avez saisi ici est gardé."
          : "\(p.titre) : \(p.message)")
          .font(.footnote.bold())
        Button(p.ailleurs ? "Envoyer ma saisie" : "Réessayer") { Task { await m.reprendre() } }
        Button(p.ailleurs ? "Supprimer ma saisie" : "Supprimer", role: .destructive) { effacer = true }
      }
      // Deux boutons dans une ligne de liste : sans style, un appui toucherait les deux
      .buttonStyle(.bordered)
      .disabled(m.envoi)
      .confirmationDialog(
        p.ailleurs ? "Supprimer tout ce qui n'est pas envoyé, signatures comprises ?" : "Supprimer « \(p.titre) » ?",
        isPresented: $effacer
      ) {
        Button("Supprimer", role: .destructive) { Task { await m.supprimer() } }
        Button("Annuler", role: .cancel) {}
      }
    } else if m.enAttente > 0 && !m.envoi {
      Text("Gardé sur la montre. L'envoi se fera au retour du réseau ; vous pourrez alors valider.")
        .font(.footnote)
      if m.devis && m.a?.id.isEmpty != false {
        Text("Si ce bon a déjà un devis validé, faites le second sur l'iPhone.").font(.footnote)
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
      if m.enAttente > 0 {
        Text("La recherche d'un code demande du réseau.").font(.footnote).listRowBackground(Color.clear)
      }
      if let e = m.message { Text(e).font(.footnote).listRowBackground(Color.clear) }
      if let trouves {
        if trouves.isEmpty { Text("Aucun code trouvé").font(.footnote) }
        ForEach(trouves, id: \.self) { c in
          Button {
            Task {
              if await m.demander("code", ["code": c.code, "designation": c.designation, "unite": c.unite]) {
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
            quantite("minus", "Un de moins", rang, l.code, max(0, l.quantite - 1))
            Text("\(l.quantite.formatted()) \(l.unite)").frame(maxWidth: .infinity)
            quantite("plus", "Un de plus", rang, l.code, l.quantite + 1)
          }
        }
        .listRowBackground(FondCarte())
      }
    }
    .disabled(m.envoi)
    .navigationTitle("Codes BPU")
  }

  /// À zéro, la ligne est retirée
  private func quantite(_ image: String, _ nom: String, _ rang: Int, _ code: String, _ q: Double) -> some View {
    Button {
      Task { await m.demander("quantite", ["rang": rang, "quantite": q, "code": code]) }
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

  /// Devis : une seule sorte de photos, comme sur l'iPhone
  private var titres: [(String, String)] {
    m.devis ? [("avant", "Photos")] : [("avant", "Avant"), ("apres", "Après"), ("defaut", "Défaut")]
  }

  var body: some View {
    ScrollView {
      VStack(spacing: 8) {
        // Sur le même écran : en changer ne coupe pas la liaison avec la GoPro
        HStack(spacing: 4) {
          ForEach(titres, id: \.0) { cle, titre in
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
        if m.pause != nil { GardeVue(m: m) }
        if !m.aEnvoyer.isEmpty {
          Button("Envoyer \(m.aEnvoyer.count) photo(s)") { Task { await m.toutEnvoyer() } }
            .disabled(m.envoi)
        }
        ForEach(titres, id: \.0) { cle, titre in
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
