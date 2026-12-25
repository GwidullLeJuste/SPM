/**
 * Apple Watch : la montre fonctionne seule (Wi-Fi ou cellulaire) une fois connectée.
 *
 *   montreJeton()          -> { jeton }     appelé par l'iPhone connecté : jeton de connexion
 *                                            Firebase (custom token), transmis directement à la
 *                                            montre, qui ouvre sa propre session sur le même
 *                                            compte. Il n'est PAS à usage unique (Firebase ne le
 *                                            permet pas sans Identity Platform) : il reste valable
 *                                            1 heure et ne doit jamais être gardé ni journalisé.
 *                                            Mot de passe tapé il y a moins de 5 minutes exigé.
 *                                            Un compte désactivé est refusé par chaque appel.
 *   montreTournee()        -> MontreDonnees  rendez-vous des 8 jours, matériel, codes d'accès
 *   montreAction(action)   -> { ok: true }   « Je commence », « Terminé », « Matériel récupéré »
 *   montreAttestation(d)   -> attestation    toute l'attestation d'un bon, signatures et validation
 *                                            comprises (option « Apple Watch » ; attestation.ts)
 *
 * Le calcul reprend le code de l'appli (src/partage). Chaque appel vérifie le rôle (jeton)
 * et que le compte est actif ; une action est revérifiée dans une transaction.
 */
import { getAuth } from "firebase-admin/auth";
import { getFirestore, type Query } from "firebase-admin/firestore";
import { HttpsError, onCall, type CallableRequest } from "firebase-functions/v2/https";

import { champsRecuperation } from "../partage/commandes";
import type { Commande, Contact, Evenement, WorkOrder } from "../partage/models";
import {
  actionPermise,
  donneesMontre,
  lireAction,
  type MontreDonnees,
} from "../partage/montre";
import { lireRecu, Perimee, Refus, signatairesDuBon } from "./attestation";
import { traiter } from "./attestation-serveur";
import { aLHeureDeNice, dejaFait, fenetre, montreComplete, motDePasseRecent, roleEffectif, sessionCoupee, voitGopro, type RoleMontre } from "./regles";

type Appelant = { uid: string; role: RoleMontre; prenom: string; nom: string; complete: boolean };

async function appelant(req: CallableRequest<unknown>): Promise<Appelant> {
  if (!req.auth) throw new HttpsError("unauthenticated", "Connectez la montre depuis l'iPhone.");
  const role = roleEffectif(req.auth.token as Record<string, unknown>);
  if (!role) throw new HttpsError("permission-denied", "Compte sans accès à SPM Bons.");
  // Session coupée (désactivation, changement de rôle) : refusée même si son jeton vit encore
  // (une fonction appelable ne le vérifie pas d'elle-même ; montreJeton en ouvrirait une neuve)
  const compte = await getAuth().getUser(req.auth.uid);
  if (compte.disabled || sessionCoupee(req.auth.token, compte.tokensValidAfterTime))
    throw new HttpsError("unauthenticated", "Session expirée : reconnectez-vous sur l'iPhone.");
  const u = await getFirestore().doc(`users/${req.auth.uid}`).get();
  if (!u.exists || u.get("active") === false)
    throw new HttpsError("permission-denied", "Compte désactivé.");
  const nom = String(u.get("displayName") ?? "").trim();
  const complete = montreComplete(req.auth.token, u.get("montreComplete"));
  return { uid: req.auth.uid, role, prenom: nom.split(/\s+/)[0] || "SPM", nom, complete };
}

const lire = <T>(q: Query) =>
  q.get().then((s) => s.docs.map((d) => ({ ...(d.data() as object), id: d.id }) as T));

// Annuaire gardé 10 minutes en mémoire (il change peu et il est gros). Les téléphones ne
// servent qu'à retrouver la fiche du locataire : ceux de l'annuaire ne sont jamais envoyés à la
// montre (seul le numéro écrit sur le bon l'est).
let annuaire: { at: number; contacts: Contact[] } | null = null;
async function contacts(): Promise<Contact[]> {
  if (annuaire && Date.now() - annuaire.at < 10 * 60_000) return annuaire.contacts;
  const l = await lire<Contact>(
    getFirestore()
      .collection("contacts")
      .where("cat", "in", ["Résidences", "Locataires"])
      .select("cat", "nom", "sub", "residence", "bailleur", "adresse", "ville", "tels", "codes", "noteAcces"),
  );
  annuaire = { at: Date.now(), contacts: l };
  return l;
}

async function commandesDe(a: Appelant, editeur: boolean): Promise<Commande[]> {
  const c = getFirestore().collection("commandes");
  if (editeur) return lire<Commande>(c.orderBy("createdAt", "desc").limit(300));
  const parts = await Promise.all(
    [
      c.where("demandePar", "==", a.uid),
      c.where("recuperateur", "==", a.uid),
      c.where("detenteur", "==", a.uid),
      c.where("equipe", "array-contains", a.uid),
      c.where("equipe", "array-contains", "tous"),
    ].map((q) => lire<Commande>(q.limit(200))),
  );
  return [...new Map(parts.flat().map((x) => [x.id, x])).values()];
}

export const montreJeton = onCall(async (req): Promise<{ jeton: string }> => {
  const a = await appelant(req);
  if (!req.auth || !motDePasseRecent(req.auth.token, Date.now()))
    throw new HttpsError("failed-precondition", "Montre : dans Paramètres, touchez « Connecter la montre » et tapez votre mot de passe.");
  const jeton = await getAuth().createCustomToken(a.uid, { montre: true });
  return { jeton };
});

export const montreTournee = onCall(async (req): Promise<MontreDonnees & { complete?: true; gopro?: true }> => {
  const a = await appelant(req);
  const editeur = a.role !== "ouvrier";
  const now = Date.now();
  const { debut, fin } = fenetre(now);
  const db = getFirestore();
  const plage = <T>(col: string, avecUid: boolean) => {
    let q: Query = db.collection(col);
    if (avecUid) q = q.where("assignedTo", "array-contains", a.uid);
    return lire<T>(
      q.where("rdv.start", ">=", debut).where("rdv.start", "<", fin).orderBy("rdv.start", "asc"),
    );
  };
  const [bons, evenements, commandes, annu, users] = await Promise.all([
    plage<WorkOrder>("workOrders", !editeur),
    plage<Evenement>("evenements", false),
    commandesDe(a, editeur),
    contacts(),
    db.collection("users").select("displayName").get(),
  ]);
  const noms = new Map(users.docs.map((d) => [d.id, String(d.get("displayName") ?? "")]));
  const donnees = aLHeureDeNice(
    donneesMontre({
      uid: a.uid,
      role: a.role,
      prenom: a.prenom,
      bons,
      evenements,
      commandes,
      reports: [],
      ouverts: [],
      tousBons: [],
      contacts: annu,
      nomDe: (u) => (u ? (noms.get(u) ?? "") : ""),
      now,
    }),
  );
  if (!a.complete) return donnees;
  // Attestation commencée sans réseau : qui peut signer
  const parId = new Map(bons.map((b) => [b.id, b]));
  const rdvs = donnees.rdvs.map((r) => {
    const b = parId.get(r.bonId);
    return b ? { ...r, signataires: signatairesDuBon(b) } : r;
  });
  return { ...donnees, rdvs, complete: true, ...(voitGopro(req.auth?.token) ? { gopro: true } : {}) };
});

export const montreAction = onCall(async (req): Promise<{ ok: true }> => {
  const a = await appelant(req);
  const action = lireAction(req.data);
  if (!action) throw new HttpsError("invalid-argument", "Action inconnue.");
  const db = getFirestore();
  const now = Date.now();
  await db.runTransaction(async (t) => {
    if (action.type === "recuperer") {
      const ref = db.doc(`commandes/${action.commandeId}`);
      const s = await t.get(ref);
      const c = s.exists ? ({ ...(s.data() as object), id: s.id } as Commande) : null;
      if (c && dejaFait(action, a.uid, c)) return;
      const refus = actionPermise(action, {
        uid: a.uid,
        role: a.role,
        bons: [],
        commandes: c ? [c] : [],
      });
      if (refus) throw new HttpsError("failed-precondition", refus);
      t.update(ref, {
        ...champsRecuperation(
          { livree: false, par: a.uid, rangement: "personne", detenteur: a.uid },
          a.uid,
          now,
        ),
        updatedAt: now,
        updatedBy: a.uid,
      });
      return;
    }
    const ref = db.doc(`workOrders/${action.bonId}`);
    const s = await t.get(ref);
    const w = s.exists ? ({ ...(s.data() as object), id: s.id } as WorkOrder) : null;
    if (w && dejaFait(action, a.uid, w)) return;
    const refus = actionPermise(action, {
      uid: a.uid,
      role: a.role,
      bons: w ? [w] : [],
      commandes: [],
    });
    if (refus) throw new HttpsError("failed-precondition", refus);
    t.update(ref, {
      status: action.type === "commencer" ? "en_cours" : "termine",
      updatedAt: now,
      updatedBy: a.uid,
    });
  });
  return { ok: true };
});

export const montreAttestation = onCall({ memory: "512MiB" }, async (req) => {
  const a = await appelant(req);
  // « failed-precondition » : « permission-denied » déconnecterait la montre
  if (!a.complete) throw new HttpsError("failed-precondition", "L'attestation se fait dans SPM sur l'iPhone.");
  const recu = lireRecu(req.data);
  if (!recu) throw new HttpsError("invalid-argument", "Demande non comprise. Recommencez.");
  if (recu.demande.type === "photo" && !voitGopro(req.auth?.token))
    throw new HttpsError("failed-precondition", "Joignez les photos depuis l'iPhone.");
  try {
    return await traiter(recu, a);
  } catch (e) {
    if (e instanceof Perimee) throw new HttpsError("aborted", e.message);
    if (e instanceof Refus) throw new HttpsError("failed-precondition", e.message);
    throw e;
  }
});
