/** Sur ordinateur, pas de scanner : on importe le PDF ou la photo de la facture. */
export type ScanResult = {
  uri: string;
  mimeType: string;
  name: string;
  firstPage: string;
};

export const canScan = false;

export async function scanFacture(): Promise<ScanResult | null> {
  return null;
}
