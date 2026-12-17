import { useEffect, useRef } from "react";
import {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { Motion } from "@/constants/theme";
import { useReduceMotion } from "@/hooks/use-reduce-motion";

/**
 * Petit « pop » quand `valeur` change (compteur, état) : l'élément repart de `depart`
 * (échelle) et d'un fondu, et revient à 1 en 300 ms, sans rebond.
 * Rien au premier affichage, rien si « Réduire les animations ».
 */
export function usePop(valeur: unknown, depart = 0.85) {
  const reduce = useReduceMotion();
  const t = useSharedValue(1);
  const precedente = useRef(valeur);
  useEffect(() => {
    if (Object.is(precedente.current, valeur)) return;
    precedente.current = valeur;
    if (reduce) return;
    t.set(0);
    t.set(
      withTiming(1, {
        duration: Motion.duration.fast,
        easing: Easing.bezier(...Motion.bezier),
      }),
    );
  }, [valeur, reduce, t]);
  return useAnimatedStyle(() => ({
    opacity: 0.3 + 0.7 * t.value,
    transform: [{ scale: depart + (1 - depart) * t.value }],
  }));
}
