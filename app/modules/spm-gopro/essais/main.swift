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
