// Ce que la voiture affiche : les données déjà préparées pour les widgets (mêmes réglages
// privés de l'appli), sans réseau. Jamais de code d'accès ; le téléphone sert au bouton
// « Appeler » et n'est pas affiché.
package expo.modules.spmvoiture

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

const val PREFS_VOITURE = "spm.voiture"
const val PREFS_WIDGETS = "expo.modules.widgets"

data class Rdv(
  val bonId: String,
  val debut: Long,
  val fin: Long,
  val heure: String,
  val titre: String,
  val lieu: String,
  val qui: String,
  val objet: String,
  val adresse: String,
  val techs: String,
  val materiel: String,
  val telephone: String,
)

data class Materiel(val quoi: String, val chez: String, val pour: String)

/** `connecte` faux : personne n'est connecté, ou l'appli n'a pas encore été ouverte. */
data class Donnees(val connecte: Boolean, val rdvs: List<Rdv>, val materiel: List<Materiel>)

private fun objet(json: String?): JSONObject =
  runCatching { JSONObject(json ?: "{}") }.getOrElse { JSONObject() }

private fun JSONArray?.objets(): List<JSONObject> =
  this?.let { a -> (0 until a.length()).mapNotNull { a.optJSONObject(it) } } ?: emptyList()

private val NUMERO = Regex("\\+?[0-9]{3,20}")

fun lireDonnees(prochaine: String?, materiel: String?, telephones: String?, maintenant: Long): Donnees {
  val p = objet(prochaine)
  val tels = objet(telephones)
  val rdvs = p.optJSONArray("rdvs").objets().map { r ->
    val bonId = r.optString("bonId")
    Rdv(
      bonId = bonId,
      debut = r.optLong("debut"),
      fin = r.optLong("fin"),
      heure = r.optString("heure"),
      titre = r.optString("titre"),
      lieu = r.optString("lieu"),
      qui = r.optString("qui"),
      objet = r.optString("objet"),
      adresse = r.optString("adresse"),
      techs = r.optString("techs"),
      materiel = r.optString("materiel"),
      telephone = tels.optString(bonId).takeIf { NUMERO.matches(it) } ?: "",
    )
  }.filter { it.fin > maintenant }.sortedBy { it.debut }
  val liste = objet(materiel).optJSONArray("materiel").objets().map {
    Materiel(it.optString("quoi"), it.optString("chez"), it.optString("pour"))
  }
  return Donnees(p.optString("pour").isNotEmpty(), rdvs, liste)
}

fun lireDonnees(c: Context, maintenant: Long = System.currentTimeMillis()): Donnees {
  val w = c.getSharedPreferences(PREFS_WIDGETS, Context.MODE_PRIVATE)
  return lireDonnees(
    w.getString("__expo_widgets_Prochaine_props", null),
    w.getString("__expo_widgets_Materiel_props", null),
    c.getSharedPreferences(PREFS_VOITURE, Context.MODE_PRIVATE).getString("telephones", null),
    maintenant,
  )
}

/** « Aujourd'hui », « Demain » ou « Mercredi 16 décembre », calculé à l'affichage. */
fun titreJour(date: Long, maintenant: Long = System.currentTimeMillis()): String {
  fun jour(t: Long) = Calendar.getInstance().run {
    timeInMillis = t
    get(Calendar.YEAR) * 1000 + get(Calendar.DAY_OF_YEAR)
  }
  val demain = Calendar.getInstance().run {
    timeInMillis = maintenant
    add(Calendar.DAY_OF_YEAR, 1)
    timeInMillis
  }
  return when (jour(date)) {
    jour(maintenant) -> "Aujourd'hui"
    jour(demain) -> "Demain"
    else -> SimpleDateFormat("EEEE d MMMM", Locale.FRANCE).format(Date(date))
      .replaceFirstChar { it.titlecase(Locale.FRANCE) }
  }
}
