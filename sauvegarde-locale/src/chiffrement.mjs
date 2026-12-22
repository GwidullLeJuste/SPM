/**
 * Chiffrement des copies locales : AES-256-GCM, une clé tirée du mot de passe (scrypt).
 *
 * Format d'un fichier chiffré : « SPM1 » (4 octets) | vecteur d'init (12) | étiquette (16) | données.
 * L'étiquette GCM détecte toute altération : un fichier abîmé ou modifié ne se déchiffre pas.
 */
import { createCipheriv, createDecipheriv, createHmac, randomBytes, scryptSync } from "node:crypto";

const ENTETE = Buffer.from("SPM1");
const IV = 12;
const ETIQUETTE = 16;
/** Texte connu, chiffré à côté de la copie pour vérifier le mot de passe avant de travailler. */
export const TEXTE_TEMOIN = "SPM sauvegarde locale";

export class FichierAbime extends Error {
  /** Message sans nom de fichier : montrable dans le compte rendu (voir raison(), copie.mjs) */
  sansNom = true;

  constructor(message = "Fichier chiffré abîmé ou mot de passe faux") {
    super(message);
    this.name = "FichierAbime";
  }
}

/** Tire une clé de 32 octets du mot de passe et du sel de la destination. */
export function cleDepuisMotDePasse(motDePasse, sel) {
  if (!motDePasse || motDePasse.length < 12) {
    throw Object.assign(new Error("Mot de passe de sauvegarde trop court (12 caractères minimum)."), { sansNom: true });
  }
  return scryptSync(motDePasse, sel, 32, { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
}

export function nouveauSel() {
  return randomBytes(16);
}

/**
 * `contexte` (données associées GCM) : un fichier chiffré pour un usage ne se déchiffre pas pour un
 * autre. Une copie de fichier posée à la place de l'index est ainsi refusée.
 */
export function chiffrer(cle, donnees, contexte = "") {
  const iv = randomBytes(IV);
  const c = createCipheriv("aes-256-gcm", cle, iv);
  if (contexte) c.setAAD(Buffer.from(contexte));
  const corps = Buffer.concat([c.update(donnees), c.final()]);
  return Buffer.concat([ENTETE, iv, c.getAuthTag(), corps]);
}

export function dechiffrer(cle, paquet, contexte = "") {
  if (paquet.length < ENTETE.length + IV + ETIQUETTE || !paquet.subarray(0, 4).equals(ENTETE)) {
    throw new FichierAbime();
  }
  const iv = paquet.subarray(4, 4 + IV);
  const etiquette = paquet.subarray(4 + IV, 4 + IV + ETIQUETTE);
  const d = createDecipheriv("aes-256-gcm", cle, iv);
  d.setAuthTag(etiquette);
  if (contexte) d.setAAD(Buffer.from(contexte));
  try {
    return Buffer.concat([d.update(paquet.subarray(4 + IV + ETIQUETTE)), d.final()]);
  } catch {
    throw new FichierAbime();
  }
}

/** Nom de fichier opaque : on ne devine ni le chemin ni le contenu (noms de locataires…). */
export function nomOpaque(cle, ...parties) {
  return createHmac("sha256", cle).update(parties.join("\0")).digest("hex");
}
