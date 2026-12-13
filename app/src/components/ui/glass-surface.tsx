/**
 * Surface de base de l'interface, dessinée selon le style d'affichage :
 * - Verre : fond translucide (+ flou pour les barres et feuilles), liseré clair 1 px en haut,
 *   bord fin et ombre douce (comme --glass / --glass-hi / --glass-edge / --glass-shadow de Missel) ;
 * - Classique : fond opaque, bordure fine, aucune ombre ni flou.
 *
 * Sur iOS 26+, les barres et feuilles utilisent le « Liquid Glass » natif (expo-glass-effect) ;
 * sinon expo-blur (iOS, web). Android : translucide sans flou (plus fluide).
 */
import { BlurView } from "expo-blur";
import { GlassView, isLiquidGlassAvailable } from "expo-glass-effect";
import type { ReactNode } from "react";
import {
  Platform,
  StyleSheet,
  View,
  type ViewProps,
  type ViewStyle,
} from "react-native";

import { Radius } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";

export type GlassVariant = "card" | "bubble" | "bar" | "sheet" | "control";

export type GlassSurfaceProps = ViewProps & {
  /**
   * card : carte de contenu (défaut) ; control : champ, puce, bouton secondaire ;
   * bubble / bar / sheet : éléments flottants (en-tête, barre d'onglets, feuille) — floutés.
   */
  variant?: GlassVariant;
  /** Rayon d'angle (défaut selon la variante et le style) */
  radius?: number;
  /** Pas d'ombre (ex. surface imbriquée) */
  flat?: boolean;
};

let liquidGlass = false;
try {
  liquidGlass = Platform.OS === "ios" && isLiquidGlassAvailable();
} catch {
  liquidGlass = false;
}

function defaultRadius(variant: GlassVariant, glass: boolean) {
  switch (variant) {
    case "bubble":
      return Radius.bubble;
    case "bar":
      return Radius.tabBar;
    case "sheet":
      return Radius.sheet;
    case "control":
      return glass ? Radius.control : Radius.medium;
    default:
      return glass ? Radius.card : Radius.cardClassic;
  }
}

export type SurfaceOptions = {
  variant?: GlassVariant;
  radius?: number;
  flat?: boolean;
};

/**
 * Pour un composant qui doit être lui-même la surface (ex. Pressable) :
 *   const surface = useSurface({ variant: 'control' });
 *   <Pressable style={[surface.style, ...]}>{surface.layers}{children}</Pressable>
 * Les calques (`layers`) doivent être les premiers enfants.
 */
export function useSurface({
  variant = "card",
  radius,
  flat = false,
}: SurfaceOptions = {}): {
  style: ViewStyle;
  layers: ReactNode;
  radius: number;
} {
  const { isGlass, colors, elevation, scheme } = useDesign();
  const r = radius ?? defaultRadius(variant, isGlass);
  const floating =
    variant === "bubble" || variant === "bar" || variant === "sheet";

  if (!isGlass) {
    return {
      radius: r,
      style: {
        borderRadius: r,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor:
          variant === "control" ? colors.backgroundElement : colors.card,
      },
      layers: null,
    };
  }

  const shadow =
    flat || variant === "control"
      ? undefined
      : floating
        ? elevation.bar
        : elevation.glass;
  const native = floating && liquidGlass;
  const inner = Math.max(r - 1, 0);

  return {
    radius: r,
    style: {
      borderRadius: r,
      borderWidth: 1,
      borderColor: colors.glassEdge,
      ...(shadow ? { boxShadow: shadow } : null),
    },
    layers: (
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          { borderRadius: inner, overflow: "hidden" },
        ]}
      >
        {native ? (
          <GlassView
            style={StyleSheet.absoluteFill}
            glassEffectStyle="regular"
            colorScheme={scheme}
            tintColor={colors.glassVeil}
          />
        ) : floating && Platform.OS !== "android" ? (
          <>
            <BlurView
              style={StyleSheet.absoluteFill}
              intensity={80}
              tint={
                scheme === "dark"
                  ? "systemUltraThinMaterialDark"
                  : "systemUltraThinMaterialLight"
              }
            />
            <View
              style={[
                StyleSheet.absoluteFill,
                { backgroundColor: colors.glassVeil },
              ]}
            />
          </>
        ) : (
          <View
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: floating ? colors.glassStrong : colors.glass },
            ]}
          />
        )}
        {native ? null : (
          <View
            style={[
              StyleSheet.absoluteFill,
              styles.highlight,
              { borderRadius: inner, borderTopColor: colors.glassHi },
            ]}
          />
        )}
      </View>
    ),
  };
}

/** Conteneur « surface » : Verre (translucide) ou Classique (opaque) selon le réglage. */
export function GlassSurface({
  variant = "card",
  radius,
  flat = false,
  style,
  children,
  ...rest
}: GlassSurfaceProps) {
  const surface = useSurface({ variant, radius, flat });
  return (
    <View style={[surface.style, style]} {...rest}>
      {surface.layers}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  highlight: { borderTopWidth: 1 },
});
