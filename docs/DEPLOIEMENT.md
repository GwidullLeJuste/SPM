# Mise en service de l'application — liste dans l'ordre

À suivre étape par étape, le jour où l'on déploie. Ne jamais écrire dans ce
dépôt une clé, un mot de passe, un numéro ou une donnée réelle : tout ce qui est
secret se saisit dans la console Firebase, la console Apple ou EAS, jamais ici.

## 1. Projet Firebase « spm-bons »

1. Vérifier que le projet `spm-bons` existe (fichier `.firebaserc`) et qu'il est
   en formule Blaze (obligatoire pour les fonctions du serveur).
2. Activer : Authentication (e-mail + mot de passe), Firestore (région Europe),
   Storage, Functions (région `europe-west1`).
3. Ajouter les applications iOS (`fr.spm.bons`), Android (`fr.spm.bons`) et Web.
4. Remplir `app/.env` à partir de `app/.env.example` (les six valeurs
   `EXPO_PUBLIC_FIREBASE_*`). Ce fichier reste sur l'ordinateur, il n'est pas
   enregistré dans le dépôt.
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
   règle TTL Firestore sur `supprimeLe` ; voir `docs/connecteur-claude.md`.

## 3. Publication du serveur

Depuis la racine du dépôt :

1. `node functions/scripts/partage.js` (recopie le code partagé avec l'appli),
   puis `npm --prefix functions test`.
2. `firebase deploy --only firestore:rules,firestore:indexes,storage`
3. `firebase deploy --only functions,hosting` (Hosting porte les adresses du connecteur Claude)
   Fonctions de notifications push : `notifierHeures`, `notifierEvenement`, `notifierAbsence`,
   `notifierDocument`, `rappelHeures` (vendredi 17 h), `alerteSauvegardes` (8 h), en plus des
   notifications existantes ; aucun réglage à faire (partie K du guide). Si `notifierBon` était
   déjà en ligne et que le déploiement refuse le changement de déclencheur (il dit maintenant
   qui a écrit) : `firebase functions:delete notifierBon --region europe-west1`, puis redéployer.
4. Vérifier dans la console que les index Firestore sont tous « Activés ».

## 4. Sauvegardes

1. Sauvegardes en ligne et copies de secours : `scripts/sauvegardes.sh <projet>`
   (voir `docs/SAUVEGARDES.md`).
2. Copie chiffrée de nuit sur l'ordinateur du bureau et le disque externe :
   `sauvegarde-locale/README.md`.
3. Premier essai de restauration : `scripts/essai-restauration.sh <projet>`, puis un par mois.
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

1. Inscrire SPM au programme développeur Apple ; mettre l'identifiant d'équipe
   dans `app.json` (`ios.appleTeamId`).
2. Créer les identifiants : `fr.spm.bons`, celui des widgets,
   `fr.spm.bons.watchkitapp` et `fr.spm.bons.watchkitapp.cadran`.
3. Créer les App Groups : celui des widgets et `group.fr.spm.bons.montre`.
4. Demander à Apple le droit CarPlay « Driving Task ». Quand il est accordé,
   passer `entitlement` à `true` dans `app.json` (module `with-carplay`).

## 7. Compte Google Play

Créer la fiche de l'appli `fr.spm.bons` dans la console Google Play.

## 8. Construction des applis (EAS)

1. `cd app && eas init` (relie le projet Expo).
2. Identifiants des notifications push (Apple et Firebase) dans EAS.
3. `eas build --profile production --platform ios` (iPhone, widgets, montre,
   CarPlay) et `--platform android`.
4. Premier build : vérifier que le code Swift se compile (montre, cadran,
   CarPlay, module SpmMontre) — il n'a jamais pu être compilé ici.

## 9. Essais sur appareils réels (TestFlight / test interne)

Connexion, bons, photos, hors connexion, notifications, widgets, connexion de
la montre puis usage sans iPhone (Wi-Fi ou cellulaire), complication, CarPlay
si le droit est accordé.

## 10. Mise en ligne

1. Version web : `npx expo export -p web` puis hébergement (adresse
   `APP_LOGIN_URL`, par défaut `spm-bons.web.app`).
2. `eas submit` vers l'App Store et Google Play, avec fiches, captures (données
   inventées uniquement) et politique de confidentialité.
