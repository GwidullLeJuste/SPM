import { useEffect, useRef, useState } from "react";

import { useReduceMotion } from "@/hooks/use-reduce-motion";

/**
 * Chiffre qui défile jusqu'à sa valeur (0 → valeur au premier affichage, puis ancienne →
 * nouvelle quand elle change), en `duree` ms, ralenti à la fin. Valeur directe si
 * « Réduire les animations ».
 */
export function useCompteur(valeur: number, duree = 700): number {
  const reduce = useReduceMotion();
  const [affiche, setAffiche] = useState(0);
  // Dernier chiffre montré : point de départ du prochain défilement
  const courant = useRef(0);
  useEffect(() => {
    if (reduce) return;
    const depuis = courant.current;
    const debut = Date.now();
    let frame = 0;
    const pas = () => {
      const t = Math.min(1, (Date.now() - debut) / duree);
      const lisse = 1 - Math.pow(1 - t, 3);
      courant.current = Math.round(depuis + (valeur - depuis) * lisse);
      setAffiche(courant.current);
      if (t < 1) frame = requestAnimationFrame(pas);
    };
    frame = requestAnimationFrame(pas);
    return () => cancelAnimationFrame(frame);
  }, [valeur, duree, reduce]);
  return reduce ? valeur : affiche;
}
