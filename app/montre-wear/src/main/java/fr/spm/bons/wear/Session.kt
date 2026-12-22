// Session Firebase de la montre, sans SDK : API REST d'Authentication et fonctions
// « callable » du serveur (montreTournee, montreAction), comme sur l'Apple Watch.
// Toutes les fonctions sont bloquantes : à appeler hors du fil de l'écran.
package fr.spm.bons.wear

import android.content.Context
import android.content.pm.PackageManager
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.security.MessageDigest
import org.json.JSONObject

class Deconnecte(message: String) : Exception(message)
class Serveur(message: String) : Exception(message)

object Session {
  private const val FICHIER = "session"
  private var idToken: String? = null
  private var expire = 0L

  private fun ids(c: Context): JSONObject? = Coffre.lire(c, FICHIER)?.let { runCatching { JSONObject(it) }.getOrNull() }

  fun connectee(c: Context) = ids(c) != null

  /** Heure de connexion de la montre ; 0 si elle n'est pas connectée */
  fun depuis(c: Context) = ids(c)?.optLong("depuis") ?: 0L

  @Synchronized
  fun connecter(c: Context, jeton: String, apiKey: String, projet: String, region: String) {
    // Ces trois valeurs composent les adresses appelées : rien d'autre qu'un nom
    val nom = Regex("[A-Za-z0-9_-]+")
    if (!nom.matches(apiKey) || !nom.matches(projet) || !nom.matches(region)) throw Serveur("Configuration refusée.")
    val (code, rep) = poster(
      c, "https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=$apiKey",
      "application/json", JSONObject().put("token", jeton).put("returnSecureToken", true).toString(), null,
    )
    if (code != 200) throw Serveur("Le jeton de connexion a expiré. Recommencez depuis le téléphone.")
    Coffre.ecrire(
      c, FICHIER,
      JSONObject().put("apiKey", apiKey).put("projet", projet).put("region", region)
        .put("refresh", rep.getString("refreshToken"))
        .put("depuis", System.currentTimeMillis()).toString(),
    )
    idToken = rep.getString("idToken")
    expire = System.currentTimeMillis() + (rep.optString("expiresIn", "3600").toLong() - 120) * 1000
  }

  @Synchronized
  fun deconnecter(c: Context) {
    idToken = null
    expire = 0
    Coffre.effacer(c, FICHIER)
  }

  @Synchronized
  private fun jetonValide(c: Context): String {
    idToken?.let { if (expire > System.currentTimeMillis()) return it }
    val ids = ids(c) ?: throw Deconnecte("Connectez la montre depuis le téléphone.")
    val refresh = URLEncoder.encode(ids.getString("refresh"), "UTF-8")
    val (code, rep) = poster(
      c, "https://securetoken.googleapis.com/v1/token?key=${ids.getString("apiKey")}",
      "application/x-www-form-urlencoded", "grant_type=refresh_token&refresh_token=$refresh", null,
    )
    if (code == 400 || code == 401 || code == 403) {
      // Compte désactivé ou supprimé, session révoquée : la montre oublie tout
      deconnecter(c)
      throw Deconnecte("Session terminée. Reconnectez la montre depuis le téléphone.")
    }
    if (code != 200) throw Serveur("Le serveur ne répond pas.")
    val suivant = rep.optString("refresh_token")
    if (suivant.isNotEmpty() && suivant != ids.getString("refresh"))
      Coffre.ecrire(c, FICHIER, ids.put("refresh", suivant).toString())
    expire = System.currentTimeMillis() + (rep.optString("expires_in", "3600").toLong() - 120) * 1000
    return rep.getString("id_token").also { idToken = it }
  }

  /** Appelle une fonction du serveur et renvoie `result` */
  fun appeler(c: Context, nom: String, donnees: JSONObject = JSONObject()): JSONObject {
    for (essai in 0..1) {
      val jeton = jetonValide(c)
      val ids = ids(c) ?: throw Deconnecte("Connectez la montre depuis le téléphone.")
      val (code, rep) = poster(
        c, "https://${ids.getString("region")}-${ids.getString("projet")}.cloudfunctions.net/$nom",
        "application/json", JSONObject().put("data", donnees).toString(), jeton,
      )
      if (code == 200) return rep.getJSONObject("result")
      val erreur = rep.optJSONObject("error")
      val statut = erreur?.optString("status").orEmpty()
      val message = erreur?.optString("message").orEmpty().ifEmpty { "Le serveur ne répond pas." }
      if (statut == "UNAUTHENTICATED" && essai == 0) {
        synchronized(this) { idToken = null }
        continue
      }
      if (statut == "PERMISSION_DENIED" || statut == "UNAUTHENTICATED") {
        deconnecter(c)
        throw Deconnecte(message)
      }
      throw Serveur(message)
    }
    throw Serveur("Le serveur ne répond pas.")
  }

  private fun poster(c: Context, url: String, type: String, corps: String, jeton: String?): Pair<Int, JSONObject> {
    try {
      val x = URL(url).openConnection() as HttpURLConnection
      x.requestMethod = "POST"
      x.connectTimeout = 30_000
      x.readTimeout = 30_000
      x.doOutput = true
      x.instanceFollowRedirects = false
      x.setRequestProperty("Content-Type", type)
      if (jeton != null) x.setRequestProperty("Authorization", "Bearer $jeton")
      else {
        // Si la clé d'API est limitée aux applis Android, Google vérifie ces deux en-têtes
        x.setRequestProperty("X-Android-Package", c.packageName)
        empreinte(c)?.let { x.setRequestProperty("X-Android-Cert", it) }
      }
      x.outputStream.use { it.write(corps.toByteArray()) }
      val code = x.responseCode
      val texte = (if (code < 400) x.inputStream else x.errorStream)?.bufferedReader()?.use { it.readText() }.orEmpty()
      return code to (runCatching { JSONObject(texte) }.getOrNull() ?: JSONObject())
    } catch (e: IOException) {
      throw Serveur("Pas de connexion. Réessayez en Wi-Fi ou en cellulaire.")
    }
  }

  private fun empreinte(c: Context): String? = runCatching {
    val s = c.packageManager.getPackageInfo(c.packageName, PackageManager.GET_SIGNING_CERTIFICATES)
      .signingInfo!!.apkContentsSigners[0]
    MessageDigest.getInstance("SHA-1").digest(s.toByteArray()).joinToString("") { "%02X".format(it) }
  }.getOrNull()
}
