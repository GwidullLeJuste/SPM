// Page « Comment fonctionne l'appli » : pour toute l'équipe. Captures de la démo (données inventées).
module.exports = ({ img, dl }) => {
  const bloc = (photo, alt, titre, texte) => `<div class="duo">${img(photo, alt)}<div><h3>${titre}</h3>${texte}</div></div>`;
  return {
    cle: 'spm-fonctionnement',
    resume: 'Page illustrée qui explique l’application SPM : trajet d’un bon de travaux, rôles, écrans, notifications, travail sans réseau. Mode d’emploi avec captures de démonstration.',
    titre: 'Comment fonctionne l’appli SPM',
    h1: 'Comment fonctionne l’appli SPM',
    chapeau: 'Un bon de travaux arrive, il est planifié, fait, attesté, envoyé puis facturé. Tout se passe au même endroit, sans rien retaper.',
    planTitre: 'Le trajet d’un bon',
    planIntro: `<ol class="trajet">
<li><b>Il arrive</b><span>Le bureau donne le PDF à l’appli, qui le lit et remplit la fiche.</span></li>
<li><b>Il est planifié</b><span>Un jour, une heure, un ou plusieurs techniciens. Leur téléphone les prévient.</span></li>
<li><b>Il est fait</b><span>Le technicien a l’adresse, le code d’entrée, l’appel et le SMS sous le pouce.</span></li>
<li><b>Il est attesté</b><span>Pièces, photos, signatures. Le compte-rendu s’écrit à partir des pièces choisies.</span></li>
<li><b>Il est envoyé</b><span>Le bureau vérifie, envoie le PDF au bailleur et le marque comme envoyé.</span></li>
<li><b>Il est facturé, puis payé</b><span>Le bureau change l’état du bon. L’appli ne fait pas la facture elle-même.</span></li>
</ol><p>Aller directement à :</p>`,
    parties: [
      { id: 'roles', titre: 'Qui voit quoi', duree: 'technicien, bureau, patron', avant: `<p>Chacun a son compte. L’appli montre d’abord ce qui le concerne.</p>${dl([
        ['Technicien', 'Quatre onglets : <b>Ma journée</b>, Bons, Agenda, Documents. Il fait les attestations et les devis de ses bons, ses factures et ses heures. <b>Il ne voit aucun prix de devis ni de BPU</b>, et seulement ses propres heures.'],
        ['Secrétaires', 'Quatre onglets : <b>Suivi</b>, Bons, Agenda, Documents. Elles saisissent, planifient, corrigent, envoient, suivent les commandes, les remboursements et les heures de tous.'],
        ['Patron', 'Tout ce que voit le bureau, plus son onglet <b>Ma journée</b>, l’équipe, les réglages de l’entreprise (RIB, cachet, n° de devis), les sauvegardes et les messages de l’équipe.'],
      ])}<p>Les motifs d’absence et les arrêts de travail ne sont visibles que par le bureau et la personne concernée. Les collègues voient seulement « absent ».</p>` },
      { id: 'technicien', titre: 'La journée du technicien', duree: 'sur le téléphone', avant: `
${bloc('journee', 'Écran Ma journée : intervention en cours à 08:30, boutons Y aller, Appeler, SMS et Faire l’attestation', 'Ma journée montre l’intervention du moment', `<p>L’heure, le locataire, ce qu’il y a à faire, le code d’entrée, le bâtiment et l’étage.</p><ul><li><b>Y aller</b> ouvre Plans, Google Maps ou Waze.</li><li><b>Appeler</b> compose le numéro.</li><li>Le <b>gros bouton noir</b> donne toujours l’étape suivante : Je commence, Faire l’attestation, Finir l’attestation, Terminé.</li></ul><p>Plus bas, le reste de la journée et « À finir » : devis à finir, factures à se faire rembourser, heures à remplir, matériel à récupérer.</p>`)}
${bloc('sms', 'Fenêtre SMS avec quatre messages tout prêts', 'Prévenir le locataire en deux touches', `<p>Quatre messages sont prêts : j’arrive dans 15 minutes, je suis en bas, j’ai du retard, rappel du rendez-vous.</p><p>Le texte s’affiche en entier, puis Messages s’ouvre. <b>C’est vous qui l’envoyez</b>, depuis votre téléphone. L’appli n’envoie aucun SMS toute seule.</p>`)}
${bloc('attestation', 'Écran Attestation déjà rempli avec le locataire, l’adresse et la date', 'L’attestation arrive déjà remplie', `<p>Le bailleur, le n° de bon, l’adresse, le locataire et le gestionnaire viennent du bon. Il reste à dire si c’est terminé ou s’il reste à faire, à décrire le problème de départ, à choisir les pièces, à prendre les photos et à faire signer.</p><p>Le bouton du bas dit ce qui manque et y emmène. Quand tout y est, l’attestation peut être validée.</p>`)}
${bloc('compte-rendu', 'Compte-rendu écrit après le choix d’un treuil dans le BPU, avec une alerte sur le déplacement', 'Le compte-rendu s’écrit tout seul', `<p>Choisissez les pièces dans le <b>BPU</b> du bailleur : l’appli rédige les travaux réalisés. Relisez et corrigez si besoin.</p><p>Elle vérifie aussi des règles de chiffrage Erilia, par exemple un déplacement oublié, et propose « Corriger ».</p><p>Le locataire signe au doigt et peut laisser un avis. S’il est absent, un gardien, un voisin ou un proche peut signer : on note qui.</p>`)}
${bloc('heures', 'Écran Mes heures : semaine du 21 au 27 décembre, lundi rempli', 'Les heures, un bouton par jour', `<p>« Journée normale » remplit l’horaire habituel (39 h par semaine). Sinon, « Changer les heures ». Les congés, la maladie et les jours fériés se mettent tout seuls.</p><p>À partir du vendredi, vous signez la semaine. Signée, elle ne bouge plus, sauf si le bureau la rouvre.</p>`)}
` },
      { id: 'bureau', titre: 'Le travail du bureau', duree: 'téléphone ou ordinateur', avant: `
${bloc('suivi', 'Écran Suivi : bons non intervenus, attestations, devis, interventions sans bon et factures à traiter', 'Suivi dit ce qui attend', `<p>Les bons non intervenus, les attestations et devis à traiter, les interventions dont le bon n’est pas arrivé, les factures. Touchez une ligne pour s’en occuper.</p><p>En dessous : le matériel à commander, les brouillons de chaque technicien et <b>« En ce moment »</b>, qui montre où en est chacun.</p>`)}
${bloc('saisir', 'Écran Saisir un bon : Scanner ou Choisir le PDF', 'Saisir un bon sans le recopier', `<p>« Choisir le PDF » ou « Scanner ». L’appli lit le bon et remplit les cases ; <b>relisez-les</b>, surtout sur un scan. Elle connaît la présentation des bons Erilia, CDC Habitat et Batigère, et fait de son mieux avec les autres.</p><p>L’échéance se calcule avec le délai. Sans rendez-vous, le bon va dans « À planifier ». Un n° déjà saisi est signalé.</p>`)}
${bloc('agenda-tel', 'Agenda du mardi avec trois rendez-vous et l’état du matériel', 'Planifier dans l’agenda', `<p>Un bon peut avoir plusieurs techniciens. L’appli propose celui qui est déjà venu dans la résidence, et signale les absences.</p><p>L’état du matériel s’affiche sur le rendez-vous : en rouge, « Non faisable » tant qu’il manque ; sinon, où il se trouve.</p><p>L’agenda contient aussi les réunions, les retours SAV, les retraits de matériel et les congés. Pendant une absence, les rendez-vous peuvent passer à un remplaçant.</p>`)}
<figure class="large">${img('ordi-bons', 'Sur ordinateur : liste des bons à gauche, fiche du bon à droite')}<figcaption>Sur ordinateur, la liste des bons reste à gauche et la fiche s’ouvre à droite.</figcaption></figure>
<h3>Envoyer au bailleur</h3><p>Une attestation validée arrive dans Documents, groupe « À envoyer ». Ouvrez-la, « Exporter en PDF », envoyez le PDF au bailleur comme d’habitude, puis « Marquer comme envoyé ». <b>L’appli n’envoie pas le mail au bailleur à votre place.</b> « Sélectionner » permet d’en marquer plusieurs d’un coup.</p>` },
      { id: 'documents', titre: 'Les documents, le matériel et les factures', duree: 'onglet Documents', avant: `
${bloc('documents', 'Onglet Documents : Attestations, Devis, Factures, Commandes, Annuaire', 'Cinq rangements', `<p><b>Attestations, Devis, Factures, Commandes, Annuaire.</b> Chaque case dit ce qui attend. L’annuaire se remplit à partir des bons et des documents : locataires, résidences, gestionnaires.</p><p>Les bons et documents de plus d’un an sont dans les archives : « Chercher dans les archives », par n° de bon ou par nom de locataire.</p>`)}
${bloc('commandes', 'Liste des commandes de matériel à commander', 'Le matériel, de la demande à la pose', `<p>Le technicien demande une pièce depuis le bon ou l’attestation, avec ses dimensions. Elle passe par <b>À commander, Commandée, À récupérer, Récupérée</b>.</p><p>Le bureau peut préparer le mail au fournisseur et planifier le retrait. Quand l’attestation du bon est faite après la demande, le matériel reçu est compté comme posé et quitte la liste.</p>`)}
${bloc('factures', 'Onglet Factures : montants à rembourser à chaque technicien', 'Les factures et les remboursements', `<p>Photographiez le ticket. Indiquez s’il a été payé avec la carte de l’entreprise ou <b>« de ma poche »</b> : dans ce cas, l’appli additionne ce qui est dû à chacun, jusqu’à « remboursé ».</p><p>Les bons de livraison se rangent au même endroit, sans montant.</p>`)}
<h3>Le devis</h3><p>Il se fait comme l’attestation, avec les pièces du BPU. Le n° est donné automatiquement et ne se change pas. Le technicien le rédige sans voir les prix, le bureau les voit. Une fois validé, on suit sa réponse : accepté, refusé, travaux faits, facturé, payé.</p>` },
      { id: 'cas', titre: 'Les cas particuliers', duree: 'sans bon, régularisé, retour…', avant: dl([
        ['Urgence sans bon', 'Dans l’Agenda : « + », puis « Urgence, pas encore de bon ». On retrouve le locataire dans l’annuaire, ou on joint la capture du mail ou du SMS, que l’appli lit. Elle s’appelle « Sans bon ». Quand le vrai bon arrive, « Le bon est arrivé » transforme l’urgence en bon, avec ses attestations.'],
        ['Bon à régulariser', 'Le bailleur renvoie le bon avec d’autres codes. Sur le bon déjà fait : « Ajouter un bon régularisé », puis les nouveaux codes. L’attestation est mise à jour et l’ancienne version reste dans l’historique.'],
        ['Il reste à faire', 'Le technicien le note sur l’attestation. Le bureau crée un retour (SAV) dans l’agenda, relié au même bon.'],
        ['Deux techniciens', 'Tous ceux prévus sur le bon peuvent compléter le même brouillon. Une fois signé ou validé, seuls son auteur, l’intervenant et le bureau peuvent le modifier.'],
        ['Erreur après validation', 'Le document est verrouillé. « Déverrouiller pour modifier » le rouvre. Le bureau voit toutes les versions ; le technicien revoit son attestation telle qu’il l’a validée.'],
        ['Deux personnes en même temps', 'Rien n’est écrasé. Si le même champ a changé des deux côtés, l’appli montre les deux textes et vous choisissez.'],
      ]) },
      { id: 'etats', titre: 'Les mots et les états d’un bon', duree: 'le petit lexique', avant: dl([
        ['À planifier', 'Reçu, pas encore de rendez-vous.'], ['Planifié', 'Un rendez-vous est fixé.'], ['En cours', 'Commencé, ou il reste à faire.'], ['Devis à faire', 'Le bailleur attend un devis.'], ['Terminé', 'L’attestation « terminée » est validée.'], ['À régulariser', 'Le bailleur doit renvoyer le bon avec d’autres codes.'], ['Facturé, puis Payé', 'Posés par le bureau.'],
        ['BT', 'Bon de travaux, envoyé par le bailleur.'], ['BPU', 'La liste des pièces et des prix convenue avec le bailleur.'],
      ]) },
      { id: 'seul', titre: 'Ce que l’appli fait toute seule', duree: 'notifications, PDF, sauvegardes', avant: `<h3>Elle prévient</h3>${dl([
        ['Les techniciens', 'Un rendez-vous ajouté, déplacé ou retiré, un bon confié, un devis accepté ou refusé, des heures validées ou rouvertes. À <b>18 h</b> en semaine, les attestations et devis à finir. Le <b>vendredi à 17 h</b>, la semaine d’heures à signer.'],
        ['Le bureau', 'Un bon urgent, une attestation ou un devis à envoyer, des travaux à reprendre, une semaine signée, les factures et les commandes. À <b>8 h</b>, une alerte si une sauvegarde a un problème.'],
      ])}<p>Vous n’êtes jamais prévenu de vos propres changements. Une notification montre le locataire et son téléphone, même sur l’écran verrouillé : vous pouvez masquer ce contenu dans les réglages du téléphone.</p>
<h3>Elle range</h3><ul><li>Le <b>PDF officiel</b> est fait dès la validation, et refait si le document change.</li><li>Si la copie Google Drive est activée, il est rangé dans le dossier du bon et la feuille « Suivi SPM » est mise à jour.</li><li>L’<b>Excel du comptable</b> se remplit avec les heures, sur son propre modèle.</li><li>Chaque nuit, tout est sauvegardé chez Google en Belgique et aux Pays-Bas, et sur l’ordinateur du bureau.</li></ul>` },
      { id: 'reseau', titre: 'Sans réseau, et en sécurité', duree: 'caves, parkings, téléphone perdu', avant: `<h3>Sans réseau, on continue</h3><p>Dans une cave ou un parking, le technicien ouvre ses bons déjà chargés, remplit l’attestation, prend les photos et fait signer. Tout part au retour du réseau. <b>Ne vous déconnectez pas</b> tant que des modifications attendent : l’appli vous avertit. Sur un ordinateur, il faut internet pour ouvrir l’appli.</p>
<h3>Les données sont protégées</h3><ul><li>Sur le téléphone, l’appli demande Face ID, l’empreinte ou le code à l’ouverture, puis après 5 minutes en arrière-plan. Le téléphone doit donc avoir un code.</li><li>Personne ne peut voir votre mot de passe, ni le patron ni le bureau. Perdu ? « Mot de passe oublié » sur l’écran de connexion.</li><li><b>Téléphone perdu ou volé :</b> prévenez tout de suite. Le compte peut être coupé immédiatement.</li></ul>` },
      { id: 'appareils', titre: 'Où l’utiliser', duree: 'téléphone, ordinateur, montre, télé', avant: `${dl([
        ['iPhone et Android', 'L’appli complète, avec des widgets pour voir la prochaine intervention sans l’ouvrir.'],
        ['Ordinateur', 'Logiciel SPM sur Windows, appli sur Mac à puce Apple, ou navigateur. Pas de notifications sur l’ordinateur.'],
        ['Montre', 'La prochaine intervention au poignet, sur Apple Watch ou montre Android.'],
        ['Télé du bureau', 'Le planning du jour par technicien, sans nom de locataire, adresse, téléphone, code ni prix.'],
        ['Voiture', 'La tournée et le matériel à récupérer dans CarPlay ou Android Auto, avec « Y aller » et « Appeler ». Lecture seule. CarPlay attend l’accord d’Apple.'],
        ['Claude ou ChatGPT', 'En option : demander l’agenda, fixer un rendez-vous ou préparer un brouillon de devis. L’assistant montre un aperçu et attend votre « oui ». Il a les mêmes droits que vous.'],
      ])}<div class="note"><p><b>Au 22 décembre 2026 :</b> l’appli n’est pas encore en service. La montre, la télé, la voiture et le branchement à Claude ou ChatGPT n’ont pas encore été essayés en conditions réelles. Ils viendront après le lancement.</p></div>` },
      { id: 'aide', titre: 'Un souci, une idée', duree: 'Paramètres', avant: `<p>Roue dentée, puis <b>« Signaler un bug ou proposer une modification »</b>. Écrivez ce qui s’est passé et joignez une capture. Le patron reçoit le message, et vous voyez sa réponse au même endroit.</p>` },
    ],
    pied: 'Les captures viennent de la démo : noms, adresses et numéros sont inventés. Page écrite le 22 décembre 2026.',
  };
};
