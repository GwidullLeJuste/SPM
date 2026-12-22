# Product

<!-- impeccable:product-schema 1 -->

> Rédigé à partir du dépôt (CLAUDE.md, docs/PLAN.md, DESIGN.md, guides de mise en place).
> Règle de Ludwig : les points marqués *(déduit)* sont la recommandation de Claude, appliquée
> sans attendre ; Ludwig les corrige s'il le souhaite.

## Platform

ios

*(déduit)* Un seul code Expo (React Native) pour iPhone, Android, Mac (appli iPhone sur puce
Apple), web (Firebase Hosting) et Windows (fenêtre Tauri qui ouvre le site). Le langage visuel
est **iOS partout**, par choix, y compris sur Android et ordinateur (voir DESIGN.md) :
on ne l'adapte pas à chaque système.

## Users

Une petite entreprise de serrurerie / menuiserie / dépannage du bâtiment (S.P.M., Côte d'Azur)
qui intervient dans les logements des bailleurs sociaux. Cinq comptes :

- **Techniciens** (Romain, Ludwig) : sur le chantier, téléphone en main, parfois avec des gants,
  souvent pressés, parfois sans réseau. Ils voient leur journée, se rendent sur place (Waze,
  appel au locataire), font l'attestation ou le devis, prennent les photos, font signer,
  scannent factures et bons de livraison, remplissent leurs heures.
- **Bureau** (Justine, secrétaire ; Samantha, affichée « Secrétaire ») : surtout sur ordinateur.
  Reçoivent les bons de travaux des bailleurs, planifient, suivent ce qui est en retard,
  vérifient et envoient attestations et devis, gèrent factures, commandes, heures et absences.
- **Patron** (Phillipe) : vue d'ensemble, validation, équipe, signalements, sauvegardes.

## Product Purpose

Remplacer l'Excel, le Drive, FamilyWall, Kizeo Forms et les échanges WhatsApp par une seule
appli : chaque bon de travaux (BT) d'un bailleur arrive, est lu sans IA (OCR + règles par
bailleur), planifié, fait, attesté ou chiffré au bon BPU, puis classé (Drive, suivi) sans
ressaisie. Réussite : aucun bon oublié ou en retard sans qu'on le voie, aucune attestation à
retaper, le bureau sait à tout moment où en est chaque intervention.

## Positioning

Taillée pour une seule entreprise et ses bailleurs (Erilia, CDC Habitat, Batigère, Fac-Habitat,
Crous, Régie Parcs d'Azur, Enedis, Métropole) : lecteurs de BT propres à chaque bailleur,
codes et prix des BPU, attestations à la mise en page attendue par chaque bailleur, modèle
d'heures du comptable rempli tel quel. Fonctionne hors ligne et sans service d'IA payant.

## Operating Context

- Chantier : soleil, gants, une main, réseau faible ; portrait seulement sur téléphone.
- Bureau : ordinateur, souris et clavier, barre latérale, plusieurs documents ouverts.
- Documents réels : BT PDF des bailleurs, BPU (Excel), attestations et devis PDF, tickets et
  factures fournisseurs, modèle Excel d'heures du comptable, Drive « SPM Interventions ».
- Outils voisins : Waze, téléphone et SMS, agenda du téléphone, Gmail, connecteur Claude.

## Capabilities and Constraints

- Onglets principaux : Ma journée, Accueil (bureau), Bons, Agenda, Documents (attestations et
  devis), Annuaire, Factures, Commandes, Heures, Paramètres ; écrans Équipe, Mon compte,
  Sauvegardes, Signaler ou proposer.
- Rôles : patron, admin, secrétaire, technicien ; droits vérifiés par les règles Firestore.
- Hors ligne d'abord : file d'envoi, conflits résolus champ par champ.
- Notifications push seulement, pas d'écran de notifications.
- Vocabulaire : bon (BT), intervention sans bon, bon régularisé, attestation, devis, BPU,
  bailleur, gestionnaire, résidence, locataire, Documents, « À finir ».
- Langue : français uniquement.

## Brand Commitments

- Nom : **SPM** (entreprise S.P.M.). Logos des bailleurs dans `app/assets/images/bailleurs/`.
- Règle du gérant : **aucun emoji**, nulle part.
- Pas de motif religieux, parchemin, dorures ni polices anciennes (voir DESIGN.md).
- La couleur de chaque personne reste enregistrée mais n’est plus affichée (refonte du 22/12).
- « Retour » à gauche partout, pas de croix pour fermer.
- Textes simples, sans jargon technique, écrits pour des gens de terrain.

## Evidence on Hand

- Démo en ligne avec données inventées : https://gwidulllejuste.github.io/SPM/
- Système de design existant : DESIGN.md ; jetons dans `app/src/constants/theme.ts`.
- Guides de mise en place : `docs/guide-mise-en-place/`.
- Pas de témoignages, chiffres ni captures clients réels : ne pas en inventer.

## Product Principles

1. Le terrain d'abord : tout doit marcher d'une main, avec des gants, sans réseau.
2. Rien ne se perd : un bon en retard, une attestation à faire ou un conflit se voit toujours.
3. Ne jamais faire ressaisir : ce qui est lu, saisi ou signé une fois sert partout.
4. Chacun voit ce qui le concerne : le technicien sa journée, le bureau ce qui reste à traiter.
5. Ludwig tranche : proposer des variantes, appliquer la recommandée, montrer les autres.

## Accessibility & Inclusion

- Zones tactiles d'au moins 52 px (gants), texte courant d'au moins 17 px.
- Lisible en plein soleil ; mode clair et sombre selon le système.
