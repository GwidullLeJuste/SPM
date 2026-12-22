// Copie générée depuis app/src par functions/scripts/partage.js : ne pas modifier ici.
/**
 * Lecture sûre des documents Firestore — logique pure, sans React Native.
 *
 * Les données peuvent venir de la reprise de l'Excel, d'anciennes versions de l'appli ou du
 * connecteur Claude : champs absents, `null`, nombres rangés en texte, dates en texte
 * (« 12/03/2024 ») ou en Timestamp, statuts inconnus… On les ramène ici au type attendu,
 * une seule fois, pour que les écrans, tris, libellés et PDF ne plantent pas.
 * Les données valides ressortent inchangées.
 */
import { format } from "date-fns/format";
import { isValid } from "date-fns/isValid";
import { parseISO } from "date-fns/parseISO";

import type {
  Adresse,
  AppUser,
  CalendarSlot,
  Contact,
  LieuType,
  Locataire,
  Report,
  ReportLine,
  Role,
  WorkOrder,
  WorkOrderStatus,
} from "./models";

type Brut = Record<string, unknown>;

const estObjet = (v: unknown): v is Brut =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** Texte : chaîne gardée telle quelle, nombre / booléen convertis, le reste → "". */
export function texte(v: unknown): string {
  if (typeof v === "string") return v;
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : "";
  if (typeof v === "boolean") return String(v);
  return "";
}

/** Texte facultatif : `undefined` s'il est vide ou absent. */
function texteFacultatif(v: unknown): string | undefined {
  const t = texte(v);
  return t ? t : undefined;
}

/** Nombre : nombre fini gardé, texte « 12,5 » / « 12.5 » lu, sinon `defaut`. */
export function nombre(v: unknown, defaut = 0): number {
  return nombreOuNull(v) ?? defaut;
}

function nombreOuNull(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string") {
    const s = v.trim().replace(/\s/g, "").replace(",", ".");
    if (!s) return null;
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/** Liste : tableau gardé (sans les éléments vides), sinon []. */
function liste<T = unknown>(v: unknown): T[] {
  return Array.isArray(v) ? (v.filter((x) => x != null) as T[]) : [];
}

/** Liste de textes (ex. uids) : les éléments non textuels sont convertis ou retirés. */
function listeTextes(v: unknown): string[] {
  return liste(v).map(texte).filter(Boolean);
}

/** Valeur d'une liste fermée (statut, rôle…) ; inconnue → `defaut`. */
function choix<T extends string>(
  v: unknown,
  valeurs: readonly T[],
  defaut: T,
): T {
  return valeurs.includes(v as T) ? (v as T) : defaut;
}

/** Date en millisecondes : nombre, texte numérique, Timestamp, Date ou date en texte. */
export function epochMsOuNull(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.getTime();
  if (estObjet(v)) {
    if (typeof v.toMillis === "function") {
      const n = (v.toMillis as () => number)();
      return Number.isFinite(n) ? n : null;
    }
    const s = v.seconds ?? v._seconds;
    if (typeof s === "number" && Number.isFinite(s)) {
      const ns = v.nanoseconds ?? v._nanoseconds;
      return s * 1000 + (typeof ns === "number" ? Math.floor(ns / 1e6) : 0);
    }
    return null;
  }
  if (typeof v === "string") {
    const s = v.trim();
    if (!s) return null;
    if (/^\d{10,}$/.test(s)) return Number(s);
    const iso = dateIsoOuNull(s);
    const d = parseISO(/^\d{4}-\d{2}-\d{2}T/.test(s) ? s : (iso ?? ""));
    return isValid(d) ? d.getTime() : null;
  }
  return null;
}

function epochMs(v: unknown, defaut = 0): number {
  return epochMsOuNull(v) ?? defaut;
}

/**
 * Date ISO yyyy-mm-dd : « 2024-03-12 », « 2024-03-12T… », « 12/03/2024 », « 12/03/24 »,
 * Timestamp, Date ou millisecondes. `null` si illisible.
 */
export function dateIsoOuNull(v: unknown): string | null {
  if (typeof v === "string") {
    const s = v.trim();
    let m = /^(\d{4})-(\d{2})-(\d{2})(?:$|T)/.exec(s);
    if (m) return valide(`${m[1]}-${m[2]}-${m[3]}`);
    m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(s);
    if (m) {
      const an = m[3].length === 2 ? `20${m[3]}` : m[3];
      return valide(`${an}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`);
    }
    if (!/^\d{10,}$/.test(s)) return null;
  }
  const ms = epochMsOuNull(v);
  return ms == null ? null : format(new Date(ms), "yyyy-MM-dd");
}

function valide(iso: string): string | null {
  const d = parseISO(iso);
  return isValid(d) && format(d, "yyyy-MM-dd") === iso ? iso : null;
}

// ---------- Morceaux communs ----------

/** Objet sans les clés `undefined` (refusées par Firestore si l'objet est réécrit). */
function sansVides<T extends Brut>(o: T): T {
  return Object.fromEntries(
    Object.entries(o).filter(([, v]) => v !== undefined),
  ) as T;
}

function adresse(v: unknown): Adresse {
  if (typeof v === "string") return { rue: v, ville: "" };
  const a = estObjet(v) ? v : {};
  return sansVides({
    ...a,
    rue: texte(a.rue),
    codePostal: texteFacultatif(a.codePostal),
    ville: texte(a.ville),
  }) as unknown as Adresse;
}

function locataire(v: unknown): Locataire | null {
  if (typeof v === "string") return v.trim() ? { nom: v } : null;
  if (!estObjet(v)) return null;
  return sansVides({
    ...v,
    nom: texte(v.nom),
    telephone: texteFacultatif(v.telephone),
  }) as unknown as Locataire;
}

function creneau(v: unknown): CalendarSlot | null {
  if (!estObjet(v)) return null;
  const start = epochMsOuNull(v.start);
  if (start == null) return null;
  const end = epochMsOuNull(v.end);
  return {
    ...v,
    start,
    end: end != null && end >= start ? end : start + 3_600_000,
  };
}

const LIEUX: readonly LieuType[] = [
  "logement_occupe",
  "logement_vide",
  "parties_communes",
];

const STATUTS_BON: readonly WorkOrderStatus[] = [
  "a_planifier",
  "planifie",
  "en_cours",
  "termine",
  "devis_a_faire",
  "a_regulariser",
  "facture",
  "paye",
  "annule",
];

// ---------- Documents ----------

/** Bon de travaux (`workOrders`). */
export function normaliserBon(data: unknown, id: string): WorkOrder {
  const d = estObjet(data) ? data : {};
  const rdv = creneau(d.rdv);
  return sansVides({
    ...d,
    id,
    numeroBon: texte(d.numeroBon),
    bailleur: texte(d.bailleur),
    residence: texte(d.residence),
    adresse: adresse(d.adresse),
    lieuType: choix(d.lieuType, LIEUX, "logement_occupe"),
    locataire: locataire(d.locataire),
    objet: texte(d.objet),
    dateEmission: dateIsoOuNull(d.dateEmission) ?? "",
    delaiJours: nombreOuNull(d.delaiJours),
    dateEcheance: dateIsoOuNull(d.dateEcheance),
    status: choix(d.status, STATUTS_BON, rdv ? "planifie" : "a_planifier"),
    assignedTo: listeTextes(d.assignedTo),
    rdv,
    ...(d.notes != null ? { notes: texte(d.notes) } : {}),
    createdBy: texte(d.createdBy),
    createdAt: epochMs(d.createdAt),
    updatedAt: epochMs(d.updatedAt, epochMs(d.createdAt)),
  }) as unknown as WorkOrder;
}

function ligne(v: unknown): ReportLine {
  const l = estObjet(v) ? v : {};
  return {
    ...l,
    designation: texte(l.designation),
    quantite: nombre(l.quantite),
    prixUnitaireHT: nombre(l.prixUnitaireHT),
  } as ReportLine;
}

/** Signature : tracé gardé dans le document, jamais l'adresse d'un site (F30) */
function sansImageExterieure(v: unknown): unknown {
  if (!estObjet(v) || v.image == null) return v;
  return typeof v.image === "string" && v.image.startsWith("data:image/")
    ? v
    : { ...v, image: null };
}

/** Attestation / devis (`reports`). */
export function normaliserDocument(data: unknown, id: string): Report {
  const d = estObjet(data) ? data : {};
  const extras: Brut = {};
  for (const k of ["photos", "postes", "mesures"] as const)
    if (d[k] !== undefined) extras[k] = liste(d[k]);
  for (const k of ["signature", "intervenant"] as const)
    if (d[k] !== undefined) extras[k] = sansImageExterieure(d[k]);
  return {
    ...d,
    ...extras,
    id,
    type: choix(d.type, ["attestation", "devis"] as const, "attestation"),
    workOrderId: texteFacultatif(d.workOrderId) ?? null,
    numeroBon: texte(d.numeroBon),
    bailleur: texte(d.bailleur),
    residence: texte(d.residence),
    adresse: adresse(d.adresse),
    lieuType: choix(d.lieuType, LIEUX, "logement_occupe"),
    locataire: locataire(d.locataire),
    objet: texte(d.objet),
    dateIntervention: dateIsoOuNull(d.dateIntervention) ?? "",
    constat: texte(d.constat),
    travauxRealises: texte(d.travauxRealises),
    lignes: liste(d.lignes).map(ligne),
    tauxTVA: nombre(d.tauxTVA),
    totalHT: nombre(d.totalHT),
    totalTTC: nombre(d.totalTTC),
    photoPaths: listeTextes(d.photoPaths),
    status: choix(
      d.status,
      ["brouillon", "finalise", "envoye"] as const,
      "brouillon",
    ),
    authorId: texte(d.authorId),
    createdAt: epochMs(d.createdAt),
    updatedAt: epochMs(d.updatedAt, epochMs(d.createdAt)),
  } as Report;
}

/** Fiche utilisateur (`users`). */
export function normaliserUtilisateur(data: unknown, uid: string): AppUser {
  const d = estObjet(data) ? data : {};
  return {
    ...d,
    uid,
    email: texte(d.email),
    displayName: texte(d.displayName),
    role: choix<Role>(d.role, ["admin", "ouvrier", "secretaire"], "ouvrier"),
    active: d.active !== false,
    createdAt: epochMs(d.createdAt),
  } as AppUser;
}

/** Fiche de l'annuaire (`contacts`). */
export function normaliserContact(data: unknown, id: string): Contact {
  const d = estObjet(data) ? data : {};
  return {
    ...d,
    id,
    nom: texte(d.nom),
    sub: texte(d.sub),
    adresse: texte(d.adresse),
    ville: texte(d.ville),
    searchText: texte(d.searchText),
    tels: liste(d.tels).map((t) =>
      estObjet(t)
        ? { ...t, label: texte(t.label), numero: texte(t.numero) }
        : { label: "", numero: texte(t) },
    ),
    codes: liste(d.codes).map((c) =>
      estObjet(c)
        ? { ...c, label: texte(c.label), code: texte(c.code) }
        : { label: "", code: texte(c) },
    ),
    docs: liste(d.docs),
    createdAt: epochMs(d.createdAt),
    updatedAt: epochMs(d.updatedAt, epochMs(d.createdAt)),
  } as Contact;
}
