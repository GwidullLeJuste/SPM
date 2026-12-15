/**
 * MODE DÉMO — remplace services/sauvegardes.ts. Exemple d'état (pas de serveur) : tout est à
 * jour sauf le disque externe du bureau, non branché cette nuit.
 */
import type { EtatSauvegardes } from "@/types/models";

const H = 3600_000;

export async function getEtatSauvegardes(): Promise<EtatSauvegardes> {
  const maintenant = Date.now();
  const nuit = new Date(maintenant);
  nuit.setHours(2, 0, 0, 0);
  if (nuit.getTime() > maintenant) nuit.setDate(nuit.getDate() - 1);
  const t = nuit.getTime();
  const depuis = (ms: number) => {
    const h = Math.floor((maintenant - ms) / H);
    return h < 1 ? "Il y a moins d'une heure" : `Il y a ${h} h`;
  };
  return {
    verifieLe: maintenant,
    global: "orange",
    lignes: [
      { cle: "base_nuit", titre: "Base de données, chaque nuit", lieu: "Google, Belgique", le: t, couleur: "vert", detail: depuis(t) },
      { cle: "base_minute", titre: "Retour en arrière à la minute (7 jours)", lieu: "Google, Belgique", le: null, couleur: "vert", detail: "Activé" },
      { cle: "fichiers_corbeille", titre: "Photos et PDF effacés récupérables", lieu: "Google, Belgique", le: null, couleur: "vert", detail: "30 jours" },
      { cle: "secours_base", titre: "Copie de secours de la base", lieu: "Google, Pays-Bas", le: t + 4 * 60_000, couleur: "vert", detail: depuis(t + 4 * 60_000) },
      { cle: "secours_fichiers", titre: "Copie de secours des photos et PDF", lieu: "Google, Pays-Bas", le: t + 20 * 60_000, couleur: "vert", detail: depuis(t + 20 * 60_000) },
      { cle: "bureau", titre: "Copie chiffrée au bureau", lieu: "Ordinateur du bureau + disque externe", le: t + 40 * 60_000, couleur: "orange", detail: `${depuis(t + 40 * 60_000)} · disque externe non branché` },
      { cle: "essai", titre: "Essai de restauration (chaque mois)", lieu: "Fait par le technicien", le: maintenant - 12 * 24 * H, couleur: "vert", detail: "Il y a 12 jours" },
    ],
  };
}
