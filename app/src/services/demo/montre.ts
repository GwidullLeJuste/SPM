/**
 * MODE DÉMO — remplace services/montre.ts. Pas de serveur : la montre ne peut pas être
 * connectée depuis la démo.
 */
import type { ConnexionMontre } from "../montre";

export async function jetonMontre(): Promise<ConnexionMontre> {
  throw new Error(
    "La montre se connecte avec l'application installée, pas en démo.",
  );
}
