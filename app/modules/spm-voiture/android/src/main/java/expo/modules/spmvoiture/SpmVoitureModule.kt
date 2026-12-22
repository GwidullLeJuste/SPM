// Numéros du bouton « Appeler » d'Android Auto, gardés dans les réglages privés de l'appli
// (lus par SpmCarService, jamais affichés).
package expo.modules.spmvoiture

import android.content.Context
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class SpmVoitureModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("SpmVoiture")

    Function("telephones") { json: String ->
      appContext.reactContext
        ?.getSharedPreferences(PREFS_VOITURE, Context.MODE_PRIVATE)
        ?.edit()?.putString("telephones", json)?.apply()
    }
  }
}
