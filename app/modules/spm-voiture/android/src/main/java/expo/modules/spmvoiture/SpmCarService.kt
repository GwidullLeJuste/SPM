// Android Auto (catégorie « point d'intérêt » d'Android for Cars) : la tournée, la fiche
// d'une intervention avec « Y aller » et « Appeler », et le matériel à récupérer. Écrans
// imposés par Google (listes et fiche), lecture seule.
package expo.modules.spmvoiture

import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.content.pm.ApplicationInfo
import android.net.Uri
import androidx.car.app.CarAppService
import androidx.car.app.CarContext
import androidx.car.app.CarToast
import androidx.car.app.Screen
import androidx.car.app.Session
import androidx.car.app.constraints.ConstraintManager
import androidx.car.app.model.Action
import androidx.car.app.model.ActionStrip
import androidx.car.app.model.ItemList
import androidx.car.app.model.ListTemplate
import androidx.car.app.model.Pane
import androidx.car.app.model.PaneTemplate
import androidx.car.app.model.Row
import androidx.car.app.model.SectionedItemList
import androidx.car.app.model.Template
import androidx.car.app.validation.HostValidator
import androidx.lifecycle.DefaultLifecycleObserver
import androidx.lifecycle.LifecycleOwner

class SpmCarService : CarAppService() {
  // Seuls les hôtes connus de Google (Android Auto) ; tout est accepté en version de test
  override fun createHostValidator(): HostValidator =
    if (applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0) {
      HostValidator.ALLOW_ALL_HOSTS_VALIDATOR
    } else {
      HostValidator.Builder(applicationContext)
        .addAllowedHosts(androidx.car.app.R.array.hosts_allowlist_sample)
        .build()
    }

  override fun onCreateSession(): Session = object : Session() {
    override fun onCreateScreen(intent: Intent): Screen = EcranTournee(carContext)
  }
}

/**
 * Se redessine à l'affichage et quand l'appli change les données. Pas de minuteur : Android Auto
 * ferme une appli qui change trop souvent d'écran.
 */
abstract class EcranSuivi(carContext: CarContext) : Screen(carContext), DefaultLifecycleObserver {
  private val ecoute = SharedPreferences.OnSharedPreferenceChangeListener { _, _ -> invalidate() }
  private fun reglages() = listOf(PREFS_WIDGETS, PREFS_VOITURE)
    .map { carContext.getSharedPreferences(it, Context.MODE_PRIVATE) }

  init {
    lifecycle.addObserver(this)
  }

  override fun onStart(owner: LifecycleOwner) {
    reglages().forEach { it.registerOnSharedPreferenceChangeListener(ecoute) }
    invalidate()
  }

  override fun onStop(owner: LifecycleOwner) {
    reglages().forEach { it.unregisterOnSharedPreferenceChangeListener(ecoute) }
  }

  /** Nombre de lignes que cette voiture accepte */
  protected fun limite(): Int = carContext.getCarService(ConstraintManager::class.java)
    .getContentLimit(ConstraintManager.CONTENT_LIMIT_TYPE_LIST)
}

private const val OUVREZ = "Ouvrez SPM sur le téléphone"

private fun vide(message: String) = ItemList.Builder().setNoItemsMessage(message).build()

private fun ligne(titre: String, vararg textes: String): Row.Builder {
  val r = Row.Builder().setTitle(titre.ifEmpty { "Intervention" })
  textes.filter { it.isNotEmpty() }.take(2).forEach { r.addText(it) }
  return r
}

private fun joint(vararg t: String) = t.filter { it.isNotEmpty() }.joinToString(" · ")

class EcranTournee(carContext: CarContext) : EcranSuivi(carContext) {
  override fun onGetTemplate(): Template {
    val d = lireDonnees(carContext)
    val liste = ListTemplate.Builder()
      .setTitle("Tournée")
      .setHeaderAction(Action.APP_ICON)
      .setActionStrip(
        ActionStrip.Builder().addAction(
          Action.Builder().setTitle("Matériel")
            .setOnClickListener { screenManager.push(EcranMateriel(carContext)) }
            .build(),
        ).build(),
      )
    val rdvs = d.rdvs.take(limite())
    if (!d.connecte || rdvs.isEmpty()) {
      return liste.setSingleList(vide(if (d.connecte) "Aucune intervention prévue" else OUVREZ)).build()
    }
    rdvs.groupBy { titreJour(it.debut) }.forEach { (jour, duJour) ->
      val items = ItemList.Builder()
      duJour.forEach { r ->
        items.addItem(
          ligne("${r.heure} · ${r.qui.ifEmpty { r.titre }}", joint(r.lieu, r.techs), r.materiel)
            .setBrowsable(true)
            .setOnClickListener { screenManager.push(EcranFiche(carContext, r.bonId, r.debut)) }
            .build(),
        )
      }
      liste.addSectionedList(SectionedItemList.create(items.build(), jour))
    }
    return liste.build()
  }
}

class EcranFiche(carContext: CarContext, private val bonId: String, private val debut: Long) :
  EcranSuivi(carContext) {
  override fun onGetTemplate(): Template {
    // Relu à chaque fois : un rendez-vous annulé ou une déconnexion disparaît aussi d'ici
    val r = lireDonnees(carContext).rdvs.firstOrNull { it.bonId == bonId && it.debut == debut }
      ?: return PaneTemplate.Builder(
        Pane.Builder().addRow(ligne("Cette intervention n'est plus prévue").build()).build(),
      ).setTitle("Intervention").setHeaderAction(Action.BACK).build()

    val pane = Pane.Builder()
      .addRow(ligne(r.qui.ifEmpty { r.titre }, "${titreJour(r.debut)} à ${r.heure}").build())
    if (r.adresse.isNotEmpty() || r.lieu.isNotEmpty()) pane.addRow(ligne("Lieu", r.lieu, r.adresse).build())
    if (r.objet.isNotEmpty()) pane.addRow(ligne("Travaux", r.objet).build())
    if (r.materiel.isNotEmpty() || r.techs.isNotEmpty()) {
      pane.addRow(ligne(if (r.materiel.isNotEmpty()) "Matériel" else "Techniciens", r.materiel, r.techs).build())
    }
    if (r.adresse.isNotEmpty()) {
      pane.addAction(bouton("Y aller", CarContext.ACTION_NAVIGATE, "geo:0,0?q=${Uri.encode(r.adresse)}"))
    }
    if (r.telephone.isNotEmpty()) {
      pane.addAction(bouton("Appeler", Intent.ACTION_DIAL, "tel:${r.telephone}"))
    }
    return PaneTemplate.Builder(pane.build()).setTitle(r.titre.ifEmpty { "Intervention" })
      .setHeaderAction(Action.BACK).build()
  }

  private fun bouton(titre: String, action: String, uri: String): Action =
    Action.Builder().setTitle(titre).setOnClickListener {
      runCatching { carContext.startCarApp(Intent(action, Uri.parse(uri))) }
        .onFailure { CarToast.makeText(carContext, "Impossible depuis cette voiture", CarToast.LENGTH_LONG).show() }
    }.build()
}

class EcranMateriel(carContext: CarContext) : EcranSuivi(carContext) {
  override fun onGetTemplate(): Template {
    val d = lireDonnees(carContext)
    val items = ItemList.Builder()
    val liste = d.materiel.take(limite())
    if (!d.connecte || liste.isEmpty()) {
      items.setNoItemsMessage(if (d.connecte) "Rien à récupérer" else OUVREZ)
    } else {
      liste.forEach {
        items.addItem(ligne(it.quoi, if (it.chez.isEmpty()) "" else "Chez ${it.chez}", it.pour).build())
      }
    }
    return ListTemplate.Builder().setTitle("Matériel").setHeaderAction(Action.BACK)
      .setSingleList(items.build()).build()
  }
}
