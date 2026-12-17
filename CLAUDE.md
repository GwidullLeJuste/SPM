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
- Après **chaque modification** du code (appli, fonctions, règles), lancer le skill
  `security-review` sur les changements et corriger ce qu'il trouve avant de commiter.

## Firebase (serveur) — règle de Ludwig

- **Toute modification liée à Firebase** (services, régions, réglages, secrets, droits,
  sauvegardes, coûts, étapes de mise en place) : la noter ici, **mettre à jour le guide PDF**
  et le renvoyer à Ludwig dans le fil.
- Guide : source `docs/guide-firebase/guide.html` (aucun secret), rendu en PDF avec
  `node docs/guide-firebase/render.js "$PWD/docs/guide-firebase/guide.html" <sortie.pdf>`
  (Playwright), déposé dans `/mnt/project-files/guides/mise-en-place-firebase.pdf`.
- Mise en service réelle : `docs/DEPLOIEMENT.md`. Le compte Google de l'appli est un
  **compte neuf dédié** créé par la secrétaire (pas son compte actuel, qui garde l'Excel et
  les BT dans Drive). Projet Firebase en forfait Blaze, base et stockage en `europe-west1`.
- Sauvegardes (`docs/SAUVEGARDES.md`) : 3 copies à 2 endroits — Google Belgique (base chaque
  nuit 30 j + dimanche 14 sem., retour à la minute 7 j, corbeille fichiers 30 j), secours
  Google Pays-Bas `europe-west4` (buckets `<projet>-secours-base` et `-secours-fichiers`,
  rétention 30 j ; exports de la base effacés après 30 j ; `-secours-fichiers` = copie des
  fichiers en service, jamais écrasée, **sans** règle d'effacement par âge ni versionnage,
  incompatible avec la rétention), copie chiffrée de nuit sur l'ordinateur du bureau + disque
  externe (`sauvegarde-locale/`, recopie aussi `comptes/`). Comptes Firebase Auth : fonction
  `exportComptes` (chaque nuit 1 h 45) → `<projet>-secours-base/comptes/<date>.json` au format
  `firebase auth:import` (rôle `firebaseauth.viewer` + dépôt limité à `comptes/` pour le compte
  du serveur, posés par `scripts/sauvegardes.sh` étape 9) ; paramètres de hachage au coffre,
  jamais dans le dépôt. Mise en place : `scripts/sauvegardes.sh`, essai mensuel :
  `scripts/essai-restauration.sh` (base, export de secours dans une base séparée, comptes,
  échantillon de fichiers). Écran « Sauvegardes » (patron, modèle « résumé ») lu par
  la fonction `etatSauvegardes`. Rien n'est gardé sur les téléphones.
- Reprise des données actuelles (Excel + BT du Drive) : partie G du guide ; le script
  d'import reste à écrire quand l'Excel sera disponible, en local, jamais via le dépôt.
- Connecteur Claude (`docs/connecteur-claude.md`, partie H du guide) : fonctions `connecteur`
  (serveur MCP + connexion OAuth) et `connecteurCouper`, « rewrites » Hosting `/mcp`,
  `/oauth/**`, `/.well-known/oauth-*` (déployer Hosting aussi), collections fermées
  `connecteurClients/Codes/Jetons/Essais` (règle TTL sur `supprimeLe`), paramètres
  `SPM_WEB_API_KEY`, `CONNECTEUR_URL`, `CONNECTEUR_PAGE`. Les outils passent par l'Admin SDK :
  toute nouvelle écriture doit vérifier les droits dans `functions/src/connecteur/outils.ts`
  comme `firestore.rules`. TTL `supprimeLe` aussi sur `connecteurClients` (client inutilisé
  30 j, repoussé à chaque jeton) ; `/oauth/register` limité (10/h par IP, 100/h en tout) ;
  mot de passe : 5 essais / 15 min par e-mail + IP, 30 par e-mail (`oauth.ts`).
- Sécurité (16/12) : `hasRole()`/`isAdmin()`/… des règles Firestore relisent `users/{uid}`
  (`active` != false, `role` et `droitsSecretaire` = ceux du jeton) ; `updateUser` révoque les
  sessions sur désactivation ou changement de rôle/droits. Motif, notes et arrêt d'une absence :
  collection `absencesPrive/{id}` (bureau + la personne ; `absences/{id}` n'a plus ni motif ni
  notes ; données déjà en base à migrer si l'appli tournait). Arrêt de travail effacé de
  Storage par la fonction `onAbsencePriveEcrite` (absence supprimée, arrêt retiré ou
  remplacé) ; changer la personne d'une absence avec arrêt est bloqué dans l'appli. Chemins Storage suivis par le
  serveur (connecteur, Drive) filtrés par `functions/src/shared/chemins.ts`. Bucket : règle de
  cycle de vie `uploads/` effacé après 7 j (posée par `scripts/sauvegardes.sh`).
- Copie Drive (17/12) : fonction Storage `onReportFileFinalized` (PDF / photo `reports/{id}/…`
  arrivé après le document → copié à son arrivée ; le PDF est écrit par l'appli téléphone à
  l'export, `pdfPath`). Création des dossiers Drive réservée dans `driveVerrous/{empreinte}`
  (collection fermée, transaction) ; fichiers copiés marqués `appProperties.spmCle` (pas de
  doublon après une relance). Photos nommées `<Type>_<date>_<id doc>_<empreinte du chemin>.jpg`.
- Index (17/12) : `expenses` (authorId, createdAt desc) ; `reports` (authorId, status,
  createdAt) pour `rappelDuSoir`, qui ne compte que les brouillons des 12 derniers mois.
- Modifications en même temps (`app/src/lib/conflits.ts`) : seuls les champs changés partent,
  avec leur valeur d'avant (`garde`) ; au serveur, une **transaction** Firestore n'écrase pas
  un champ changé ailleurs entre-temps (file hors ligne `services/file-envoi.ts`). Fiche
  ouverte : fusion en direct, et si le même champ a changé des deux côtés, la personne
  choisit (`components/conflit-sheet.tsx`). Version perdue gardée dans
  `reports/{id}/versions` avec `motif: "conflit"`. Connecteur : `version` (updatedAt) donnée
  par l'aperçu et vérifiée en transaction à l'écriture. Aucun réglage Firebase à faire.
  Nouveau bon avec n° : id `bt-<bailleur>-<n°>` (`idDuBon`), créé en transaction seulement
  s'il n'existe pas (pas de doublon). Modification refusée par le serveur : gardée sur le
  téléphone (`file-refusee`), montrée à la réouverture du document (renvoyer / effacer).
- Hosting (17/12) : en-têtes `X-Content-Type-Options: nosniff` et `X-Frame-Options: DENY` sur
  tout le site (`firebase.json`, partie B étape 10 du guide). Appli Android : `allowBackup` à
  false (les données gardées hors ligne ne partent pas dans la sauvegarde Google du téléphone).
- Hosting (17/12) : `predeploy` reconstruit le site (`npm --prefix app run build:web`, jamais la
  démo), en-têtes `nosniff`, `X-Frame-Options: DENY`, `Cache-Control: no-cache`. `app/.env`
  ignoré par git : valeurs `EXPO_PUBLIC_FIREBASE_*` dans EAS (`eas env`) pour les builds.
- Volume (16/12) : l'appli ne charge en direct que 12 mois de bons et de documents
  (`createdAt >= debutEnDirect()`, `app/src/lib/archives.ts`) + les bons encore ouverts ;
  le reste se lit à la demande (« Chercher dans les archives », n° de bon ou locataire
  seulement). Index existants suffisants. **Reprise de l'Excel : mettre `createdAt` à la
  vraie date du BT**, sinon tout paraît récent pendant un an.
