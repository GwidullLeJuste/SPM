// Écran CarPlay de SPM (catégorie « Driving Task » d'Apple).
//
// Lecture seule : les interventions des prochains jours et le matériel à récupérer, tels que
// l'appli les a déjà préparés pour les widgets (même App Group). Aucun accès réseau ici,
// jamais de code d'accès ; le téléphone sert au bouton « Appeler » et n'est pas affiché.
// « Plans » et « Waze » ouvrent l'itinéraire vers l'adresse de l'intervention.

import CarPlay
import UIKit

private struct RdvCarPlay {
  let bonId: String
  let debut: Date
  let fin: Date
  let heure: String
  let titre: String
  let lieu: String
  let qui: String
  let objet: String
  let adresse: String
  let techs: String
  let materiel: String

  init?(_ d: [String: Any]) {
    guard let debut = (d["debut"] as? NSNumber)?.doubleValue,
          let fin = (d["fin"] as? NSNumber)?.doubleValue else { return nil }
    bonId = d["bonId"] as? String ?? ""
    self.debut = Date(timeIntervalSince1970: debut / 1000)
    self.fin = Date(timeIntervalSince1970: fin / 1000)
    heure = d["heure"] as? String ?? ""
    titre = d["titre"] as? String ?? ""
    lieu = d["lieu"] as? String ?? ""
    qui = d["qui"] as? String ?? ""
    objet = d["objet"] as? String ?? ""
    adresse = d["adresse"] as? String ?? ""
    techs = d["techs"] as? String ?? ""
    materiel = d["materiel"] as? String ?? ""
  }
}

private struct MaterielCarPlay {
  let quoi: String
  let chez: String
  let pour: String
}

private enum DonneesCarPlay {
  static var defaults: UserDefaults? {
    guard let groupe = Bundle.main.object(forInfoDictionaryKey: "ExpoWidgetsAppGroupIdentifier") as? String else {
      return nil
    }
    return UserDefaults(suiteName: groupe)
  }

  /// Les props de l'entrée de timeline en cours (la dernière dont l'heure est passée).
  static func props(_ widget: String) -> [String: Any]? {
    guard let entrees = defaults?.array(forKey: "__expo_widgets_\(widget)_timeline") as? [[String: Any]],
          !entrees.isEmpty else { return nil }
    let maintenant = Date().timeIntervalSince1970 * 1000
    var choisie = entrees[0]
    for e in entrees {
      if let t = (e["timestamp"] as? NSNumber)?.doubleValue, t <= maintenant { choisie = e }
    }
    return choisie["props"] as? [String: Any]
  }

  static func pour() -> String {
    props("Prochaine")?["pour"] as? String ?? ""
  }

  static func rdvs() -> [RdvCarPlay] {
    let liste = props("Prochaine")?["rdvs"] as? [[String: Any]] ?? []
    let maintenant = Date()
    return liste.compactMap(RdvCarPlay.init).filter { $0.fin > maintenant }.sorted { $0.debut < $1.debut }
  }

  /// Numéro du bouton « Appeler » (rangé par le module SpmVoiture) ; chiffres et « + » seulement.
  static func telephone(_ bonId: String) -> String? {
    guard let donnees = defaults?.string(forKey: "spm_voiture_telephones")?.data(using: .utf8),
          let tels = (try? JSONSerialization.jsonObject(with: donnees)) as? [String: String],
          let tel = tels[bonId],
          tel.range(of: "^\\+?[0-9]{3,20}$", options: .regularExpression) != nil else { return nil }
    return tel
  }

  static func materiel() -> [MaterielCarPlay] {
    let liste = props("Materiel")?["materiel"] as? [[String: Any]] ?? []
    return liste.map {
      MaterielCarPlay(quoi: $0["quoi"] as? String ?? "", chez: $0["chez"] as? String ?? "", pour: $0["pour"] as? String ?? "")
    }
  }
}

class CarPlaySceneDelegate: UIResponder, CPTemplateApplicationSceneDelegate {
  private var interfaceController: CPInterfaceController?
  private var scene: CPTemplateApplicationScene?
  private var tournee: CPListTemplate?
  private var materiel: CPListTemplate?
  /// La fiche à l'écran : fermée dès que son intervention n'est plus à montrer
  private var ouverte: (bonId: String, debut: Date)?
  private var minuteur: Timer?
  private var observateur: NSObjectProtocol?

  func templateApplicationScene(
    _ templateApplicationScene: CPTemplateApplicationScene,
    didConnect interfaceController: CPInterfaceController
  ) {
    self.interfaceController = interfaceController
    scene = templateApplicationScene

    let tournee = CPListTemplate(title: "Tournée", sections: [])
    tournee.tabTitle = "Tournée"
    tournee.tabImage = UIImage(systemName: "calendar")
    let materiel = CPListTemplate(title: "Matériel", sections: [])
    materiel.tabTitle = "Matériel"
    materiel.tabImage = UIImage(systemName: "shippingbox")
    self.tournee = tournee
    self.materiel = materiel
    rafraichir()

    let onglets = CPTabBarTemplate(templates: [tournee, materiel])
    interfaceController.setRootTemplate(onglets, animated: false, completion: nil)

    // L'appli met les données à jour en arrière-plan ; on relit chaque minute
    // et à chaque changement des réglages partagés.
    minuteur = Timer.scheduledTimer(withTimeInterval: 60, repeats: true) { [weak self] _ in
      self?.rafraichir()
    }
    observateur = NotificationCenter.default.addObserver(
      forName: UserDefaults.didChangeNotification, object: nil, queue: .main
    ) { [weak self] _ in
      self?.rafraichir()
    }
  }

  func templateApplicationScene(
    _ templateApplicationScene: CPTemplateApplicationScene,
    didDisconnectInterfaceController interfaceController: CPInterfaceController
  ) {
    minuteur?.invalidate()
    minuteur = nil
    if let observateur { NotificationCenter.default.removeObserver(observateur) }
    observateur = nil
    self.interfaceController = nil
    scene = nil
    ouverte = nil
    tournee = nil
    materiel = nil
  }

  // MARK: - Listes

  private func rafraichir() {
    tournee?.updateSections(sectionsTournee())
    materiel?.updateSections(sectionsMateriel())
    // Déconnexion, changement de compte, bon annulé : la fiche et son « Appeler » disparaissent
    if let o = ouverte,
       DonneesCarPlay.pour().isEmpty || !DonneesCarPlay.rdvs().contains(where: { $0.bonId == o.bonId && $0.debut == o.debut }) {
      ouverte = nil
      // Déjà revenu à la liste par « Retour » : rien à fermer
      if interfaceController?.topTemplate is CPInformationTemplate {
        interfaceController?.popToRootTemplate(animated: false, completion: { _, _ in })
      }
    }
  }

  private func vide(_ texte: String) -> [CPListSection] {
    let item = CPListItem(text: texte, detailText: nil)
    return [CPListSection(items: [item])]
  }

  private func titreJour(_ date: Date) -> String {
    let cal = Calendar.current
    if cal.isDateInToday(date) { return "Aujourd'hui" }
    if cal.isDateInTomorrow(date) { return "Demain" }
    let f = DateFormatter()
    f.locale = Locale(identifier: "fr_FR")
    f.dateFormat = "EEEE d MMMM"
    return f.string(from: date).capitalized(with: f.locale)
  }

  private func sectionsTournee() -> [CPListSection] {
    if DonneesCarPlay.pour().isEmpty {
      return vide("Ouvrez SPM sur le téléphone")
    }
    let rdvs = Array(DonneesCarPlay.rdvs().prefix(CPListTemplate.maximumItemCount))
    if rdvs.isEmpty { return vide("Aucune intervention prévue") }

    var sections: [CPListSection] = []
    var jour = ""
    var items: [CPListItem] = []
    for r in rdvs {
      let t = titreJour(r.debut)
      if t != jour {
        if !items.isEmpty { sections.append(CPListSection(items: items, header: jour, sectionIndexTitle: nil)) }
        jour = t
        items = []
      }
      let qui = r.qui.isEmpty ? r.titre : r.qui
      let detail = [r.lieu, r.techs, r.materiel].filter { !$0.isEmpty }.joined(separator: " · ")
      let item = CPListItem(text: "\(r.heure) · \(qui)", detailText: detail.isEmpty ? nil : detail)
      item.accessoryType = .disclosureIndicator
      item.handler = { [weak self] _, fini in
        self?.ouvrirFiche(r)
        fini()
      }
      items.append(item)
    }
    if !items.isEmpty { sections.append(CPListSection(items: items, header: jour, sectionIndexTitle: nil)) }
    return Array(sections.prefix(CPListTemplate.maximumSectionCount))
  }

  private func sectionsMateriel() -> [CPListSection] {
    if DonneesCarPlay.pour().isEmpty {
      return vide("Ouvrez SPM sur le téléphone")
    }
    let liste = DonneesCarPlay.materiel().prefix(CPListTemplate.maximumItemCount)
    if liste.isEmpty { return vide("Rien à récupérer") }
    let items = liste.map { m -> CPListItem in
      let detail = [m.chez.isEmpty ? "" : "Chez \(m.chez)", m.pour].filter { !$0.isEmpty }.joined(separator: " · ")
      return CPListItem(text: m.quoi, detailText: detail.isEmpty ? nil : detail)
    }
    return [CPListSection(items: Array(items))]
  }

  // MARK: - Fiche et itinéraire

  private func ouvrirFiche(_ r: RdvCarPlay) {
    var infos: [CPInformationItem] = [
      CPInformationItem(title: "Heure", detail: "\(titreJour(r.debut)) à \(r.heure)")
    ]
    if !r.qui.isEmpty { infos.append(CPInformationItem(title: "Locataire", detail: r.qui)) }
    if !r.lieu.isEmpty { infos.append(CPInformationItem(title: "Lieu", detail: r.lieu)) }
    if !r.adresse.isEmpty { infos.append(CPInformationItem(title: "Adresse", detail: r.adresse)) }
    if !r.objet.isEmpty { infos.append(CPInformationItem(title: "Travaux", detail: r.objet)) }
    if !r.techs.isEmpty { infos.append(CPInformationItem(title: "Techniciens", detail: r.techs)) }
    if !r.materiel.isEmpty { infos.append(CPInformationItem(title: "Matériel", detail: r.materiel)) }

    var actions: [CPTextButton] = []
    if !r.adresse.isEmpty {
      actions.append(CPTextButton(title: "Plans", textStyle: .confirm) { [weak self] _ in
        self?.ouvrir(adresse: r.adresse, waze: false)
      })
      actions.append(CPTextButton(title: "Waze", textStyle: .normal) { [weak self] _ in
        self?.ouvrir(adresse: r.adresse, waze: true)
      })
    }
    if let tel = DonneesCarPlay.telephone(r.bonId), let url = URL(string: "tel:\(tel)") {
      actions.append(CPTextButton(title: "Appeler", textStyle: .normal) { [weak self] _ in
        self?.scene?.open(url, options: nil, completionHandler: nil)
      })
    }
    let fiche = CPInformationTemplate(title: r.titre, layout: .leading, items: infos, actions: actions)
    ouverte = (r.bonId, r.debut)
    interfaceController?.pushTemplate(fiche, animated: true, completion: nil)
  }

  private func ouvrir(adresse: String, waze: Bool) {
    guard let q = adresse.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) else { return }
    let lien = waze ? "waze://?q=\(q)&navigate=yes" : "maps://?daddr=\(q)"
    guard let url = URL(string: lien) else { return }
    scene?.open(url, options: nil) { [weak self] ok in
      if !ok && waze { self?.ouvrir(adresse: adresse, waze: false) }
    }
  }
}
