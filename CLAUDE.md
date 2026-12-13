# Consignes pour Claude (projet SPM)

## Toujours proposer et demander avant de trancher

- Pour tout changement visuel (mise en page, taille des lignes, couleurs, icônes…) :
  proposer **plusieurs variantes (2 à 4)**, chacune avec **une capture d'écran**
  (démo web, téléphone ~390 px de large), avant de garder la version finale.
- Poser des questions à Ludwig quand un choix lui revient (quoi garder, quoi masquer,
  sur quels écrans appliquer le changement…), avec une variante recommandée en premier.
- La démo en ligne est sur GitHub Pages (https://gwidulllejuste.github.io/SPM/), publiée par
  `.github/workflows/demo-pages.yml` à chaque mise à jour de `main`. L'ancien artefact
  « SPM Bons – démo » est supprimé : ne plus créer ni publier d'artefact de démo.

## Projet

- Application Expo dans `app/` (voir `app/AGENTS.md`).
- Avant de terminer : `npx tsc --noEmit` et `npx expo lint` dans `app/`.
