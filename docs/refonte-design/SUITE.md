# Refonte du 22/12 : ce qui est fait, ce qui reste

Pour l’agent qui reprend. **À mettre à jour à chaque changement** (demande de Ludwig, 22/12). Demandes de Ludwig et consignes : `INSTRUCTIONS.md`, `DESIGN.md`, `CLAUDE.md`.
Branche de travail : `claude/laughing-ptolemy-zm7d8h`. Ludwig demande de tout pousser sur `main` une fois fini
(relecture de sécurité avant chaque envoi ; `main` publie la démo et Firebase).

## Fait

- Style verre sans couleur, fond d'écran au choix, « Documents », bouton SMS, nouveau logo, tous les écrans.
- Écrans larges (≥ 600 px : iPhone Duo ouvert, Mac, ordinateur) : barre latérale, liste des bons + fiche.
  Liste seule en dessous ; la saisie reste quand on plie (essayé dans la démo web).
- Widgets iPhone ; Apple Watch (`app/targets/`).
- Android (style Android en verre, Apple garde le sien) : widgets, montre Wear OS (`app/montre-wear/`),
  Android TV (`app/tele-android/`). Ajoutés au projet par `app/plugins/with-wear.js`.
- Apple TV (`app/appletv/`) ; télé du bureau côté serveur (`functions/src/tv`) et réglage « Télé du bureau ».
- Guides PDF, `DEPLOIEMENT.md`, `DESIGN.md`, `PRODUCT.md`.
- CI `.github/workflows/apple-tv.yml` : compile l'Apple TV et vérifie le Swift de la montre à chaque
  modification du code Apple. Apple TV : compile. Montre : première vérification en échec
  (`Session.swift`), corrigée dans `e8e00af`.

## À faire

1. Vérifier que le dernier passage de « Apple TV et Watch (compilation) » est vert ; sinon corriger.
2. S'il ne l'est pas encore sur `main` : avancer `main` sur la branche.

## Pas vérifié (Ludwig teste sur ses appareils)

- iPhone réel (SMS, widgets), Apple Watch, Wear OS, Apple TV, Android TV : jamais essayés sur un appareil.
  Les captures Wear OS et Android TV viennent d'un outil de test (Robolectric), pas d'un émulateur.
- iPhone Duo : tailles estimées (466 × 678 et 669 × 951), pas vérifiées dans le simulateur Xcode.
- Le code Swift des widgets iPhone du module `spm-montre` (iOS) n'est pas couvert par la CI.

## À la mise en service (pas du code)

- Variable de dépôt `SPM_URL` (sans elle « Logiciel Windows » échoue, comme avant la refonte).
- Google Play : facteurs de forme Wear OS et Android TV ; `EXPO_PUBLIC_FIREBASE_PROJECT_ID` dans EAS
  (l'appli Android TV en a besoin). Guide Ludwig, partie N.

## Changement de comportement à connaître

Agenda sur téléphone en portrait : une liste ; on ne touche plus une heure libre pour créer un
rendez-vous (bouton « + »). Grille à une colonne par technicien en paysage et sur écran large.
