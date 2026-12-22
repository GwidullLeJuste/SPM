/**
 * Montre, Apple Watch ou Wear OS (module natif SpmMontre, modules/spm-montre) : lui
 * transmet le jeton de connexion, ou lui demande de se déconnecter.
 */
import {
  requireOptionalNativeModule,
  type EventSubscription,
} from "expo-modules-core";

type Natif = {
  disponible(): boolean;
  connecter(
    jeton: string,
    apiKey: string,
    projet: string,
    region: string,
  ): Promise<void>;
  deconnecter(): Promise<void>;
  addListener(evt: "onDemandeConnexion", f: () => void): EventSubscription;
};

const natif = requireOptionalNativeModule<Natif>("SpmMontre");

export const montre = {
  disponible: (): boolean => {
    try {
      return natif?.disponible() ?? false;
    } catch {
      return false;
    }
  },
  connecter: async (c: {
    jeton: string;
    apiKey: string;
    projet: string;
    region: string;
  }): Promise<void> => {
    if (!natif) throw new Error("Montre indisponible.");
    await natif.connecter(c.jeton, c.apiKey, c.projet, c.region);
  },
  deconnecter: async (): Promise<void> => {
    await natif?.deconnecter().catch(() => undefined);
  },
  /** La montre demande à être connectée (ouverte sans session, téléphone à portée) */
  surDemande: (f: () => void): (() => void) => {
    const s = natif?.addListener("onDemandeConnexion", f);
    return () => s?.remove();
  },
};
