// Ouvre l'appli SPM si le serveur répond ; sinon, message « pas de connexion »
// et nouvel essai toutes les 15 secondes (ou avec le bouton).
(function () {
  var adresse = window.__SPM_ADRESSE;
  var etat = document.getElementById("etat");
  var bouton = document.getElementById("reessayer");
  var minuterie = null;

  function horsLigne() {
    etat.textContent =
      "Pas de connexion à internet. Le logiciel SPM a besoin d'internet pour s'ouvrir. Nouvel essai dans quelques secondes.";
    bouton.hidden = false;
    clearTimeout(minuterie);
    minuterie = setTimeout(essayer, 15000);
  }

  function essayer() {
    if (typeof adresse !== "string" || adresse.indexOf("https://") !== 0) {
      etat.textContent = "Adresse de l'appli manquante : prévenir Ludwig.";
      return;
    }
    etat.textContent = "Ouverture…";
    bouton.hidden = true;
    var fin = new AbortController();
    var delai = setTimeout(function () { fin.abort(); }, 10000);
    fetch(adresse, { mode: "no-cors", cache: "no-store", signal: fin.signal })
      .then(function () { clearTimeout(delai); window.location.replace(adresse); })
      .catch(function () { clearTimeout(delai); horsLigne(); });
  }

  bouton.addEventListener("click", essayer);
  window.addEventListener("online", essayer);
  essayer();
})();
