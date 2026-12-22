// Écrans de la montre : tournée, fiche (Y aller, Appeler, SMS, accès, actions), matériel.
// Fond coucher de soleil, cartes en verre, noir et blanc, rouge pour l'alerte seulement.
package fr.spm.bons.wear

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.wear.compose.foundation.lazy.ScalingLazyColumn
import androidx.wear.compose.foundation.lazy.ScalingLazyListScope
import androidx.wear.compose.material3.Button
import androidx.wear.compose.material3.ButtonDefaults
import androidx.wear.compose.material3.MaterialTheme
import androidx.wear.compose.material3.SwipeToDismissBox
import androidx.wear.compose.material3.Text
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject

private val SOIR = Brush.verticalGradient(
  listOf(Color(0xFFC77F68), Color(0xFF7D5A73), Color(0xFF2B3F5C), Color(0xFF121B2A))
)
private val VERRE = Color.White.copy(alpha = 0.14f)
private val DOUX = Color.White.copy(alpha = 0.75f)
private val ALERTE = Color(0xFFFF9A8F)

class MainActivity : ComponentActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    Tournee.ouvrir(this)
    setContent { MaterialTheme { Racine() } }
  }

  override fun onResume() {
    super.onResume()
    val c = applicationContext
    Thread { Tournee.rafraichir(c) }.start()
  }
}

private enum class Page { TOURNEE, MATERIEL }

@Composable
private fun Racine() {
  var ouverte by remember { mutableStateOf<String?>(null) }
  var page by remember { mutableStateOf(Page.TOURNEE) }
  Box(Modifier.fillMaxSize().background(SOIR)) {
    val rdv = Tournee.donnees?.rdvs?.firstOrNull { it.id == ouverte }
    val retour = { ouverte = null; page = Page.TOURNEE }
    when {
      !Tournee.connecte -> Connexion()
      rdv != null || page == Page.MATERIEL -> {
        BackHandler { retour() }
        SwipeToDismissBox(onDismissed = retour) { fond ->
          Box(Modifier.fillMaxSize().background(SOIR)) {
            if (!fond) { if (rdv != null) Fiche(rdv) else ListeMateriel() }
          }
        }
      }
      else -> ListeTournee(ouvrir = { ouverte = it }, materiel = { page = Page.MATERIEL })
    }
  }
}

@Composable
private fun Liste(contenu: ScalingLazyListScope.() -> Unit) {
  // Marge de côté proportionnelle : rien n'est rogné par le bord d'un écran rond
  val cote = (LocalConfiguration.current.screenWidthDp * 0.09f).dp
  ScalingLazyColumn(
    Modifier.fillMaxSize(),
    contentPadding = PaddingValues(horizontal = cote, vertical = 32.dp),
    content = contenu,
  )
}

@Composable
private fun Carte(onClick: (() -> Unit)? = null, contenu: @Composable () -> Unit) {
  if (onClick != null)
    Button(
      onClick = onClick,
      modifier = Modifier.fillMaxWidth(),
      shape = RoundedCornerShape(20.dp),
      colors = ButtonDefaults.buttonColors(containerColor = VERRE, contentColor = Color.White),
    ) { Column(Modifier.fillMaxWidth()) { contenu() } }
  else
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(VERRE).padding(12.dp)) { contenu() }
}

@Composable
private fun Bouton(titre: String, plein: Boolean = false, modifier: Modifier = Modifier.fillMaxWidth(), onClick: () -> Unit) {
  Button(
    onClick = onClick,
    modifier = modifier,
    // Marges réduites : « Appeler » tient sur une ligne même sur les petites montres
    contentPadding = PaddingValues(horizontal = 4.dp, vertical = 6.dp),
    colors = ButtonDefaults.buttonColors(
      containerColor = if (plein) Color.White else VERRE,
      contentColor = if (plein) Color.Black else Color.White,
    ),
  ) { Text(titre, Modifier.fillMaxWidth(), textAlign = TextAlign.Center, fontSize = 14.sp) }
}

@Composable
private fun Ligne(texte: String, couleur: Color = Color.White, taille: Int = 14, gras: Boolean = false) {
  if (texte.isNotEmpty())
    Text(texte, color = couleur, fontSize = taille.sp, fontWeight = if (gras) FontWeight.Bold else FontWeight.Normal)
}

@Composable
private fun Connexion() {
  val c = LocalContext.current.applicationContext
  val portee = rememberCoroutineScope()
  var demande by remember { mutableStateOf(false) }
  val demander: () -> Unit = {
    portee.launch { demande = withContext(Dispatchers.IO) { Tournee.demanderConnexion(c) } }
  }
  LaunchedEffect(Unit) { demander() }
  Liste {
    item { Ligne("Connecter la montre", taille = 16, gras = true) }
    item { Ligne("Sur le téléphone, ouvrez SPM, puis Paramètres et « Connecter la montre ».", DOUX, 12) }
    item { Bouton("Demander au téléphone", plein = true, onClick = demander) }
    if (demande) item { Ligne("Demande envoyée.", DOUX, 12) }
    Tournee.erreur?.let { e -> item { Ligne(e, ALERTE, 12) } }
  }
}

@Composable
private fun ListeTournee(ouvrir: (String) -> Unit, materiel: () -> Unit) {
  val c = LocalContext.current.applicationContext
  val portee = rememberCoroutineScope()
  val d = Tournee.donnees
  val jours = d?.rdvs.orEmpty().filter { it.fin > System.currentTimeMillis() }.groupBy { titreJour(it.debut) }
  Liste {
    item { Ligne(d?.pour ?: "Tournée", taille = 16, gras = true) }
    if (jours.isEmpty()) item { Ligne("Aucune intervention prévue", DOUX) }
    for ((jour, rdvs) in jours) {
      item { Ligne(jour, DOUX, 12) }
      for (r in rdvs) item {
        Carte(onClick = { ouvrir(r.id) }) {
          Ligne(if (r.enCours) "${r.heure} · En cours" else r.heure, taille = 16, gras = true)
          Ligne(r.qui.ifEmpty { r.titre })
          Ligne(r.lieu, DOUX, 12)
          if (d?.bureau == true) Ligne(r.techs, DOUX, 12)
          Ligne(r.materiel, if (r.ton == "danger") ALERTE else DOUX, 11)
        }
      }
    }
    item { Bouton("Matériel (${d?.materiel?.size ?: 0})", onClick = materiel) }
    item { Bouton("Actualiser") { portee.launch(Dispatchers.IO) { Tournee.rafraichir(c) } } }
    Tournee.erreur?.let { e -> item { Ligne(e, ALERTE, 12) } }
    item { Bouton("Déconnecter la montre") { portee.launch(Dispatchers.IO) { Tournee.deconnecter(c) } } }
  }
}

/** Ouvre Plans, Téléphone ou Messages de la montre : rien ne part sans un appui là-bas */
private fun lancer(c: Context, action: String, uri: String): Boolean = runCatching {
  c.startActivity(Intent(action, Uri.parse(uri)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
}.isSuccess

@Composable
private fun Fiche(r: Rdv) {
  val c = LocalContext.current.applicationContext
  val portee = rememberCoroutineScope()
  var confirmer by remember { mutableStateOf<String?>(null) }
  var envoi by remember { mutableStateOf(false) }
  var message by remember { mutableStateOf<String?>(null) }
  val ouvrir = { action: String, uri: String ->
    if (!lancer(c, action, uri)) message = "Impossible sur cette montre."
  }
  Liste {
    item { Ligne(r.titre, taille = 16, gras = true) }
    item { Ligne("${titreJour(r.debut)} à ${r.heure}", DOUX, 12) }
    item {
      Carte {
        Ligne(r.qui, gras = true)
        Ligne(r.lieu)
        Ligne(r.adresse, DOUX, 12)
        Ligne(r.objet, taille = 12)
        Ligne(r.techs, DOUX, 12)
        Ligne(r.materiel, if (r.ton == "danger") ALERTE else DOUX, 12)
      }
    }
    if (r.adresse.isNotEmpty()) item {
      Bouton("Y aller", plein = true) { ouvrir(Intent.ACTION_VIEW, "geo:0,0?q=${Uri.encode(r.adresse)}") }
    }
    if (r.telephone.isNotEmpty()) item {
      Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        Bouton("Appeler", modifier = Modifier.weight(1f)) { ouvrir(Intent.ACTION_DIAL, "tel:${Uri.encode(r.telephone, "+")}") }
        Bouton("SMS", modifier = Modifier.weight(1f)) { ouvrir(Intent.ACTION_SENDTO, "smsto:${Uri.encode(r.telephone, "+")}") }
      }
    }
    if (r.codes.isNotEmpty() || r.notes.isNotEmpty()) item {
      Carte {
        Ligne("Accès", taille = 12, gras = true)
        for (k in r.codes) {
          Ligne(k.label, DOUX, 11)
          Ligne(k.code, taille = 20, gras = true)
        }
        for (n in r.notes) Ligne(n, taille = 12)
      }
    }
    val type = if (r.peutCommencer) "commencer" else if (r.peutTerminer) "terminer" else null
    if (type != null) {
      val titre = if (type == "commencer") "Je commence" else "Terminé"
      if (confirmer != type) item { Bouton(titre) { confirmer = type } }
      else {
        item {
          Bouton("Confirmer : $titre", plein = true) {
            confirmer = null
            envoi = true
            portee.launch {
              message = withContext(Dispatchers.IO) {
                Tournee.agir(c, JSONObject().put("type", type).put("bonId", r.bonId))
              }
              envoi = false
            }
          }
        }
        item { Bouton("Annuler") { confirmer = null } }
      }
    }
    if (envoi) item { Ligne("Envoi…", DOUX) }
    message?.let { m -> item { Ligne(m, ALERTE, 12) } }
  }
}

@Composable
private fun ListeMateriel() {
  val c = LocalContext.current.applicationContext
  val portee = rememberCoroutineScope()
  var aConfirmer by remember { mutableStateOf<String?>(null) }
  var message by remember { mutableStateOf<String?>(null) }
  val liste = Tournee.donnees?.materiel.orEmpty()
  Liste {
    item { Ligne("Matériel", taille = 16, gras = true) }
    if (liste.isEmpty()) item { Ligne("Rien à récupérer", DOUX) }
    for (m in liste) {
      item {
        Carte {
          Ligne(m.quoi, gras = true)
          Ligne("Chez ${m.chez}", taille = 12)
          Ligne(m.pour, DOUX, 11)
        }
      }
      if (m.peutRecuperer) item {
        val confirme = aConfirmer == m.id
        Bouton(if (confirme) "Confirmer : récupéré par moi" else "Récupéré", plein = confirme) {
          if (!confirme) aConfirmer = m.id
          else {
            aConfirmer = null
            portee.launch {
              message = withContext(Dispatchers.IO) {
                Tournee.agir(c, JSONObject().put("type", "recuperer").put("commandeId", m.id))
              }
            }
          }
        }
      }
    }
    message?.let { e -> item { Ligne(e, ALERTE, 12) } }
  }
}
