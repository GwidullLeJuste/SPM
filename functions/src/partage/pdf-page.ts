// Copie générée depuis app/src par functions/scripts/partage.js : ne pas modifier ici.
/**
 * Mise en page commune des PDF (attestations, devis, fiches de bon) : toujours une feuille
 * A4 portrait, même quand le contenu est court. À l'écran (aperçu), la page est dessinée
 * comme une feuille blanche de 210 × 297 mm.
 */
export const PAGE_A4_CSS = `
@page { size: A4 portrait; margin: 12mm; }
/* iPhone (Safari) : pas d'agrandissement automatique du texte, sinon les lignes se chevauchent */
html { -webkit-text-size-adjust: 100%; text-size-adjust: 100%; }
@media screen {
  html { background: #d1d5db; }
  body { width: 210mm; min-height: 297mm; margin: 16px auto !important; padding: 12mm !important; box-sizing: border-box; background: #fff; box-shadow: 0 2px 10px rgba(0,0,0,.25); }
}
`;

/** Taille d'une page A4 en points (expo-print) */
export const A4_POINTS = { width: 595, height: 842 } as const;

/** Largeur d'une feuille A4 à l'écran (96 px par pouce), marges comprises */
export const A4_PX = 794 + 32;
