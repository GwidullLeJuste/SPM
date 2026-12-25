// Vérifie les messages, sans GoPro (lancé par .github/workflows/apple-tv.yml) :
// swiftc -o essais essais/main.swift ios/Protocole.swift && ./essais
import Foundation

var rates = 0
func verifier(_ ok: Bool, _ nom: String) {
  print(ok ? "ok    \(nom)" : "RATÉ  \(nom)")
  if !ok { rates += 1 }
}

verifier(GoPro.paquet(GoPro.wifiAllume) == Data([3, 0x17, 1, 1]), "Wi-Fi allumé")
verifier(GoPro.paquet(GoPro.wifiEteint) == Data([3, 0x17, 1, 0]), "Wi-Fi éteint")
verifier(GoPro.associationFinie.count <= 19, "fin d'association en un paquet")

verifier(GoPro.paquet(GoPro.declencher) == Data([3, 1, 1, 1]), "déclencher")
verifier(GoPro.paquet(GoPro.modePhoto) == Data([4, 0x3E, 2, 0x03, 0xE9]), "mode photo")

verifier(GoPro.libre([0x13, 0, 8, 1, 0, 10, 1, 0]) == true, "caméra libre")
verifier(GoPro.libre([0x13, 0, 8, 1, 0, 10, 1, 1]) == false, "prise en cours")
verifier(GoPro.libre([0x13, 0, 8, 1, 1, 10, 1, 0]) == false, "caméra occupée")
verifier(GoPro.libre([0x13, 1]) == nil, "erreur de la caméra")
verifier(GoPro.libre([0x13, 0, 8, 5, 0]) == nil, "réponse coupée")

func media(_ dossier: String, _ fichier: String) -> [UInt8] {
  let d = Array(dossier.utf8), f = Array(fichier.utf8)
  let m: [UInt8] = [0x0A, UInt8(d.count)] + d + [0x12, UInt8(f.count)] + f
  return [0xF5, 0xED, 0x08, 0x01, 0x12, UInt8(m.count)] + m
}
verifier(GoPro.photoDe(media("100GOPRO", "GOPR0001.JPG")) == "100GOPRO/GOPR0001.JPG", "nom de la photo prise")
verifier(GoPro.photoDe(media("100GOPRO", "GX010001.MP4")) == nil, "vidéo ignorée")
verifier(GoPro.photoDe(media("..", "GOPR0001.JPG")) == nil, "dossier refusé")
verifier(GoPro.photoDe([0xF5, 0xED, 0x08, 0x06]) == nil, "carte vide")
verifier(GoPro.photoDe(Array(media("100GOPRO", "GOPR0001.JPG").dropLast(3))) == nil, "nom coupé")
verifier(GoPro.photoDe([0xF5, 0xED, 0x12]) == nil, "champ sans longueur")

verifier(GoPro.cheminValide("100GOPRO/GOPR0001.JPG"), "chemin de photo")
for mauvais in ["100GOPRO/GX010001.MP4", "../GOPR0001.JPG", "100GOPRO/a/b.JPG", "100GOPRO/a.JPG?x=1", "100GOPRO/a.JPG\n", ""] {
  verifier(!GoPro.cheminValide(mauvais), "chemin refusé : \(mauvais.debugDescription)")
}

var a = Assembleur()
verifier(a.ajouter(Data([2, 0x17, 0])) == [0x17, 0], "réponse courte")
let long = (0..<30).map { UInt8($0) }
verifier(a.ajouter(Data([0x20, 30] + long[0..<18])) == nil, "réponse longue, début")
verifier(a.ajouter(Data([0x80] + long[18..<30])) == long, "réponse longue, suite")
verifier(a.ajouter(Data([0x80, 1, 2])) == nil, "suite sans début ignorée")
verifier(a.ajouter(Data()) == nil, "paquet vide")

print(rates == 0 ? "Tout est bon" : "\(rates) raté(s)")
exit(rates == 0 ? 0 : 1)
