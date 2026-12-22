/**
 * Apple Watch : quand la montre, ouverte sans session, le demande (iPhone à portée et
 * appli ouverte), l'iPhone connecté lui transmet un jeton de connexion.
 */
import { useEffect } from "react";

import { connecterMontre } from "@/lib/montre-connexion";
import { showToast } from "@/lib/toast";
import { montre } from "@/montre";

export function MontreSync() {
  useEffect(() => {
    let dernier = 0;
    return montre.surDemande(() => {
      // Au plus une fois toutes les 30 secondes
      if (Date.now() - dernier < 30_000) return;
      dernier = Date.now();
      connecterMontre().then(
        () => showToast("Montre connectée"),
        // Le serveur demande un mot de passe tapé il y a moins de 5 minutes
        (e: unknown) => {
          if (e instanceof Error && e.message.includes("mot de passe"))
            showToast(e.message);
        },
      );
    });
  }, []);
  return null;
}
