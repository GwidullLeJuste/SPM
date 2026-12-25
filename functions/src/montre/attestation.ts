/**
 * Attestation ou devis fait sur l'Apple Watch (option « Apple Watch » du compte) : tout ce qui se décide sans la base.
 *
 * La montre n'envoie qu'une petite demande (un texte, un code, un tracé). Le document est relu et
 * refait ici, avec les textes, les contrôles et les droits de l'appli (firestore.rules : l'Admin SDK
 * passe outre). Aucun prix ne va sur la montre : ils sont complétés par le serveur (src/prix).
 */
import { jourIso } from "../connecteur/dates";
import {
  attestationManques,
  photoPathsOf,
  SIGNATAIRE_LABELS,
  signataireOptions,
  signatairePrefill,
  signatureSvg,
  type Stroke,
} from "../partage/attestation";
import { constatPourRetour, lignesPourNouvelleAttestation } from "../partage/attestation-prefill";
import { batLogtPour } from "../partage/batiment-logement";
import { agenceOf, bpuPourBon, lineFromBpu, searchBpu } from "../partage/bpu";
import { compteRenduAuto } from "../partage/compte-rendu-auto";
import { ancienneAGarder, devientAuteur, suiteValidation } from "../partage/historique-attestation";
import { findGestionnaire, findResidence } from "../partage/gestionnaire";
import type {
  Bpu,
  Contact,
  ModeleCompteRendu,
  PhotoKind,
  Report,
  ReportLine,
  Signataire,
  WorkOrder,
} from "../partage/models";
import type { RoleMontre } from "./regles";

export { ancienneAGarder, devientAuteur };

export type Moi = { uid: string; role: RoleMontre; nom: string };

/** Demande refusée : le message est montré tel quel sur la montre. */
export class Refus extends Error {}
/** Modifiée sur un autre appareil depuis l'affichage : la montre relit. */
export class Perimee extends Error {
  constructor() {
    super("Modifiée sur un autre appareil. Relisez, puis recommencez.");
  }
}

const TEXTES = ["constat", "travaux", "defauts", "reste"] as const;
type Texte = (typeof TEXTES)[number];
const TEXTE_MAX = 5000;

export type Demande =
  | { type: "ouvrir" }
  | { type: "chercher"; mots: string }
  | { type: "texte"; champ: Texte; texte: string }
  | { type: "etat"; aReprendre: boolean }
  | { type: "code"; code: string }
  | { type: "quantite"; rang: number; quantite: number; code?: string }
  | { type: "photo"; categorie: PhotoKind; gopro: string }
  | { type: "retirerPhoto"; chemin: string }
  | { type: "avis"; note: number; texte: string }
  | { type: "signer"; qui: "intervenant" | Signataire; nom: string; image: string }
  | { type: "valider" };

/**
 * `cle` : propre à chaque saisie ; la montre renvoie la même si la réponse s'est perdue.
 * `le` : heure de la saisie, faite parfois sans réseau.
 */
export type Genre = Report["type"];
/** `genre` absent : attestation */
export type Recu = { bonId: string; id: string; version: number; demande: Demande; genre?: "devis"; cle?: string; le?: number };

/** Un devis n'a ni signature, ni avis, ni état d'intervention ; ses photos sont toutes « avant » (comme dans l'appli) */
const pourDevis = (d: Demande) =>
  ["ouvrir", "chercher", "code", "quantite", "retirerPhoto", "valider"].includes(d.type) ||
  (d.type === "texte" && (d.champ === "constat" || d.champ === "travaux")) ||
  (d.type === "photo" && d.categorie === "avant");

const chaine = (v: unknown, max: number): string | null =>
  typeof v === "string" && v.length <= max ? v.trim() : null;
const dans = <T extends string>(v: unknown, l: readonly T[]): T | null =>
  l.includes(v as T) ? (v as T) : null;

const CATEGORIES = ["defaut", "avant", "apres"] as const;
const QUI = ["intervenant", "locataire", "gestionnaire", "autre"] as const;
// Même contrôle que photosDeLaListe (app/src/lib/gopro.ts)
const PHOTO_GOPRO = /^\w{1,32}\/\w{1,64}\.jpe?g$/i;

const CLE = /^[\w-]{16,64}$/;
const GARDE_MAX = 7 * 86_400_000;

/** Heure de la saisie si elle est plausible (7 jours au plus, jamais dans le futur), sinon maintenant */
export const faitLe = (le: number | undefined, now: number) =>
  le !== undefined && le <= now && le >= now - GARDE_MAX ? Math.round(le) : now;

const MARGE = 8;

/**
 * Tracé de la montre → image. La montre envoie des points, jamais une image : le document ne peut
 * pas recevoir un contenu choisi ailleurs (F30).
 */
function lireTrace(v: unknown): string | null {
  const { traits, largeur, hauteur } = (v ?? {}) as Record<string, unknown>;
  const taille = (n: unknown): n is number => typeof n === "number" && n >= 20 && n <= 2000;
  if (!taille(largeur) || !taille(hauteur) || !Array.isArray(traits) || traits.length > 300) return null;
  let points = 0;
  const strokes: Stroke[] = [];
  for (const t of traits as unknown[]) {
    if (!Array.isArray(t) || !t.length || t.length % 2) return null;
    points += t.length / 2;
    if (points > 5000) return null;
    const s: Stroke = [];
    for (let i = 0; i < t.length; i += 2) {
      const [x, y] = [t[i], t[i + 1]] as unknown[];
      if (typeof x !== "number" || typeof y !== "number") return null;
      if (!(Math.abs(x) <= 4000 && Math.abs(y) <= 4000)) return null;
      s.push({ x, y });
    }
    strokes.push(s);
  }
  // Un simple appui n'est pas une signature
  if (points < 5) return null;
  // Signée sur tout l'écran, plus haut que large : image serrée sur le tracé, lisible dans le PDF
  const axe = (k: "x" | "y") => {
    const l = strokes.flatMap((s) => s.map((p) => p[k]));
    const [min, max] = [Math.min(...l), Math.max(...l)];
    const taille = Math.max(max - min, 60) + 2 * MARGE;
    return { debut: (min + max - taille) / 2, taille };
  };
  const [x, y] = [axe("x"), axe("y")];
  return signatureSvg(
    strokes.map((s) => s.map((p) => ({ x: p.x - x.debut, y: p.y - y.debut }))),
    x.taille,
    y.taille,
  );
}

function lireDemande(d: Record<string, unknown>): Demande | null {
  switch (d.type) {
    case "ouvrir":
    case "valider":
      return { type: d.type };
    case "chercher": {
      const mots = chaine(d.mots, 200);
      return mots ? { type: "chercher", mots } : null;
    }
    case "texte": {
      const champ = dans(d.champ, TEXTES);
      const texte = chaine(d.texte, TEXTE_MAX);
      return champ && texte !== null ? { type: "texte", champ, texte } : null;
    }
    case "etat":
      return typeof d.aReprendre === "boolean" ? { type: "etat", aReprendre: d.aReprendre } : null;
    case "code": {
      const code = chaine(d.code, 60);
      return code ? { type: "code", code } : null;
    }
    case "quantite": {
      const { rang, quantite } = d;
      const code = chaine(d.code, 60);
      return Number.isInteger(rang) && typeof quantite === "number" && quantite >= 0 && quantite <= 9999
        ? { type: "quantite", rang: rang as number, quantite, ...(code ? { code } : {}) }
        : null;
    }
    case "photo": {
      const categorie = dans(d.categorie, CATEGORIES);
      return categorie && typeof d.gopro === "string" && PHOTO_GOPRO.test(d.gopro)
        ? { type: "photo", categorie, gopro: d.gopro }
        : null;
    }
    case "retirerPhoto": {
      const chemin = chaine(d.chemin, 500);
      return chemin ? { type: "retirerPhoto", chemin } : null;
    }
    case "avis": {
      const texte = chaine(d.texte, 500);
      return Number.isInteger(d.note) && (d.note as number) >= 0 && (d.note as number) <= 5 && texte !== null
        ? { type: "avis", note: d.note as number, texte }
        : null;
    }
    case "signer": {
      const qui = dans(d.qui, QUI);
      const nom = chaine(d.nom, 120);
      const image = lireTrace(d.trace);
      return qui && nom !== null && image ? { type: "signer", qui, nom, image } : null;
    }
    default:
      return null;
  }
}

/** Ce qu'envoie la montre, vérifié champ par champ ; null si quelque chose n'est pas attendu. */
export function lireRecu(v: unknown): Recu | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const demande = lireDemande(o);
  const bonId = chaine(o.bonId, 200);
  const id = chaine(o.id ?? "", 200);
  const version = o.version ?? 0;
  if (!demande || !bonId || id === null || typeof version !== "number") return null;
  const { cle, le, genre } = o;
  if (genre !== undefined && genre !== "attestation" && genre !== "devis") return null;
  if (genre === "devis" && !pourDevis(demande)) return null;
  if (cle !== undefined && !(typeof cle === "string" && CLE.test(cle))) return null;
  if (le !== undefined && !(typeof le === "number" && Number.isFinite(le))) return null;
  return { bonId, id, version, demande, ...(genre === "devis" ? { genre } : {}), ...(cle ? { cle } : {}), ...(le !== undefined ? { le } : {}) };
}

// ---------- Droits (firestore.rules, match /reports) ----------

const editeur = (m: Moi) => m.role !== "ouvrier";
const prevu = (w: WorkOrder, m: Moi) => (w.assignedTo ?? []).includes(m.uid);

export const peutCreer = (w: WorkOrder, m: Moi) => editeur(m) || prevu(w, m) || w.createdBy === m.uid;

/** Bouton « Attestation » d'un bon trouvé par la recherche (le serveur revérifie à l'ouverture) */
export const attestable = (w: WorkOrder, m: Moi) =>
  peutCreer(w, m) && !["facture", "paye", "annule"].includes(w.status);

/** Brouillon modifiable depuis la montre */
export const peutModifier = (r: Report, w: WorkOrder, m: Moi, genre: Genre = "attestation") =>
  r.type === genre &&
  r.status === "brouillon" &&
  (editeur(m) || r.authorId === m.uid || r.intervenant?.uid === m.uid || (prevu(w, m) && !r.signature));

// ---------- Document ----------

/** Nouvelle attestation, remplie comme dans l'appli (app/document/nouveau.tsx) */
export function nouvelle(
  w: WorkOrder,
  docs: Report[],
  contacts: Contact[],
  bpus: Bpu[],
  moi: Moi,
  now: number,
): Omit<Report, "id"> {
  const duDevis = lignesPourNouvelleAttestation(w.id, docs);
  const base = {
    type: "attestation" as const,
    workOrderId: w.id,
    numeroBon: w.numeroBon,
    bailleur: w.bailleur,
    residence: w.residence,
    adresse: { ...w.adresse },
    lieuType: w.lieuType,
    locataire: w.locataire ? { ...w.locataire } : null,
    gestionnaire: w.contactSurPlace ?? findGestionnaire(w, contacts),
    objet: w.objet,
    dateIntervention: jourIso(w.rdv?.start ?? now),
    constat: constatPourRetour(w.id, docs) ?? w.objet,
    travauxRealises: "",
    lignes: duDevis?.lignes ?? [],
    bpuId: duDevis?.bpuId ?? bpuPourBon(w.bailleur, agenceOf(findResidence(w, contacts)), bpus)?.id,
    tauxTVA: 10,
    totalHT: 0,
    totalTTC: 0,
    etatIntervention: "terminee" as const,
    signature: null,
    intervenant: { uid: moi.uid, nom: moi.nom, image: null, signedAt: null },
    defautsConstates: "",
    photos: [],
    photoPaths: [],
    mesures: [],
    status: "brouillon" as const,
    authorId: moi.uid,
    createdAt: now,
    updatedAt: now,
    updatedBy: moi.uid,
  };
  return { ...base, ...batLogtPour(base, contacts, docs) };
}

/**
 * Nouveau devis, rempli comme dans l'appli ; son numéro est donné à l'enregistrement.
 * `commence` : daté du jour de la saisie, faite parfois sans réseau (la montre range ses photos par date).
 */
export function nouveauDevis(
  w: WorkOrder, docs: Report[], contacts: Contact[], bpus: Bpu[], moi: Moi, now: number, commence = now,
): Omit<Report, "id"> {
  const {
    etatIntervention: _etat, signature: _signature, intervenant: _intervenant, ...commun
  } = nouvelle(w, [], contacts, bpus, moi, now);
  void [_etat, _signature, _intervenant];
  return { ...commun, type: "devis", dateIntervention: jourIso(commence), ...batLogtPour(commun, contacts, docs) };
}

/**
 * L'attestation du bon à montrer : celle déjà ouverte sur la montre (`id`), sinon le brouillon en
 * cours (celui du jour d'abord), sinon celle déjà validée ce jour-là. Devis : le dernier validé, quel que soit le jour.
 */
export function courante(
  docs: Report[], w: WorkOrder, moi: Moi, now: number, id = "", genre: Genre = "attestation",
): Report | null {
  const jour = jourIso(w.rdv?.start ?? now);
  const l = docs.filter((d) => d.type === genre).sort((a, b) => b.updatedAt - a.updatedAt);
  const ouverte = id ? l.find((d) => d.id === id) : undefined;
  if (ouverte && (ouverte.status !== "brouillon" || peutModifier(ouverte, w, moi, genre))) return ouverte;
  const brouillons = l.filter((d) => peutModifier(d, w, moi, genre));
  const brouillon = brouillons.find((d) => d.dateIntervention === jour) ?? brouillons[0];
  if (brouillon) return brouillon;
  if (l.some((d) => d.status === "brouillon"))
    throw new Refus(`Un collègue a déjà commencé ${genre === "devis" ? "ce devis" : "cette attestation"}.`);
  if (genre === "devis") return l[0] ?? null;
  return l.find((d) => d.dateIntervention === jour) ?? null;
}

/**
 * Saisie déjà enregistrée, dont la réponse s'était perdue. Modifiée ailleurs depuis, et pas encore relue
 * par la montre : Perimee, pour que la personne le voie avant d'envoyer la suite.
 */
export function dejaRecue(r: Report, cle: string | undefined, version: number): boolean {
  if (!cle || r.montreCle !== cle) return false;
  if (r.updatedAt !== r.montreLe && r.updatedAt !== version) throw new Perimee();
  return true;
}

/** Compte-rendu fait à partir des codes */
export const autoDe = (r: Omit<Report, "id">, modele: ModeleCompteRendu | null) =>
  r.lignes.length
    ? compteRenduAuto(
        { lignes: r.lignes, objet: r.objet, etatIntervention: r.etatIntervention, resteAFaire: r.resteAFaire },
        modele,
      )
    : "";

/** Le compte-rendu suit les codes choisis tant que personne n'a écrit le sien (comme dans l'appli) */
export function suivreCodes(
  avant: Omit<Report, "id">,
  patch: Partial<Report>,
  modeles: { avant: ModeleCompteRendu | null; apres: ModeleCompteRendu | null },
): Partial<Report> {
  if (patch.travauxRealises !== undefined) return patch;
  const apres = { ...avant, ...patch };
  const ecrit = avant.travauxRealises.trim();
  if (ecrit && ecrit !== autoDe(avant, modeles.avant).trim()) return patch;
  const auto = autoDe(apres, modeles.apres);
  return auto === avant.travauxRealises ? patch : { ...patch, travauxRealises: auto };
}

/** Ce que la demande change dans le brouillon */
export function modifier(
  r: Omit<Report, "id">,
  id: string,
  d: Demande,
  bpu: Bpu | null,
  moi: Moi,
  now: number,
  hasard: string,
  /** Heure de la saisie sur la montre (faitLe) */
  fait = now,
): Partial<Report> {
  switch (d.type) {
    case "texte": {
      const champs = {
        constat: "constat",
        travaux: "travauxRealises",
        defauts: "defautsConstates",
        reste: "resteAFaire",
      } as const;
      return { [champs[d.champ]]: d.texte };
    }
    case "etat":
      return d.aReprendre
        ? { etatIntervention: "a_reprendre" }
        : { etatIntervention: "terminee", resteAFaire: "" };
    case "code": {
      const l = bpu?.lignes.find((x) => x.code === d.code);
      if (!bpu || !l) throw new Refus("Code absent du BPU de ce bailleur.");
      if (r.lignes.length >= 60) throw new Refus("60 lignes au plus.");
      const i = r.lignes.findIndex((x) => x.code === d.code);
      const lignes: ReportLine[] =
        i < 0
          ? [...r.lignes, lineFromBpu(l)]
          : r.lignes.map((x, j) => (j === i ? { ...x, quantite: x.quantite + 1 } : x));
      return { lignes, bpuId: bpu.id };
    }
    case "quantite": {
      // Saisie gardée sans réseau : les lignes ont pu bouger, le code dit laquelle
      const rang = d.code && r.lignes[d.rang]?.code !== d.code ? r.lignes.findIndex((x) => x.code === d.code) : d.rang;
      if (d.code && rang < 0) throw new Refus(`Le code ${d.code} n'est plus dans ${r.type === "devis" ? "le devis" : "l'attestation"}.`);
      if (!r.lignes[rang]) throw new Perimee();
      return {
        lignes: d.quantite
          ? r.lignes.map((x, j) => (j === rang ? { ...x, quantite: d.quantite } : x))
          : r.lignes.filter((_, j) => j !== rang),
      };
    }
    case "photo": {
      const avant = r.photos ?? [];
      if (avant.some((p) => p.gopro === d.gopro)) return {};
      if (avant.length >= 100) throw new Refus("100 photos au plus par document.");
      // Le nom porte le compte qui enverra le fichier (storage.rules, maPhoto)
      const path = `reports/${id}/photos/${d.categorie}-${moi.uid}-${now}-${hasard}.jpg`;
      const photos = [...avant, { path, kind: d.categorie, takenAt: fait, gopro: d.gopro }];
      return { photos, photoPaths: photoPathsOf(photos) };
    }
    case "retirerPhoto": {
      const photos = (r.photos ?? []).filter((p) => p.path !== d.chemin);
      return { photos, photoPaths: photoPathsOf(photos) };
    }
    case "avis":
      return {
        avisLocataire: d.note || d.texte ? { note: d.note, ...(d.texte ? { texte: d.texte } : {}) } : null,
      };
    case "signer": {
      if (d.qui === "intervenant") {
        if (r.intervenant?.image && r.intervenant.uid !== moi.uid)
          throw new Refus(`${r.intervenant.nom} a déjà signé comme intervenant.`);
        return { intervenant: { uid: moi.uid, nom: moi.nom, image: d.image, signedAt: fait } };
      }
      if (!signataireOptions(r).includes(d.qui)) throw new Refus("Ce signataire n'est pas sur le bon.");
      const pre = signatairePrefill(d.qui, r);
      const nom = d.nom || pre.nom;
      if (!nom.trim()) throw new Refus("Dites d'abord le nom de la personne qui signe.");
      return {
        signature: { ...pre, signataire: d.qui, nom, image: d.image, signedAt: fait },
        // L'avis est celui du locataire : gardé seulement s'il signe
        ...(d.qui === "locataire" ? {} : { avisLocataire: null }),
      };
    }
    default:
      return {};
  }
}

/** Devis : mêmes contrôles que l'appli (document/[id].tsx). Son numéro vient du compteur, jamais de la montre. */
export const manquesDe = (r: Omit<Report, "id">): string[] =>
  r.type === "devis"
    ? [
        ...(r.constat.trim() ? [] : ["le constat"]),
        ...(r.travauxRealises.trim() ? [] : ["les travaux proposés"]),
        ...(r.lignes.length ? [] : ["au moins une ligne de prix"]),
        ...(r.photos?.length ? [] : ["au moins une photo"]),
      ]
    : [...attestationManques(r), ...(r.intervenant?.image ? [] : ["votre signature"])];

/**
 * Champs de la validation (comme `valider` de l'appli). `idVersion` : id d'une version nouvelle ;
 * la même personne qui revalide remplace la sienne (partage/historique-attestation).
 */
export function validation(
  r: Report,
  moi: Moi,
  now: number,
  idVersion: string,
): Partial<Report> {
  const manques = manquesDe(r);
  if (manques.length) throw new Refus(`Il manque ${manques.join(", ")}.`);
  if (r.type === "devis" && !r.numeroDevis?.trim())
    throw new Refus("La numérotation des devis n'est pas réglée : un administrateur l'indique dans Paramètres.");
  return {
    status: "finalise",
    valideLe: now,
    ...suiteValidation(r, { uid: moi.uid, nom: moi.nom, le: now, nouvelle: idVersion }),
  };
}

/** Un bon facturé, payé, annulé ou à régulariser garde son statut */
export const statutDuBon = (w: WorkOrder, r: Report): WorkOrder["status"] | null =>
  ["facture", "paye", "annule", "a_regulariser"].includes(w.status)
    ? null
    : r.etatIntervention === "a_reprendre"
      ? "en_cours"
      : "termine";

// ---------- Réponses ----------

export type AttestationMontre = ReturnType<typeof versMontre>;

/** Ce que la montre affiche : ni prix, ni téléphone, ni image de signature */
export function versMontre(r: Omit<Report, "id">, id: string) {
  return {
    id,
    version: id ? r.updatedAt : 0,
    date: r.dateIntervention,
    validee: r.status !== "brouillon",
    numero: r.numeroDevis ?? "",
    constat: r.constat,
    travaux: r.travauxRealises,
    defauts: r.defautsConstates ?? "",
    aReprendre: r.etatIntervention === "a_reprendre",
    reste: r.resteAFaire ?? "",
    lignes: r.lignes.map((l) => ({
      code: l.code ?? "",
      designation: l.designation,
      quantite: l.quantite,
      unite: l.unite ?? "",
    })),
    photos: (r.photos ?? []).map((p) => ({ chemin: p.path, categorie: p.kind, aCopier: !!p.gopro })),
    note: r.avisLocataire?.note ?? 0,
    avis: r.avisLocataire?.texte ?? "",
    signataires: signataireOptions(r).map((cle) => ({
      cle,
      libelle: SIGNATAIRE_LABELS[cle],
      nom: signatairePrefill(cle, r).nom,
    })),
    signePar: r.signature?.image ? r.signature.nom : "",
    jaiSigne: !!r.intervenant?.image,
    manques: manquesDe(r),
  };
}

/**
 * Signataires connus du bon, joints à la tournée : la montre peut commencer l'attestation sans réseau.
 * Le gestionnaire de l'annuaire n'y est pas : l'attestation le propose une fois ouverte avec du réseau.
 */
export function signatairesDuBon(w: Pick<WorkOrder, "locataire" | "contactSurPlace">) {
  const r = { locataire: w.locataire ?? null, gestionnaire: w.contactSurPlace ?? null };
  return signataireOptions(r).map((cle) => ({
    cle,
    libelle: SIGNATAIRE_LABELS[cle],
    nom: signatairePrefill(cle, r).nom,
  }));
}

export const codesTrouves = (bpu: Bpu | null, mots: string) =>
  searchBpu(bpu?.lignes ?? [], mots, 15)
    .filter((l) => l.code)
    .map((l) => ({ code: l.code, designation: l.designation, unite: l.unite }));
