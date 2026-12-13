/** Ordinateur (navigateur) : pas de notification sur le téléphone. */
export async function enregistrerAppareil(_uid: string): Promise<void> {}
export async function oublierAppareil(): Promise<void> {}
export function ecouterOuvertures(_ouvrir: (url: string) => void): () => void {
  return () => undefined;
}
