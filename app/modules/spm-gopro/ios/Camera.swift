// Liaison Bluetooth avec la GoPro : la trouver, s'y associer, prendre une photo, allumer son Wi-Fi.
// Même fichier dans targets/montre (gopro-copies.test.ts vérifie que les deux sont identiques).
// Tout se passe sur le fil principal (file choisie à la création du central).
import CoreBluetooth
import Foundation

@MainActor
final class Camera: NSObject {
  private static func gp(_ n: String) -> CBUUID { CBUUID(string: "B5F9\(n)-AA8D-11E3-9046-0002A5D5C51B") }
  private let commande = gp("0072"), commandeRep = gp("0073")
  private let reglage = gp("0074"), reglageRep = gp("0075")
  private let question = gp("0076"), questionRep = gp("0077")
  private let reseau = gp("0091"), reseauRep = gp("0092")
  private let ssid = gp("0002"), motDePasse = gp("0003")
  /// GoPro déjà associées à cet iPhone : reprises avant toute autre caméra à portée
  private static let cleConnues = "spm.gopro.connues"

  private var central: CBCentralManager!
  private var appareil: CBPeripheral?
  private var inconnue: CBPeripheral?
  private var canaux: [CBUUID: CBCharacteristic] = [:]
  private var assembleurs: [CBUUID: Assembleur] = [:]
  private var servicesRestants = 0
  private var attentes: [CBUUID: (id: Int, suite: CheckedContinuation<[UInt8], Error>)] = [:]
  private var liaison: CheckedContinuation<Void, Error>?
  private var numero = 0
  private var fermee = false
  private var battement: Task<Void, Never>?

  override init() {
    super.init()
    central = CBCentralManager(delegate: self, queue: .main)
  }

  var ouverte: Bool { !fermee }

  // MARK: Actions

  func connecter() async throws {
    // Au premier usage, iOS demande l'autorisation : on laisse le temps de répondre
    for _ in 0..<300 where central.state == .unknown || central.state == .resetting || demandeEnCours {
      try await Task.sleep(for: .milliseconds(100))
    }
    guard !fermee else { throw Souci("annule") }
    guard central.state == .poweredOn else { throw Souci("bluetooth") }
    try await withCheckedThrowingContinuation { (c: CheckedContinuation<Void, Error>) in
      liaison = c
      central.scanForPeripherals(withServices: [CBUUID(string: "FEA6")])
      Task { [weak self] in
        try? await Task.sleep(for: .seconds(4))
        // Aucune GoPro déjà associée à portée : on essaie celle qui a été vue
        if let self, self.liaison != nil, self.appareil == nil { self.inconnue.map(self.relier) }
        try? await Task.sleep(for: .seconds(26))
        if let self, self.liaison != nil { self.abandonner(Souci("introuvable")) }
      }
    }
    // La lecture du mot de passe est protégée : elle déclenche l'association si besoin
    do { _ = try await lire(motDePasse, delai: 30) } catch { throw fermee ? Souci("annule") : Souci("association") }
    var prete = false
    for _ in 0..<10 where !prete {
      let r = (try? await envoyer(GoPro.infos, sur: commande, reponse: commandeRep, delai: 2)) ?? []
      prete = r.count > 1 && r[1] == 0
      if fermee { throw Souci("annule") }
      if !prete { try await Task.sleep(for: .milliseconds(500)) }
    }
    guard prete else { throw Souci("silence") }
    // Referme l'écran d'association. Sans effet, et parfois sans réponse, si c'est déjà fait
    _ = try? await envoyer(GoPro.associationFinie, sur: reseau, reponse: reseauRep, delai: 2)
    battement = Task { [weak self] in
      while !Task.isCancelled {
        try? await Task.sleep(for: .seconds(3))
        guard let self, !self.fermee else { return }
        self.ecrire(GoPro.maintien, sur: self.reglage)
      }
    }
  }

  /// Prend une photo et rend son nom sur la carte (« 100GOPRO/GOPR0001.JPG »), s'il est connu
  func prendrePhoto() async throws -> String? {
    try await ordre(GoPro.modePhoto)
    try await attendreLibre()
    // Sans le nom d'avant, on ne saurait pas si celui d'après est bien le nouveau
    var avant: String?
    var nomDonne = true
    do { avant = try await dernierePhoto() } catch { nomDonne = false }
    try await ordre(GoPro.declencher)
    try await Task.sleep(for: .milliseconds(300))
    try await attendreLibre()
    // La photo est prise : une GoPro qui ne donne pas le nom n'est pas une erreur
    for _ in 0..<8 where nomDonne && !fermee {
      if let nom = try? await dernierePhoto(), nom != avant { return nom }
      try? await Task.sleep(for: .milliseconds(300))
    }
    return nil
  }

  private func dernierePhoto() async throws -> String? {
    GoPro.photoDe(
      try await envoyer(GoPro.dernierFichier, sur: question, reponse: questionRep, delai: 2))
  }

  func allumerWifi() async throws -> (nom: String, motDePasse: String) {
    try await ordre(GoPro.wifiAllume)
    let n = String(decoding: try await lire(ssid, delai: 5), as: UTF8.self)
    let m = String(decoding: try await lire(motDePasse, delai: 5), as: UTF8.self)
    return (n, m)
  }

  /// Coupe la liaison. L'iPhone éteint aussi le Wi-Fi de la GoPro (économise sa batterie) ;
  /// la montre n'y touche pas : l'iPhone est peut-être en train de copier.
  func fermer(eteindreWifi: Bool) async {
    if eteindreWifi, !fermee, canaux[commande] != nil {
      _ = try? await envoyer(GoPro.wifiEteint, sur: commande, reponse: commandeRep, delai: 2)
    }
    abandonner(Souci("annule"))
  }

  // MARK: Messages

  private var demandeEnCours: Bool { CBCentralManager.authorization == .notDetermined }

  private func ordre(_ charge: [UInt8]) async throws {
    let r = try await envoyer(charge, sur: commande, reponse: commandeRep, delai: 5)
    guard r.count >= 2, r[0] == charge[0], r[1] == 0 else { throw Souci("silence") }
  }

  private func attendreLibre() async throws {
    for _ in 0..<60 {
      if GoPro.libre(try await envoyer(GoPro.etat, sur: question, reponse: questionRep, delai: 5)) == true { return }
      try await Task.sleep(for: .milliseconds(250))
    }
    throw Souci("occupee")
  }

  private func ecrire(_ charge: [UInt8], sur canal: CBUUID) {
    guard let c = canaux[canal] else { return }
    appareil?.writeValue(GoPro.paquet(charge), for: c, type: .withResponse)
  }

  private func envoyer(_ charge: [UInt8], sur canal: CBUUID, reponse: CBUUID, delai: Double) async throws -> [UInt8] {
    guard canaux[canal] != nil else { throw Souci("silence") }
    return try await attendre(reponse, delai: delai) { self.ecrire(charge, sur: canal) }
  }

  private func lire(_ canal: CBUUID, delai: Double) async throws -> [UInt8] {
    guard let c = canaux[canal] else { throw Souci("silence") }
    return try await attendre(canal, delai: delai) { self.appareil?.readValue(for: c) }
  }

  private func attendre(_ canal: CBUUID, delai: Double, _ action: @escaping () -> Void) async throws -> [UInt8] {
    guard !fermee, attentes[canal] == nil else { throw Souci("silence") }
    numero += 1
    let id = numero
    return try await withCheckedThrowingContinuation { c in
      attentes[canal] = (id, c)
      action()
      Task { [weak self] in
        try? await Task.sleep(for: .seconds(delai))
        if let self, self.attentes[canal]?.id == id { self.finir(canal, .failure(Souci("silence"))) }
      }
    }
  }

  private func finir(_ canal: CBUUID, _ r: Result<[UInt8], Error>) {
    attentes.removeValue(forKey: canal)?.suite.resume(with: r)
  }

  /// Fin de cette liaison, voulue ou non : l'objet ne resservira pas.
  private func abandonner(_ e: Souci) {
    fermee = true
    if central.state == .poweredOn {
      central.stopScan()
      if let appareil { central.cancelPeripheralConnection(appareil) }
    }
    battement?.cancel()
    canaux = [:]
    liaison?.resume(throwing: e)
    liaison = nil
    for c in Array(attentes.keys) { finir(c, .failure(e)) }
  }

  // MARK: Choix de la caméra

  private static var connues: [String] { UserDefaults.standard.stringArray(forKey: cleConnues) ?? [] }

  /// Seulement après une liste de photos bien reçue : une autre caméra n'est jamais retenue par erreur
  func retenir() {
    guard let id = appareil?.identifier.uuidString, !Self.connues.contains(id) else { return }
    UserDefaults.standard.set(Array((Self.connues + [id]).suffix(10)), forKey: Self.cleConnues)
  }

  private func vue(_ p: CBPeripheral) {
    guard liaison != nil, appareil == nil else { return }
    if Self.connues.contains(p.identifier.uuidString) { relier(p) } else if inconnue == nil { inconnue = p }
  }

  private func relier(_ p: CBPeripheral) {
    central.stopScan()
    appareil = p
    p.delegate = self
    central.connect(p)
  }

  private func recu(_ canal: CBUUID, _ valeur: Data?, _ erreur: Error?) {
    if erreur != nil { return finir(canal, .failure(Souci("silence"))) }
    guard let valeur else { return }
    if canal == ssid || canal == motDePasse { return finir(canal, .success([UInt8](valeur))) }
    if let message = assembleurs[canal, default: Assembleur()].ajouter(valeur) { finir(canal, .success(message)) }
  }
}

extension Camera: CBCentralManagerDelegate, CBPeripheralDelegate {
  /// Bluetooth coupé en cours de route : iOS n'annonce pas toujours la fin de la liaison
  nonisolated func centralManagerDidUpdateState(_ central: CBCentralManager) {
    MainActor.assumeIsolated {
      if central.state != .poweredOn, appareil != nil || liaison != nil { abandonner(Souci("bluetooth")) }
    }
  }

  nonisolated func centralManager(
    _ central: CBCentralManager, didDiscover p: CBPeripheral, advertisementData: [String: Any], rssi: NSNumber
  ) {
    MainActor.assumeIsolated { vue(p) }
  }

  nonisolated func centralManager(_ central: CBCentralManager, didConnect p: CBPeripheral) { p.discoverServices(nil) }

  nonisolated func centralManager(_ central: CBCentralManager, didFailToConnect p: CBPeripheral, error: Error?) {
    MainActor.assumeIsolated { abandonner(Souci("introuvable")) }
  }

  nonisolated func centralManager(_ central: CBCentralManager, didDisconnectPeripheral p: CBPeripheral, error: Error?) {
    MainActor.assumeIsolated { abandonner(Souci("perdue")) }
  }

  nonisolated func peripheral(_ p: CBPeripheral, didDiscoverServices error: Error?) {
    MainActor.assumeIsolated {
      let services = p.services ?? []
      guard error == nil, !services.isEmpty else { return abandonner(Souci("silence")) }
      servicesRestants = services.count
      services.forEach { p.discoverCharacteristics(nil, for: $0) }
    }
  }

  nonisolated func peripheral(_ p: CBPeripheral, didDiscoverCharacteristicsFor service: CBService, error: Error?) {
    MainActor.assumeIsolated {
      for c in service.characteristics ?? [] {
        canaux[c.uuid] = c
        if [commandeRep, reglageRep, questionRep, reseauRep].contains(c.uuid) { p.setNotifyValue(true, for: c) }
      }
      servicesRestants -= 1
      guard servicesRestants == 0 else { return }
      liaison?.resume()
      liaison = nil
    }
  }

  nonisolated func peripheral(_ p: CBPeripheral, didUpdateValueFor c: CBCharacteristic, error: Error?) {
    MainActor.assumeIsolated { recu(c.uuid, c.value, error) }
  }
}
