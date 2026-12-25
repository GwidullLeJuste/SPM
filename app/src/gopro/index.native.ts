/**
 * GoPro (module natif SpmGopro, modules/spm-gopro, iPhone seulement) : la trouve en
 * Bluetooth, rejoint son Wi-Fi le temps de copier les photos, puis le quitte.
 */
import {
  requireOptionalNativeModule,
  type EventSubscription,
} from "expo-modules-core";

import type { EtapeGopro } from "@/lib/gopro";

import type { PhotoCopiee, Reponse } from "./index";

type Natif = {
  connecter(): Promise<{ liste?: string; erreur?: string }>;
  vignette(chemin: string): Promise<{ uri?: string; erreur?: string }>;
  photo(chemin: string): Promise<{
    uri?: string;
    largeur?: number;
    hauteur?: number;
    erreur?: string;
  }>;
  fermer(): Promise<void>;
  addListener(
    evt: "onEtape",
    f: (e: { etape: EtapeGopro }) => void,
  ): EventSubscription;
};

const natif = requireOptionalNativeModule<Natif>("SpmGopro");

export const gopro = {
  disponible: (): boolean => natif != null,

  /** Trouve la GoPro et rend la liste de sa carte (à lire avec `photosDeLaListe`) */
  connecter: async (
    surEtape: (e: EtapeGopro) => void,
  ): Promise<Reponse<{ liste: string }>> => {
    const s = natif?.addListener("onEtape", (e) => surEtape(e.etape));
    try {
      const r = await natif?.connecter();
      return r?.liste != null
        ? { liste: r.liste }
        : { erreur: r?.erreur ?? "inconnue" };
    } catch {
      return { erreur: "inconnue" };
    } finally {
      s?.remove();
    }
  },

  vignette: async (chemin: string): Promise<Reponse<{ uri: string }>> => {
    const r = await natif?.vignette(chemin).catch(() => null);
    return r?.uri ? { uri: r.uri } : { erreur: r?.erreur ?? "inconnue" };
  },

  /** Copie la photo entière sur l'iPhone ; à effacer après usage (`supprimerFichier`) */
  photo: async (chemin: string): Promise<Reponse<PhotoCopiee>> => {
    const r = await natif?.photo(chemin).catch(() => null);
    return r?.uri
      ? { uri: r.uri, width: r.largeur ?? 0, height: r.hauteur ?? 0 }
      : { erreur: r?.erreur ?? "inconnue" };
  },

  fermer: async (): Promise<void> => {
    await natif?.fermer().catch(() => undefined);
  },
};
