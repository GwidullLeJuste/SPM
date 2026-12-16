/** Règles simples du compte (mot de passe, adresse mail), partagées par l'appli et la démo. */

export const MDP_MIN = 8;

/** Message d'erreur du nouveau mot de passe, ou null s'il convient. */
export function erreurNouveauMotDePasse(
  nouveau: string,
  confirmation: string,
  ancien?: string,
): string | null {
  if (nouveau.length < MDP_MIN)
    return `Au moins ${MDP_MIN} caractères.`;
  if (!/[A-Za-z]/.test(nouveau) || !/[0-9]/.test(nouveau))
    return "Mettez au moins une lettre et un chiffre.";
  if (ancien !== undefined && nouveau === ancien)
    return "Le nouveau mot de passe doit être différent de l'ancien.";
  if (nouveau !== confirmation)
    return "Les deux mots de passe ne sont pas les mêmes.";
  return null;
}

/** Adresse mail plausible (vérifiée pour de bon par le lien de confirmation). */
export function emailValide(email: string): boolean {
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim());
}

/** Les adresses diffèrent-elles (sans tenir compte des majuscules ni des espaces) ? */
export function emailChange(avant: string, apres: string): boolean {
  return avant.trim().toLowerCase() !== apres.trim().toLowerCase();
}
