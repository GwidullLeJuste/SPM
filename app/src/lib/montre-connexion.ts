/**
 * Connecte l'Apple Watch au compte de l'iPhone : jeton de connexion du serveur (valable
 * 1 h), transmis à la montre. Une seule demande à la fois.
 */
import { montre } from "@/montre";
import { jetonMontre } from "@/services/montre";

let enCours: Promise<void> | null = null;

export function connecterMontre(): Promise<void> {
  enCours ??= (async () => {
    try {
      await montre.connecter(await jetonMontre());
    } finally {
      enCours = null;
    }
  })();
  return enCours;
}
