// Apple TV du bureau : planning du jour par technicien, en lecture seule. La télé n'a aucun
// compte : elle garde une clé secrète tirée par elle, montre le code qui en est déduit, et
// affiche le planning dès qu'un administrateur l'a associée (functions/src/tv).

import Security
import SwiftUI

struct Rdv: Decodable, Hashable {
  let heure: String
  let fin: String
  let titre: String
  let detail: String
  let urgent: Bool
  let etat: String
}

struct Colonne: Decodable, Hashable {
  let nom: String
  let rdvs: [Rdv]
}

struct Reponse: Decodable {
  let associee: Bool
  let code: String?
  let jour: String?
  let colonnes: [Colonne]?
}

/// Clé secrète de cette télé (256 bits)
func cleTele() -> String {
  if let c = UserDefaults.standard.string(forKey: "cle") { return c }
  var o = [UInt8](repeating: 0, count: 32)
  guard SecRandomCopyBytes(kSecRandomDefault, o.count, &o) == errSecSuccess else { return "" }
  let c = Data(o).base64EncodedString()
    .replacingOccurrences(of: "+", with: "-")
    .replacingOccurrences(of: "/", with: "_")
    .replacingOccurrences(of: "=", with: "")
  UserDefaults.standard.set(c, forKey: "cle")
  return c
}

func demander() async throws -> Reponse {
  let projet = Bundle.main.object(forInfoDictionaryKey: "SPMProjet") as? String ?? ""
  guard let url = URL(string: "https://europe-west1-\(projet).cloudfunctions.net/tvPlanning") else {
    throw URLError(.badURL)
  }
  var req = URLRequest(url: url, timeoutInterval: 30)
  req.httpMethod = "POST"
  req.setValue("application/json", forHTTPHeaderField: "Content-Type")
  req.httpBody = try JSONSerialization.data(withJSONObject: ["data": ["cle": cleTele()]])
  let (data, rep) = try await URLSession.shared.data(for: req)
  guard (rep as? HTTPURLResponse)?.statusCode == 200 else { throw URLError(.badServerResponse) }
  struct Enveloppe: Decodable { let result: Reponse }
  return try JSONDecoder().decode(Enveloppe.self, from: data).result
}

@main
struct SPMTeleApp: App {
  var body: some Scene {
    WindowGroup { Ecran() }
  }
}

struct Ecran: View {
  @State private var etat: Reponse?
  @State private var panne = false

  var body: some View {
    ZStack {
      LinearGradient(
        colors: [hexa(0xC77F68), hexa(0x7D5A73), hexa(0x2B3F5C), hexa(0x121B2A)],
        startPoint: .topLeading, endPoint: .bottomTrailing
      )
      .ignoresSafeArea()
      if let e = etat, e.associee {
        planning(e)
      } else {
        association
      }
    }
    .foregroundStyle(.white)
    .onAppear { UIApplication.shared.isIdleTimerDisabled = true }
    .task {
      while !Task.isCancelled {
        do {
          etat = try await demander()
          panne = false
        } catch {
          // Panne passagère : le dernier planning reste affiché, avec la mention
          panne = true
        }
        try? await Task.sleep(for: .seconds(etat?.associee == true ? 300 : 10))
      }
    }
  }

  private var association: some View {
    VStack(spacing: 30) {
      Text("Associer cette télé").font(.largeTitle.bold())
      Text("Sur le téléphone : SPM, Paramètres, « Télé du bureau », puis ce code :")
        .foregroundStyle(.white.opacity(0.75))
      Text(enGroupes(etat?.code ?? ""))
        .font(.system(size: 90, weight: .bold, design: .rounded))
      if panne { Text("Pas de connexion").foregroundStyle(hexa(0xFFB4AB)) }
    }
  }

  private func planning(_ e: Reponse) -> some View {
    VStack(alignment: .leading, spacing: 30) {
      HStack(alignment: .bottom) {
        VStack(alignment: .leading) {
          Text((e.jour ?? "").prefix(1).uppercased() + (e.jour ?? "").dropFirst())
            .foregroundStyle(.white.opacity(0.75))
          Text("Aujourd’hui").font(.largeTitle.bold())
          if panne { Text("Pas de connexion").font(.footnote).foregroundStyle(hexa(0xFFB4AB)) }
        }
        Spacer()
        TimelineView(.everyMinute) { c in
          Text(c.date, format: .dateTime.hour(.twoDigits(amPM: .omitted)).minute())
            .font(.system(size: 80, weight: .bold, design: .rounded))
        }
      }
      if (e.colonnes ?? []).isEmpty { Text("Aucune intervention prévue").font(.title3) }
      // shortcut: 5 colonnes au plus tiennent à l'écran (l'équipe compte 5 personnes)
      HStack(alignment: .top, spacing: 30) {
        ForEach(Array((e.colonnes ?? []).prefix(5).enumerated()), id: \.offset) { _, c in
          VStack(spacing: 18) {
            HStack {
              Text(c.nom).font(.headline)
              Spacer()
              Text("\(c.rdvs.count)").foregroundStyle(.white.opacity(0.75))
            }
            .padding(.horizontal, 28).padding(.vertical, 16)
            .background(.ultraThinMaterial, in: Capsule())
            ForEach(Array(c.rdvs.enumerated()), id: \.offset) { _, r in carte(r) }
          }
          .frame(maxWidth: .infinity)
        }
      }
      // Journée trop chargée : seul le bas est coupé, jamais le titre
      .frame(minHeight: 0, maxHeight: .infinity, alignment: .top)
      .clipped()
    }
  }

  private func carte(_ r: Rdv) -> some View {
    VStack(alignment: .leading, spacing: 4) {
      HStack(alignment: .firstTextBaseline) {
        Text(r.heure).font(.system(size: 48, weight: .bold, design: .rounded))
        Spacer()
        Text(r.urgent && r.etat.isEmpty ? "Urgent" : r.etat)
          .font(.caption)
          .foregroundStyle(r.urgent ? hexa(0xFFB4AB) : .white.opacity(0.75))
      }
      Text(r.titre).font(.callout).lineLimit(2)
      if !r.detail.isEmpty {
        Text(r.detail).font(.caption).foregroundStyle(.white.opacity(0.75)).lineLimit(1)
      }
    }
    .padding(24)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 32))
    .opacity(r.etat == "Fait" ? 0.5 : 1)
  }

  private func enGroupes(_ code: String) -> String {
    stride(from: 0, to: code.count, by: 4)
      .map { String(code.dropFirst($0).prefix(4)) }
      .joined(separator: "  ")
  }

  private func hexa(_ v: UInt32) -> Color {
    Color(
      red: Double((v >> 16) & 0xFF) / 255, green: Double((v >> 8) & 0xFF) / 255,
      blue: Double(v & 0xFF) / 255
    )
  }
}
