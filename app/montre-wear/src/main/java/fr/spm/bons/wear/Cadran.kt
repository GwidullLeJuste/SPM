// Widgets du cadran : prochaine intervention (heure et lieu) et matériel à récupérer.
// Jamais de code, de nom ni de téléphone : le cadran se voit montre au poignet.
package fr.spm.bons.wear

import android.app.PendingIntent
import android.content.Intent
import androidx.wear.watchface.complications.data.ComplicationData
import androidx.wear.watchface.complications.data.ComplicationText
import androidx.wear.watchface.complications.data.ComplicationType
import androidx.wear.watchface.complications.data.LongTextComplicationData
import androidx.wear.watchface.complications.data.PlainComplicationText
import androidx.wear.watchface.complications.data.ShortTextComplicationData
import androidx.wear.watchface.complications.datasource.ComplicationRequest
import androidx.wear.watchface.complications.datasource.SuspendingComplicationDataSourceService
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

abstract class Cadran : SuspendingComplicationDataSourceService() {
  /** (texte court, titre court, texte long) */
  abstract fun textes(d: Donnees?): Triple<String, String, String>

  private fun t(s: String): ComplicationText = PlainComplicationText.Builder(s).build()

  private fun donnee(type: ComplicationType, d: Donnees?): ComplicationData? {
    val (court, titre, long) = textes(d)
    val ouvrir = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
    return when (type) {
      ComplicationType.SHORT_TEXT ->
        ShortTextComplicationData.Builder(t(court), t(long)).setTitle(t(titre)).setTapAction(ouvrir).build()
      ComplicationType.LONG_TEXT ->
        LongTextComplicationData.Builder(t(long), t(long)).setTapAction(ouvrir).build()
      else -> null
    }
  }

  override suspend fun onComplicationRequest(request: ComplicationRequest): ComplicationData? {
    val d = withContext(Dispatchers.IO) { Tournee.cache(this@Cadran) }
    return donnee(request.complicationType, d)
  }

  override fun getPreviewData(type: ComplicationType): ComplicationData? = donnee(type, null)
}

class CadranProchain : Cadran() {
  override fun textes(d: Donnees?): Triple<String, String, String> {
    val r = d?.rdvs?.firstOrNull { it.fin > System.currentTimeMillis() }
      ?: return Triple("—", "SPM", "Rien de prévu")
    val heure = if (r.enCours) "En cours" else r.heure
    return Triple(r.heure, "SPM", "$heure · ${r.lieu.ifEmpty { r.titre }}")
  }
}

class CadranMateriel : Cadran() {
  override fun textes(d: Donnees?): Triple<String, String, String> {
    val n = d?.materiel?.size ?: 0
    return Triple("$n", "Matériel", if (n == 0) "Rien à récupérer" else "$n à récupérer")
  }
}
