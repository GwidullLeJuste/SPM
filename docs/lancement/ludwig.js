// Page de lancement de Ludwig. Reprend le guide PDF « Ludwig » (docs/guide-mise-en-place/ludwig.html) et docs/DEPLOIEMENT.md.
module.exports = ({ cmd, liste, dl }) => ({
  cle: 'spm-lancement-ludwig',
  resume: 'Liste d’étapes à cocher pour mettre en service l’application SPM : serveur Firebase, sauvegardes, comptes, téléphones, essais, reprise des données, bascule. Commandes à copier et barre d’avancement. Guide de lancement, checklist technique.',
  titre: 'Lancement de l’appli SPM, Ludwig',
  h1: 'Mettre l’appli SPM en service',
  chapeau: 'Tout ce qu’il y a à faire, dans l’ordre, du projet Firebase vide jusqu’au jour de la bascule. Compte une demi-journée pour le serveur, puis les téléphones et la reprise des données.',
  planTitre: 'Le chemin jusqu’au lancement',
  planIntro: `<p>« Claude » : il le fait sur ton ordinateur, tu regardes et tu valides. « Toi » : personne d’autre ne peut le faire.</p>
<div class="js"><label class="champ" for="projet">Identifiant du projet Firebase</label><input id="projet" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="spm-bons"><p style="margin-top:8px">Tape-le ici : il se met tout seul dans les commandes et les adresses de la page.</p></div>`,
  parties: [
    {
      id: 'recevoir', titre: 'Recevoir le nécessaire', duree: 'secrétaire, environ 45 min',
      intro: 'La secrétaire a sa propre page. Sans les trois premiers points, rien ne peut commencer. Les trois derniers servent seulement à la reprise des données.',
      avant: `${liste('a', ['Identifiant exact du projet', 'Forfait Blaze actif et alerte de budget à 10 € par mois', 'Invitation au projet (rôle Propriétaire), acceptée', 'Adresse d’envoi des mails et son mot de passe d’application, en main propre', 'Si Workspace : Drive partagé « SPM Interventions » et feuille « Suivi SPM » vide', 'Disque dur externe de 2 To', 'Accès en lecture à l’Excel et au dossier des BT', 'Fichier .mbox des attestations Kizeo (clé USB)', 'Lien iCal de FamilyWall, en privé'])}
<div class="stop"><p><b>Jamais de mot de passe ni de clé</b> dans le chat avec Claude, par mail ou dans le dépôt GitHub. Validation en deux étapes sur chaque compte Google utilisé.</p></div>`,
    },
    {
      id: 'serveur', titre: 'Préparer le serveur', duree: 'environ 1 h',
      etapes: [
        { id: 'l1', titre: 'Ouvrir une session Claude sur ton ordinateur', qui: 'Toi, puis Claude', corps: `<p>Dans le projet SPM, demande : « Mets Firebase en place sur mon ordinateur, en suivant le guide », avec l’identifiant du projet. Accepte la demande de connexion qui s’affiche. Claude installe Node.js 22, <code>firebase-tools</code> et <code>gcloud</code>, et récupère le code.</p>` },
        { id: 'l2', titre: 'Te connecter à Google', qui: 'Toi', corps: `<p>À chaque commande, une page Google s’ouvre : connecte-toi avec ton compte et autorise. Claude ne voit jamais le mot de passe.</p>${cmd(`firebase login
gcloud auth login
gcloud auth application-default login`)}` },
        { id: 'l3', titre: 'Créer la base et le stockage en Belgique', qui: 'Toi, dans la console Firebase', corps: `<div class="stop"><p><b>La région est définitive.</b> Choisis <code>europe-west1 (Belgique)</code> les deux fois.</p></div><ol><li><b>Firestore Database</b> : créer, édition Standard, <code>europe-west1</code>, mode production.</li><li><b>Storage</b> : commencer, <code>europe-west1</code>, mode production.</li><li><b>Authentication</b> : activer « E-mail/Mot de passe », pas le lien par e-mail.</li><li><b>Authentication, Paramètres, Actions des utilisateurs</b> : <b>décocher « Activer la création (inscription) »</b>. Sinon, n’importe qui pourrait s’inscrire.</li><li><b>Authentication, Modèles</b> : langue française.</li></ol>` },
        { id: 'l4', titre: 'Brancher l’appli sur le projet', qui: 'Claude', corps: `<ul><li>Créer les applis Web, iPhone (<code>fr.spm.bons</code>) et Android (<code>fr.spm.bons</code>).</li><li>Remplir <code>app/.env</code> avec les 6 valeurs <code>EXPO_PUBLIC_FIREBASE_*</code>. Ce fichier ne va jamais dans le dépôt.</li><li>Si l’identifiant n’est pas <code>spm-bons</code> : corriger <code>.firebaserc</code> et <code>APP_LOGIN_URL</code>.</li></ul>` },
        { id: 'l5', titre: 'Taper les deux mots de passe du serveur', qui: 'Toi, dans le terminal', corps: `<p>D’abord l’adresse d’envoi des mails, puis le mot de passe d’application.</p>${cmd(`firebase functions:secrets:set SMTP_USER
firebase functions:secrets:set SMTP_PASSWORD`)}` },
        { id: 'l6', titre: 'Régler les paramètres du serveur', qui: 'Claude', corps: dl([['<code>SMTP_HOST</code>, <code>SMTP_PORT</code>', '<code>smtp.gmail.com</code> et <code>465</code>, par défaut'], ['<code>MAIL_FROM</code>', 'Nom et adresse affichés dans les mails'], ['<code>APP_LOGIN_URL</code>', '<code>https://<span class="id">&lt;identifiant&gt;</span>.web.app</code>'], ['<code>DRIVE_ROOT_FOLDER_ID</code>', 'Identifiant du Drive partagé, lu dans son adresse'], ['<code>SUIVI_SHEET_ID</code>', 'Identifiant de la feuille « Suivi SPM », vide si pas de suivi'], ['<code>SPM_WEB_API_KEY</code>', 'La clé « apiKey » de l’appli web Firebase'], ['<code>CONNECTEUR_URL</code>', '<code>https://<span class="id">&lt;identifiant&gt;</span>.web.app</code>'], ['<code>CONNECTEUR_PAGE</code>', '<code>B</code>']]) },
        { id: 'l7', titre: 'Donner ses droits au robot du serveur', qui: 'Claude, puis toi', corps: `<ol><li>Claude lui donne le rôle « Créateur de jetons du compte de service », nécessaire à la montre, et te donne son adresse (elle finit par <code>@developer.gserviceaccount.com</code>).</li><li>Toi : ajoute-la dans le Drive partagé comme <b>Gestionnaire de contenu</b>, et dans « Suivi SPM » comme <b>Éditeur</b>.</li></ol><p>Dans Drive, ne partage pas le dossier des devis avec les techniciens : les PDF y sont avec les prix.</p>` },
      ],
    },
    {
      id: 'enligne', titre: 'Mettre en ligne', duree: 'environ 1 h',
      etapes: [
        { id: 'l8', titre: 'Publier les règles, le serveur et le site', qui: 'Claude', corps: `${cmd(`node functions/scripts/partage.js
npm --prefix functions test
firebase deploy --only firestore:rules,firestore:indexes,storage
firebase deploy --only functions,hosting`)}<p>À vérifier ensuite : tous les index sont « Activés », les fonctions sont en <code>europe-west1</code>, les tâches programmées sont là. Si Google demande une autorisation pour le stockage au premier envoi, l’accepter, puis relancer quelques minutes plus tard.</p><p>L’appli répond alors à <code>https://<span class="id">&lt;identifiant&gt;</span>.web.app</code>.</p>` },
        { id: 'l8b', titre: 'Corriger la faille F16 avant de créer les comptes', qui: 'Claude', corps: `<p>Le connecteur Claude est en ligne dès l’étape précédente. Claude vérifie quelle adresse Google transmet de façon sûre, puis la règle dans le connecteur. Sans cela, la limite d’essais de mot de passe se contourne plus facilement. Cela termine aussi la faille F17. Méthode dans <code>docs/securite/failles.md</code>.</p>` },
        { id: 'l9', titre: 'Poser le ménage automatique (TTL)', qui: 'Claude, console Firestore', corps: `<p>Une règle TTL sur le champ <code>supprimeLe</code> pour chacune de ces collections : <code>connecteurClients</code>, <code>connecteurCodes</code>, <code>connecteurJetons</code>, <code>connecteurEssais</code>, <code>plantages</code>, <code>plantagesAvis</code>.</p>` },
        { id: 'l10', titre: 'Activer les sauvegardes', qui: 'Claude, avec toi', corps: `${cmd(`scripts/sauvegardes.sh ID
scripts/essai-restauration.sh ID`)}<ol><li>Copies en ligne : Belgique, plus secours aux Pays-Bas.</li><li>Copie chiffrée de nuit sur l’ordinateur du bureau et le disque externe (<code>sauvegarde-locale/README.md</code>). Tu choisis le <b>mot de passe de sauvegarde</b>, 16 caractères ou plus.</li><li>Note <b>sur papier, au coffre</b> : ce mot de passe, et les <b>paramètres de hachage</b> (Authentication, Utilisateurs, menu ⋮). Sans le premier, la copie du bureau est illisible ; sans les seconds, les comptes ne peuvent pas être remis.</li></ol>` },
        { id: 'l11', titre: 'Ajouter une alerte de budget à 5 €', qui: 'Toi', corps: `<p>Console Google Cloud, Facturation, Budgets et alertes, Créer un budget : nom « SPM », 5 € par mois, alertes à 50 %, 90 % et 100 %. Elle s’ajoute à celle de 10 € de la secrétaire et te prévient plus tôt. Elle ne bloque rien.</p><p>Il faut un accès au compte de facturation. Sans lui, demande à la secrétaire de la créer.</p>` },
        { id: 'l12', titre: 'Automatiser les mises à jour par GitHub', qui: 'Toi', corps: `<ol><li>Google Cloud, IAM, Comptes de service : créer <code>github-deploy</code> avec les rôles Administrateur Firebase, Administrateur Cloud Functions, Utilisateur du compte de service, Administrateur Cloud Scheduler, Administrateur Secret Manager, Lecteur des clés API.</li><li>Sur ce compte : Clés, Ajouter une clé, JSON.</li><li>GitHub, dépôt SPM, Settings, Secrets and variables, Actions, trois secrets :</li></ol>${dl([['<code>FIREBASE_SERVICE_ACCOUNT</code>', 'Tout le contenu du fichier JSON. Puis <b>supprime le fichier</b>.'], ['<code>FUNCTIONS_ENV</code>', 'Les paramètres du serveur, une ligne <code>NOM=valeur</code> chacun'], ['<code>APP_ENV</code>', 'Le contenu de <code>app/.env</code>']])}<p>Essai : onglet Actions, « Mise à jour de Firebase », Run workflow. Croix rouge : donne le détail à Claude.</p>` },
      ],
    },
    {
      id: 'comptes', titre: 'Créer les comptes et les réglages', duree: 'environ 1 h',
      etapes: [
        { id: 'l13', titre: 'Créer le compte de Phillipe', qui: 'Claude', corps: `<p>Depuis le dossier <code>functions/</code> :</p>${cmd(`npx -y tsx scripts/bootstrap-admin.ts EMAIL "Phillipe" --project ID`)}<p>Le script affiche un lien valable <b>1 heure</b> pour choisir le mot de passe. Prévois que Phillipe soit disponible.</p>` },
        { id: 'l14', titre: 'Créer les quatre autres comptes', qui: 'Phillipe, dans l’appli', corps: `<p>Paramètres, « Équipe », « Créer un compte », avec l’adresse mail personnelle de chacun. Chacun reçoit un mail pour choisir son mot de passe.</p>${liste('c', ['Samantha, puis demander à Claude de régler son affichage', 'Justine, secrétaire', 'Ludwig, technicien', 'Romain, technicien'])}` },
        { id: 'l15', titre: 'Remplir les réglages de l’entreprise', qui: 'Phillipe', corps: liste('e', ['Coordonnées de l’entreprise et RIB (pour les devis)', 'Cachet (pour les attestations)', 'BPU des bailleurs', '<b>Prochain n° de devis</b> : celui qui suit le dernier devis fait avant l’appli. Sans lui, aucun devis ne reçoit de numéro.']) },
        { id: 'l16', titre: 'Importer l’annuaire', qui: 'Claude', corps: `<p>Depuis la copie privée sur ton ordinateur, jamais par le dépôt. Toujours un essai à blanc (<code>--dry-run</code>) d’abord.</p>` },
        { id: 'l17', titre: 'Activer ton suivi des plantages', qui: 'Claude, puis toi', corps: `<p>Depuis <code>functions/</code>, puis déconnecte-toi et reconnecte-toi dans l’appli :</p>${cmd(`npx -y tsx scripts/voit-plantages.ts EMAIL --project ID`)}` },
      ],
    },
    {
      id: 'appareils', titre: 'Installer les téléphones et les ordinateurs', duree: 'compter une journée avec les builds',
      intro: 'Avec tes comptes développeur Apple et Google Play. L’appli n’est pas publiée dans les magasins.',
      etapes: [
        { id: 'l18', titre: 'Préparer EAS', qui: 'Claude, avec toi', corps: `<ul><li>Mettre les 6 valeurs <code>EXPO_PUBLIC_FIREBASE_*</code> dans EAS (<code>eas env:create --environment production</code>).</li><li>Ajouter les clés de notifications Apple et Firebase. Sans elles, aucune notification.</li><li>Mettre ton identifiant d’équipe Apple dans <code>app.json</code> (<code>ios.appleTeamId</code>).</li><li>Créer chez Apple les identifiants de l’appli, des widgets et de la montre, et leurs App Groups (liste dans <code>docs/DEPLOIEMENT.md</code>, partie 6).</li></ul>` },
        { id: 'l19', titre: 'iPhone, Apple Watch et Mac', qui: 'Toi, avec Claude', corps: `<p>Depuis le dossier <code>app/</code> :</p>${cmd(`eas device:create
eas build --profile equipe --platform ios`)}<ol><li>Enregistre <b>chaque</b> iPhone et chaque montre avant le build, par le lien affiché.</li><li>Pour un Mac à puce Apple (M1 ou plus récent), saisis son « UDID de provisionnement » : Rapport système, Matériel.</li><li>Ouvre le lien d’installation sur chaque appareil.</li></ol><p>Valable 1 an. Un appareil neuf : l’enregistrer, puis refaire un build.</p>` },
        { id: 'l20', titre: 'Android', qui: 'Toi, avec Claude', corps: `${cmd(`eas build --profile production --platform android`)}<ol><li>Google Play Console : crée l’appli <code>fr.spm.bons</code>.</li><li>Dépose le fichier <code>.aab</code> sur la piste <b>Test interne</b>. Le premier dépôt se fait à la main.</li><li>Ajoute les adresses Gmail de l’équipe et envoie-leur le lien.</li></ol>` },
        { id: 'l21', titre: 'Windows', qui: 'Toi', corps: `<ol><li>GitHub, Settings, Secrets and variables, Actions, onglet <b>Variables</b> : <code>SPM_URL</code> = <code>https://<span class="id">&lt;identifiant&gt;</span>.web.app</code></li><li>Onglet Actions, « Logiciel Windows », Run workflow, puis télécharge l’artefact <code>logiciel-windows</code>.</li><li>Au premier lancement, Windows affiche un avertissement : « Informations complémentaires », puis « Exécuter quand même ». C’est normal, le logiciel n’est pas encore signé.</li></ol>` },
      ],
    },
    {
      id: 'essais', titre: 'Faire les essais réels', duree: 'une demi-journée, plus le rappel du soir',
      intro: 'Avec un vrai téléphone et un bon d’essai. Note ce qui ne va pas et donne-le à Claude.',
      avant: liste('t', ['Mail d’invitation reçu, connexion réussie', 'Créer un bon à partir d’un PDF de bailleur', 'Le planifier : la notification arrive sur le téléphone du technicien', 'Attestation complète : photos, signature, validation', 'PDF officiel fait par le serveur, avec l’étoile de l’avis bien affichée', '<b>Photos et PDF visibles depuis un compte actif.</b> Si rien ne s’ouvre pour personne : console Firebase, Storage, Règles, et accepte l’accès à la base', 'Copie dans le Drive et ligne dans « Suivi SPM »', 'Mode avion : modifier un bon, puis retrouver la modification au retour du réseau', 'Un technicien ne voit aucun prix', 'Rappel de 18 h, du lundi au vendredi', 'Montre : Paramètres, « Connecter la montre »', 'Avec Phillipe : écran « Sauvegardes » tout en vert le lendemain']),
    },
    {
      id: 'donnees', titre: 'Reprendre les données', duree: 'de préférence un vendredi soir',
      intro: 'Sur ton ordinateur, jamais par GitHub ni par le chat. L’existant n’est ni effacé ni déplacé.',
      etapes: [
        { id: 'l22', titre: 'Excel et BT : essai à blanc', qui: 'Claude, puis la secrétaire', corps: `<p>Le programme de reprise <b>reste à écrire</b> : il dépend des colonnes de l’Excel. Il relie chaque ligne à son PDF par le n° de BT et donne un compte rendu. La secrétaire vérifie 10 à 20 exemples.</p>` },
        { id: 'l23', titre: 'Reprise réelle des bons', qui: 'Claude', corps: `<p>Chaque bon doit garder <b>la vraie date du BT</b>. Sinon, tout paraît récent, l’appli charge un an de bons pour rien et les téléphones sonnent.</p>` },
        { id: 'l24', titre: 'Attestations Kizeo', qui: 'Claude', corps: `<p>Lues dans le fichier .mbox, refaites dans la mise en page de l’appli, avec le PDF d’origine en archive. Le serveur fait 40 PDF par jour au plus pour un même compte : la reprise s’étale donc sur plusieurs jours.</p>` },
        { id: 'l25', titre: 'Agenda FamilyWall', qui: 'Claude', corps: `<p>Avant l’import, appliquer aux événements la règle « plus de 7 jours = pas de notification ». Vérifier que le lien garde la personne attribuée.</p>` },
      ],
    },
    {
      id: 'bascule', titre: 'Basculer', duree: 'le jour choisi avec l’entreprise',
      etapes: [
        { id: 'l26', titre: 'Vérifier les derniers points', qui: 'Toi', corps: liste('b', ['Les nombres de la reprise correspondent', 'Les sauvegardes sont vertes', 'Les cinq personnes sont connectées et ont accepté les notifications', 'Le disque externe est branché, le mot de passe de sauvegarde est au coffre']) },
        { id: 'l27', titre: 'Annoncer la bascule', qui: 'Toi et la secrétaire', corps: `<p>À partir de ce jour, tous les nouveaux BT vont dans l’appli. L’Excel et l’ancien Drive passent en lecture seule. Pour un souci : Paramètres, « Signaler un bug ou proposer une modification ».</p>` },
      ],
    },
    {
      id: 'apres', titre: 'Ajouter le reste, une fois lancé', duree: 'quand tu veux',
      intro: 'Rien de tout cela n’est nécessaire pour démarrer. Montre Android, télés et voiture n’ont encore jamais été essayées sur de vrais appareils.',
      etapes: [
        { id: 'l28', titre: 'Brancher Claude et ChatGPT', qui: 'Toi', corps: `<p>Seulement une fois la faille F16 corrigée (partie « Mettre en ligne »).</p><ol><li>Claude : Paramètres, Connecteurs, Ajouter un connecteur personnalisé, adresse <code>https://<span class="id">&lt;identifiant&gt;</span>.web.app/mcp</code>, puis connexion avec l’e-mail et le mot de passe SPM.</li><li>ChatGPT : même adresse, sur le web. D’après son aide, il faut un abonnement Business, Enterprise ou Edu. Essaie avant de payer.</li></ol>` },
        { id: 'l29', titre: 'Mettre en route l’agent du matin', qui: 'Toi', corps: `<p>Ajoute le connecteur avec le compte du patron, puis donne-le à la tâche programmée « SPM : bugs et demandes de modification (7 h) ».</p>` },
        { id: 'l30', titre: 'Montre Android et télé du bureau', qui: 'Toi, avec Claude', corps: `${cmd(`eas build --profile montre --platform android
eas build --profile tele --platform android`)}<p>Dans Google Play, ajoute les facteurs de forme Wear OS et Android TV. Apple TV : depuis un Mac avec Xcode, dossier <code>app/appletv</code>. La télé affiche un code, que Phillipe tape dans Paramètres, « Télé du bureau ».</p>` },
        { id: 'l31', titre: 'CarPlay et Android Auto', qui: 'Toi', corps: `<ul><li><b>CarPlay :</b> demande à Apple le droit « Driving Task ». La réponse peut prendre du temps, tu peux envoyer la demande dès maintenant. Une fois accordé, passer <code>entitlement</code> à <code>true</code> dans <code>app.json</code> et refaire le build.</li><li><b>Android Auto :</b> ajoute le facteur de forme dans Google Play et reste en test interne.</li></ul>` },
      ],
    },
  ],
  pied: 'Page tirée du guide PDF « Mise en place de l’application SPM, Ludwig » (v36, 22 décembre 2026) et de docs/DEPLOIEMENT.md, où se trouve le détail complet. Elle ne contient aucun mot de passe ni aucune clé. Les coches et l’identifiant restent sur cet appareil, dans ce navigateur.',
});
