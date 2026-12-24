// Messages Bluetooth de la GoPro (Open GoPro 2.0, https://gopro.github.io/OpenGoPro).
// Aucun accès au matériel ici : vérifié par essais/main.swift.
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
  /// Fin d'association réussie, avec le nom « iPhone »
  static let associationFinie: [UInt8] = [0x03, 0x01, 0x08, 0x00, 0x12, 0x06] + Array("iPhone".utf8)

  /// Un seul paquet de 20 octets au plus suffit pour tous les messages ci-dessus.
  static func paquet(_ charge: [UInt8]) -> Data {
    precondition(charge.count <= 19)
    return Data([UInt8(charge.count)] + charge)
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
