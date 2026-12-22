---
name: design-voiture
description: Concevoir ou modifier les écrans CarPlay et Android Auto de SPM (contenu des listes et fiches, libellés, ce qui est permis). Utiliser avant tout changement dans app/plugins/carplay ou app/modules/spm-voiture.
---

# Écrans de voiture SPM

Écrit dans le projet le 22/12 : aucun skill fiable n'existait (1 installation chacun sur skills.sh).

## Ce qui est imposé
- Des modèles fournis par Apple et Google seulement (liste, fiche). Ni couleurs, ni police, ni
  fond « Liquid Glass », ni clavier, ni formulaire, ni signature, ni document à lire.
- Apple : catégorie « Driving Task », droit à demander à Apple ; 2 écrans de profondeur
  (3 à partir d'iOS 26.4) ; 3 boutons au plus sur une fiche.
- Google : catégorie « point d'intérêt » (POI) ; une tâche en 5 écrans au plus ; pas d'animation
  ni de texte défilant ; 2 boutons sur une fiche ; nombre de lignes donné par `ConstraintManager`.
- Sources : [CarPlay Developer Guide](https://developer.apple.com/download/files/CarPlay-Developer-Guide.pdf),
  [qualité des applis voiture](https://developer.android.com/docs/quality-guidelines/car-app-quality),
  [POI](https://developer.android.com/training/cars/apps/poi). Relire avant d'ajouter un écran.

## Règles SPM
- Mêmes mots sur les deux : « Tournée », « Matériel », « Y aller », « Appeler »,
  « Ouvrez SPM sur le téléphone », « Aucune intervention prévue », « Rien à récupérer ».
- Ligne : « 08:30 · nom » puis « résidence · ville », puis l'état du matériel. Groupée par jour.
- Le téléphone ne s'affiche jamais (bouton seulement, rangé à part des données des widgets).
  Jamais de code d'accès ni de prix.
- Lecture seule : aucune écriture dans les données depuis la voiture.
- Vérifier : `:spm-voiture:testDebugUnitTest` (Android) et le workflow GitHub qui compile le Swift.
