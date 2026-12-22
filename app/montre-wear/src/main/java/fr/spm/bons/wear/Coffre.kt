// Fichiers de la montre chiffrés par une clé du Keystore : la session et la tournée
// (qui contient les codes d'accès) ne sont jamais écrites en clair.
package fr.spm.bons.wear

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import java.io.File
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

object Coffre {
  private const val ALIAS = "spm-montre"

  @Synchronized
  private fun cle(): SecretKey {
    val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
    (ks.getKey(ALIAS, null) as? SecretKey)?.let { return it }
    val g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
    g.init(
      KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
        .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
        .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
        .build()
    )
    return g.generateKey()
  }

  fun ecrire(c: Context, nom: String, texte: String) {
    val x = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE, cle()) }
    File(c.filesDir, nom).writeBytes(x.iv + x.doFinal(texte.toByteArray()))
  }

  fun lire(c: Context, nom: String): String? = runCatching {
    val o = File(c.filesDir, nom).readBytes()
    val x = Cipher.getInstance("AES/GCM/NoPadding")
    x.init(Cipher.DECRYPT_MODE, cle(), GCMParameterSpec(128, o, 0, 12))
    String(x.doFinal(o, 12, o.size - 12))
  }.getOrNull()

  fun effacer(c: Context, nom: String) {
    File(c.filesDir, nom).delete()
  }
}
