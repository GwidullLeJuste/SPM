import type { PropsWithChildren } from "react";
import {
  Platform,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  Easing,
  FadeInDown,
  ReduceMotion,
} from "react-native-reanimated";

import { Motion } from "@/constants/theme";
import { useReduceMotion } from "@/hooks/use-reduce-motion";

export type AppearProps = PropsWithChildren<{
  /** Position dans la liste : décale l'apparition (effet « en cascade ») */
  index?: number;
  style?: StyleProp<ViewStyle>;
}>;

/** Délai d'apparition d'un élément d'une liste (plafonné : les suivants arrivent ensemble). */
export function delaiCascade(index = 0) {
  return Math.min(Math.max(index, 0), 12) * Motion.stagger;
}

/**
 * Animation d'entrée douce (fondu + léger glissement), en cascade selon `index`.
 * Téléphone : animation Reanimated. Web : rien ici (voir `appearWebStyle`, en CSS).
 */
export function appearAnimation(index = 0) {
  if (Platform.OS === "web") return undefined;
  return FadeInDown.duration(Motion.duration.normal)
    .easing(Easing.bezier(...Motion.bezier))
    .delay(delaiCascade(index))
    .withInitialValues({
      opacity: 0,
      transform: [{ translateY: Motion.appearSlide }],
    })
    .reduceMotion(ReduceMotion.System);
}

/**
 * Web : même apparition, en animation CSS (`transform` + `opacity` seulement, la mise en page
 * ne bouge pas, contrairement aux animations d'entrée de Reanimated sur le web).
 */
export function appearWebStyle(
  index = 0,
  reduce = false,
): StyleProp<ViewStyle> {
  if (Platform.OS !== "web" || reduce) return null;
  return [
    webStyles.appear,
    { animationDelay: `${delaiCascade(index)}ms` } as ViewStyle,
  ];
}

/** Fait apparaître son contenu en fondu + glissement (une seule fois, au montage). */
export function Appear({ index = 0, style, children }: AppearProps) {
  const reduce = useReduceMotion();
  if (Platform.OS === "web")
    return (
      <View style={[style, appearWebStyle(index, reduce)]}>{children}</View>
    );
  return (
    <Animated.View entering={appearAnimation(index)} style={style}>
      {children}
    </Animated.View>
  );
}

const courbe = `cubic-bezier(${Motion.bezier.join(", ")})`;

/**
 * Web : chaque bloc d'une page (enfants directs du contenu d'un `Screen`) apparaît en cascade,
 * par une règle CSS globale : aucun conteneur ajouté, donc aucun espace vide pour les éléments
 * qui ne s'affichent pas sur place (fenêtres, titres d'en-tête). Coupé si l'appareil demande de
 * réduire les animations.
 */
export const CASCADE_ATTR = "spm-cascade";

/** Web : à étaler sur une View dont les enfants directs doivent apparaître en cascade. */
export const cascadeEnfants = { dataSet: { spmCascadeEnfants: "1" } } as object;

if (Platform.OS === "web" && typeof document !== "undefined") {
  const sel = `:is([data-${CASCADE_ATTR}] > div, [data-spm-cascade-enfants]) > *`;
  const delais = Array.from(
    { length: 12 },
    (_, i) =>
      `${sel}:nth-child(${i + 2}){animation-delay:${delaiCascade(i + 1)}ms}`,
  ).join("");
  const css =
    `@keyframes spm-apparition{from{opacity:0;transform:translateY(${Motion.appearSlide}px)}to{opacity:1;transform:none}}` +
    `${sel}{animation:spm-apparition ${Motion.duration.normal}ms ${courbe} backwards}` +
    `${sel}:nth-child(n+14){animation-delay:${delaiCascade(12)}ms}` +
    delais +
    `@media (prefers-reduced-motion: reduce){${sel}{animation:none}}`;
  const el = document.createElement("style");
  el.setAttribute("data-spm", "cascade");
  el.textContent = css;
  document.head.appendChild(el);
}

// Propriétés CSS propres à react-native-web (absentes des types React Native).
export const webStyles = StyleSheet.create({
  appear: {
    animationKeyframes: [
      {
        "0%": { opacity: 0, transform: `translateY(${Motion.appearSlide}px)` },
        "100%": { opacity: 1, transform: "translateY(0px)" },
      },
    ],
    animationDuration: `${Motion.duration.normal}ms`,
    animationTimingFunction: courbe,
    // « backwards » : caché pendant le délai, puis plus aucun transform une fois fini (pas de
    // contexte d'empilement qui ferait passer une liste déroulante sous le bloc suivant)
    animationFillMode: "backwards",
  } as ViewStyle,
  /** Feuille qui monte du bas (40 px) */
  sheetIn: {
    animationKeyframes: [
      {
        "0%": { opacity: 0, transform: "translateY(40px)" },
        "100%": { opacity: 1, transform: "translateY(0px)" },
      },
    ],
    animationDuration: `${Motion.duration.slow}ms`,
    animationTimingFunction: courbe,
    animationFillMode: "backwards",
  } as ViewStyle,
});
