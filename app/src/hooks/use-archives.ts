/**
 * Archives (plus de 12 mois) : lues une seule fois, quand la personne le demande.
 * `cle` : quand elle change (ex. autre onglet), les archives lues sont oubliées.
 */
import { useState } from "react";

export type Archives<T> = {
  /** null tant qu'elles n'ont pas été demandées */
  data: T[] | null;
  loading: boolean;
  error: string | null;
  chercher: () => void;
};

export function useArchives<T>(
  charger: () => Promise<T[]>,
  cle = "",
): Archives<T> {
  const [etat, setEtat] = useState<{
    cle: string;
    data: T[] | null;
    loading: boolean;
    error: string | null;
  }>({ cle, data: null, loading: false, error: null });
  const courant =
    etat.cle === cle ? etat : { cle, data: null, loading: false, error: null };
  const chercher = () => {
    setEtat({ cle, data: null, loading: true, error: null });
    charger().then(
      (data) =>
        setEtat((e) =>
          e.cle === cle ? { cle, data, loading: false, error: null } : e,
        ),
      () =>
        setEtat((e) =>
          e.cle === cle
            ? {
                cle,
                data: null,
                loading: false,
                error: "Archives indisponibles (pas de réseau ?). Réessayez.",
              }
            : e,
        ),
    );
  };
  return {
    data: courant.data,
    loading: courant.loading,
    error: courant.error,
    chercher,
  };
}
