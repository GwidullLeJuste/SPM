# SPM Bons — Système de design

Style **iOS** (comme les applis Apple : couleurs système, listes groupées, titres larges), avec ou sans la couche **verre**.
Interdits : textures parchemin, cadres ou bordures dorés, polices à empattement anciennes, vitraux, tout motif religieux, **tout emoji** (règle du gérant). Police : police système moderne uniquement. Icônes : icônes au trait via `app/src/components/ui/icon.tsx` (`<Icon name={Icons.xxx} />`).

## 1. Règle des 4 versions

Chaque écran et chaque composant doit être correct **avec et sans verre × clair et sombre** :

| | Clair | Sombre |
|---|---|---|
| **iOS** (défaut) | cartes et champs pleins sans bordure, fond gris système ; barres et feuilles en verre | idem en sombre |
| **iOS + verre** | cartes et champs translucides, fond dégradé doux | idem en sombre |

- Réglages par défaut (19/12, critique Impeccable) : **iOS sans verre**, thème **Marine**, mode **sombre**. L'effet verre est un interrupteur de la feuille « Paramètres » (roue dentée dans l'en-tête de Ma journée / Suivi). Il est enregistré sur l'appareil (AsyncStorage, clé `spm-style-2` : `'ios'` ou `'verre'`, verre seulement si `'verre'` ; l'ancienne clé `spm-style` n'est plus relue) et sur le compte : `const { verre, setVerre } = useAppStyle()`. `useDesign()` donne `isIos` (toujours vrai) et `isGlass`.
- Le schéma clair / sombre suit **le système**.
- Les couleurs passent **uniquement par les jetons** : `const { colors, isGlass, elevation, scheme } = useDesign()` (ou `useTheme()` pour les couleurs seules). Aucune couleur en dur dans les écrans.
- Ne dessinez pas vous-même de verre : utilisez `GlassSurface`, `Card`, `ListGroup` ou `useSurface()`.

## 2. Jetons (`app/src/constants/theme.ts`)

### Couleurs (`Colors.light` / `Colors.dark`)

| Jeton | Usage |
|---|---|
| `text`, `textSecondary` | texte principal / secondaire |
| `background` | fond uni (sans verre, base du dégradé avec verre) |
| `backgroundElement`, `backgroundSelected` | champs sans verre, survol / appui |
| `card`, `border`, `separator` | cartes sans verre, bordure fine, traits de liste |
| `primary`, `primaryPressed`, `onPrimary`, `primarySoft` | accent unique bleu SPM ; `primarySoft` = pilule active (onglet, filtre, segment) |
| `danger`, `onDanger`, `dangerSoft` | **en retard**, erreurs, suppression |
| `success`, `successSoft` | terminé, confirmé |
| `warning`, `warningSoft` | à planifier, attention |
| `glass`, `glassStrong`, `glassVeil`, `glassHi`, `glassEdge` | verre (cartes / barres / voile / liseré clair 1 px / bord) |
| `bgTint1`, `bgTint2` | teintes du fond dégradé Verre |
| `scrim` | voile derrière une feuille modale |

### Autres jetons

- `Elevation[scheme]` : `glass` (ombre douce des cartes), `bar` (bulle, barre d'onglets, feuilles), `accent` (halo du bouton principal). Utilisés seulement en Verre.
- `Type` : `caption 14` (badges uniquement), `small 15` (métadonnées seulement : date, numéro, aide courte), **`body 17` (minimum du texte courant, y compris une info secondaire utile comme l'adresse)**, `bodyLarge 18` (champs, boutons), `buttonXl 19` (gros bouton d'action principale), `section 20`, `header 22`, `title 28`, `largeTitle 30` (grand titre d'onglet, gras). Libellés de la barre d'onglets : 13 (12 au-delà de 8 lettres : « Ma journée », « Paramètres »).
- `ChiffresAlignes` (`fontVariant: ['tabular-nums']`) : à ajouter au style des heures et des nombres (badges, tuiles, horaires) pour qu'ils restent alignés.
- `Spacing` : 2, 4, 8, 16, 24, 32, 64.
- `Radius` : `card 22` / `cardIos 12` (Verre) / `cardClassic 16` (sans verre), `control 16`, `bubble 22`, `tabBar 28`, `sheet 28`, `pill`.
- `MinTouchSize = 52` : **toute zone tactile ≥ 52 px** (gants, chantier). Les boutons ronds font 44 px visibles avec une marge tactile (`hitSlop`) jusqu'à 52.
- `Layout` : `desktopBreakpoint 1024`, `sidebarBreakpoint 700`, `sidebarWidth 264`, `sidebarCompactWidth 88`, `desktopMaxWidth 1100`, `chromeMargin 12`, `headerButton 44`, `tabBarHeight 66`.
- `Motion` : `bezier [.3,.7,.2,1]`, durées `fast 300` / `normal 380` / `slow 450`, `stagger 45`, `pressedScale 0.97`, `slide 12`.

## 3. iOS, avec ou sans verre

**Base iOS (toujours)**
- Couleurs système d'Apple (`IosColors`), seul l'accent vient du thème choisi.
- En-tête en barre pleine largeur (titre large pour les onglets, « Retour » + titre centré ailleurs), icônes de liste en carrés de couleur, contrôle segmenté à pastille blanche, boutons en pilule (secondaire teinté sans bordure).

**Sans verre (défaut)**
- Style « Bleu SPM sobre » : fond uni `background` (#F2F3F6 en clair, gris très clair et net ; noir en sombre), cartes `card` blanches (#1C1C1E en sombre) et champs `backgroundElement` (#E6E8ED en clair) pleins, sans bordure ni ombre (angles 16 / 10 px). Texte secondaire `textSecondary` #55565C en clair.
- Hiérarchie par la taille et le poids du texte, pas par des liserés de couleur : la couleur sert aux états (rouge en retard, vert fait, orange attention) et à l'action principale.
- **Jamais de bande de couleur sur un côté** d'une carte, d'une tuile ou d'un bandeau (contour complet, fond teinté ou icône à la place). Seule exception : les blocs de rendez-vous de la grille de l'Agenda (comme le Calendrier d'iOS).
- **Couleur de la personne** : la carte « maintenant » de Ma journée (pleine couleur, choix de Ludwig), la frise et les pastilles ; les autres cartes restent normales.
- **Pas d'icône « magique »** (baguette, étoiles) : l'appli n'a pas d'IA. « Faire l'attestation » = feuille et crayon (`Icons.rediger`).
- Barre d'onglets, en-tête et feuilles en verre (Liquid Glass sur iOS 26+).

**Avec verre**
- Fond d'écran coloré : taches radiales de la couleur d'accent (`AppBackground`, dessiné par `<Screen>`), pour que le verre ait quelque chose à flouter.
- Couleurs `VerreColors` : surfaces nettement transparentes (`glass` 40 %), bord clair `glassEdge`, reflet `glassSheen`.
- Toutes les surfaces (cartes, champs, barres, feuilles) :
  - iOS 26+ : Liquid Glass natif (`expo-glass-effect`, `GlassView`, « clear » pour les cartes, « regular » pour les barres) ;
  - autres iOS : `expo-blur` (`BlurView`) + voile `glassVeil` ;
  - web : `backdrop-filter: blur() saturate(180%)` ;
  - Android : translucide sans flou (plus fluide).
- Liseré de lumière (ombres intérieures `glassHi` en haut, `glassVeil` en bas), reflet en dégradé en haut à gauche, ombre douce `Elevation.glass`.
- Le bouton principal a un léger halo ; survol et appui restent translucides.

## 4. Mises en page

L'app est **verrouillée en portrait** sur téléphone et tablette. Il n'y a que deux formats (`useLayoutFormat()`) :

### Mobile (`'mobile'` : iOS, Android, et web < 700 px)
- **Bulle d'en-tête flottante** en haut (`AppHeader`, rayon 22, à 12 px des bords, sous la zone sûre) : titre de l'écran + boutons ronds 44 px (`IconButton`) à droite.
- **Paramètres** : roue dentée (`BoutonParametres`, `app/src/components/bouton-parametres.tsx`) dans l'en-tête de Ma journée et du Suivi ; elle défile avec la page, jamais posée par-dessus les cartes.
- **Onglets** (téléphone) : Ma journée / Suivi, (Ma journée du patron), Agenda, **Bons**, Documents (ancien Classeur). Il garde Attestations, Devis, Factures, Commandes, Annuaire.
- **Barre d'onglets flottante** en bas (rayon 28, marges 12 px, ombre) : icône au-dessus d'un libellé court ; onglet actif = pilule `primarySoft`.
- Le contenu défile **sous** la bulle et la barre : `<Screen>` réserve la place tout seul.

### Ordinateur (web uniquement, souris + clavier, secrétaires)
- `'desktop'` (≥ 1024 px) : **barre latérale** à gauche (en verre), logo « SPM », onglets en lignes (icône + libellé), actif en pilule accent, compte en bas.
- `'desktop-compact'` (700–1024 px) : barre latérale réduite aux icônes.
- Pas de barre en bas. La bulle du haut devient l'en-tête de page (titre 28 px), alignée sur une **colonne centrée de 1100 px max**.
- Les listes peuvent passer sur 2 colonnes ou en lignes de type tableau (`useIsDesktop()`).
- Toutes les surfaces pressables du kit (`PressableScale`) ont un **état survol**, un **curseur main** et un **anneau de focus** accent (2,5 px), visible seulement au clavier. L'ordre de tabulation suit l'ordre visuel. Échap ferme les feuilles.

### Règles pour les écrans
- Envelopper chaque écran dans `<Screen>` : fond, largeur max et place de l'en-tête et de la barre sont gérés.
- Pour une `FlatList` / `SectionList` plein écran : `<Screen scroll={false} padded={false}>` + `const { top, bottom } = useChromeInsets()` → `contentContainerStyle={{ paddingTop: top + 16, paddingBottom: bottom + 32, paddingHorizontal: 16 }}`.
- Titre de l'en-tête : `options.title` (Stack.Screen / Tabs.Screen) ; boutons supplémentaires : `options.headerRight` (rendu dans la bulle, à mettre dans des `IconButton`).
- Les écrans empilés (fiche bon, document, contact) ont la même bulle avec un bouton Retour.

## 5. Composants (`import { … } from '@/components/ui'`)

Les props existantes n'ont pas changé. Les nouvelles props sont toutes facultatives.

| Composant | Props principales |
|---|---|
| `Screen` | `scroll?`, `edges?`, `keyboardAvoiding?`, `refreshControl?`, `padded?`, `contentStyle?` |
| `Card` | `onPress?`, `accessibilityLabel?`, `accent?: 'primary'\|'danger'\|'success'\|'warning'` (seul `danger` dessine un **contour** rouge complet ; les autres valeurs ne dessinent plus rien — pour un avertissement, fond `warningSoft` + icône `Icons.warning`), `accentColor?` (contour d'une couleur libre, ex. technicien), `style?`, `index?` (apparition en cascade) |
| `Button` | `title`, `onPress?`, `variant?: 'primary'\|'secondary'\|'danger'\|'ghost'\|'inverse'\|'inverseOutline'` (`inverse` = fond blanc `card`, texte accent, et `inverseOutline` = contour clair, texte `onPrimary` : à poser sur une carte couleur d'accent, toujours pleins même en verre), `loading?`, `disabled?`, `icon?`, `size?: 'xl'(64, texte 19 gras ; en verre, un `primary` xl reste plein)\|'large'(56)\|'medium'(52)`, `fullWidth?` |
| `Badge` | `label`, `tone?: 'neutral'\|'primary'\|'danger'\|'success'\|'warning'` (texte seul dans une pilule, sans point ; ne pas afficher un compteur à 0) |
| `StatutMot` | `statut` (`StatutVisuel`) : état écrit en entier (pictogramme + mot, 14 px, une ligne) ; passé à `LigneCarte` / `LigneBon` par `statut`, à droite du locataire |
| `AFinir` | `choses`, `titre?` (« À finir », « À traiter »), `vide?` : liste nombre + libellé + verbe ; « À finir » de Ma journée et « À traiter » du Suivi (plus de grille de compteurs) |
| `TextField` | props de `TextInput` + `label`, `error?`, `hint?`, `required?`, `secureToggle?`, `containerStyle?` |
| `EmptyState` | `title`, `message?`, `icon?`, `actionLabel?`, `onAction?` |
| `LoadingView` | `message?` |
| `Collapsible` | `title`, `children` |
| `GlassSurface` | `variant?: 'card'\|'control'\|'bubble'\|'bar'\|'sheet'`, `radius?`, `flat?` + props de `View` |
| `useSurface({variant, radius, flat})` | `{ style, layers, radius }` pour faire d'un `Pressable` une surface (`layers` en premiers enfants) |
| `AppHeader` | `title`, `subtitle?`, `onBack?`, `left?`, `right?`, `bottom?` (ex. `SearchField`, rangée de `Chip`), `safeTop?` |
| `Bubble` | `children`, `safeTop?`, `style?` (bulle flottante seule) |
| `IconButton` | `icon`, `accessibilityLabel` (obligatoire), `onPress?`, `variant?: 'glass'\|'tinted'\|'filled'\|'plain'`, `size?` (44), `active?`, `color?`, `dot?` (pastille rouge), `disabled?` |
| `SectionTitle` | `title`, `count?`, `tone?` (`'danger'` pour « En retard »), `actionLabel?`, `onAction?` |
| `Chip` | `label`, `selected?`, `onPress?`, `icon?`, `count?`, `tone?: 'primary'\|'danger'` (filtre bascule) |
| `SearchField` | `value`, `onChangeText`, `placeholder?` (« Rechercher… »), `onClear?` + props de `TextInput` |
| `ListRow` | `title`, `subtitle?` (17 par défaut), `subtitleSmall?` (sous-titre 15 pour une simple métadonnée), `icon?`, `iconTone?`, `left?`, `right?`, `chevron?`, `onPress?`, `destructive?`, `separator?` |
| `ListGroup` | `children` (des `ListRow`) : surface + séparateurs automatiques (aucun en plus si la ligne a déjà `separator`) |
| `ListSeparator` | `inset?` (pour `ItemSeparatorComponent`) |
| `SegmentedControl` | `options: {value,label,icon?}[]`, `value`, `onChange`, `accessibilityLabel?` |
| `Sheet` | `visible`, `onClose`, `title?`, `children` (en bas sur mobile, centrée sur ordinateur) |
| `SettingsSheet` | `visible`, `onClose`, `userName?`, `userEmail?`, `roleLabel?`, `onSignOut?` (contient l’interrupteur « Effet verre ») |
| `TabBar`, `Sidebar` | utilisés par `app/src/app/(tabs)/_layout.tsx` uniquement |
| `PressableScale` | props de `Pressable` ; `style` / `children` peuvent être des fonctions de `{ pressed, hovered, focused }` |
| `Appear` / `appearAnimation(i)` | apparition en fondu + glissement, en cascade selon l'index |
| `AppBackground` | fond (dégradé avec verre / uni sans) |

Hooks : `useAppStyle`, `useDesign`, `useTheme`, `useLayoutFormat`, `useIsDesktop`, `useChromeInsets`, `useReduceMotion`, `useKeyboardNavigation`.

Conventions : « en retard » = `danger` (Card `accent="danger"`, contour rouge, Badge `tone="danger"`, SectionTitle `tone="danger"`) ; terminé = `success` ; à planifier = `warning`.

## 6. Animations

- Courbe `cubic-bezier(.3,.7,.2,1)`, durées de 300 à 450 ms.
- Changement d'onglet : fondu + glissement de 12 px (380 ms).
- Cartes en liste : `<Card index={i}>` ou `<Appear index={i}>`, avec un décalage de 45 ms par carte (plafonné à 12 cartes).
- Listes groupées (`ListGroup`) : les lignes arrivent toujours en cascade (fondu + 12 px, 45 ms). Sections repliables : chevron qui tourne (`ChevronAnime`), contenu en cascade. État vide : pastille, titre, message, bouton l'un après l'autre.
- Changement d'un compteur (`Badge`) ou d'un état (`StatutIcone`) : petit « pop » sans rebond (`usePop`), jamais au premier affichage.
- Appui : réduction à 0,97 (`PressableScale`, déjà inclus dans `Card`, `Button`, `Chip`, `IconButton`, `ListRow` et les onglets).
- Pilule active : fondu de 300 ms. Feuille : montée de 450 ms.
- Si l'OS demande de « réduire les animations », tout est désactivé (`ReduceMotion.System`, `useReduceMotion()`).
- Sur le web, les apparitions passent par des animations CSS (`appearWebStyle`, `webStyles.sheetIn`, seulement `transform` + `opacity`, `animation-fill-mode: backwards`), pas par Reanimated qui fausse la mise en page de react-native-web.
- Web : chaque page (`Screen`) fait apparaître ses blocs en cascade par une règle CSS globale (`[data-spm-cascade] > div > *`, aucun conteneur ajouté) ; `cascadeEnfants` fait de même pour les enfants d'une View (tuiles de l'accueil). Glissement 20 px (`Motion.appearSlide`), 60 ms entre deux blocs.
- Chiffres de l'accueil : défilent jusqu'à leur valeur (`useCompteur`, 700 ms). Icône de l'onglet choisi : petit pop.
- Choix exclusif (`SegmentedControl`) : la pilule glisse jusqu'à l'option touchée (300 ms), posée sans glisser au premier affichage.
- Chargement (`LoadingView`) : cartes grises qui respirent (squelette, défaut) ; `forme="roue"` pour la connexion, l'itinéraire et les chargements dans une page.
- Agenda : le jour (et le titre, et le mois de « Aller à une date ») arrive par le côté quand on change de date (`Glisse`, 420 ms, 60 px ; de la droite si on avance).
- Réussite : coche au centre (`montrerCoche`, `CocheHost`) — rond vert 0,25 → 1, coche puis message, effacée après 1,1 s, ne bloque pas l'écran. Utilisée pour attestation / devis validé, bon fait / facturé / payé, semaine signée, bon / urgence / facture enregistré ; les autres messages restent des toasts.
- Pastilles bailleur + technicien : agenda (à côté du logo du bailleur, `AvatarTech size={20}` : rond, initiale ou photo, contour blanc), fenêtre d'un rendez-vous et fiche du bon (`PastillesBon`), bons d'un contact de l'annuaire, attestations / devis de l'accueil (bureau), « En ce moment » (photo ou lettres de la personne). Jamais dans Ma journée (sa propre journée). Capture : `docs/animations/pastilles.png`.
- Téléphone : les blocs de chaque page (`Screen`) apparaissent aussi en cascade, seulement ceux qui s'affichent toujours (Card, ListGroup, SectionRepliable, SectionTitle, SegmentedControl, SearchField, EmptyState, Button, View, Text) : un composant qui peut ne rien afficher laisserait un espace vide.
- Messages brefs (`showToast`) : iPhone = bulle en bas qui s'efface seule (`ToastHost`, au-dessus des fenêtres ouvertes via `FullWindowOverlay`, lue par VoiceOver) au lieu d'une alerte « OK » ; Android = toast du système ; web = bulle.
- Variantes comparées (17/12) : `docs/animations/variante-A.png`, `docs/animations/variante-B.png`, `docs/animations/variante-C.png` ; A (discrète) retenue.

## 7. Accessibilité

- Texte courant 17 px minimum, zones tactiles de 52 px minimum, contrastes conformes dans les 4 versions.
- Chaque `IconButton` a un `accessibilityLabel` en français. Les onglets ont `accessibilityRole="tab"` et l'état `selected`.
- Pas d'emoji, ni dans l'interface, ni dans les libellés, ni dans les messages.
