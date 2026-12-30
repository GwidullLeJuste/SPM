# Refonte du 22/12 : ce qui est fait, ce qui reste

Pour l’agent qui reprend. **À mettre à jour à chaque changement** (demande de Ludwig, 22/12). Demandes de Ludwig et consignes : `INSTRUCTIONS.md`, `DESIGN.md`, `CLAUDE.md`.
Branche de travail : `claude/laughing-ptolemy-zm7d8h`. Ludwig demande de tout pousser sur `main` une fois fini
(relecture de sécurité avant chaque envoi ; `main` publie la démo et Firebase).

## Fait

- Style verre sans couleur, fond d'écran au choix, « Documents », bouton SMS, nouveau logo, tous les écrans.
- Écrans larges (≥ 600 px : iPhone Duo ouvert, Mac, ordinateur) : barre latérale, liste des bons + fiche.
  Liste seule en dessous ; la saisie reste quand on plie (essayé dans la démo web).
- Fond d'écran « Ma photo » : « Recadrer ma photo » (doigt, pincement ou boutons), un cadrage écran debout et un écran
  couché ; sans réglage, la photo remplit l'écran. Essayé dans une copie web avec la photo activée ; à essayer sur un
  vrai iPhone et un vrai Android (gestes dans la fenêtre, flou, VoiceOver, TalkBack).
- Widgets iPhone ; Apple Watch (`app/targets/`).
- Android (style Android en verre, Apple garde le sien) : widgets, montre Wear OS (`app/montre-wear/`),
  Android TV (`app/tele-android/`). Ajoutés au projet par `app/plugins/with-wear.js`.
- Apple TV (`app/appletv/`) ; télé du bureau côté serveur (`functions/src/tv`) et réglage « Télé du bureau ».
- Voiture (demande du 22/12) : CarPlay (`app/plugins/carplay/`, existait, ajout du bouton « Appeler »)
  et Android Auto (nouveau, `app/modules/spm-voiture/`). Skill `.claude/skills/design-voiture/`,
  maquettes `voiture/voiture-maquettes.png`. 2 tests Android passent.
- Relecture de sécurité de la voiture : une faille (V1, `docs/securite/failles.md`), la fiche CarPlay restait
  affichée après déconnexion ; corrigée. Android Auto : minuteur retiré (Google ferme une appli qui change
  trop d'écran), redessin à l'affichage et à chaque changement des données.
- Guides PDF, `DEPLOIEMENT.md`, `DESIGN.md`, `PRODUCT.md`.
- CI `.github/workflows/apple-tv.yml` : compile l'Apple TV et vérifie le Swift de la montre à chaque
  modification du code Apple. Apple TV : compile. Montre : première vérification en échec
  (`Session.swift`), corrigée ; vérification verte le 22/12.
- 24/12 (demande de Ludwig) : plus de roue dentée « Paramètres » en haut de Ma journée et Suivi ; un appui sur la
  photo (ou les 3 lettres) de la personne ouvre les Paramètres (`components/bouton-parametres.tsx`). Ordinateur inchangé
  (Paramètres dans la barre latérale). Vu dans la démo web à 390 px ; pas essayé sur un vrai téléphone.
- 24/12 (demande de Ludwig) : « attestations à faire » (tuile de Ma journée, widget, « Attestations des techniciens »
  du Suivi) compte aussi les interventions d'hier ou d'avant restées au planning sans attestation (« Terminé » oublié),
  pas seulement les bons terminés (`interventionsSansAttestation`, `lib/accueil.ts`, testé). Pas vu sur un vrai téléphone.

- Photos de la GoPro (demande du 24/12, Ludwig seul, iPhone) : bouton « GoPro » sous « Photographier » et « Galerie »,
  fenêtre de choix. Variante écartée : trois boutons sur une ligne (« Photographier » est coupé à 390 px).
  Essayé dans la démo web avec une fausse caméra ; compilation : `.github/workflows/gopro-ios.yml`.
  Apple Watch : onglet « GoPro » avec un grand bouton « Photo » (Ludwig seul, pas sur Wear OS), sans l'iPhone.
  Depuis le 25/12 (demande de Ludwig) : onglet et ligne « Photos GoPro » de l'attestation montrés seulement si l'appli
  SPM est installée sur l'iPhone jumelé (`WCSession.isCompanionAppInstalled`, `Tournee.goproVisible`), car c'est elle
  qui copie les photos de la caméra.
- Historique des attestations (demande du 24/12) : la même personne qui corrige et revalide remplace sa version, sans ancienne
  gardée ; une autre personne fait une nouvelle version et l'ancienne reste. `lib/historique-attestation.ts`, règles
  `historiqueOk` et `versions/` (tests dans `tests/rules`), `functions/src/montre`. Devis inchangés.
- Attestation de A à Z sur l'Apple Watch (demande du 24/12, Ludwig seul) : constat, travaux, codes BPU, photos GoPro, avis,
  signatures, validation, sans l'iPhone.  Signature sur tout l'écran de la montre (demande du 24/12), image serrée sur le tracé par le serveur. Les photos sont copiées ensuite par l'iPhone et le PDF se refait. Serveur testé ;
  écrans vérifiés par la compilation seulement (`apple-tv.yml`).
- Attestation sur la montre sans réseau (demande du 25/12) : chaque saisie est gardée sur la montre (fichier protégé, effacé à la
  déconnexion demandée ou au changement de compte ; session coupée : gardé 7 jours) puis envoyée dans l'ordre au retour du réseau (`AttestationGardee.swift`). `montreCle` évite un double
  enregistrement ; l'heure de la signature est celle de la saisie. Réseau exigé pour chercher un code et pour valider.
  Modifiée ailleurs entre-temps : la personne choisit. Pas essayé sur une vraie montre.
- Montre autonome (demande du 25/12, « tout sauf l'onglet du bureau »), faits : option « Apple Watch » par compte
  (`users/{uid}.montreComplete`, écran Équipe ; techniciens et secrétaires, avec leurs droits ; GoPro : Ludwig seul) ;
  « Je commence », « Terminé », « Récupéré » sans réseau ; recherche des bons et de l'annuaire (`montreRecherche`, `Recherche.swift`, avec du réseau) ; agenda et urgences (`montreAgenda`, `Agenda.swift`, avec du réseau) ; commander du matériel et suivre (`montreCommande`, `Commander.swift`, avec du réseau) ; devis (`montreAttestation` avec `genre: "devis"`, saisies gardées sans réseau) ; relire attestations et devis, marquer envoyé (`montreDocuments`, `Documents.swift`, avec du réseau). première connexion sans l'iPhone (`ConnexionSeuleVue`, `Session.connecter(mail:motDePasse:)`). Rien d'essayé sur une vraie montre.
- Débug du 25/12 (demande de Ludwig) : version « validation » d'une attestation écrite seulement avec la validation
  (faille H1, règles testées) ; photo GoPro copiée mais pas encore envoyée (sans réseau) plus comptée « encore sur la
  GoPro » (`gopro-attente.tsx`) ; validation : révision / « à renvoyer » décidés au serveur seulement, plus d'après une
  fiche pas à jour, envoi rejoué sans rien réécrire (`file-envoi.ts`) ; attestation et devis : jamais validés sans au moins une
  photo (choix de Ludwig 25/12 ; iPhone, web, montre et serveur `montreAttestation` ; sur la montre sans GoPro : « Ajoutez la
  photo depuis l'iPhone »). Montre : compilée seulement par la CI. Pas essayé sur un vrai iPhone.
- 30/12 (choix de Ludwig, après essai des icônes seules) : sur la carte de Ma journée, « Y aller », « Appeler », « SMS »
  ont l'icône au-dessus et le texte (15) dessous, comme la fiche du bon (`texteDessous` de `Button`) : le texte ne
  touche plus le bord. Captures web 390 px ; pas vérifié sur un vrai iPhone.
- 30/12 (bug signalé par Ludwig) : agenda en liste, l'heure de début en gras passait à la ligne (« 07:0 » / « 0 ») sur
  iPhone. Colonne des heures plus à largeur fixe (`minWidth`, `agenda-liste.tsx`), heure jamais coupée. Vérifié dans la
  démo web avec le texte agrandi ; à revoir sur le vrai iPhone de Ludwig.

- 30/12 (demande de Ludwig) : attestation, carte « Type et lieu » en tête de « Ce qui a été fait » : type de l'élément
  (volet roulant, fenêtre…) et lieux (séjour, cuisine…), plusieurs choix pour chacun, « Autre » tapé à la main
  (`lib/types-lieux.ts`, `components/choix-multiples.tsx`, champs `typesElement` / `lieux`, bornés dans `firestore.rules`).
  Devinés à la création depuis l'objet du bon ; repliée une fois remplie (choix A, variante B toujours ouverte écartée).
  Sur le PDF (colonne de gauche) et dans « Documents » de la montre ; pas encore saisissable sur la montre ni sur Wear OS.
  Vu dans la démo web à 390 px ; pas essayé sur un vrai téléphone.
## À faire

Rien côté code pour la refonte. Restent les essais sur appareils et la mise en service (ci-dessous).

**Autres assistants (demande de Ludwig du 22/12).** Fait : **Claude et ChatGPT** par le même connecteur
(`docs/connecteur-claude.md`), avec les devis (`rediger_devis`, `modifier_devis`). Dernière précision de Ludwig :
**ChatGPT seulement** en plus de Claude ; Gemini, Siri et les autres ne sont pas à faire sauf nouvelle demande.

## Pas vérifié (Ludwig teste sur ses appareils)

- GoPro : jamais essayée avec une vraie caméra, un vrai iPhone ni une vraie montre (association, Wi-Fi, vitesse de copie, demandes d'iOS).
  Onglet caché sans l'appli SPM sur l'iPhone (25/12) : Swift pas compilé ici, à vérifier sur la montre (appli SPM retirée
  puis remise sur l'iPhone : l'onglet doit disparaître puis revenir).

- Connecteur : jamais essayé avec le vrai Claude ni le vrai ChatGPT (il faut Firebase en service) ; essayé en local
  (connexion, outils, numérotation des devis dans l'émulateur Firestore).
- iPhone réel (SMS, widgets), Apple Watch, Wear OS, Apple TV, Android TV : jamais essayés sur un appareil.
  Les captures Wear OS et Android TV viennent d'un outil de test (Robolectric), pas d'un émulateur.
- iPhone Duo : tailles estimées (466 × 678 et 669 × 951), pas vérifiées dans le simulateur Xcode.
- Le code Swift des widgets iPhone du module `spm-montre` (iOS) n'est pas couvert par la CI.

- Voiture : jamais essayée (ni voiture ni simulateur). L'appli Android entière n'a pas été compilée
  avec Android Auto ici (`jitpack.io` bloqué, dépendance d'`expo-blur`) : à vérifier au build EAS.
  Le module Swift `spm-voiture` (iOS) n'est pas couvert par la CI. L'appel depuis CarPlay est à essayer.

- **Swift CarPlay pas encore compilé** : GitHub n'a trouvé aucun Mac libre (deux essais le 22/12,
  runs 51068644298 et 51071859697). À relancer : GitHub › Actions › « Apple TV, Watch et CarPlay » › Re-run jobs.

## À la mise en service (pas du code)

- CarPlay : droit « Driving Task » à demander à Apple. Android Auto : facteur de forme dans Google
  Play. Guide Ludwig v35, partie O (Android Auto pas à pas).

- Variable de dépôt `SPM_URL` (sans elle « Logiciel Windows » échoue, comme avant la refonte).
- Google Play : facteurs de forme Wear OS et Android TV ; `EXPO_PUBLIC_FIREBASE_PROJECT_ID` dans EAS
  (l'appli Android TV en a besoin). Guide Ludwig, partie N.

## Changement de comportement à connaître

Agenda sur téléphone en portrait : une liste ; on ne touche plus une heure libre pour créer un
rendez-vous (bouton « + »). Grille à une colonne par technicien en paysage et sur écran large.

Ouverture de l'appli (24/12, demande de Ludwig) : le patron (et tout administrateur sans
`afficheSecretaire`) arrive sur « Ma journée », placé tout à gauche de la barre, puis « Suivi ».
Une fois par lancement et seulement depuis l'accueil (un lien de notification n'est pas détourné).
Testé sur la démo web (Phillipe, Ludwig → Ma journée ; Samantha, Romain inchangés). Pas vérifié
sur iPhone ni Android.
