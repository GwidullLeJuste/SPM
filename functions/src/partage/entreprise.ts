// Copie générée depuis app/src par functions/scripts/partage.js : ne pas modifier ici.
/** Coordonnées de l'entreprise (en-tête et pied des devis et attestations). */
export interface Entreprise {
  sigle: string;
  nom: string;
  adresse?: string;
  telIntervention?: string;
  telFacturation?: string;
  email?: string;
  /** Pied de page : forme juridique, capital, RC, SIRET, APE, TVA intracommunautaire */
  mentions?: string;
  /** Coordonnées bancaires (devis) */
  rib?: string;
  ville?: string;
}

/** Valeurs par défaut ; le reste est saisi par le patron (parametres/entreprise), jamais dans le code. */
export const ENTREPRISE_DEFAUT: Entreprise = {
  sigle: "S.P.M.",
  nom: "Société Provençale de Métallerie",
};
