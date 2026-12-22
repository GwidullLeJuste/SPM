import { useEffect } from "react";

import { useAppStyle } from "@/hooks/use-app-style";
import { lireFondPhoto, supprimerFonds } from "@/lib/hors-ligne/stockage";

/** Charge la photo de fond du compte connecté ; sans compte, aucune. */
export function FondDuCompte({ uid }: { uid: string | null }) {
  const { setPhoto } = useAppStyle();
  useEffect(() => {
    if (!uid) supprimerFonds();
    setPhoto(uid ? lireFondPhoto() : null);
  }, [uid, setPhoto]);
  return null;
}
