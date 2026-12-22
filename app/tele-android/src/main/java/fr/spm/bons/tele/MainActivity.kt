// La télé n'a aucun compte : elle garde une clé secrète tirée par elle, montre le code qui
// en est déduit, et affiche le planning dès qu'un administrateur l'a associée.
package fr.spm.bons.tele

import android.content.Context
import android.os.Bundle
import android.util.Base64
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.net.HttpURLConnection
import java.net.URL
import java.security.SecureRandom
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import org.json.JSONObject

data class Rdv(val heure: String, val titre: String, val detail: String, val urgent: Boolean, val etat: String)
data class Colonne(val nom: String, val rdvs: List<Rdv>)
data class Etat(val code: String = "", val jour: String = "", val colonnes: List<Colonne>? = null, val erreur: String = "")

/** Clé secrète de cette télé (256 bits), gardée dans son stockage privé */
private fun cle(c: Context): String {
  val p = c.getSharedPreferences("spm", Context.MODE_PRIVATE)
  p.getString("cle", null)?.let { return it }
  val o = ByteArray(32).also { SecureRandom().nextBytes(it) }
  return Base64.encodeToString(o, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
    .also { p.edit().putString("cle", it).apply() }
}

fun lireEtat(r: JSONObject): Etat {
  if (!r.optBoolean("associee")) return Etat(code = r.optString("code"))
  val cols = r.getJSONArray("colonnes")
  return Etat(
    jour = r.optString("jour"),
    colonnes = (0 until cols.length()).map { i ->
      val c = cols.getJSONObject(i)
      val l = c.getJSONArray("rdvs")
      Colonne(c.optString("nom"), (0 until l.length()).map { j ->
        val x = l.getJSONObject(j)
        Rdv(x.optString("heure"), x.optString("titre"), x.optString("detail"), x.optBoolean("urgent"), x.optString("etat"))
      })
    },
  )
}

/** Bloquant : à appeler hors du fil de l'écran */
private fun demander(projet: String, cle: String): Etat {
  val x = URL("https://europe-west1-$projet.cloudfunctions.net/tvPlanning").openConnection() as HttpURLConnection
  x.requestMethod = "POST"
  x.connectTimeout = 30_000
  x.readTimeout = 30_000
  x.doOutput = true
  x.instanceFollowRedirects = false
  x.setRequestProperty("Content-Type", "application/json")
  x.outputStream.use { it.write(JSONObject().put("data", JSONObject().put("cle", cle)).toString().toByteArray()) }
  check(x.responseCode == 200)
  return lireEtat(JSONObject(x.inputStream.bufferedReader().use { it.readText() }).getJSONObject("result"))
}

class MainActivity : ComponentActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    val projet = getString(R.string.spm_projet)
    val cle = cle(this)
    setContent {
      val etat by produceState(Etat()) {
        while (true) {
          value = withContext(Dispatchers.IO) {
            // Panne passagère : le dernier planning reste affiché, avec la mention
            runCatching { demander(projet, cle) }.getOrElse { value.copy(erreur = "Pas de connexion") }
          }
          delay(if (value.colonnes == null) 10_000 else 5 * 60_000)
        }
      }
      val heure by produceState("") {
        while (true) {
          value = SimpleDateFormat("HH:mm", Locale.FRANCE).format(Date())
          delay(5_000)
        }
      }
      Ecran(etat, heure)
    }
  }
}

private val SOIR = Brush.linearGradient(listOf(Color(0xFFC77F68), Color(0xFF7D5A73), Color(0xFF2B3F5C), Color(0xFF121B2A)))
private val VERRE = Brush.verticalGradient(listOf(Color.White.copy(alpha = 0.24f), Color.White.copy(alpha = 0.11f)))
private val DOUX = Color.White.copy(alpha = 0.75f)
private val ALERTE = Color(0xFFFFB4AB)

@Composable
private fun T(texte: String, taille: Int, couleur: Color = Color.White, gras: Boolean = false, lignes: Int = 2) {
  if (texte.isNotEmpty())
    BasicText(
      texte,
      style = TextStyle(color = couleur, fontSize = taille.sp, fontWeight = if (gras) FontWeight.Bold else FontWeight.Normal),
      maxLines = lignes,
      overflow = TextOverflow.Ellipsis,
    )
}

private fun Modifier.verre(rond: Int): Modifier {
  val f = RoundedCornerShape(rond.dp)
  return clip(f).background(VERRE).border(1.dp, Color.White.copy(alpha = 0.34f), f)
}

@Composable
fun Ecran(e: Etat, heure: String) {
  // Marges de sécurité des télés (bords parfois rognés)
  Column(Modifier.fillMaxSize().background(SOIR).padding(horizontal = 48.dp, vertical = 27.dp)) {
    val colonnes = e.colonnes
    if (colonnes == null) {
      Column(Modifier.fillMaxSize(), Arrangement.Center, Alignment.CenterHorizontally) {
        T("Associer cette télé", 34, gras = true)
        Spacer(Modifier.height(10.dp))
        T("Sur le téléphone : SPM, Paramètres, « Télé du bureau », puis ce code :", 18, DOUX)
        Spacer(Modifier.height(24.dp))
        T(e.code.chunked(4).joinToString("  "), 48, gras = true, lignes = 1)
        T(e.erreur, 18, ALERTE)
      }
      return@Column
    }
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.Bottom) {
      Column(Modifier.weight(1f)) {
        T(e.jour.replaceFirstChar { it.uppercase() }, 18, DOUX)
        T("Aujourd’hui", 36, gras = true)
        T(e.erreur, 14, ALERTE)
      }
      T(heure, 44, gras = true)
    }
    Spacer(Modifier.height(18.dp))
    if (colonnes.isEmpty()) T("Aucune intervention prévue", 26, DOUX)
    // shortcut: 5 colonnes au plus tiennent à l'écran (l'équipe compte 5 personnes)
    Row(Modifier.fillMaxSize(), horizontalArrangement = Arrangement.spacedBy(14.dp)) {
      for (c in colonnes.take(5)) {
        LazyColumn(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
          item {
            Row(Modifier.fillMaxWidth().verre(32).padding(horizontal = 14.dp, vertical = 9.dp)) {
              BasicText(c.nom, Modifier.weight(1f), style = TextStyle(Color.White, 19.sp, FontWeight.Bold), maxLines = 1)
              T("${c.rdvs.size}", 17, DOUX)
            }
          }
          items(c.rdvs) { r ->
            Column(Modifier.fillMaxWidth().alpha(if (r.etat == "Fait") 0.5f else 1f).verre(22).padding(horizontal = 14.dp, vertical = 10.dp)) {
              Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.Bottom) {
                BasicText(r.heure, Modifier.weight(1f), style = TextStyle(Color.White, 25.sp, FontWeight.Bold))
                T(if (r.urgent && r.etat.isEmpty()) "Urgent" else r.etat, 13, if (r.urgent) ALERTE else DOUX, lignes = 1)
              }
              T(r.titre, 16)
              T(r.detail, 13, DOUX, lignes = 1)
            }
          }
        }
      }
    }
  }
}
