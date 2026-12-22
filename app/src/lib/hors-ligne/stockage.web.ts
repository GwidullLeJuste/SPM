/**
 * Ordinateur (navigateur) : rien n'est gardé sur l'appareil (ordinateurs partagés) ;
 * l'application y fonctionne en ligne.
 */
export const stockageDisponible = false;
export async function lire<T>(_cle: string): Promise<T | undefined> {
  return undefined;
}
export async function ecrire(_cle: string, _valeur: unknown): Promise<void> {}
export function effacerTout(_garder?: readonly string[]): void {}
export function effacerAutresComptes(_uid: string): void {}
export async function garderFichier(
  uri: string,
  _nom: string,
): Promise<string> {
  return uri;
}
export function fichierLocal(local: string): string | null {
  return local;
}
export function supprimerFichier(_uri: string): void {}
export function lireFondPhoto(): string | null {
  return null;
}
export function supprimerFonds(): void {}
export async function garderFondPhoto(_uri: string): Promise<string | null> {
  return null;
}
