// Page de lancement de la secrétaire. Reprend le guide PDF « Secrétaire » (docs/guide-mise-en-place/secretaire.html).
module.exports = ({ liste }) => ({
  cle: 'spm-lancement-secretaire',
  partage: true,
  resume: 'Liste d’étapes à cocher pour la secrétaire avant le lancement de l’application SPM : compte Google, Firebase, budget, Drive, Excel, Kizeo, FamilyWall. Barre d’avancement. Guide de lancement, checklist sans technique.',
  titre: 'Lancement de l’appli SPM, secrétaire',
  h1: 'Lancer l’application SPM',
  chapeau: 'Votre part, étape par étape. La partie technique est faite par Ludwig. Commencez par les étapes 1 à 6 : sans elles, il ne peut pas démarrer.',
  planTitre: 'Ce que vous avez à faire',
  planIntro: `<p>À faire de préférence sur un ordinateur. Cochez chaque étape finie. Rien de ce que vous faites ici n’efface votre Excel, votre Drive, vos mails ni FamilyWall.</p><p class="note js" id="etat" role="status"></p>`,
  parties: [
    {
      id: 'compte', titre: 'Créer le compte et le projet', duree: 'environ 45 min',
      intro: 'L’appli a besoin d’un « serveur » chez Google, qui s’appelle Firebase. Il est créé au nom de l’entreprise et payé avec sa carte.',
      avant: `<div class="note"><p><b>Ce que ça coûte :</b> presque rien au début, puis environ 1 à 4 € par mois avec les sauvegardes et les photos. Plus un disque dur externe, une seule fois (60 à 80 €).</p></div>
<div class="stop"><p><b>Trois règles de sécurité</b></p><ul><li>Un mot de passe, un code ou une clé ne s’envoie jamais par SMS, par mail ou dans un chat. Donnez-le à Ludwig de vive voix, ou par un gestionnaire de mots de passe.</li><li>Activez la validation en deux étapes sur le compte Google de l’appli.</li><li>Seul ce compte voit la carte bancaire et les factures.</li></ul></div>`,
      etapes: [
        { id: 's1', titre: '1. Créer un compte Google neuf, rien que pour l’appli', corps: `<p><b>N’utilisez pas votre compte Google actuel</b>, celui de l’Excel et des bons dans le Drive. Avec un compte à part, vos données actuelles ne risquent rien.</p>
<ol><li>Ouvrez <a href="https://accounts.google.com/signup">accounts.google.com/signup</a> et choisissez « Pour mon travail ou mon entreprise ».</li><li>Adresse conseillée : <code>spm.appli@gmail.com</code>, ou une adresse proche si elle est prise.</li><li>Activez la <b>validation en deux étapes</b>, avec le téléphone de l’entreprise en secours.</li><li>Notez le mot de passe <b>sur papier, au coffre</b>.</li></ol>` },
        { id: 's2', titre: '2. Créer le projet Firebase', corps: `<ol><li>Ouvrez <a href="https://console.firebase.google.com">console.firebase.google.com</a>, connectée avec le <b>nouveau compte</b>.</li><li>Cliquez sur « Créer un projet ». Nom : <b>SPM Bons</b>.</li><li>Sous le nom s’affiche l’<b>identifiant du projet</b>, par exemple <code>spm-bons</code> ou <code>spm-bons-1a2b3</code>. <b>Notez-le</b> et envoyez-le à Ludwig avec le champ ci-dessous.</li><li>Acceptez les conditions. L’assistant Gemini est au choix, l’appli n’en a pas besoin.</li><li><b>Google Analytics : désactivez-le.</b></li><li>Cliquez sur « Créer le projet » et attendez la fin.</li></ol><div class="js"><label class="champ" for="idp">Identifiant du projet</label><input id="idp" placeholder="spm-bons-1a2b3" autocapitalize="none" autocomplete="off" spellcheck="false"><button type="button" class="envoi" id="idp-ok">Envoyer à Ludwig</button><p id="idp-etat" role="status"></p></div>` },
        { id: 's3', titre: '3. Passer au forfait Blaze, avec la carte de l’entreprise', corps: `<p>Ce forfait est obligatoire pour garder les photos et les PDF, et pour envoyer les mails et les notifications. Il n’y a <b>pas d’abonnement</b> : on paie seulement ce qui dépasse le gratuit.</p>
<ol><li>Dans Firebase, en bas à gauche, cliquez sur « Spark », puis « Mettre à niveau », et choisissez <b>Blaze</b>.</li><li>Créez le compte de facturation : pays <b>France</b>, type <b>Entreprise</b>, nom <b>SPM</b>, adresse, n° de TVA, puis la carte de l’entreprise.</li><li>Google peut proposer un crédit d’essai (acceptez si vous voulez) et faire une petite vérification sur la carte, annulée ensuite.</li></ol>` },
        { id: 's4', titre: '4. Régler l’alerte de budget à 10 €', corps: `<p>Firebase la propose pendant le passage à Blaze : mettez <b>10 € par mois</b>.</p>
<p>Si l’étape a été passée : <a href="https://console.cloud.google.com">console.cloud.google.com</a>, puis Facturation, Budgets et alertes, Créer un budget. Projet SPM Bons, 10 € par mois, alertes à 50 %, 90 % et 100 %.</p>
<div class="note"><p>L’alerte <b>prévient par mail</b>, elle ne coupe rien. Si un mail d’alerte arrive un jour, prévenez Ludwig tout de suite.</p></div>` },
        { id: 's5', titre: '5. Ne rien créer d’autre dans le projet', corps: `<div class="stop"><p><b>Ne cliquez pas</b> si Firebase propose de créer « Firestore » ou « Storage ». Ils doivent être en Belgique et ce choix ne peut plus jamais être changé. Ludwig s’en occupe.</p></div>` },
        { id: 's6', titre: '6. Donner l’accès à Ludwig', corps: `<ol><li>Dans Firebase : roue dentée en haut à gauche, « Utilisateurs et autorisations », « Ajouter un membre ».</li><li>Mettez l’adresse du compte Google avec lequel Ludwig travaille.</li><li>Rôle : <b>Propriétaire</b>.</li><li>Prévenez-le : il reçoit un mail et doit accepter l’invitation.</li></ol><p>Ce rôle ne donne pas accès à la carte ni aux factures.</p>` },
      ],
    },
    {
      id: 'preparer', titre: 'Préparer le Drive, les mails et le disque', duree: 'environ 30 min, plus un achat',
      etapes: [
        { id: 's7', titre: '7. Le Drive partagé, si vous voulez une copie des PDF dans Google Drive', corps: `<p>Google demande pour cela un compte <b>Workspace</b>.</p>
<ul><li><b>Vos mails sont déjà en @votre-domaine chez Google :</b> vous avez Workspace, il n’y a rien à acheter.</li><li><b>Sinon :</b> prenez Workspace Business Starter, 1 licence, sur le nouveau compte (6,80 € HT par mois), ou passez-vous de cette copie. Les PDF restent dans l’appli et dans les sauvegardes.</li></ul>
<p>Avec Workspace :</p><ol><li>Google Drive, « Drives partagés », « Nouveau » : nom <b>SPM Interventions</b>.</li><li>Dedans, créez une feuille Google Sheets nommée <b>Suivi SPM</b> et laissez-la <b>vide</b>. L’appli écrit elle-même les titres.</li><li>Ajoutez Ludwig comme <b>Gestionnaire</b> du Drive partagé.</li></ol>` },
        { id: 's8', titre: '8. Le mot de passe pour envoyer les invitations', corps: `<p>L’appli envoie un mail à chaque personne invitée. Il lui faut une boîte d’envoi : par défaut, le nouveau compte.</p><ol><li>Sur ce compte, ouvrez <a href="https://myaccount.google.com">myaccount.google.com</a>, Sécurité, « Mots de passe des applications ».</li><li>Créez-en un, nommé « SPM appli ».</li><li>Donnez-le à Ludwig <b>de vive voix ou par un gestionnaire de mots de passe</b>.</li></ol><p>L’option n’apparaît pas ? Vérifiez que la validation en deux étapes est active. Sur un compte Workspace, l’administrateur doit l’autoriser.</p>` },
        { id: 's9', titre: '9. Acheter un disque dur externe', corps: `<p>Un disque de <b>2 To</b> (60 à 80 €), qui restera branché en permanence sur l’ordinateur du bureau. Chaque nuit, une copie chiffrée de toutes les données y est faite.</p>` },
      ],
      apres: `<h3 style="margin:26px 0 6px">À remettre à Ludwig</h3>${liste('r', ['L’identifiant exact du projet', 'La confirmation : forfait Blaze et alerte de 10 € en place', 'L’invitation au projet, envoyée à son adresse', 'L’adresse d’envoi des mails et son mot de passe d’application, en main propre', 'Si Workspace : l’accès au Drive partagé « SPM Interventions » et à la feuille « Suivi SPM »', 'Le disque dur externe'])}`,
    },
    {
      id: 'reprise', titre: 'Reprendre l’Excel et les bons', duree: 'avec Ludwig, avant la bascule',
      intro: 'Ludwig recopie vos bons dans l’appli. Votre Excel et votre Drive ne sont ni modifiés ni vidés.',
      etapes: [
        { id: 's10', titre: '10. Partager l’Excel et le dossier des bons, en lecture', corps: `<p>Dans votre Drive actuel : clic droit sur le <b>fichier Excel</b>, « Partager », adresse de Ludwig, rôle <b>Lecteur</b>. Même chose pour le <b>dossier des bons</b>.</p><div class="stop"><p><b>Jamais</b> « Tous les utilisateurs disposant du lien », ni par mail ou chat : ces fichiers contiennent les coordonnées des locataires.</p></div>` },
        { id: 's11', titre: '11. Vérifier 10 à 20 exemples', corps: `<p>Avant d’écrire quoi que ce soit dans l’appli, vous recevez un compte rendu : nombre de lignes, bons sans PDF, PDF sans ligne, doublons. Contrôlez 10 à 20 bons et dites ce qui ne va pas.</p><p>Sur les bons <b>Erilia</b>, l’adresse doit finir par le n° de logement et le module, par exemple « Apt 147, Module E10000147L ».</p>` },
        { id: 's12', titre: '12. Fixer la date de bascule', corps: `<p>Ouvrez quelques bons dans l’appli, puis choisissez la date avec Ludwig. À partir de ce jour, <b>tous les nouveaux bons vont dans l’appli</b>. L’Excel et l’ancien dossier restent en archive.</p>` },
      ],
    },
    {
      id: 'kizeo', titre: 'Reprendre les attestations Kizeo', duree: 'environ 30 min, plus l’attente de Google',
      intro: 'Elles sont dans votre Gmail, en pièce jointe. On en fait une copie d’un coup. Rien n’est effacé ni déplacé dans votre boîte.',
      etapes: [
        { id: 's13', titre: '13. Retrouver les mails', corps: `<ol><li>Ouvrez un mail d’attestation Kizeo et notez l’<b>adresse de l’expéditeur</b>.</li><li>Dans la recherche Gmail, tapez <code>from:adresse-notée has:attachment</code>. Vérifiez que vous ne voyez que des attestations.</li><li>Pour celles que vous avez envoyées aux bailleurs : <code>in:sent kizeo has:attachment</code>.</li></ol><p>Le mail contient seulement un lien, pas de PDF ? Dites-le à Ludwig, on passera par l’export de Kizeo.</p>` },
        { id: 's14', titre: '14. Leur mettre un libellé', corps: `<ol><li>Cochez la case tout en haut de la liste, puis cliquez sur <b>« Sélectionner toutes les conversations correspondant à cette recherche »</b>. Sans cela, seule la première page est prise.</li><li>Icône Libellés, « Créer », nom <b>Attestations Kizeo</b>, « Appliquer ».</li><li>Refaites la même chose pour les messages envoyés, avec le même libellé.</li></ol>` },
        { id: 's15', titre: '15. Exporter ce libellé', corps: `<ol><li>Ouvrez <a href="https://takeout.google.com">takeout.google.com</a> avec votre compte.</li><li>« Tout désélectionner », puis cochez seulement <b>Gmail</b>.</li><li>« Toutes les données de messagerie incluses » : décochez tout sauf <b>Attestations Kizeo</b>, puis OK.</li><li>Étape suivante : lien par e-mail, exporter une fois, format .zip, « Créer une exportation ».</li><li>Google vous écrit quand c’est prêt, de quelques minutes à quelques heures. Téléchargez le .zip.</li><li>Remettez-le à Ludwig <b>sur une clé USB</b>, ou partagez-le dans votre Drive avec sa seule adresse. <b>Jamais par mail ni par chat.</b></li></ol>` },
        { id: 's16', titre: '16. Vérifier 10 à 20 attestations', corps: `<p>Chaque ancienne attestation est remise dans la nouvelle mise en page, à sa vraie date, sur le bon correspondant quand le numéro existe. Le PDF Kizeo d’origine est gardé à côté. Elle se consulte, mais ne se modifie pas.</p>` },
      ],
    },
    {
      id: 'agenda', titre: 'Reprendre l’agenda FamilyWall', duree: 'environ 10 min',
      etapes: [
        { id: 's17', titre: '17. Générer le lien iCal', corps: `<ol><li>Créez 2 ou 3 rendez-vous de test, attribués à des personnes différentes. On verra ainsi si l’attribution passe.</li><li>Dans FamilyWall : Agenda, icône des réglages en haut à droite, premier agenda (celui qui porte le nom du cercle), <b>« Générer iCal »</b>, puis copiez le lien.</li><li>S’il y a plusieurs agendas, faites-le pour chacun et notez à qui il est.</li><li>Donnez les liens à Ludwig <b>en privé</b> : toute personne qui a le lien voit tout l’agenda. <b>Jamais par mail ni par chat.</b></li></ol>` },
      ],
    },
    {
      id: 'jourj', titre: 'Le jour du lancement', duree: 'environ 15 min',
      etapes: [
        { id: 'j1', titre: 'Choisir votre mot de passe', corps: `<p>Vous recevez un mail d’invitation à votre adresse personnelle. Ouvrez le lien et choisissez votre mot de passe. Pas de mail ? Regardez dans les indésirables, puis demandez à le faire renvoyer.</p>` },
        { id: 'j2', titre: 'Se connecter sur le téléphone et accepter les notifications', corps: `<p>Ludwig vous envoie le lien d’installation. À la première ouverture, <b>acceptez les notifications</b> : c’est par elles que vous saurez qu’un bon urgent arrive ou qu’une attestation est à envoyer.</p>` },
        { id: 'j3', titre: 'Ouvrir l’appli sur l’ordinateur', corps: `<p>Ludwig installe le logiciel SPM (Windows) ou l’appli (Mac). C’est le même compte que sur le téléphone. Il faut internet pour l’ouvrir.</p>` },
        { id: 'j4', titre: 'Brancher le disque externe et ranger le mot de passe de sauvegarde', corps: `<p>Le disque reste branché en permanence. L’ordinateur reste allumé ou en veille la nuit : la copie se fait vers 2 h 30. Le mot de passe de sauvegarde va <b>au coffre, sur papier</b>.</p>` },
        { id: 'j5', titre: 'Saisir un premier vrai bon', corps: `<p>Onglet Bons, puis « + ». Donnez le PDF du bailleur à l’appli : elle le lit et remplit la fiche. Vérifiez, puis planifiez.</p>` },
      ],
      apres: `<h3 style="margin:26px 0 6px">Ensuite, au quotidien</h3><ul><li><b>Une alerte de sauvegarde à 8 h, ou un mail « budget » de Google :</b> prévenez Ludwig.</li><li><b>Heures des salariés :</b> l’appli remplit l’Excel du comptable. Vous validez les semaines signées, ou vous les rouvrez pour correction, puis vous exportez l’Excel de l’année ou le PDF du mois.</li><li><b>Mot de passe perdu :</b> « Mot de passe oublié » sur l’écran de connexion.</li><li><b>Un souci dans l’appli :</b> Paramètres, « Signaler un bug ou proposer une modification ».</li></ul>`,
    },
  ],
  pied: 'Page tirée du guide PDF « Mise en place de l’application SPM, Secrétaire » (v12, 22 décembre 2026). Elle ne contient aucun mot de passe ni aucune clé. Quand la page dit que vos coches sont transmises, Ludwig et son assistant Claude voient ce qui est coché, l’heure et l’identifiant du projet. Rien d’autre n’est envoyé.',
});
