import { createContext } from "react";

/** Écrans larges : la liste des bons choisit le bon montré à côté, sans changer de page. */
export const BonChoisiContext = createContext<{
  id: string | null;
  choisir: (id: string) => void;
} | null>(null);
