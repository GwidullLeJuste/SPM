// Session de la montre gardée dans le trousseau (Keychain) de la montre seulement,
// jamais synchronisée ni sauvegardée ailleurs.

import Foundation
import Security

struct Identifiants: Codable {
  var apiKey: String
  var projet: String
  var region: String
  var refreshToken: String
}

enum Trousseau {
  private static let service = "fr.spm.bons.montre.session"
  private static let compte = "session"

  private static var requete: [String: Any] {
    [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: service,
      kSecAttrAccount as String: compte,
    ]
  }

  static func lire() -> Identifiants? {
    var q = requete
    q[kSecReturnData as String] = true
    q[kSecMatchLimit as String] = kSecMatchLimitOne
    var res: AnyObject?
    guard SecItemCopyMatching(q as CFDictionary, &res) == errSecSuccess, let data = res as? Data
    else { return nil }
    return try? JSONDecoder().decode(Identifiants.self, from: data)
  }

  static func ecrire(_ ids: Identifiants) {
    guard let data = try? JSONEncoder().encode(ids) else { return }
    effacer()
    var q = requete
    q[kSecValueData as String] = data
    // Lisible en arrière-plan (mise à jour de la complication), jamais hors de cette montre
    q[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
    SecItemAdd(q as CFDictionary, nil)
  }

  static func effacer() {
    SecItemDelete(requete as CFDictionary)
  }
}
