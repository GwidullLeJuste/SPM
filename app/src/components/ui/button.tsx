import type { ReactNode } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { useSurface } from "@/components/ui/glass-surface";
import { Icon, type IconName } from "@/components/ui/icon";
import { PressableScale } from "@/components/ui/pressable-scale";
import {
  avecAlpha,
  MinTouchSize,
  Radius,
  Spacing,
  Type,
} from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";
import { texteSur } from "@/lib/technicien";

/**
 * primary = plein accent ; secondary = fond doux texte accent ; danger = plein rouge ;
 * ghost = texte seul ;
 * inverse = sur une carte couleur d'accent : fond blanc (`card`), texte accent (bouton principal) ;
 * inverseOutline = sur une carte couleur d'accent : contour clair, texte `onPrimary` (actions secondaires).
 */
export type ButtonVariant =
  | "primary"
  | "secondary"
  | "danger"
  | "ghost"
  | "inverse"
  | "inverseOutline";

export type ButtonProps = {
  title: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  /** Affiche un indicateur et désactive le bouton */
  loading?: boolean;
  disabled?: boolean;
  icon?: IconName;
  /**
   * 'large' (défaut, 56 px), 'medium' (MinTouchSize) ou 'xl' (64 px, texte 19 gras) pour
   * l'action principale d'un écran (« J'y vais », « Je commence », « Terminé »).
   */
  size?: "xl" | "large" | "medium";
  fullWidth?: boolean;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  /**
   * Couleur de la personne (bulles de Ma journée seulement) : remplace l'accent de l'appli.
   * Sur une carte pleine de cette couleur (`inverse`), le bouton en prend une nuance foncée.
   */
  couleur?: string;
  testID?: string;
  children?: ReactNode;
};

/**
 * Bouton en pilule (style iOS, avec ou sans verre).
 * primary = plein accent, secondary = surface (verre / doux) texte accent, danger = plein rouge,
 * ghost = texte seul. En style verre, primary et danger passent en teinte douce.
 * Sur une carte couleur d'accent : `variant="inverse"` (blanc, texte accent) et
 * `variant="inverseOutline"` (contour clair) ; `size="xl"` pour le gros bouton de l'écran.
 */
/** Couleur vue : la teinte à `a` d'opacité posée sur le fond (pour choisir le texte) */
function couleurVue(couleur: string, fond: string, a: number): string {
  const rgb = (h: string) => {
    const m = /^#([0-9a-f]{6})$/i.exec(h);
    if (!m) return null;
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const c = rgb(couleur);
  const f = rgb(fond);
  if (!c || !f) return couleur;
  return `#${c
    .map((x, i) => Math.round(x * a + f[i] * (1 - a)))
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("")}`;
}

/** Couleurs de l'appli avec la couleur de la personne à la place de l'accent */
export function couleursDe<
  T extends {
    primary: string;
    primaryPressed: string;
    primarySoft: string;
    onPrimary: string;
  },
>(colors: T, couleur: string): T {
  return {
    ...colors,
    primary: couleur,
    primaryPressed: couleurVue(couleur, "#000000", 0.85),
    primarySoft: avecAlpha(couleur, 0.22),
    onPrimary: texteSur(couleur),
  };
}

/** Style verre : teinte forte des boutons de couleur, comme les rendez-vous de l'agenda */
const ALPHA = 0.8;

/**
 * Style verre : bouton de couleur teinté, comme les rendez-vous de l'agenda ; le texte
 * est blanc ou noir selon la teinte vue.
 */
function teinteBouton(
  couleur: string,
  fond: string,
  presse: boolean,
): { style: ViewStyle; texte: string } {
  const a = Math.min(1, ALPHA + (presse ? 0.1 : 0));
  return {
    style: {
      backgroundColor: avecAlpha(couleur, a),
      borderWidth: 1,
      borderColor: avecAlpha(couleur, 0.8),
    },
    texte: texteSur(couleurVue(couleur, fond, a)),
  };
}

export function Button({
  title,
  onPress,
  variant = "primary",
  loading = false,
  disabled = false,
  icon,
  size = "large",
  fullWidth = false,
  accessibilityHint,
  style,
  couleur,
  testID,
}: ButtonProps) {
  const { isGlass, colors: systeme } = useDesign();
  const colors = couleur ? couleursDe(systeme, couleur) : systeme;
  const inactive = disabled || loading;
  const radius = Radius.pill;
  const xl = size === "xl";
  const teinte =
    variant === "primary"
      ? colors.primary
      : variant === "danger"
        ? colors.danger
        : undefined;
  const glassControl = useSurface({ variant: "control", radius });

  const palette = {
    primary: {
      bg: colors.primary,
      pressed: colors.primaryPressed,
      fg: colors.onPrimary,
      border: colors.primary,
    },
    secondary: isGlass
      ? {
          bg: undefined,
          pressed: colors.primarySoft,
          fg: colors.primary,
          border: undefined,
        }
      : {
          // iOS : bouton teinté (fond léger de l'accent, sans bordure)
          bg: colors.primarySoft,
          pressed: colors.backgroundSelected,
          fg: colors.primary,
          border: "transparent",
        },
    danger: {
      bg: colors.danger,
      pressed: colors.danger,
      fg: colors.onDanger,
      border: colors.danger,
    },
    ghost: {
      bg: "transparent",
      pressed: colors.backgroundSelected,
      fg: colors.primary,
      border: "transparent",
    },
    // Posés sur une carte d'accent : toujours pleins, même en style verre
    inverse: couleur
      ? {
          // Nuance foncée de la couleur de la personne
          bg: couleurVue(couleur, "#000000", 0.55),
          pressed: couleurVue(couleur, "#000000", 0.45),
          fg: texteSur(couleurVue(couleur, "#000000", 0.55)),
          border: couleurVue(couleur, "#000000", 0.55),
        }
      : {
          bg: colors.card,
          pressed: colors.primarySoft,
          fg: colors.primary,
          border: colors.card,
        },
    inverseOutline: {
      bg: "transparent",
      pressed: avecAlpha(colors.onPrimary, 0.16),
      fg: colors.onPrimary,
      border: avecAlpha(colors.onPrimary, 0.5),
    },
  }[variant];
  const surAccent = variant === "inverse" || variant === "inverseOutline";
  // Style verre : boutons de couleur en teinte douce (fond léger, contour et texte de la couleur),
  // sauf le gros bouton d'action principale (xl) qui reste plein pour se voir du premier coup d'œil
  const douce = isGlass && teinte && !xl ? teinte : undefined;
  const useGlass = isGlass && variant !== "ghost" && !surAccent && !douce;
  const teinteForte = douce
    ? teinteBouton(douce, colors.background, false)
    : null;
  const fg = teinteForte?.texte ?? douce ?? palette.fg;

  return (
    <PressableScale
      testID={testID}
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: loading }}
      hitSlop={6}
      style={({ pressed: down, hovered }) => {
        const pressed = down || hovered;
        return [
          styles.base,
          useGlass ? glassControl.style : null,
          {
            borderRadius: radius,
            minHeight: xl ? 64 : size === "large" ? 56 : MinTouchSize,
          },
          variant === "inverseOutline" && {
            borderWidth: 1.5,
            borderColor: palette.border,
          },
          douce
            ? teinteBouton(douce, colors.background, pressed).style
            : pressed
              ? { backgroundColor: palette.pressed }
              : palette.bg
                ? { backgroundColor: palette.bg }
                : null,
          {
            opacity:
              inactive && !loading
                ? 0.5
                : pressed && variant === "danger" && !douce
                  ? 0.85
                  : 1,
          },
          fullWidth && styles.fullWidth,
          style,
        ];
      }}
    >
      {useGlass ? glassControl.layers : null}
      <View style={styles.content}>
        {loading ? (
          <ActivityIndicator color={fg} />
        ) : (
          icon && <Icon name={icon} size={xl ? 26 : 22} color={fg} />
        )}
        <Text
          style={[styles.label, xl && styles.labelXl, { color: fg }]}
          numberOfLines={2}
        >
          {title}
        </Text>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: {
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    justifyContent: "center",
    alignItems: "center",
  },
  fullWidth: { alignSelf: "stretch" },
  content: { flexDirection: "row", alignItems: "center", gap: Spacing.two },
  label: { fontSize: Type.bodyLarge, fontWeight: "600", textAlign: "center" },
  labelXl: { fontSize: Type.buttonXl, fontWeight: "700" },
});
