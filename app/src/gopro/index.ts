/** GoPro : seulement sur iPhone (voir index.native.ts). */
import type { EtapeGopro } from "@/lib/gopro";

export type PhotoCopiee = { uri: string; width: number; height: number };
export type Reponse<T> = ({ erreur?: undefined } & T) | { erreur: string };

const absente = async (): Promise<{ erreur: string }> => ({
  erreur: "introuvable",
});

export const gopro = {
  disponible: (): boolean => false,
  connecter: (
    _surEtape: (e: EtapeGopro) => void,
  ): Promise<Reponse<{ liste: string }>> => absente(),
  vignette: (_chemin: string): Promise<Reponse<{ uri: string }>> => absente(),
  photo: (_chemin: string): Promise<Reponse<PhotoCopiee>> => absente(),
  fermer: async (): Promise<void> => {},
};
