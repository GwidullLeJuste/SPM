/**
 * Surface de base de l'interface (style iOS) :
 * - sans verre : cartes et champs pleins, sans bordure ni ombre ; barres et feuilles en verre ;
 * - avec verre : tout transparent et flouté (Liquid Glass natif sur iOS 26, flou ailleurs,
 *   translucide sans flou sur Android), liseré de lumière, reflet et ombre douce.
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

import { avecAlpha, Radius } from "@/constants/theme";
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

function defaultRadius(variant: GlassVariant, glass: boolean, ios = false) {
  switch (variant) {
    case "bubble":
      return Radius.bubble;
    case "bar":
      return Radius.tabBar;
    case "sheet":
      return Radius.sheet;
    case "control":
      return ios ? Radius.controlIos : glass ? Radius.control : Radius.medium;
    default:
      // Sans verre : cartes plus arrondies (16) ; verre : listes groupées iOS (12)
      if (!glass) return Radius.cardClassic;
      return ios ? Radius.cardIos : Radius.card;
  }
}

export type SurfaceOptions = {
  variant?: GlassVariant;
  radius?: number;
  flat?: boolean;
  /** Verre teinté (bouton de couleur) : couleur hexadécimale */
  teinte?: string;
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
  teinte,
}: SurfaceOptions = {}): {
  style: ViewStyle;
  layers: ReactNode;
  radius: number;
} {
  const { isGlass, isIos, colors, elevation, scheme } = useDesign();
  const r = radius ?? defaultRadius(variant, isGlass, isIos);
  const floating =
    variant === "bubble" || variant === "bar" || variant === "sheet";

  // Sans verre : cartes et champs pleins, sans bordure ni ombre (listes groupées iOS).
  // Barre d'onglets, en-tête et feuilles restent en verre (Liquid Glass sur iOS 26).
  if (!isGlass && !floating) {
    return {
      radius: r,
      style: {
        borderRadius: r,
        // Pas de cadre visible (un champ actif ou en erreur colore le sien)
        borderColor: "transparent",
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
  // Liseré de lumière : clair en haut, plus discret en bas (bord du verre)
  const rims = `inset 0px 1px 0px ${colors.glassHi}, inset 0px -1px 0px ${colors.glassVeil}`;
  // iOS 26 : Liquid Glass natif partout (cartes, champs, barres, feuilles)
  const native = liquidGlass;
  const inner = Math.max(r - 1, 0);
  const fill = teinte
    ? avecAlpha(teinte, scheme === "dark" ? 0.62 : 0.86)
    : floating
      ? colors.glassStrong
      : colors.glass;

  return {
    radius: r,
    style: {
      borderRadius: r,
      borderWidth: 1,
      borderColor: colors.glassEdge,
      boxShadow: native ? shadow : shadow ? `${shadow}, ${rims}` : rims,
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
            glassEffectStyle={floating || teinte ? "regular" : "clear"}
            colorScheme={scheme}
            tintColor={teinte ?? colors.glassVeil}
          />
        ) : Platform.OS === "web" ? (
          // Web : flou et saturation de ce qui est derrière (backdrop-filter)
          <View
            style={[
              StyleSheet.absoluteFill,
              {
                backgroundColor: fill,
                backdropFilter: `blur(${floating ? 30 : 22}px) saturate(180%)`,
              } as ViewStyle,
            ]}
          />
        ) : Platform.OS === "ios" ? (
          <>
            <BlurView
              style={StyleSheet.absoluteFill}
              intensity={floating ? 80 : 45}
              tint={
                scheme === "dark"
                  ? "systemUltraThinMaterialDark"
                  : "systemUltraThinMaterialLight"
              }
            />
            <View
              style={[
                StyleSheet.absoluteFill,
                { backgroundColor: teinte ? fill : colors.glassVeil },
              ]}
            />
          </>
        ) : (
          // Android : translucide sans flou (plus fluide)
          <View style={[StyleSheet.absoluteFill, { backgroundColor: fill }]} />
        )}
        {native ? null : (
          // Reflet : lumière en haut à gauche qui s'efface vers le centre
          <View
            style={[
              StyleSheet.absoluteFill,
              {
                backgroundImage: `linear-gradient(155deg, ${colors.glassSheen} 0%, transparent 42%)`,
              },
            ]}
          />
        )}
      </View>
    ),
  };
}

/** Conteneur « surface » : plein ou en verre selon le réglage. */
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
