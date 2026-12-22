/** MODE DÉMO — remplace services/tele.ts : pas de serveur, pas de télé. */
const refus = () =>
  Promise.reject(new Error("La télé se connecte avec l'application installée, pas en démo."));

export const associerTele = (_code: string): Promise<void> => refus();
export const retirerTeles = (): Promise<void> => refus();
