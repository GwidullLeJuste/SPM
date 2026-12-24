import { SymbolView, type SymbolViewProps } from "expo-symbols";
import {
  Platform,
  type ColorValue,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { useTheme } from "@/hooks/use-theme";

/** Nom d'icône multiplateforme : SF Symbol (iOS) + Material Symbol (Android / web). */
export type IconName = Extract<SymbolViewProps["name"], object>;

/** iOS 18 ou plus (symboles SF Symbols 6) */
const IOS_18 =
  Platform.OS === "ios" && parseInt(String(Platform.Version), 10) >= 18;

/**
 * Icônes courantes de l'app (icônes au trait, jamais d'emoji) : <Icon name={Icons.add} />
 */
export const Icons = {
  home: { ios: "house.fill", android: "home", web: "home" },
  calendar: {
    ios: "calendar",
    android: "calendar_month",
    web: "calendar_month",
  },
  documents: {
    ios: "doc.text.fill",
    android: "description",
    web: "description",
  },
  admin: {
    ios: "person.badge.key.fill",
    android: "admin_panel_settings",
    web: "admin_panel_settings",
  },
  logout: {
    ios: "rectangle.portrait.and.arrow.right",
    android: "logout",
    web: "logout",
  },
  add: { ios: "plus", android: "add", web: "add" },
  empty: { ios: "tray", android: "inbox", web: "inbox" },
  warning: {
    ios: "exclamationmark.triangle.fill",
    android: "error",
    web: "error",
  },
  success: {
    ios: "checkmark.circle.fill",
    android: "check_circle",
    web: "check_circle",
  },
  eye: { ios: "eye", android: "visibility", web: "visibility" },
  eyeOff: {
    ios: "eye.slash",
    android: "visibility_off",
    web: "visibility_off",
  },
  mail: { ios: "envelope", android: "mail", web: "mail" },
  lock: { ios: "lock", android: "lock", web: "lock" },
  directory: { ios: "book.fill", android: "menu_book", web: "menu_book" },
  chevronRight: {
    ios: "chevron.right",
    android: "chevron_right",
    web: "chevron_right",
  },
  chevronLeft: {
    ios: "chevron.left",
    android: "chevron_left",
    web: "chevron_left",
  },
  chevronDown: {
    ios: "chevron.down",
    android: "expand_more",
    web: "expand_more",
  },
  back: { ios: "chevron.left", android: "arrow_back", web: "arrow_back" },
  search: { ios: "magnifyingglass", android: "search", web: "search" },
  close: { ios: "xmark", android: "close", web: "close" },
  edit: { ios: "pencil", android: "edit", web: "edit" },
  delete: { ios: "trash", android: "delete", web: "delete" },
  check: { ios: "checkmark", android: "check", web: "check" },
  account: {
    ios: "person.crop.circle",
    android: "account_circle",
    web: "account_circle",
  },
  person: { ios: "person", android: "person", web: "person" },
  /**
   * Gestionnaire (annuaire) : bonhomme avec casque. Sur iPhone, « headset » n'existe
   * qu'à partir d'iOS 18 : avant, le bonhomme qui parle (« person.wave.2 »).
   */
  casque: {
    ios: IOS_18 ? "headset" : "person.wave.2",
    android: "support_agent",
    web: "support_agent",
  },
  settings: { ios: "slider.horizontal.3", android: "tune", web: "tune" },
  reglages: { ios: "gearshape", android: "settings", web: "settings" },
  appearance: {
    ios: "circle.lefthalf.filled",
    android: "contrast",
    web: "contrast",
  },
  filter: {
    ios: "line.3.horizontal.decrease",
    android: "filter_list",
    web: "filter_list",
  },
  more: { ios: "ellipsis", android: "more_horiz", web: "more_horiz" },
  phone: { ios: "phone", android: "call", web: "call" },
  message: { ios: "message", android: "sms", web: "sms" },
  navigate: {
    ios: "arrow.triangle.turn.up.right.diamond",
    android: "directions",
    web: "directions",
  },
  residence: {
    ios: "building.2",
    android: "apartment",
    web: "apartment",
  },
  location: {
    ios: "mappin.and.ellipse",
    android: "location_on",
    web: "location_on",
  },
  attach: { ios: "paperclip", android: "attach_file", web: "attach_file" },
  camera: { ios: "camera", android: "photo_camera", web: "photo_camera" },
  pdf: {
    ios: "doc.richtext",
    android: "picture_as_pdf",
    web: "picture_as_pdf",
  },
  key: { ios: "key", android: "key", web: "key" },
  montre: { ios: "applewatch", android: "watch", web: "watch" },
  copy: { ios: "doc.on.doc", android: "content_copy", web: "content_copy" },
  image: { ios: "photo", android: "image", web: "image" },
  gopro: { ios: "camera.aperture", android: "camera", web: "camera" },
  urgent: { ios: "bolt.fill", android: "bolt", web: "bolt" },
  brouillon: {
    ios: "square.and.pencil",
    android: "edit_note",
    web: "edit_note",
  },
  envoye: { ios: "paperplane.fill", android: "send", web: "send" },
  aTraiter: { ios: "clock.fill", android: "schedule", web: "schedule" },
  enCours: { ios: "hammer.fill", android: "construction", web: "construction" },
  refuse: { ios: "xmark", android: "close", web: "close" },
  euro: { ios: "eurosign", android: "euro", web: "euro" },
  commander: { ios: "cart", android: "shopping_cart", web: "shopping_cart" },
  attestation: {
    ios: "checkmark.seal",
    android: "verified",
    web: "verified",
  },
  devis: {
    ios: "doc.text",
    android: "request_quote",
    web: "request_quote",
  },
  bon: {
    ios: "list.clipboard",
    android: "assignment",
    web: "assignment",
  },
  facture: { ios: "receipt", android: "receipt_long", web: "receipt_long" },
  retour: {
    ios: "arrow.uturn.backward",
    android: "undo",
    web: "undo",
  },
  // Rédiger un document (attestation, devis) : feuille et crayon, pas de baguette magique
  rediger: {
    ios: "square.and.pencil",
    android: "edit_square",
    web: "edit_square",
  },
  conges: {
    ios: "sun.max.fill",
    android: "beach_access",
    web: "beach_access",
  },
  maladie: {
    ios: "cross.case.fill",
    android: "medical_services",
    web: "medical_services",
  },
  supprimer: { ios: "trash", android: "delete", web: "delete" },
  bug: { ios: "ladybug", android: "bug_report", web: "bug_report" },
  idee: { ios: "lightbulb", android: "lightbulb", web: "lightbulb" },
  magic: {
    ios: "text.viewfinder",
    android: "document_scanner",
    web: "document_scanner",
  },
} as const satisfies Record<string, IconName>;

type IconProps = {
  name: IconName;
  size?: number;
  color?: ColorValue;
  style?: StyleProp<ViewStyle>;
};

export function Icon({ name, size = 24, color, style }: IconProps) {
  const theme = useTheme();
  return (
    <SymbolView
      name={name}
      size={size}
      tintColor={color ?? theme.text}
      style={[{ width: size, height: size }, style]}
    />
  );
}
