# Refonte visuelle de l'appli SPM : « Liquid Glass coucher de soleil »

Consignes pour l'agent qui fait le travail. Tous les choix ci-dessous ont été faits par Ludwig
le 20/12 à partir de maquettes. **Ne les repropose pas, applique-les.** Pour ce qui n'est pas
décidé ici (écrans sans maquette), suis la règle du `CLAUDE.md` du dépôt : tu appliques
la variante que tu recommandes, puis tu montres les autres en captures.

Dossier : `docs/refonte-design/`
- `maquettes/` : captures (téléphone 390 px). Celles marquées `DISPOSITION-SEULEMENT` ou `STRUCTURE`
  donnent seulement la mise en page : les couleurs et le fond à suivre sont ceux des autres captures.
- `maquettes-html/` : les mêmes en HTML. Ouvre-les dans un navigateur pour lire les valeurs
  exactes : flou, opacités, reflets, rayons.
- `assets/fond-jour.png` et `assets/fond-soir.png` : les deux fonds d'écran (1170 × 2532), dessinés
  pour SPM, sans droits d'auteur.

Lis d'abord dans le dépôt : `CLAUDE.md`, `app/AGENTS.md`, `DESIGN.md`, `PRODUCT.md`.

---

## 1. Ce qui est décidé

1. **Un seul style : Liquid Glass.** L'appli n'a plus de style « iOS sans verre ».
   - Retirer l'interrupteur « Effet verre » des Paramètres.
   - Retirer le choix des thèmes de couleur (`FONDS` : Marine, Bleu, Sable…).
   - Le verre est toujours actif (`isGlass` toujours vrai).
2. **Clair ou sombre : suit le téléphone.** Il n'y a plus de défaut « sombre ». Un réglage
   « Mode sombre » reste dans « Fond d'écran », avec trois choix : Comme le téléphone (défaut),
   Clair, Sombre.
3. **Pas de couleur dans l'interface.** On n'utilise que du noir, du blanc et des gris.
   - Seules couleurs restantes :
     - les **logos des bailleurs** ;
     - le **rouge** pour ce qui est **en retard** et pour la ligne de l'heure actuelle dans l'Agenda.
   - Le bouton principal est **noir avec du texte blanc** en clair, **blanc avec du texte noir** en sombre.
   - Les états (Brouillon, Envoyée, À planifier, Faite…) sont du texte gris, pas des pastilles de couleur.
   - Faite = texte barré et pâli, et une coche.
4. **Fond d'écran.**
   - Par défaut : `fond-jour.png` en mode clair, `fond-soir.png` en mode sombre.
   - Réglage « Fond d'écran » dans les Paramètres (maquette 12), avec 4 choix :
     - **Coucher de soleil** (défaut) ;
     - **Dégradé gris** : en clair `#FAFAFB → #ECECEF → #DEDEE3` de haut en bas ;
       en sombre `#2C2C31 → #151518 → #060607` ;
     - **Uni** : `#EEEEF1` / `#000` ;
     - **Ma photo**.
   - Une option « Flouter ma photo » (activée par défaut).
   - **Ma photo** :
     - la choisir avec `expo-image-picker` ;
     - la réduire à 1600 px au plus (JPEG) avec `expo-image-manipulator` ;
     - la **garder seulement sur l'appareil**, jamais envoyée sur Firebase ;
     - la ranger par compte avec les outils de `app/src/lib/hors-ligne/compte.ts`, pour qu'elle
       soit effacée avec les données d'un autre compte ;
     - texte affiché sous le choix : « Votre photo reste sur ce téléphone. Elle n'est pas envoyée
       et les autres ne la voient pas. »
5. **Plus de grande carte de couleur.** La carte « Prochaine intervention » de Ma journée est en
   verre, comme les autres (fini la « couleur de la personne », pleine couleur).
6. **Onglets du bas :** Ma journée (Suivi pour le bureau ; le patron garde aussi sa Ma journée),
   Bons, Agenda, **Documents**.
   - **Documents = l'ancien « Classeur », renommé.**
   - Il garde Attestations, Devis, Factures, Commandes et Annuaire. Les factures et les bons de
     livraison y étaient déjà.
   - Renommer partout ce que la personne voit : titre de l'onglet, `tabBarAccessibilityLabel`,
     textes, guides, `DESIGN.md`, `PRODUCT.md`, `CLAUDE.md`.
   - Le nom de fichier `(tabs)/documents.tsx` ne change pas. Le paramètre `?onglet=` continue de marcher.
7. **Bouton SMS** sur la carte « Prochaine intervention » (maquettes 01 à 03). Voir le §3.

---

## 2. Le verre (valeurs des maquettes)

Toutes les surfaces sont en verre : cartes, tuiles, listes groupées, recherche, contrôle segmenté,
barre d'onglets, feuilles, et barre latérale sur ordinateur.

| | Clair (« givré ») | Sombre (« fumé ») |
|---|---|---|
| Teinte de la surface | `rgba(255,255,255,0.55)` | `rgba(22,22,26,0.62)` |
| Flou | 30 px, saturation 160 % | 34 px, saturation 160 %, luminosité 0,8 |
| Liseré | haut `rgba(255,255,255,.95)`, côtés `.6/.4`, bord `0 0 0 .5px rgba(0,0,0,.06)` | haut `rgba(255,255,255,.38)`, côtés `.12/.06` |
| Reflet | dégradé 140° blanc `.7` → 0 (35 %) … 0 → `.35` | blanc `.22` → 0 … 0 → `.07` |
| Ombre | `0 18px 36px -18px rgba(0,0,0,.25)` | `0 20px 40px -18px rgba(0,0,0,.7)` |
| Texte / secondaire | `#000` / `rgba(60,60,67,.62)` | `#fff` / `rgba(235,235,245,.6)` |
| Séparateurs | `rgba(60,60,67,.16)` | `rgba(255,255,255,.14)` |
| Pastille active (onglet, segment, filtre) | `rgba(0,0,0,.07)` | `rgba(255,255,255,.16)` |
| Rouge (retard, heure actuelle) | `#D7261E` | `#FF5A4F` |

- **Le reflet est dessiné sous le contenu, jamais par-dessus** : sinon les logos sont délavés.
- **Rayons** : grande carte 26, tuiles et listes 20, barre d'onglets 32, boutons en pilule.
- **Textes posés directement sur le fond** (grand titre, date, « La journée », heures de l'Agenda) :
  blanc avec l'ombre `0 1px 8px rgba(0,0,0,.3)` sur le coucher de soleil et sur une photo. En noir
  sur le Dégradé ou l'Uni en mode clair.
- **Rendu sur chaque plateforme** : on garde ce que `DESIGN.md` §3 « Avec verre » prévoit déjà
  (`GlassSurface`, `useSurface`) :
  - iOS 26 et plus : Liquid Glass natif (`expo-glass-effect`) ;
  - autres iOS : `expo-blur` ;
  - web : `backdrop-filter` ;
  - Android : translucide sans flou. Sur Android, monte l'opacité de la surface d'environ 0,15
    pour que le texte reste lisible sur le coucher de soleil.
- **Le fond se dessine dans `AppBackground`** (`app/src/components/ui/app-background.tsx`) : image
  plein écran (`cover`) à la place des taches de couleur.

---

## 3. Écran par écran

**Ma journée** (maquettes 01, 02). Fichiers : `components/ma-journee.tsx`, `ma-journee-carte.tsx`
(`CarteMaintenant`), `ma-journee-a-finir.tsx`.
- **En-tête** : la date en petit, puis le grand titre « Bonjour <prénom> », et l'avatar à droite.
  La roue des Paramètres reste où elle est (`BoutonParametres`).
- **Carte « Prochaine intervention »** :
  - en haut, le libellé, avec le logo du bailleur à droite ;
  - l'heure en très grand (chiffres alignés), suivie de « dans 25 min » ;
  - le locataire, puis l'adresse et l'objet ;
  - une barre de progression du temps restant avant le rendez-vous ;
  - **trois boutons côte à côte, avec icône et nom** : **Y aller** (bouton principal),
    **Appeler**, **SMS** (secondaires en verre). Hauteur ≥ 52 px.
- **Bouton SMS** : il ouvre une feuille « SMS à <nom> » (maquette 03).
  - Messages tout prêts :
    - « J'arrive dans N minutes » ;
    - « Je suis en bas de l'immeuble » ;
    - « J'ai du retard, j'arrive vers HH h MM » ;
    - « Rappel du rendez-vous ».
  - Le texte choisi s'affiche en entier, puis un bouton « Ouvrir dans Messages ».
  - Réutiliser `lib/message-locataire.ts` : `destinataireMessage`, le message de rendez-vous
    existant pour « Rappel du rendez-vous », et le lien `sms:` (`&body=` sur iOS, `?body=` ailleurs).
    S'inspirer aussi de `components/actions-rdv.tsx`.
  - Les trois nouveaux messages : signés « SPM », avec le nom du destinataire, ajoutés au même
    fichier avec des **tests** dans `message-locataire.test.ts`.
  - L'appli n'envoie rien elle-même : c'est le technicien qui appuie sur Envoyer.
  - **Sans numéro** : Appeler et SMS sont désactivés, avec un `accessibilityHint` qui le dit.
- **Trois tuiles** sous la carte : « N sur M faites », « N attestations à finir », « N h heures à
  remplir ». Petite icône ronde grise, sans couleur.
- **« La journée »** : liste groupée en verre. Logo du bailleur, nom, objet et ville, puis l'heure
  ou « Faite » avec une coche à droite.

**Bons** (maquettes 04, 05). Fichier : `(tabs)/bons.tsx`.
- Grand titre, et un bouton rond « + » (noir en clair, blanc en sombre).
- Recherche, puis contrôle segmenté Ouverts / À planifier / Faits. Garder les filtres actuels si
  l'écran en a d'autres.
- Lignes : logo du bailleur, nom, « BT n° · objet, ville », état en gris à droite.

**Agenda** (maquettes 06 à 09). Fichier : `(tabs)/calendrier.tsx`.
- **Téléphone** : semaine en bandeau, le jour choisi en pastille noire (blanche le soir), avec un
  point sous les jours qui ont des rendez-vous. En dessous, la liste du jour : heure de début et de
  fin à gauche, carte en verre à droite. Une ligne rouge marque l'heure actuelle, avec l'heure dans
  une pastille rouge.
- **Bureau, plusieurs techniciens** :
  - des boutons de filtre « Tous, Ludwig, Romain, Phillipe… » ;
  - sur chaque rendez-vous, l'avatar de chaque technicien prévu (photo si elle existe, sinon les
    3 lettres en noir et blanc) ;
  - deux techniciens sur un bon : leurs avatars se chevauchent (veiller à ce que les lettres ne
    soient pas coupées, ce qui est le cas sur la maquette).
- **Ordinateur (≥ 1024 px)** : une colonne par technicien, avec la grille des heures (maquette 09).
- **Couleurs** : plus de couleur par personne ni de bande de couleur. Un rendez-vous fait est
  pâli et barré.
- Garder toutes les fonctions actuelles de l'Agenda : ce sont les surfaces et les couleurs qui
  changent, pas le fonctionnement.

**Documents** (maquettes 10, 11). Fichiers : `(tabs)/documents.tsx`, `components/choix-classeur.tsx`.
- En haut, **5 tuiles** en verre (grille de 3 colonnes) : icône, nom, et ce qui reste à faire.
  - Attestations : « 3 à finir » ;
  - Devis : « 1 à envoyer » ;
  - Factures : « 2 à rembourser » ;
  - Commandes : « 1 à récupérer » ;
  - Annuaire : nombre de contacts.
- La tuile ouverte est pleine : noire en clair, blanche en sombre.
- Les compteurs viennent des données déjà chargées par l'écran : pas de nouvelle requête Firestore
  pour ça.
- Ensuite la liste de la rubrique, comme aujourd'hui : état en gris, « En retard » en rouge.
- Renommer `ChoixClasseur` et les composants associés n'est pas demandé. Seul le texte visible change.

**Fiche d'un bon, Suivi du bureau** (maquettes 14, 15) : suivre la **disposition** seulement, avec
le verre et sans couleur.
- **Fiche d'un bon** :
  - en-tête : logo du bailleur avec le n° du bon en grand, puis les pastilles d'état en gris
    (« Urgent » ou « En retard » en rouge) ;
  - carte du locataire avec Y aller, Appeler, SMS ;
  - infos en lignes groupées avec icône (rendez-vous, code d'accès, technicien) ;
  - la demande ;
  - le bouton principal en bas (« Faire l'attestation »).
- **Suivi** : grande carte en verre « À traiter maintenant », tuiles, « Équipe aujourd'hui ».
  Le bouton « Attribuer » de la maquette **n'existe pas** dans l'appli : ne l'ajoute pas. Mets à
  la place une action qui existe déjà.

**Tous les autres écrans** (attestation, devis, factures, heures, paramètres, connexion, équipe,
mon compte, sauvegardes…) : mêmes surfaces, même typographie, aucune couleur sauf les logos et
le rouge. Pas de nouvelle mise en page sans montrer de variantes.

---

## 3 bis. Widgets, écran verrouillé, Apple Watch (maquettes 16 à 19)

Ce qui existe déjà et qui change seulement d'aspect : même contenu, mêmes liens, mêmes données.

**Widgets de l'iPhone et d'Android** (`app/src/widgets/index.ios.tsx`, `index.android.tsx`, réglés
dans `app.json` → `expo-widgets`) : Prochaine intervention, Ma journée, Matériel à récupérer, À faire.
- Mêmes règles que l'appli :
  - noir et blanc, logos des bailleurs, rouge seulement pour « en retard » ;
  - heure en très grand ;
  - fait = barré et pâli.
- Fond du widget : celui du système. iOS gère lui-même les modes clair, sombre, teinté et
  transparent : ne pas forcer de fond de couleur, et vérifier le rendu dans chacun de ces modes.
- Sur Android, fond blanc ou noir légèrement transparent, selon le mode du téléphone.
- Écran verrouillé (`accessory…`) : texte blanc seul, comme le veut iOS.
- **Activité en direct** (`EnCours`, `createLiveActivity`) : fond sombre translucide, logo du
  bailleur, locataire, objet, adresse, minutes restantes, et barre de temps blanche.

**Apple Watch** (`app/targets/montre/*.swift`) et widgets du cadran (`app/targets/montre-cadran/`) :
- **Fond des écrans de l'appli** : dégradé « coucher de soleil » plein écran, de haut en bas
  `#C77F68 → #7D5A73 → #2B3F5C → #121B2A` (SwiftUI `.containerBackground` ou `LinearGradient`).
- **Cartes** en verre clair : `.background(.ultraThinMaterial)` ou blanc à 14 %. Texte blanc.
- **Bouton principal** blanc avec du texte noir.
- **Lignes de la tournée** : heure, logo du bailleur, nom, ville. Une seule ligne de texte par
  champ, coupée si trop longue.
- **Le vert de « En cours » est retiré** (`Vues.swift`) : on affiche le texte « En cours » en blanc,
  avec la barre de temps.
- **Fiche** : on ajoute **Appeler** et **SMS** à côté de « Y aller ». Aujourd'hui le bouton
  s'appelle « Itinéraire » : le renommer en « Y aller ».
  - Liens `tel:` et `sms:`, avec `WKExtension.shared().openSystemURL` ou `openURL`. Vérifier
    sur une vraie montre que ça ouvre bien Téléphone et Messages.
  - Le numéro est celui du bon. S'il manque, il faut l'ajouter aux données envoyées à la montre
    (`Modeles.swift`, `Liaison.swift`, et le côté iPhone `modules/spm-montre`), sans rien envoyer
    de plus que ce numéro.
  - Pas de numéro : boutons masqués.
- **Accès et matériel** : cartes en verre. « Je commence » et « Terminé » restent tels quels.
- **Widgets du cadran** : ne pas mettre de fond. Le cadran impose le noir et sa propre teinte :
  on garde le texte blanc et la barre de temps.
- La variante sur fond noir (maquette 19) n'a pas été retenue.

**Montres Android (Wear OS)** (demande de Ludwig du 22/12) : la même chose que l'Apple Watch
(tournée, fiche avec Y aller / Appeler / SMS, accès, matériel, « Je commence » / « Terminé »),
même aspect (dégradé coucher de soleil, cartes en verre, noir et blanc), mêmes données
(`montreTournee` / `montreAction`), rien de plus sur la montre que sur l'Apple Watch.

**CarPlay** (`plugins/with-carplay.js`) : les écrans CarPlay sont dessinés par le système. Rien à
changer.

---

## 3 ter. Ordinateur et Mac (maquettes 20 à 22)

Le logiciel Windows (`bureau/`, qui ouvre l'appli web) et le Mac (l'appli iPhone sur un Mac à puce
Apple) suivent les mêmes règles. La seule différence est la mise en page des écrans larges
(`useLayoutFormat` différent de `"mobile"`).

- **Retenu (maquettes 20 et 21)** : on garde la **barre latérale** qui existe déjà, mais en verre et
  détachée du bord. Elle contient :
  - en haut, Suivi (Ma journée pour un technicien), Bons, Agenda et Documents, avec le nombre de choses
    à faire ;
  - puis Réglages ;
  - en bas, la personne connectée.
  Le fond d'écran (coucher de soleil, ou le soir en mode sombre) prend toute la fenêtre.
- **Bons sur ordinateur** : la liste à gauche et la fiche du bon sélectionné à droite, sans changer de
  page. La fiche garde les boutons « Y aller », « Appeler » et « SMS ». La recherche, les filtres
  « Ouverts / À planifier / Faits » et « Nouveau bon » sont en haut à droite du titre.
- **Agenda sur ordinateur** : une colonne par technicien (maquette 21), comme décrit au §3, avec les
  jours de la semaine en haut à droite.
- Les autres écrans (Documents, Suivi) suivent le même principe : contenu en cartes de verre, détail
  à droite quand il y a une liste.
- **Non retenu (maquette 22)** : les onglets en haut, au centre, sans barre latérale. Cette version
  perd de la place et n'affiche pas la fiche à côté de la liste.
- Windows : les boutons de fenêtre (réduire, agrandir, fermer) restent ceux du système. Mac : les
  boutons ronds de la fenêtre se trouvent dans le coin de la barre latérale.

---

## 3 quater. Logo (maquette 24, déjà fait le 22/12)

Le logo est **déjà en place** dans le dépôt : le **porte-clés**, grande étiquette blanche droite avec
« SPM » en bleu nuit, et une clé argentée sur la même boucle, devant et écartée sur le côté, sur un
fond coucher de soleil (variante C choisie par Ludwig, étiquette centrée). Fichiers :
- l'icône iPhone, Mac et montre : `app/assets/expo.icon` (couches `etiquette` et `marque`) ;
- les autres icônes : `app/assets/images/icon.png`, `splash-icon.png`, `android-icon-*`, `favicon.png` ;
- l'icône Windows et Mac : `bureau/src-tauri/icons/*`.

Les dessins sont refaits par `maquettes-html/logo-gen.py`. **Il n'y a rien à refaire.** Le logo de
l'écran de connexion (`splash-icon.png`) suit tout seul.

---

## 3 quinquies. iPhone Duo : tous les formats (demande de Ludwig, 22/12)

**Tous les écrans de la refonte doivent marcher sur tous les formats de l'iPhone Duo** (iPhone
pliant) : fermé, ouvert en hauteur, ouvert en largeur, partiellement plié (« tente », « livre »),
et fenêtre redimensionnée (recopie de l'iPhone sur Mac). Le passage de l'un à l'autre se fait
appli ouverte, sans rien perdre (saisie en cours, page, position de défilement).

Ce qu'Apple demande (https://developer.apple.com/iphone-duo/prepare/) :
- **Mettre en page selon la place disponible** (`useWindowDimensions`), jamais selon le modèle,
  l'orientation du téléphone, ni une taille en dur (ex. hauteur = 844). Pas de détection du pli :
  Apple n'en donne pas sur cette page.
- L'écran a toutes les combinaisons de largeur et de hauteur : une grande largeur ne veut pas
  dire « iPad ».
- La taille de l'appli change à chaque pliage et n'est pas toujours celle de l'écran.
- Les images en plein cadre (fond d'écran, photos) ne doivent pas couper leur contenu utile.
- Compiler avec le SDK iOS 27.1 pour occuper tout l'écran. Apple prévient qu'alors les barres
  d'onglets passent à la verticale, sous la barre d'état à droite : vérifier les marges de sécurité
  (`useSafeAreaInsets`) avec notre barre d'onglets.

Tailles (à **vérifier dans le simulateur Xcode 27.1**, Apple ne les publie pas en points ; chiffres
d'un site tiers) : fermé environ 466 × 678, ouvert environ 669 × 951 (écrans de 5,4 et 7,6 pouces).

Disposition à appliquer (recommandation retenue) :
- **Fermé** (largeur < 600) : la version téléphone. Attention, l'écran est plus court que nos
  maquettes (678 au lieu de 844) : tout doit défiler, les boutons principaux restent visibles.
- **Ouvert** (largeur ≥ 600) : la version large du §3 ter (liste à gauche, fiche à droite ; agenda
  par technicien), avec la barre latérale réduite aux icônes. Le même seuil sert en hauteur et en
  largeur. `useLayoutFormat` renvoie aujourd'hui toujours « mobile » hors du web : à corriger.
- Widgets et activité en direct : vérifier les deux écrans.

---

## 4. Règles du dépôt à respecter (rappel)

- **Couleurs** : uniquement par les jetons (`useDesign()` / `useTheme()`), jamais en dur dans
  les écrans. Mettre à jour `app/src/constants/theme.ts` : `Colors`, `VerreColors`, `Elevation`.
  Supprimer les jetons devenus inutiles seulement s'ils ne servent plus nulle part.
- **Icônes et symboles** : `Icon` / `Icons` (`components/ui/icon.tsx`). **Aucun emoji.** Les
  « ✓ » et « ‹ » des maquettes sont des icônes.
- **Tailles** : texte courant ≥ 17 (`Type.body`). Métadonnées à 15 (`Type.small`). Zones
  tactiles ≥ 52 px (`MinTouchSize`). Heures et nombres avec `ChiffresAlignes`.
- **Accessibilité** : contraste suffisant sur le coucher de soleil (vérifie surtout les textes
  gris sur la partie la plus claire du ciel), libellés d'accessibilité, « Réduire les animations »
  respecté.
- **Ordinateur** : la barre latérale et les états survol / focus restent, en verre.
- **Réglages enregistrés** : `hooks/use-app-style.tsx`.
  - Supprimer `verre` et `fond` (couleurs).
  - Ajouter `fondEcran` : `'soleil' | 'degrade' | 'uni' | 'photo'` et `flouPhoto`.
  - Nouvelle clé de stockage pour ne pas relire les anciens choix.
  - Rien d'autre à enregistrer sur le compte que ce qui l'est déjà.
- **« Ma couleur »** dans les Paramètres et « Mon compte » : la cacher, puisqu'elle ne sert plus
  à l'écran. Garder le champ `color` en base, il sert encore aux notifications ou au Drive s'il
  y est utilisé (vérifie avant).
- **Vérifications avant chaque commit**, dans `app/` : `npx tsc --noEmit`, `npx expo lint`,
  les tests existants. Puis une **revue de sécurité** du diff (skill `security-review`, sinon
  `/claude-security` « Scan changes », sinon un sous-agent indépendant). Corriger ce qu'elle
  trouve. Toute faille va dans `docs/securite/failles.md`.
  - Point à vérifier en particulier : la photo de fond ne doit jamais quitter l'appareil ni
    survivre à un changement de compte.
- **Captures** à 390 px de chaque écran changé, **en clair et en sombre**, envoyées à Ludwig.
- **Documentation à mettre à jour** dans le même travail :
  - `DESIGN.md` : à réécrire. La « règle des 4 versions » devient 2 versions (clair / sombre),
    tout en verre, sans couleur, avec le fond d'écran.
  - `PRODUCT.md` et `CLAUDE.md` : « Classeur » devient « Documents ». Retirer « couleur de la
    personne sur la carte de Ma journée ». Ajouter le fond d'écran et le bouton SMS.
  - Les guides `docs/guide-mise-en-place/*.html` s'ils parlent du Classeur ou du style. Monter
    leur version et les rendre (`rendre-tout.sh`).
- **Git** : travailler sur une branche, faire de petits commits, ne jamais pousser sur `main`.
  Pas de demande de fusion sans que Ludwig la demande.

## 5. Ordre conseillé (un commit par étape)

1. Jetons et verre : `theme.ts`, `GlassSurface`, `AppBackground` avec les deux images, réglages
   de `use-app-style`.
2. Feuille Paramètres → « Fond d'écran » : choix, photo, flou, mode sombre. Retirer l'interrupteur
   verre et les thèmes.
3. Barre d'onglets et renommage en « Documents ».
4. Ma journée, avec le bouton SMS et les tests des messages.
5. Bons, puis Documents.
6. Agenda : téléphone, bureau, ordinateur (et liste + fiche des bons sur ordinateur, §3 ter).
7. Fiche d'un bon, Suivi, puis le reste des écrans.
7 bis. Widgets (iPhone, Android, activité en direct), puis Apple Watch et widgets du cadran.
7 ter. iPhone Duo : tous les formats (§3 quinquies).
8. Documentation et guides.

Après chaque étape : vérifications, revue de sécurité, captures en clair et en sombre, commit.
