/**
 * Apple Watch : quand la montre, ouverte sans session, le demande (iPhone à portée et
 * appli ouverte), l'iPhone connecté lui transmet un jeton de connexion.
 */
import { useEffect } from "react";

import { connecterMontre } from "@/lib/montre-connexion";
import { montre } from "@/montre";

export function MontreSync() {
  useEffect(() => {
    let dernier = 0;
    return montre.surDemande(() => {
      // Au plus une fois toutes les 30 secondes
      if (Date.now() - dernier < 30_000) return;
      dernier = Date.now();
      connecterMontre().catch(() => undefined);
    });
  }, []);
  return null;
}
