// Tournée gardée sur la montre (chiffrée) et mise à jour par le serveur ; liaison avec le
// téléphone, seulement pour se connecter au compte ou s'en déconnecter.
package fr.spm.bons.wear

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.wear.watchface.complications.datasource.ComplicationDataSourceUpdateRequester
import com.google.android.gms.tasks.Tasks
import com.google.android.gms.wearable.CapabilityClient
import com.google.android.gms.wearable.DataEvent
import com.google.android.gms.wearable.DataEventBuffer
import com.google.android.gms.wearable.DataMapItem
import com.google.android.gms.wearable.MessageEvent
import com.google.android.gms.wearable.Wearable
import com.google.android.gms.wearable.WearableListenerService
import kotlin.concurrent.thread
import org.json.JSONObject

object Tournee {
  private const val FICHIER = "tournee"
  private const val TACHE = 1

  /** Augmente à chaque déconnexion : une réponse demandée avant est jetée */
  private var generation = 0

  var donnees by mutableStateOf<Donnees?>(null)
    private set
  var connecte by mutableStateOf(false)
    private set
  var erreur by mutableStateOf<String?>(null)

  fun ouvrir(c: Context) {
    connecte = Session.connectee(c)
    donnees = if (connecte) cache(c) else null
    if (connecte) planifier(c)
  }

  /** Mise à jour toutes les 30 minutes, appli fermée : cadran à jour, et la montre d'un
   *  compte désactivé s'efface toute seule */
  private fun planifier(c: Context) {
    val s = c.getSystemService(JobScheduler::class.java)
    if (s.getPendingJob(TACHE) != null) return
    s.schedule(
      JobInfo.Builder(TACHE, ComponentName(c, MiseAJour::class.java))
        .setPeriodic(30 * 60_000L)
        .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
        .setPersisted(true)
        .build()
    )
  }

  fun cache(c: Context): Donnees? = Coffre.lire(c, FICHIER)?.let { runCatching { lireDonnees(JSONObject(it)) }.getOrNull() }

  /** Bloquant : à appeler hors du fil de l'écran */
  fun rafraichir(c: Context) {
    if (!Session.connectee(c)) return ouvrir(c)
    val demandee = synchronized(this) { generation }
    try {
      val brut = Session.appeler(c, "montreTournee")
      synchronized(this) {
        // Déconnectée pendant l'appel : rien n'est réécrit
        if (demandee != generation || !Session.connectee(c)) return
        Coffre.ecrire(c, FICHIER, brut.toString())
        donnees = lireDonnees(brut)
        connecte = true
        erreur = null
      }
      cadran(c)
    } catch (e: Deconnecte) {
      deconnecter(c)
      erreur = e.message
    } catch (e: Exception) {
      erreur = e.message
    }
  }

  /** Envoie une action ; renvoie le message d'erreur, ou null si c'est fait. Bloquant. */
  fun agir(c: Context, action: JSONObject): String? = try {
    Session.appeler(c, "montreAction", action)
    rafraichir(c)
    null
  } catch (e: Deconnecte) {
    deconnecter(c)
    e.message
  } catch (e: Exception) {
    e.message
  }

  fun connecter(c: Context, m: JSONObject) {
    try {
      deconnecter(c)
      Session.connecter(c, m.getString("jeton"), m.getString("apiKey"), m.getString("projet"), m.getString("region"))
      connecte = true
      erreur = null
      planifier(c)
      rafraichir(c)
    } catch (e: Exception) {
      erreur = e.message
    }
  }

  fun deconnecter(c: Context) {
    synchronized(this) {
      generation++
      c.getSystemService(JobScheduler::class.java).cancel(TACHE)
      Session.deconnecter(c)
      Coffre.effacer(c, FICHIER)
      donnees = null
      connecte = false
    }
    cadran(c)
  }

  private fun cadran(c: Context) {
    for (s in listOf(CadranProchain::class.java, CadranMateriel::class.java))
      ComplicationDataSourceUpdateRequester.create(c, ComponentName(c, s)).requestUpdateAll()
  }

  /** Demande au téléphone (appli ouverte, à portée) de connecter la montre. Bloquant. */
  fun demanderConnexion(c: Context): Boolean = runCatching {
    val noeuds = Tasks.await(
      Wearable.getCapabilityClient(c).getCapability("spm_telephone", CapabilityClient.FILTER_REACHABLE)
    ).nodes
    for (n in noeuds) Tasks.await(Wearable.getMessageClient(c).sendMessage(n.id, "/spm/demande", ByteArray(0)))
    noeuds.isNotEmpty()
  }.getOrDefault(false)
}

/** Messages du téléphone, appli de la montre ouverte ou non */
class Reception : WearableListenerService() {
  override fun onMessageReceived(m: MessageEvent) {
    if (m.path != "/spm/connexion") return
    runCatching { JSONObject(String(m.data)) }.getOrNull()?.let { Tournee.connecter(this, it) }
  }

  override fun onDataChanged(evenements: DataEventBuffer) {
    // « Déconnexion » reste en attente tant que la montre n'est pas à portée
    // Une déconnexion plus ancienne que la session actuelle est déjà dépassée
    val depuis = Session.depuis(this)
    val fin = evenements.any {
      it.type == DataEvent.TYPE_CHANGED && it.dataItem.uri.path == "/spm/deconnexion" &&
        DataMapItem.fromDataItem(it.dataItem).dataMap.getLong("a") > depuis
    }
    if (fin) Tournee.deconnecter(this)
  }
}

class MiseAJour : JobService() {
  override fun onStartJob(p: JobParameters): Boolean {
    thread {
      Tournee.rafraichir(applicationContext)
      jobFinished(p, false)
    }
    return true
  }

  override fun onStopJob(p: JobParameters) = false
}
