/**
 * Données gardées sur le téléphone rangées par compte : chaque fichier de données porte
 * l'uid du compte qui l'a reçu. Un autre compte connecté ensuite sur le même téléphone
 * (après une déconnexion imposée : compte désactivé, session coupée) ne les lit jamais, et
 * elles sont effacées dès qu'il se connecte. La file d'envoi, les envois refusés, la session
 * et le suivi des plantages restent communs : chaque envoi ne part qu'avec son compte.
 */

const PREFIXE = "compte-";
let compte: string | null = null;

/** Compte dont les données sont lues et gardées (null : aucun, rien n'est lu ni gardé). */
export function definirCompteStockage(uid: string | null): void {
  compte = uid || null;
}

/** Clé de stockage d'une donnée pour le compte connecté, ou null s'il n'y en a pas. */
export function cleDuCompte(cle: string): string | null {
  return compte ? `${PREFIXE}${compte}|${cle}` : null;
}

/** Clé de données d'un compte qui n'est plus (ou pas) connecté : ni lue ni écrite. */
export function cleAutreCompte(cle: string): boolean {
  return cle.startsWith(PREFIXE) && !(compte && cle.startsWith(`${PREFIXE}${compte}|`));
}

/** Début du nom de fichier des données d'un compte (même nettoyage que le stockage). */
export function prefixeFichiersCompte(
  uid: string,
  nomFichier: (cle: string) => string,
): string {
  return nomFichier(`${PREFIXE}${uid}|`).replace(/\.json$/, "");
}

/** Fichiers communs à tous les comptes (copies `.tmp`, `.bak`, `.illisible-…` comprises). */
const COMMUNS = ["file-envoi", "file-refusee", "plantages-envoyes", "session"];

/**
 * Fichier du dossier hors ligne à effacer quand le compte connecté a les fichiers `prefixe`
 * (voir prefixeFichiersCompte) : données d'un autre compte, ou d'avant le rangement par
 * compte (on ne sait pas à quel compte elles sont : effacées, rechargées au retour du réseau).
 */
export function fichierAEffacer(nom: string, prefixe: string): boolean {
  if (nom.startsWith(prefixe)) return false;
  return !COMMUNS.some((c) => nom === `${c}.json` || nom.startsWith(`${c}.json.`));
}
