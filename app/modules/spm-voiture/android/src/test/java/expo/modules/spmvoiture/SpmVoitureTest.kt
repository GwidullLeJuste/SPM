package expo.modules.spmvoiture

import android.content.Context
import androidx.car.app.model.ListTemplate
import androidx.car.app.model.PaneTemplate
import androidx.car.app.testing.TestCarContext
import androidx.test.core.app.ApplicationProvider
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class SpmVoitureTest {
  private val maintenant = System.currentTimeMillis()

  private fun rdv(id: String, fin: Long) = JSONObject()
    .put("bonId", id).put("debut", fin - 3_600_000).put("fin", fin).put("heure", "14:00")
    .put("qui", "M. Test").put("titre", "BT 1").put("adresse", "1 rue de l'Exemple, Nice")

  private fun prochaine(vararg r: JSONObject) =
    JSONObject().put("pour", "Romain").put("rdvs", JSONArray(r.toList())).toString()

  @Test
  fun finisCachesEtNumeroVerifie() {
    val d = lireDonnees(
      prochaine(rdv("a", maintenant + 1000), rdv("fini", maintenant - 1000), rdv("b", maintenant + 2000)),
      null,
      JSONObject().put("a", "+33600000001").put("b", "06 00;wait=1").toString(),
      maintenant,
    )
    assertEquals(listOf("a", "b"), d.rdvs.map { it.bonId })
    assertEquals(listOf("+33600000001", ""), d.rdvs.map { it.telephone })
    assertEquals(false, lireDonnees("illisible", null, null, maintenant).connecte)
  }

  @Test
  fun tourneeEtFiche() {
    val app = ApplicationProvider.getApplicationContext<Context>()
    val fin = maintenant + 3_600_000
    app.getSharedPreferences(PREFS_WIDGETS, 0).edit()
      .putString("__expo_widgets_Prochaine_props", prochaine(rdv("a", fin))).commit()
    app.getSharedPreferences(PREFS_VOITURE, 0).edit()
      .putString("telephones", JSONObject().put("a", "0600000001").toString()).commit()
    val voiture = TestCarContext.createCarContext(app)

    val tournee = EcranTournee(voiture).onGetTemplate() as ListTemplate
    assertEquals(1, tournee.sectionedLists.single().itemList.items.size)

    val fiche = EcranFiche(voiture, "a", fin - 3_600_000).onGetTemplate() as PaneTemplate
    assertEquals(listOf("Y aller", "Appeler"), fiche.pane.actions.map { it.title.toString() })
    EcranMateriel(voiture).onGetTemplate()
    assertEquals(false, fiche.toString().contains("0600000001"))
  }
}
