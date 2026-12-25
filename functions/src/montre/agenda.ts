/**
 * Agenda de la montre (option « Apple Watch ») : planifier, déplacer ou retirer le rendez-vous d'un bon,
 * ajouter, déplacer ou supprimer un événement, créer une urgence. Mêmes droits que firestore.rules et que
 * l'agenda de l'appli : un technicien ne planifie que lui-même, le bureau choisit les personnes.
 */
import { getFirestore, type DocumentReference, type Transaction } from "firebase-admin/firestore";

import { jourIso } from "../connecteur/dates";
import { normaliserBon } from "../partage/donnees-sures";
import { findGestionnaire } from "../partage/gestionnaire";
import type { Absence, CalendarSlot, Contact, ContactSurPlace, Evenement, WorkOrder } from "../partage/models";
import { remplissagePour } from "../partage/urgence-annuaire";
import { Perimee, Refus, type Moi } from "./attestation";

/** Minutes ; au plus 31 jours, comme creneauOk des règles */
const duree = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 5 && v <= 44_640;
const JOUR = 86_400_000;

type Creneau = { debut: number; duree: number };
type DemandeAgenda =
  /** `avant`, `avantQui` : début (0 = pas de rendez-vous) et personnes affichés sur la montre ; changés ailleurs : rien n'est écrasé */
  | ({ type: "planifier"; bonId: string; avant: number; avantQui: string[]; qui: string[] | null } & Creneau)
  | { type: "retirer"; bonId: string; avant: number }
  | ({ type: "evenement"; cle: string; titre: string; lieu: string; tous: boolean; qui: string[] | null } & Creneau)
  | ({ type: "deplacer"; evenementId: string; avant: number } & Creneau)
  | { type: "supprimer"; evenementId: string; avant: number }
  | ({ type: "urgence"; cle: string; contactId: string; objet: string; qui: string[] | null } & (Creneau | { debut: null; duree: null }));

const ID = /^[A-Za-z0-9_-]{1,128}$/;
const id = (v: unknown): v is string => typeof v === "string" && ID.test(v);
/** Clé tirée au hasard par la montre (UUID) : id du document créé, jamais celui d'un futur bon */
const cle = (v: unknown): v is string => typeof v === "string" && /^[0-9A-Fa-f]{8}(-[0-9A-Fa-f]{4}){3}-[0-9A-Fa-f]{12}$/.test(v);
const ms = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0 && v < 4_102_444_800_000;

/** Lit une demande de la montre ; null si elle est mal formée */
export function lireAgenda(brut: unknown): DemandeAgenda | null {
  if (!brut || typeof brut !== "object") return null;
  const d = brut as Record<string, unknown>;
  const texte = (v: unknown, max: number) => (typeof v === "string" && v.trim().length <= max ? v.trim() : null);
  const creneau = ms(d.debut) && duree(d.duree) ? { debut: d.debut, duree: d.duree } : null;
  const avant = ms(d.avant) ? d.avant : null;
  const uids = (v: unknown) =>
    Array.isArray(v) && v.length <= 20 && v.every(id) ? [...new Set(v as string[])] : null;
  const qui = d.qui === undefined ? null : uids(d.qui);
  if (d.qui !== undefined && !qui) return null;
  const avantQui = uids(d.avantQui);
  switch (d.type) {
    case "planifier":
      return id(d.bonId) && avant !== null && avantQui && creneau
        ? { type: d.type, bonId: d.bonId, avant, avantQui, qui, ...creneau }
        : null;
    case "retirer":
      return id(d.bonId) && avant !== null ? { type: d.type, bonId: d.bonId, avant } : null;
    case "evenement": {
      const [titre, lieu] = [texte(d.titre, 200), texte(d.lieu ?? "", 300)];
      return cle(d.cle) && titre && lieu !== null && creneau
        ? { type: d.type, cle: d.cle, titre, lieu, tous: d.tous === true, qui, ...creneau }
        : null;
    }
    case "deplacer":
      return id(d.evenementId) && avant !== null && creneau
        ? { type: d.type, evenementId: d.evenementId, avant, ...creneau }
        : null;
    case "supprimer":
      return id(d.evenementId) && avant !== null ? { type: d.type, evenementId: d.evenementId, avant } : null;
    case "urgence": {
      const objet = texte(d.objet, 5000);
      if (!cle(d.cle) || !id(d.contactId) || !objet) return null;
      if (d.debut !== undefined && !creneau) return null;
      return { type: d.type, cle: d.cle, contactId: d.contactId, objet, qui, ...(creneau ?? { debut: null, duree: null }) };
    }
    default:
      return null;
  }
}

const memes = (l: string[]) => [...new Set(l)].sort().join();
const couper = (t: string | undefined, n: number) => (t ?? "").slice(0, n);
/** Limites de textesOk (règles) : au-delà, l'appli ne pourrait plus modifier le bon */
const borne = (c: ContactSurPlace): ContactSurPlace => ({
  ...c,
  nom: couper(c.nom, 200),
  telephone: c.telephone && couper(c.telephone, 100),
  mail: c.mail && couper(c.mail, 200),
  residence: c.residence && couper(c.residence, 200),
});

const editeur = (m: Moi) => m.role !== "ouvrier";

/** Bon dont le rendez-vous se change depuis la montre : pas encore commencé */
export const planifiable = (w: Pick<WorkOrder, "status">) =>
  ["a_planifier", "planifie", "devis_a_faire"].includes(w.status);

/** Événement modifiable : bureau, ou celui qui l'a créé ; jamais celui d'une commande (relié à elle) */
export const evenementModifiable = (e: Pick<Evenement, "createdBy" | "commandeId">, m: Moi) =>
  !e.commandeId && (editeur(m) || e.createdBy === m.uid);

function slotDe(c: Creneau, now: number): CalendarSlot {
  if (c.debut < now - JOUR) throw new Refus("Ce jour est déjà passé.");
  if (c.debut > now + 2 * 365 * JOUR) throw new Refus("Cette date est trop loin.");
  return { start: c.debut, end: c.debut + c.duree * 60_000 };
}

/** Personnes du rendez-vous : le bureau choisit ; un technicien garde celles du bon, ou se met lui-même */
function personnes(qui: string[] | null, actuelles: string[], moi: Moi): string[] {
  if (editeur(moi) && qui) return qui;
  if (actuelles.length || editeur(moi)) return actuelles;
  return [moi.uid];
}

async function noms(uids: string[]): Promise<{ uid: string; nom: string; actif: boolean }[]> {
  if (!uids.length) return [];
  const db = getFirestore();
  const l = await db.getAll(...uids.map((u) => db.collection("users").doc(u)));
  return l.map((s) => ({
    uid: s.id,
    nom: String(s.get("displayName") ?? ""),
    actif: s.exists && s.get("active") !== false,
  }));
}

/** Refus si une personne est absente ; sinon les rendez-vous déjà pris à cette heure (seulement dits) */
async function verifier(slot: CalendarSlot, uids: string[], sauf: string): Promise<string> {
  if (!uids.length) return "";
  const db = getFirestore();
  const [du, au] = [jourIso(slot.start), jourIso(slot.end - 1)];
  const plage = (col: string) =>
    db.collection(col).where("rdv.start", ">=", slot.start - JOUR).where("rdv.start", "<", slot.end).get();
  const [gens, absences, bons, evts] = await Promise.all([
    noms(uids),
    db.collection("absences").where("au", ">=", du).get(),
    plage("workOrders"),
    plage("evenements"),
  ]);
  if (gens.some((g) => !g.actif)) throw new Refus("Cette personne n'a plus de compte actif.");
  const nom = (u: string) => gens.find((g) => g.uid === u)?.nom || "Cette personne";
  // Jamais le motif de l'absence : donnée de santé
  const absent = absences.docs.map((d) => d.data() as Absence).find((a) => a.du <= au && uids.includes(a.uid));
  if (absent) throw new Refus(`${nom(absent.uid)} est absent ce jour-là. Choisissez un autre jour.`);
  const pris = new Set<string>();
  for (const d of [...bons.docs, ...evts.docs]) {
    const x = d.data() as Pick<WorkOrder, "rdv" | "assignedTo" | "status">;
    if (d.id === sauf || !x.rdv || x.rdv.end <= slot.start || x.status === "annule") continue;
    // Événement sans personne : toute l'équipe
    const eux = d.ref.parent.id === "evenements" && !x.assignedTo?.length ? uids : (x.assignedTo ?? []);
    for (const u of eux) if (uids.includes(u)) pris.add(nom(u));
  }
  return pris.size ? `Attention : ${[...pris].join(", ")} a déjà un rendez-vous à cette heure.` : "";
}

const p2 = (n: number) => String(n).padStart(2, "0");
/** « URG-20261212-143005 » à l'heure de Nice (numeroUrgence de l'appli : heure du téléphone) */
export function numeroUrgence(now: number): string {
  const h = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(now);
  const v = (t: string) => p2(Number(h.find((p) => p.type === t)?.value ?? 0));
  return `URG-${jourIso(now).replace(/-/g, "")}-${v("hour")}${v("minute")}${v("second")}`;
}

const propre = <T extends object>(o: T) => JSON.parse(JSON.stringify(o)) as T;

export async function traiterAgenda(d: DemandeAgenda, moi: Moi, contacts: () => Promise<Contact[]>) {
  const db = getFirestore();
  const now = Date.now();
  const signe = { updatedAt: now, updatedBy: moi.uid };

  if (d.type === "planifier" || d.type === "retirer") {
    const ref = db.collection("workOrders").doc(d.bonId);
    const lu = async (t?: Transaction) => {
      const s = await (t ? t.get(ref) : ref.get());
      if (!s.exists) throw new Refus("Bon introuvable.");
      const w = normaliserBon(s.data(), s.id);
      // Même demande déjà enregistrée, réponse perdue en route
      if (d.type === "planifier" ? w.rdv?.start === d.debut && w.updatedBy === moi.uid && w.rdv.end === d.debut + d.duree * 60_000 && (!d.qui || memes(d.qui) === memes(w.assignedTo)) : !w.rdv)
        return { w, fait: true };
      if (!planifiable(w)) throw new Refus("Ce bon est déjà commencé ou fini : changez-le sur l'iPhone.");
      if ((w.rdv?.start ?? 0) !== d.avant) throw new Perimee();
      if (d.type === "planifier" && memes(w.assignedTo) !== memes(d.avantQui)) throw new Perimee();
      return { w, fait: false };
    };
    const { w, fait } = await lu();
    if (fait) return { alerte: "" };
    if (d.type === "retirer") {
      await db.runTransaction(async (t) => {
        if (!(await lu(t)).fait) t.update(ref, { rdv: null, status: "a_planifier", ...signe });
      });
      return { alerte: "" };
    }
    const slot = slotDe(d, now);
    const uids = personnes(d.qui, w.assignedTo, moi);
    const alerte = await verifier(slot, uids, w.id);
    const gestionnaire = w.contactSurPlace ? null : findGestionnaire(w, await contacts());
    await db.runTransaction(async (t) => {
      const x = await lu(t);
      if (x.fait) return;
      t.update(ref, propre({
        rdv: slot,
        assignedTo: uids,
        status: "planifie",
        ...(gestionnaire && !x.w.contactSurPlace ? { contactSurPlace: borne(gestionnaire) } : {}),
        ...signe,
      }));
    });
    return { alerte };
  }

  if (d.type === "deplacer" || d.type === "supprimer") {
    const ref = db.collection("evenements").doc(d.evenementId);
    const s = await ref.get();
    const e = s.exists ? (s.data() as Evenement) : null;
    if (!e) {
      if (d.type === "supprimer") return { alerte: "" };
      throw new Refus("Événement introuvable.");
    }
    const slot = d.type === "deplacer" ? slotDe(d, now) : null;
    const alerte = slot ? await verifier(slot, e.assignedTo ?? [], s.id) : "";
    await db.runTransaction(async (t) => {
      const x = await t.get(ref);
      if (!x.exists) return;
      const a = x.data() as Evenement;
      if (!evenementModifiable(a, moi)) throw new Refus("Cet événement se change sur l'iPhone, par son auteur ou le bureau.");
      if (slot && a.rdv.start === slot.start && a.rdv.end === slot.end) return;
      if (a.rdv.start !== d.avant) throw new Perimee();
      if (slot) t.update(ref, { rdv: slot, ...signe });
      else t.delete(ref);
    });
    return { alerte };
  }

  /**
   * La clé vient de la montre : une demande renvoyée après une réponse perdue ne crée rien deux fois.
   * Corrigée avant d'être renvoyée : la correction est prise, sauf si le document a changé depuis.
   */
  const creer = (ref: DocumentReference, data: object) =>
    db.runTransaction(async (t) => {
      const s = await t.get(ref);
      if (!s.exists) return void t.set(ref, propre({ ...data, createdBy: moi.uid, createdAt: now, ...signe }));
      if (s.get("createdBy") !== moi.uid || s.get("updatedAt") !== s.get("createdAt"))
        throw new Refus("Déjà enregistré, puis modifié. Ouvrez-le dans l'agenda.");
      const { numeroBon: _n, ...reste } = data as Partial<WorkOrder>;
      void _n;
      t.update(ref, { ...propre(reste), updatedAt: s.get("createdAt"), updatedBy: moi.uid });
    });

  if (d.type === "evenement") {
    const slot = slotDe(d, now);
    const uids = d.tous ? [] : editeur(moi) && d.qui ? d.qui : [moi.uid];
    const alerte = await verifier(slot, uids, d.cle);
    await creer(db.collection("evenements").doc(d.cle), {
      titre: d.titre,
      lieu: d.lieu,
      rdv: slot,
      assignedTo: uids,
    });
    return { alerte };
  }

  const tous = await contacts();
  const fiche = tous.find((c) => c.id === d.contactId);
  const r = fiche ? remplissagePour(fiche, tous) : null;
  if (!r) throw new Refus("Choisissez un locataire ou une résidence.");
  if (!r.ville || !r.rue) throw new Refus("L'adresse de cette fiche est incomplète. Complétez-la sur l'iPhone.");
  const slot = d.debut === null ? null : slotDe(d, now);
  const uids = !slot ? [] : editeur(moi) && d.qui ? d.qui : editeur(moi) ? [] : [moi.uid];
  const alerte = slot ? await verifier(slot, uids, d.cle) : "";
  const jour = jourIso(now);
  const bon: Omit<WorkOrder, "id" | "createdBy" | "createdAt" | "updatedAt"> = {
    numeroBon: numeroUrgence(now),
    urgence: true,
    bailleur: couper(r.bailleur, 200),
    residence: couper(r.residence, 200),
    adresse: { rue: couper(r.rue, 300), codePostal: r.codePostal || undefined, ville: couper(r.ville, 200) },
    lieuType: r.lieu,
    locataire: r.locNom ? { nom: r.locNom, telephone: r.locTel || undefined } : null,
    objet: d.objet,
    dateEmission: jour,
    delaiJours: 1,
    dateEcheance: jourIso(Date.parse(`${jour}T12:00:00Z`) + JOUR),
    status: slot ? "planifie" : "a_planifier",
    assignedTo: uids,
    rdv: slot,
  };
  const gestionnaire = findGestionnaire(bon, tous);
  await creer(db.collection("workOrders").doc(d.cle), {
    ...bon,
    ...(gestionnaire ? { contactSurPlace: borne(gestionnaire) } : {}),
  });
  return { alerte };
}
