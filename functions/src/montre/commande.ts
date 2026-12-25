/**
 * Commandes de matériel depuis la montre (option « Apple Watch ») : demander du matériel pour un bon ou un
 * événement, suivre ce qui n'est pas arrivé. Mêmes champs obligatoires que l'appli (commande-modeles) et
 * mêmes droits que firestore.rules : chacun demande ; seul le bureau marque « commandée » et « prête ».
 */
import { getFirestore } from "firebase-admin/firestore";

import { MODELES_COMMANDE, champsManquants, champsVisibles, detailsAGarder, modeleParId } from "../partage/commande-modeles";
import {
  LIBELLE_STATUT, actionSuivante, champsCreation, champsEtape, detailsCommande, equipeRdv, etapeSuivante,
  fournisseursPour, lienBon, resumeCommande, trierCommandes,
} from "../partage/commandes";
import { normaliserBon } from "../partage/donnees-sures";
import type { Commande, CommandeDispo, Contact, Evenement, PlanningLien } from "../partage/models";
import { Perimee, Refus, type Moi } from "./attestation";

type Lien = { type: "bon" | "evenement"; id: string };
type EnCours = "a_commander" | "commandee";
type DemandeCommande =
  | { type: "formulaire"; lien: Lien }
  | {
      type: "commander"; cle: string; lien: Lien; modele: string; details: Record<string, string>; materiel: string;
      quantite: number; reference: string; urgent: boolean; fournisseurId: string; notes: string; dispo: CommandeDispo | null;
    }
  | { type: "liste" }
  /** `avant` : étape affichée sur la montre ; changée ailleurs : rien n'est écrasé */
  | { type: "etape"; commandeId: string; avant: EnCours }
  | { type: "supprimer"; commandeId: string };

const id = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(v);
const cle = (v: unknown): v is string => typeof v === "string" && /^[0-9A-Fa-f]{8}(-[0-9A-Fa-f]{4}){3}-[0-9A-Fa-f]{12}$/.test(v);
const texte = (v: unknown, max: number) => (typeof v === "string" && v.trim().length <= max ? v.trim() : null);

/** Lit une demande de la montre ; null si elle est mal formée */
export function lireCommande(brut: unknown): DemandeCommande | null {
  if (!brut || typeof brut !== "object") return null;
  const d = brut as Record<string, unknown>;
  const l = d.lien as Record<string, unknown> | null | undefined;
  const lien: Lien | null =
    l && typeof l === "object" && (l.type === "bon" || l.type === "evenement") && id(l.id) ? { type: l.type, id: l.id } : null;
  switch (d.type) {
    case "liste":
      return { type: d.type };
    case "formulaire":
      return lien ? { type: d.type, lien } : null;
    case "etape":
      return id(d.commandeId) && (d.avant === "a_commander" || d.avant === "commandee")
        ? { type: d.type, commandeId: d.commandeId, avant: d.avant }
        : null;
    case "supprimer":
      return id(d.commandeId) ? { type: d.type, commandeId: d.commandeId } : null;
    case "commander": {
      const [materiel, reference, notes] = [texte(d.materiel, 200), texte(d.reference, 200), texte(d.notes, 2000)];
      if (!cle(d.cle) || !lien || materiel === null || reference === null || notes === null) return null;
      if (typeof d.modele !== "string" || !modeleParId(d.modele)) return null;
      if (typeof d.quantite !== "number" || !(d.quantite > 0 && d.quantite <= 10_000)) return null;
      if (d.fournisseurId !== "" && !id(d.fournisseurId)) return null;
      const dispo = d.dispo ?? null;
      if (dispo !== null && dispo !== "fournisseur" && dispo !== "bureau" && dispo !== "personne") return null;
      const brutDetails = d.details;
      if (!brutDetails || typeof brutDetails !== "object" || Array.isArray(brutDetails)) return null;
      const paires = Object.entries(brutDetails);
      if (paires.length > 20 || !paires.every(([, v]) => texte(v, 200) !== null)) return null;
      return {
        type: d.type, cle: d.cle, lien, modele: d.modele, details: Object.fromEntries(paires) as Record<string, string>,
        materiel, quantite: d.quantite, reference, urgent: d.urgent === true, fournisseurId: d.fournisseurId as string, notes, dispo,
      };
    }
    default:
      return null;
  }
}

const editeur = (m: Moi) => m.role !== "ouvrier";
const propre = <T extends object>(o: T) => JSON.parse(JSON.stringify(o)) as T;

/** Même format que l'appli, à l'heure de Nice (le serveur tourne en UTC) */
const DATE_RDV = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris", weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit",
});

/** Rendez-vous de la commande, relu dans la base, et les personnes qui verront le matériel */
async function planning(l: Lien): Promise<{ lien: PlanningLien; equipe: string[] }> {
  const s = await getFirestore().collection(l.type === "bon" ? "workOrders" : "evenements").doc(l.id).get();
  if (!s.exists) throw new Refus(l.type === "bon" ? "Bon introuvable." : "Événement introuvable.");
  if (l.type === "bon") {
    const w = normaliserBon(s.data(), s.id);
    const { equipe: _e, ...sans } = lienBon({ ...w, rdv: null });
    void _e;
    const start = w.rdv?.start ?? null;
    const libelle = start ? sans.libelle.replace("Pas encore planifié", DATE_RDV.format(start)) : sans.libelle;
    return { lien: { ...sans, start, libelle }, equipe: equipeRdv(w.assignedTo, "bon").slice(0, 20) };
  }
  const e = s.data() as Evenement;
  const lieu = e.lieu?.trim();
  return {
    lien: {
      type: "evenement",
      id: s.id,
      start: e.rdv.start,
      libelle: [DATE_RDV.format(e.rdv.start), e.titre, lieu].filter(Boolean).join(" · "),
      ...(lieu ? { reference: lieu } : {}),
    },
    equipe: equipeRdv(e.assignedTo, "evenement").slice(0, 20),
  };
}

const fournisseurs = (l: Contact[]) => l.filter((c) => c.cat === "Fournisseurs").sort((a, b) => a.nom.localeCompare(b.nom, "fr"));

/** Une secrétaire ne garde pas de matériel (comme l'appli) ; un technicien avec ses droits, si */
const peutGarder = async (m: Moi) =>
  (await getFirestore().collection("users").doc(m.uid).get()).get("role") !== "secretaire";

const PHOTO = "Photo obligatoire pour ce matériel : faites la demande sur l'iPhone.";

export async function traiterCommande(
  d: DemandeCommande,
  moi: Moi,
  contacts: () => Promise<Contact[]>,
  commandes: () => Promise<Commande[]>,
): Promise<object> {
  const db = getFirestore();
  const now = Date.now();

  if (d.type === "formulaire") {
    const [{ lien }, tous, avecMoi] = await Promise.all([planning(d.lien), contacts(), peutGarder(moi)]);
    const f = fournisseurs(tous);
    return {
      reference: (lien.reference ?? "").slice(0, 200),
      avecMoi,
      fournisseurs: f.map((c) => ({ id: c.id, nom: c.nom })),
      modeles: MODELES_COMMANDE.map((m) => {
        const p = fournisseursPour(m.id, f);
        return {
          id: m.id,
          titre: m.titre,
          champs: m.champs,
          refus: m.photoRequise ? PHOTO : "",
          defaut: p.defaut?.id ?? "",
          conseilles: p.conseilles.map((c) => c.id),
        };
      }),
    };
  }

  if (d.type === "liste") {
    const [l, users] = await Promise.all([commandes(), db.collection("users").select("displayName").get()]);
    const noms = new Map(users.docs.map((u) => [u.id, String(u.get("displayName") ?? "")]));
    const attendues = l.filter(
      (c) => (c.statut === "a_commander" || c.statut === "commandee") && typeof c.materiel === "string",
    );
    return {
      commandes: trierCommandes(attendues).slice(0, 60).map((c) => ({
        id: c.id,
        quoi: resumeCommande(c),
        details: [detailsCommande(c), c.notes].filter(Boolean).join("\n"),
        etat: `${LIBELLE_STATUT[c.statut]}${c.fournisseur?.nom ? ` chez ${c.fournisseur.nom}` : ""}`,
        statut: c.statut,
        urgent: c.urgent === true,
        pour: String(c.reference || c.pour || ""),
        par: noms.get(c.demandePar) ?? "",
        suivante: editeur(moi) ? (actionSuivante(c.statut) ?? "") : "",
        supprimable: c.statut === "a_commander" && (editeur(moi) || c.demandePar === moi.uid),
      })),
    };
  }

  if (d.type === "etape" || d.type === "supprimer") {
    const ref = db.collection("commandes").doc(d.commandeId);
    if (d.type === "etape" && !editeur(moi)) throw new Refus("Seul le bureau change l'étape d'une commande.");
    await db.runTransaction(async (t) => {
      const s = await t.get(ref);
      const c = s.exists ? (s.data() as Commande) : null;
      if (d.type === "supprimer") {
        if (!c) return;
        if (!editeur(moi) && c.demandePar !== moi.uid) throw new Refus("Cette demande a été faite par une autre personne.");
        if (c.statut !== "a_commander") throw new Perimee();
        t.delete(ref);
        return;
      }
      if (!c) throw new Refus("Commande introuvable.");
      const suite = etapeSuivante(d.avant)!;
      // Même demande déjà enregistrée, réponse perdue en route
      if (c.statut === suite && c.updatedBy === moi.uid) return;
      if (c.statut !== d.avant) throw new Perimee();
      t.update(ref, { ...champsEtape(suite, moi.uid, now), updatedAt: now, updatedBy: moi.uid });
    });
    return { ok: true };
  }

  const m = modeleParId(d.modele)!;
  if (m.photoRequise) throw new Refus(PHOTO);
  const visibles = champsVisibles(m, d.details);
  for (const c of visibles) {
    const v = d.details[c.cle]?.trim();
    if (!v) continue;
    if (c.type === "choix" && !c.options?.includes(v)) throw new Refus(`${c.label} : choix inconnu.`);
    if (c.type === "mm" && !(/^\d{1,5}([.,]\d)?$/.test(v) && Number(v.replace(",", ".")) > 0))
      throw new Refus(`${c.label} : écrivez un nombre en millimètres.`);
  }
  const manquants = m.id === "autre" ? [] : champsManquants(m, d.details);
  if (manquants.length) throw new Refus(`À remplir : ${manquants.join(", ")}.`);
  const materiel = d.materiel || (m.id === "autre" ? "" : m.titre);
  if (!materiel) throw new Refus("Indiquez le matériel.");
  if (!d.reference) throw new Refus("Indiquez la référence (locataire ou endroit).");
  const fiche = d.fournisseurId ? fournisseurs(await contacts()).find((c) => c.id === d.fournisseurId) : undefined;
  if (d.fournisseurId && !fiche) throw new Refus("Ce fournisseur n'est plus dans l'annuaire.");
  if (d.dispo === "fournisseur" && !fiche) throw new Refus("Choisissez le fournisseur où la pièce est disponible.");
  if (d.dispo === "personne" && !(await peutGarder(moi))) throw new Refus("Choisissez « En stock au bureau ».");
  const { lien, equipe } = await planning(d.lien);
  const details = detailsAGarder(m, d.details);
  const ref = db.collection("commandes").doc(d.cle);
  await db.runTransaction(async (t) => {
    const s = await t.get(ref);
    // Renvoyée après une réponse perdue : une seule demande, avec la dernière saisie, sauf si le bureau l'a déjà traitée
    if (s.exists && s.get("demandePar") !== moi.uid) throw new Refus("Recommencez la demande.");
    if (s.exists && s.get("updatedAt") !== s.get("createdAt")) throw new Refus("Demande déjà envoyée, et suivie par le bureau.");
    const cree = s.exists ? (s.get("createdAt") as number) : now;
    t.set(ref, propre({
      modele: m.id,
      details: Object.keys(details).length ? details : undefined,
      materiel,
      quantite: d.quantite,
      reference: d.reference,
      urgent: d.urgent,
      fournisseur: fiche
        ? { contactId: fiche.id, nom: fiche.nom, adresse: fiche.adresse || undefined, telephone: fiche.tels[0]?.numero }
        : null,
      notes: d.notes || undefined,
      planning: lien,
      equipe,
      workOrderId: lien.type === "bon" ? lien.id : undefined,
      pour: lien.libelle.slice(0, 300),
      ...champsCreation(d.dispo, moi.uid, moi.uid, cree),
      ...(d.dispo === "personne" ? {} : { detenteur: null }),
      demandePar: moi.uid,
      createdAt: cree,
      updatedAt: cree,
      updatedBy: moi.uid,
    }));
  });
  return { ok: true };
}
