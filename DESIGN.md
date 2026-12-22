# SPM Bons — Système de design

Un seul style depuis la refonte du 22/12 : **Liquid Glass sur un fond d'écran**, **sans couleur** (noir, blanc, gris ; les logos des bailleurs gardent les leurs ; rouge pour « en retard », urgent et l'heure actuelle). Détail et maquettes : `docs/refonte-design/INSTRUCTIONS.md`.
Interdits : textures parchemin, cadres dorés, polices à empattement anciennes, tout motif religieux, **tout emoji** (règle du gérant). Police système. Icônes au trait via `app/src/components/ui/icon.tsx`.

## 1. Clair et sombre, fond d'écran

- Chaque écran est correct **en clair et en sombre** (le mode suit le téléphone par défaut).
- Fond d'écran (Paramètres, gardé sur l'appareil, clé `spm-affichage-3`) : **coucher de soleil** (défaut ; « soir » en sombre), dégradé, uni, ou une **photo** (floutée au choix, remplit l'écran toute seule ; « Recadrer ma photo » garde un cadrage écran debout et un écran couché). La photo ne quitte jamais l'appareil et s'efface avec le compte.
- Texte posé sur une image : `colors.surFond` + `OmbreSurFond` (`useDesign().fondImage`).
- Les couleurs passent **uniquement par les jetons** (`useDesign()` / `useTheme()`), aucune en dur.
- Pas de verre fait à la main : `GlassSurface`, `Card`, `ListGroup` ou `useSurface()`.
- Android (widgets, Wear OS, Android TV) : même verre, formes Android (pilules, coins très ronds, grands chiffres). Apple (iPhone, Watch, Apple TV) : Liquid Glass d'Apple.

## 2. Jetons (`app/src/constants/theme.ts`)

### Couleurs (`Colors.light` / `Colors.dark`)

| Jeton | Usage |
|---|---|
| `text`, `textSecondary` | texte principal / secondaire |
| `background` | base sous le fond d’écran, fond « uni » |
| `backgroundElement`, `backgroundSelected` | champs, survol / appui |
| `card`, `border`, `separator` | cartes pleines, bordure fine, traits de liste |
| `primary`, `primaryPressed`, `onPrimary`, `primarySoft` | noir en clair, blanc en sombre ; `primarySoft` = pilule active (onglet, filtre, segment) |
| `danger`, `onDanger`, `dangerSoft` | **en retard**, erreurs, suppression |
| `success`, `successSoft` | terminé, confirmé |
| `warning`, `warningSoft` | à planifier, attention |
| `glass`, `glassStrong`, `glassVeil`, `glassHi`, `glassEdge` | verre (cartes / barres / voile / liseré clair 1 px / bord) |
| `surFond` | texte posé sur le fond d’écran |
| `scrim` | voile derrière une feuille modale |

### Autres jetons

- `Elevation[scheme]` : `glass` (ombre douce des cartes), `bar` (bulle, barre d'onglets, feuilles), `accent` (halo du bouton principal). 
- `Type` : `caption 14` (badges uniquement), `small 15` (métadonnées seulement : date, numéro, aide courte), **`body 17` (minimum du texte courant, y compris une info secondaire utile comme l'adresse)**, `bodyLarge 18` (champs, boutons), `buttonXl 19` (gros bouton d'action principale), `section 20`, `header 22`, `title 28`, `largeTitle 30` (grand titre d'onglet, gras). Libellés de la barre d'onglets : 13 (12 au-delà de 8 lettres : « Ma journée », « Paramètres »).
- `ChiffresAlignes` (`fontVariant: ['tabular-nums']`) : à ajouter au style des heures et des nombres (badges, tuiles, horaires) pour qu'ils restent alignés.
- `Spacing` : 2, 4, 8, 16, 24, 32, 64.
- `Radius` : `card 26` / `cardIos 20`, `control 16`, `bubble 22`, `tabBar 32`, `sheet 28`, `pill`.
- `MinTouchSize = 52` : **toute zone tactile ≥ 52 px** (gants, chantier). Les boutons ronds font 44 px visibles avec une marge tactile (`hitSlop`) jusqu'à 52.
- `Layout` : `desktopBreakpoint 1024`, `sidebarBreakpoint 600`, `sidebarWidth 264`, `sidebarCompactWidth 88`, `desktopMaxWidth 1100`, `chromeMargin 12`, `headerButton 44`, `tabBarHeight 66`.
- `Motion` : `bezier [.3,.7,.2,1]`, durées `fast 300` / `normal 380` / `slow 450`, `stagger 45`, `pressedScale 0.97`, `slide 12`.

## 3. Les surfaces en verre

- iOS 26+ : Liquid Glass natif (`GlassView`) ; autres iOS : `expo-blur` + voile ; web : `backdrop-filter` ; Android : translucide sans flou.
- Liseré de lumière, reflet, ombre douce `Elevation.glass`. Survol et appui restent translucides.
- Hiérarchie par la taille et le poids du texte. **Jamais de bande de couleur sur un côté** d'une carte (seule exception : les blocs de la grille de l'Agenda).
- **Pas d'icône « magique »** (baguette, étoiles) : « Faire l'attestation » = feuille et crayon.
- La couleur de la personne ne sert plus à l'écran (champ gardé en base).

## 4. Mises en page

La mise en page suit **la place disponible**, jamais le modèle d'appareil (`useLayoutFormat()`, sur téléphone comme sur le web ; iPhone Duo, iPad, Mac, Windows).

### `'mobile'` : moins de 600 px de large, ou moins de 500 de haut
- Grand titre, roue dentée des Paramètres sur Ma journée / Suivi.
- **Onglets** : Ma journée / Suivi, (Ma journée du patron), Bons, Agenda, Documents (ancien Classeur). Barre flottante en bas ; le contenu défile dessous.

### `'desktop-compact'` (600–1024 px) et `'desktop'` (≥ 1024 px)
- Barre latérale en verre, détachée du bord : réduite aux icônes, puis avec libellés. Pas de barre en bas.
- **Bons** : liste à gauche, fiche à droite, sans changer de page. Documents en tableau à partir de 900 px.
- **Agenda** : une colonne par technicien.
- Survol, curseur main et anneau de focus au clavier ; Échap ferme les feuilles.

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
| `SettingsSheet` | `visible`, `onClose`, `userName?`, `userEmail?`, `roleLabel?`, `onSignOut?` (contient le choix du fond d’écran) |
| `TabBar`, `Sidebar` | utilisés par `app/src/app/(tabs)/_layout.tsx` uniquement |
| `PressableScale` | props de `Pressable` ; `style` / `children` peuvent être des fonctions de `{ pressed, hovered, focused }` |
| `Appear` / `appearAnimation(i)` | apparition en fondu + glissement, en cascade selon l'index |
| `AppBackground` | fond d’écran choisi |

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
