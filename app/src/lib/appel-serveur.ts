/**
 * Appel au serveur (fonction Firebase) borné dans le temps : sans réseau, réponse tout de
 * suite ; réseau faible (sous-sol), au plus `delaiMs` d'attente au lieu d'une roue sans fin.
 * Les erreurs portent un code (`hors-ligne`, `deadline-exceeded`) traduit en français par
 * `callableErrorMessage` (services/users).
 */
export const DELAI_SERVEUR_MS = 15_000;

export const MESSAGE_HORS_LIGNE =
  "Pas de connexion internet : réessayez quand le réseau revient.";
export const MESSAGE_DELAI =
  "Le serveur ne répond pas (réseau faible) : réessayez plus tard.";

export class ErreurReseau extends Error {
  constructor(
    readonly code: "hors-ligne" | "deadline-exceeded",
    message: string,
  ) {
    super(message);
    this.name = "ErreurReseau";
  }
}

export async function appelAvecDelai<T>(
  appel: () => Promise<T>,
  options: { enLigne: () => boolean; delaiMs?: number },
): Promise<T> {
  if (!options.enLigne())
    throw new ErreurReseau("hors-ligne", MESSAGE_HORS_LIGNE);
  let minuteur: ReturnType<typeof setTimeout> | undefined;
  const delai = new Promise<never>((_, refuse) => {
    minuteur = setTimeout(
      () => refuse(new ErreurReseau("deadline-exceeded", MESSAGE_DELAI)),
      options.delaiMs ?? DELAI_SERVEUR_MS,
    );
  });
  try {
    return await Promise.race([appel(), delai]);
  } finally {
    clearTimeout(minuteur);
  }
}
