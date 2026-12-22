/** Montre : seulement sur iPhone et Android (voir index.native.ts). */
export const montre = {
  disponible: (): boolean => false,
  connecter: async (_c: {
    jeton: string;
    apiKey: string;
    projet: string;
    region: string;
  }): Promise<void> => {},
  deconnecter: async (): Promise<void> => {},
  surDemande:
    (_f: () => void): (() => void) =>
    () => {},
};
