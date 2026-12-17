import { useState } from "react";

/**
 * Appelle `init` pendant le rendu quand `cle` change (ouverture d'une fiche, autre document…).
 * Les champs sont remis à zéro avant le premier affichage : pas d'image des anciennes valeurs,
 * contrairement à un useEffect (qui ne passe qu'après l'affichage).
 * `init` ne doit que mettre à jour l'état du composant (pas de ref, pas d'appel au serveur).
 * https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes
 */
export function useQuandChange(cle: unknown, init: () => void): void {
  const [vue, setVue] = useState<{ cle: unknown } | null>(null);
  if (vue === null || !Object.is(vue.cle, cle)) {
    setVue({ cle });
    init();
  }
}
