// Liaison téléphone -> montre Wear OS (Data Layer de Google), équivalent du module iOS.
// Le téléphone ne sert qu'à connecter la montre (jeton + configuration publique) ou à la
// déconnecter. Google Play services ne relie que les applis de même nom et même signature.
package expo.modules.spmmontre

import android.content.Context
import com.google.android.gms.tasks.Tasks
import com.google.android.gms.wearable.CapabilityClient
import com.google.android.gms.wearable.MessageClient
import com.google.android.gms.wearable.PutDataMapRequest
import com.google.android.gms.wearable.Wearable
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONObject

class SpmMontreModule : Module() {
  /** Montres jumelées où SPM est installée (tenu à jour : `disponible` répond tout de suite) */
  @Volatile private var montres = emptySet<String>()
  private var ecoute: MessageClient.OnMessageReceivedListener? = null
  private var suivi: CapabilityClient.OnCapabilityChangedListener? = null

  private val contexte: Context
    get() = requireNotNull(appContext.reactContext)

  override fun definition() = ModuleDefinition {
    Name("SpmMontre")
    Events("onDemandeConnexion")

    OnCreate {
      runCatching {
        ecoute = MessageClient.OnMessageReceivedListener {
          if (it.path == "/spm/demande") sendEvent("onDemandeConnexion", emptyMap<String, Any>())
        }.also { Wearable.getMessageClient(contexte).addListener(it) }
        val c = Wearable.getCapabilityClient(contexte)
        suivi = CapabilityClient.OnCapabilityChangedListener { info ->
          montres = info.nodes.map { it.id }.toSet()
        }.also { c.addListener(it, "spm_montre") }
        c.getCapability("spm_montre", CapabilityClient.FILTER_ALL)
          .addOnSuccessListener { info -> montres = info.nodes.map { it.id }.toSet() }
      }
    }

    OnDestroy {
      runCatching {
        ecoute?.let { Wearable.getMessageClient(contexte).removeListener(it) }
        suivi?.let { Wearable.getCapabilityClient(contexte).removeListener(it) }
      }
    }

    Function("disponible") { montres.isNotEmpty() }

    // Le jeton part en message direct (montre à portée), jamais en donnée synchronisée
    AsyncFunction("connecter") { jeton: String, apiKey: String, projet: String, region: String ->
      val corps = JSONObject().put("jeton", jeton).put("apiKey", apiKey)
        .put("projet", projet).put("region", region).toString().toByteArray()
      val noeuds = Tasks.await(
        Wearable.getCapabilityClient(contexte).getCapability("spm_montre", CapabilityClient.FILTER_REACHABLE)
      ).nodes
      check(noeuds.isNotEmpty()) { "Montre hors de portée." }
      for (n in noeuds) Tasks.await(Wearable.getMessageClient(contexte).sendMessage(n.id, "/spm/connexion", corps))
    }

    // Donnée synchronisée : remise à la montre dès qu'elle redevient joignable
    AsyncFunction("deconnecter") {
      val r = PutDataMapRequest.create("/spm/deconnexion")
      r.dataMap.putLong("a", System.currentTimeMillis())
      Tasks.await(Wearable.getDataClient(contexte).putDataItem(r.asPutDataRequest().setUrgent()))
    }
  }
}
