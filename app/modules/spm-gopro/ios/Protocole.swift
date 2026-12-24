// Messages Bluetooth de la GoPro (Open GoPro 2.0, https://gopro.github.io/OpenGoPro).
// Aucun accès au matériel ici : vérifié par essais/main.swift.
// Même fichier dans targets/montre (gopro-copies.test.ts vérifie que les deux sont identiques).
import Foundation

/// Erreur avec un code ; le texte montré à la personne est dans src/lib/gopro.ts.
struct Souci: Error, Equatable {
  let code: String
  init(_ code: String) { self.code = code }
}

enum GoPro {
  // Charges utiles, sans l'en-tête de paquet
  static let infos: [UInt8] = [0x3C]
  static let wifiAllume: [UInt8] = [0x17, 0x01, 0x01]
  static let wifiEteint: [UInt8] = [0x17, 0x01, 0x00]
  static let maintien: [UInt8] = [0x5B, 0x01, 0x42]
  static let modePhoto: [UInt8] = [0x3E, 0x02, 0x03, 0xE9]
  static let declencher: [UInt8] = [0x01, 0x01, 0x01]
  static let etat: [UInt8] = [0x13, 0x08, 0x0A]  // 8 : occupée, 10 : prise en cours
  static let dernierFichier: [UInt8] = [0xF5, 0x6D]
  #if os(watchOS)
  private static let nom = "Montre"
  #else
  private static let nom = "iPhone"
  #endif
  /// Fin d'association réussie, avec le nom de l'appareil (6 lettres)
  static let associationFinie: [UInt8] = [0x03, 0x01, 0x08, 0x00, 0x12, 0x06] + Array(nom.utf8)

  /// Un seul paquet de 20 octets au plus suffit pour tous les messages ci-dessus.
  static func paquet(_ charge: [UInt8]) -> Data {
    precondition(charge.count <= 19)
    return Data([UInt8(charge.count)] + charge)
  }

  /// « Libre » si ni occupée ni en train de prendre ; nil si la réponse n'est pas lisible.
  static func libre(_ reponse: [UInt8]) -> Bool? {
    guard reponse.count >= 2, reponse[0] == 0x13, reponse[1] == 0 else { return nil }
    var valeurs: [UInt8: UInt8] = [:]
    var i = 2
    while i + 1 < reponse.count {
      let n = Int(reponse[i + 1])
      guard i + 2 + n <= reponse.count else { return nil }
      if n == 1 { valeurs[reponse[i]] = reponse[i + 2] }
      i += 2 + n
    }
    guard let occupee = valeurs[8], let prise = valeurs[10] else { return nil }
    return occupee == 0 && prise == 0
  }

  /// Photo citée dans la réponse à `dernierFichier` (dossier puis nom) ; nil si ce n'en est pas une.
  static func photoDe(_ reponse: [UInt8]) -> String? {
    guard reponse.count > 2, reponse[0] == 0xF5, reponse[1] == 0xED,
      let media = blocs(reponse.dropFirst(2))?[2], let noms = blocs(media[...]),
      let dossier = noms[1], let fichier = noms[2]
    else { return nil }
    let chemin = String(decoding: dossier, as: UTF8.self) + "/" + String(decoding: fichier, as: UTF8.self)
    return cheminValide(chemin) ? chemin : nil
  }

  /// Champs « texte ou message » d'un message protobuf court, par numéro ; nil s'il est mal formé.
  private static func blocs(_ message: ArraySlice<UInt8>) -> [UInt8: [UInt8]]? {
    let m = Array(message)
    var trouves: [UInt8: [UInt8]] = [:]
    var i = 0
    while i < m.count {
      let (numero, forme) = (m[i] >> 3, m[i] & 7)
      i += 1
      if forme == 0 {
        while i < m.count, m[i] & 0x80 != 0 { i += 1 }
        i += 1
      } else {
        guard forme == 2, i < m.count, m[i] < 0x80, i + 1 + Int(m[i]) <= m.count else { return nil }
        trouves[numero] = Array(m[(i + 1)..<(i + 1 + Int(m[i]))])
        i += 1 + Int(m[i])
      }
    }
    return trouves
  }

  /// Seule forme acceptée : « 100GOPRO/GOPR0001.JPG » (le nom vient de l'appareil).
  static func cheminValide(_ chemin: String) -> Bool {
    chemin.range(
      of: "\\A[A-Za-z0-9_]{1,32}/[A-Za-z0-9_]{1,64}\\.[Jj][Pp][Ee]?[Gg]\\z", options: .regularExpression) != nil
  }
}

/// Recolle les paquets d'une réponse longue.
struct Assembleur {
  private var attendu = 0
  private var recu: [UInt8] = []

  mutating func ajouter(_ paquet: Data) -> [UInt8]? {
    let o = [UInt8](paquet)
    guard let tete = o.first else { return nil }
    if tete & 0x80 != 0 {
      guard attendu > 0 else { return nil }
      recu += o.dropFirst()
    } else {
      let saut: Int
      switch (tete >> 5) & 0b11 {
      case 0: attendu = Int(tete & 0x1F); saut = 1
      case 1 where o.count >= 2: attendu = Int(tete & 0x1F) << 8 | Int(o[1]); saut = 2
      case 2 where o.count >= 3: attendu = Int(o[1]) << 8 | Int(o[2]); saut = 3
      default: attendu = 0; recu = []; return nil
      }
      recu = Array(o.dropFirst(saut))
    }
    guard attendu > 0, recu.count >= attendu else { return nil }
    defer { attendu = 0; recu = [] }
    return Array(recu.prefix(attendu))
  }
}
