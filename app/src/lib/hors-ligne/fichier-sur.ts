/**
 * Écriture sûre d'un fichier JSON du téléphone (logique testée, sans accès au téléphone) :
 * la nouvelle version est écrite à côté (`.tmp`) puis mise à la place d'un coup ; la
 * version d'avant reste en secours (`.bak`). Un fichier illisible n'est jamais écrasé :
 * il est mis de côté (`.illisible-<date>`).
 */
export type FsSimple = {
  existe(nom: string): boolean;
  lireTexte(nom: string): Promise<string>;
  ecrireTexte(nom: string, texte: string): Promise<void>;
  /** Déplace (remplace la destination si elle existe) */
  deplacer(de: string, vers: string): void;
};

export async function ecrireSur(fs: FsSimple, nom: string, texte: string): Promise<void> {
  const tmp = `${nom}.tmp`;
  await fs.ecrireTexte(tmp, texte);
  if (fs.existe(nom)) fs.deplacer(nom, `${nom}.bak`);
  fs.deplacer(tmp, nom);
}

export type Lecture<T> = {
  valeur: T | undefined;
  /**
   * ok : lu ; absent : rien de gardé ; secours : lu dans la copie d'avant ;
   * illisible : ni le fichier ni sa copie ne se lisent (le fichier est mis de côté)
   */
  etat: "ok" | "absent" | "secours" | "illisible";
};

async function lireJson<T>(fs: FsSimple, nom: string): Promise<T | undefined> {
  if (!fs.existe(nom)) return undefined;
  return JSON.parse(await fs.lireTexte(nom)) as T;
}

export async function lireSur<T>(
  fs: FsSimple,
  nom: string,
  maintenant = Date.now(),
): Promise<Lecture<T>> {
  let illisible = false;
  try {
    const v = await lireJson<T>(fs, nom);
    if (v !== undefined) return { valeur: v, etat: "ok" };
  } catch {
    illisible = true;
    // gardé de côté pour ne rien perdre ; la prochaine écriture ne l'écrase pas
    try {
      fs.deplacer(nom, `${nom}.illisible-${maintenant}`);
    } catch {
      // tant pis : on essaie quand même la copie
    }
  }
  try {
    const v = await lireJson<T>(fs, `${nom}.bak`);
    if (v !== undefined) return { valeur: v, etat: "secours" };
  } catch {
    illisible = true;
  }
  return { valeur: undefined, etat: illisible ? "illisible" : "absent" };
}
