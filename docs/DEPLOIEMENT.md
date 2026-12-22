# Mise en service de l'application — liste dans l'ordre

À suivre étape par étape, le jour où l'on déploie. Ne jamais écrire dans ce
dépôt une clé, un mot de passe, un numéro ou une donnée réelle : tout ce qui est
secret se saisit dans la console Firebase, la console Apple ou EAS, jamais ici.

## 1. Projet Firebase « spm-bons »

1. Vérifier que le projet `spm-bons` existe (fichier `.firebaserc`) et qu'il est
   en formule Blaze (obligatoire pour les fonctions du serveur).
2. Activer : Authentication (e-mail + mot de passe), Firestore (région Europe),
   Storage, Functions (région `europe-west1`). Authentication → Paramètres → Actions des
   utilisateurs : décocher « Activer la création (inscription) » (comptes créés par « Équipe »
   ou `bootstrap-admin.ts` seulement ; ce script refuse un compte créé hors de l'appli).
3. Ajouter les applications iOS (`fr.spm.bons`), Android (`fr.spm.bons`) et Web.
4. Remplir `app/.env` à partir de `app/.env.example` (les six valeurs
   `EXPO_PUBLIC_FIREBASE_*`). Ce fichier reste sur l'ordinateur, il n'est pas
   enregistré dans le dépôt (ignoré par git) : pour les builds EAS, mettre les mêmes
   valeurs dans EAS (`eas env:create --environment production`, visibilité « plain text »).
5. Si la clé d'API est restreinte, autoriser aussi les identifiants
   `fr.spm.bons.watchkitapp` (montre) et le site web.

## 2. Réglages et secrets des fonctions du serveur

1. Secrets : `firebase functions:secrets:set SMTP_USER` puis `SMTP_PASSWORD`
   (compte d'envoi des e-mails d'invitation).
2. Paramètres (demandés au premier déploiement) : `SMTP_HOST`, `SMTP_PORT`,
   `MAIL_FROM`, `APP_LOGIN_URL`, `DRIVE_ROOT_FOLDER_ID`, `SUIVI_SHEET_ID`.
3. Google Drive : créer le Drive partagé « SPM Interventions » et la feuille
   « Suivi SPM », puis les partager avec le compte de service des fonctions.
4. IAM : donner au compte de service des fonctions le rôle « Créateur de jetons
   du compte de service » (nécessaire à la connexion de la montre).
5. Connecteur Claude : paramètres `SPM_WEB_API_KEY`, `CONNECTEUR_URL`, `CONNECTEUR_PAGE`,
   règle TTL Firestore sur `supprimeLe` pour `connecteurClients`, `connecteurCodes`,
   `connecteurJetons` et `connecteurEssais` ; voir `docs/connecteur-claude.md`.
6. Plantages (Ludwig seul) : règle TTL Firestore sur `supprimeLe` pour `plantages` et
   `plantagesAvis` ; accès de Ludwig : `npx -y tsx scripts/voit-plantages.ts <email> --project <id>`
   (depuis `functions/`, claim `voitPlantages`), puis se reconnecter dans l'appli.

## 3. Publication du serveur

Depuis la racine du dépôt :

1. `node functions/scripts/partage.js` (recopie le code partagé avec l'appli),
   puis `npm --prefix functions test`.
2. `firebase deploy --only firestore:rules,firestore:indexes,storage`
3. `firebase deploy --only functions,hosting` (Hosting porte les adresses du connecteur Claude ;
   le site est reconstruit avant l'envoi par `npm --prefix app run build:web`, version normale).
   `genererPdfDocument` (2 Go) fabrique le PDF officiel des attestations et devis terminés
   (200 par jour au plus, 40 par personne) ; poser une alerte de budget à 5 €/mois (guide Ludwig).
   Deux fonctions sont déclenchées par Storage ou par la base (`onReportFileFinalized` : PDF et
   photos d'un document copiés dans Drive dès leur arrivée ; `onAbsencePriveEcrite` : arrêt de
   travail effacé de Storage quand l'absence est supprimée ou l'arrêt retiré). Au premier
   déploiement d'un déclencheur Storage, Firebase peut demander d'accorder un rôle à l'agent
   de service Storage : accepter (sinon relancer le déploiement quelques minutes plus tard).
   Fonctions de notifications push : `notifierHeures`, `notifierEvenement`, `notifierAbsence`,
   `notifierDocument`, `rappelHeures` (vendredi 17 h), `alerteSauvegardes` (8 h), en plus des
   notifications existantes ; aucun réglage à faire (partie K du guide). Si `notifierBon` était
   déjà en ligne et que le déploiement refuse le changement de déclencheur (il dit maintenant
   qui a écrit) : `firebase functions:delete notifierBon --region europe-west1`, puis redéployer.
4. Vérifier dans la console que les index Firestore sont tous « Activés » (dont
   `expenses` auteur + date de création, et `reports` auteur + statut + date de création
   pour le rappel du soir).

## 4. Sauvegardes

1. Sauvegardes en ligne et copies de secours : `scripts/sauvegardes.sh <projet>`
   (voir `docs/SAUVEGARDES.md`). Le script pose aussi la règle de cycle de vie du
   bucket des fichiers : les envois temporaires `uploads/` (lecture d'un PDF de bon)
   sont effacés après 7 jours, et ne sont pas copiés dans le bucket de secours.
   Vérifier : `gcloud storage buckets describe gs://<bucket> --format="default(lifecycle_config)"`.
2. Copie chiffrée de nuit sur l'ordinateur du bureau et le disque externe :
   `sauvegarde-locale/README.md`.
   La fonction `exportComptes` copie chaque nuit les comptes de connexion dans le bucket de
   secours (`comptes/`) ; le script lui donne les droits (étape 9). Noter au coffre, sur
   papier, les **paramètres de hachage des mots de passe** (console Firebase →
   Authentication → Utilisateurs → ⋮ → « Paramètres de hachage du mot de passe ») : sans eux
   la copie des comptes ne peut pas être réimportée. Jamais dans le dépôt.
3. Premier essai de restauration : `scripts/essai-restauration.sh <projet>`, puis un par mois
   (base, copie de secours, comptes et un échantillon de fichiers).
4. Vérifier l'écran « Sauvegardes » de l'appli : tout en vert.

## 5. Comptes et données de départ

1. Créer le compte du patron (admin) et lui donner le rôle par la fonction
   prévue.
2. Créer les comptes depuis l'appli (Paramètres → Équipe, `inviteUser`) : Samantha, Justine,
   Ludwig, Romain. Puis `updateUser` : Samantha `role: admin` + `afficheSecretaire: true`
   (droits admin cachés). Réglage des autres comptes : voir les consignes de Claude.
   Console Firebase → Authentication → Modèles : langue française (réinitialisation, validation
   et modification de l'adresse e-mail). Fonctions `motDePasseTemporaire`, `motDePasseChoisi`,
   `majMonEmail` déployées avec les autres.
3. Le patron saisit dans l'appli : paramètres de l'entreprise, cachet, BPU.
   Il règle aussi le prochain n° de devis (Paramètres, « Numérotation des devis »),
   celui qui suit le dernier devis fait avant l'appli : sans ce réglage, aucun devis
   ne reçoit de numéro.
4. Importer l'Annuaire SPM avec le script d'import, depuis la copie privée
   (jamais par le dépôt).

## 6. Compte développeur Apple

Choix de Ludwig (17/12) : **son propre compte** développeur Apple et son compte
Google Play, pas de compte au nom de SPM. L'appli n'est pas publiée dans les
magasins : installation interne seulement (5 personnes).

1. Mettre l'identifiant d'équipe du compte de Ludwig dans `app.json`
   (`ios.appleTeamId`).
2. Créer les identifiants : `fr.spm.bons`, celui des widgets,
   `fr.spm.bons.watchkitapp` et `fr.spm.bons.watchkitapp.cadran`.
3. Créer les App Groups : celui des widgets et `group.fr.spm.bons.montre`.
4. Demander à Apple le droit CarPlay « Driving Task ». Quand il est accordé,
   passer `entitlement` à `true` dans `app.json` (module `with-carplay`).

## 7. Compte Google Play

Créer la fiche de l'appli `fr.spm.bons` dans la console Google Play de Ludwig,
piste **test interne** seulement (testeurs par adresse Gmail).

## 8. Construction des applis (EAS)

1. `cd app && eas init` (relie le projet Expo).
2. Identifiants des notifications push (Apple et Firebase) dans EAS.
3. `eas build --profile production --platform ios` (iPhone, widgets, montre,
   CarPlay) et `--platform android`.
4. Premier build : vérifier que le code Swift se compile (montre, cadran,
   CarPlay, module SpmMontre) — il n'a jamais pu être compilé ici.

### Voiture (CarPlay et Android Auto)

- CarPlay : dans l'appli iPhone, sans effet tant qu'Apple n'a pas accordé le droit (section 6, point 4).
- Android Auto : dans l'appli Android (`app/modules/spm-voiture`), rien à construire en plus. Dans Google Play Console, ajouter le facteur de forme **Android Auto** (Paramètres avancés › Facteurs de forme) et rester sur la piste de **test interne** (pas d'examen « voiture » ; une publication ouverte en demanderait un et pourrait être refusée).
- Essai : ouvrir SPM sur le téléphone, puis brancher la voiture. La voiture montre ce que l'appli a préparé à sa dernière ouverture.

### Montre Android et télés

- Wear OS : `eas build --profile montre --platform android` ; Android TV : `eas build --profile tele --platform android` (avec `EXPO_PUBLIC_FIREBASE_PROJECT_ID` dans EAS). Dans Google Play Console, activer les facteurs de forme Wear OS et Android TV, puis la piste de test interne de chacun.
- Apple TV (`app/appletv/`, sur un Mac) : `SPM_PROJET=<projet> xcodegen generate`, puis Xcode. Le workflow GitHub « Apple TV, Watch et CarPlay (compilation) » vérifie que le code compile à chaque modification.
- Association d'une télé : Paramètres › « Télé du bureau » (administrateurs). Partie N du guide Ludwig.

## 9. Installation et essais sur appareils réels

iPhone et montre : distribution interne EAS (`eas device:create` pour chaque
appareil, puis `eas build --profile equipe --platform ios`, valable 1 an). Android : test interne Google Play.

Connexion, bons, photos, hors connexion, notifications, widgets, connexion de
la montre puis usage sans iPhone (Wi-Fi ou cellulaire), complication, Android Auto,
CarPlay si le droit est accordé (bouton « Appeler » compris).

## 10. Mise en ligne

1. Version web : `npx expo export -p web` puis hébergement (adresse
   `APP_LOGIN_URL`, par défaut `spm-bons.web.app`).
2. Pas de publication dans l'App Store ni sur Google Play (installation
   interne, voir 9). Android : `eas build --profile production --platform android` puis
   `eas submit` (piste `internal`, réglée dans `eas.json`).

## 11. Ordinateurs (Mac et Windows)

- **Mac** (puce Apple seulement) : l'appli iPhone elle-même. Enregistrer le Mac
  avec `eas device:create` (UDID de provisionnement, Rapport système › Matériel),
  refaire `eas build --profile equipe --platform ios`, installer par le lien.
- **Windows** : logiciel Tauri `bureau/` (fenêtre qui ouvre l'appli en service,
  adresse `SPM_URL` fixée à la fabrication, obligatoire, sans défaut ;
  toute autre adresse s'ouvre dans le navigateur ; aucune permission Tauri).
  Fabriqué par `.github/workflows/logiciel-windows.yml` (artefact
  `logiciel-windows`, installateur NSIS par utilisateur). Variable du dépôt
  `SPM_URL` = adresse du site Hosting, à créer avant la première fabrication. Pas encore signé
  (SmartScreen : « Exécuter quand même »).
