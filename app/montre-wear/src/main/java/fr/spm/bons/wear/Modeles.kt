// Données reçues du serveur (fonction montreTournee) : voir app/src/lib/montre.ts.
package fr.spm.bons.wear

import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import org.json.JSONArray
import org.json.JSONObject

data class Code(val label: String, val code: String)

data class Rdv(
  val bonId: String, val debut: Long, val fin: Long, val heure: String, val titre: String,
  val lieu: String, val qui: String, val objet: String, val adresse: String, val techs: String,
  val materiel: String, val ton: String, val enCours: Boolean, val telephone: String,
  val codes: List<Code>, val notes: List<String>, val peutCommencer: Boolean, val peutTerminer: Boolean,
) {
  val id get() = bonId.ifEmpty { "$titre-$debut" }
}

data class Materiel(val id: String, val quoi: String, val chez: String, val pour: String, val peutRecuperer: Boolean)

data class Donnees(val pour: String, val bureau: Boolean, val rdvs: List<Rdv>, val materiel: List<Materiel>, val majA: Long)

private fun <T> JSONArray?.liste(f: (JSONArray, Int) -> T): List<T> =
  if (this == null) emptyList() else (0 until length()).map { f(this, it) }

fun lireDonnees(o: JSONObject) = Donnees(
  pour = o.optString("pour"),
  bureau = o.optBoolean("bureau"),
  majA = o.optLong("majA"),
  rdvs = o.optJSONArray("rdvs").liste { a, i ->
    val r = a.getJSONObject(i)
    Rdv(
      bonId = r.optString("bonId"), debut = r.optLong("debut"), fin = r.optLong("fin"),
      heure = r.optString("heure"), titre = r.optString("titre"), lieu = r.optString("lieu"),
      qui = r.optString("qui"), objet = r.optString("objet"), adresse = r.optString("adresse"),
      techs = r.optString("techs"), materiel = r.optString("materiel"), ton = r.optString("ton"),
      enCours = r.optString("statut") == "en_cours", telephone = r.optString("telephone"),
      codes = r.optJSONArray("codes").liste { c, j ->
        Code(c.getJSONObject(j).optString("label"), c.getJSONObject(j).optString("code"))
      },
      notes = r.optJSONArray("notes").liste { n, j -> n.getString(j) },
      peutCommencer = r.optBoolean("peutCommencer"), peutTerminer = r.optBoolean("peutTerminer"),
    )
  },
  materiel = o.optJSONArray("materiel").liste { a, i ->
    val m = a.getJSONObject(i)
    Materiel(m.optString("id"), m.optString("quoi"), m.optString("chez"), m.optString("pour"), m.optBoolean("peutRecuperer"))
  },
)

/** « Aujourd'hui », « Demain », sinon « Lundi 21 décembre » */
fun titreJour(t: Long): String {
  val jour = { d: Long -> Calendar.getInstance().apply { timeInMillis = d }.let { it.get(Calendar.YEAR) * 1000 + it.get(Calendar.DAY_OF_YEAR) } }
  val demain = Calendar.getInstance().apply { add(Calendar.DAY_OF_YEAR, 1) }.timeInMillis
  return when (jour(t)) {
    jour(System.currentTimeMillis()) -> "Aujourd'hui"
    jour(demain) -> "Demain"
    else -> SimpleDateFormat("EEEE d MMMM", Locale.FRANCE).format(Date(t)).replaceFirstChar { it.uppercase() }
  }
}
