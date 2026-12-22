/**
 * Notifications sur les téléphones de l'équipe (service de notifications d'Expo) :
 *  - bon : nouveau rendez-vous, rendez-vous déplacé ou retiré (techniciens concernés) ;
 *  - facture : nouvelle facture à traiter (bureau), remboursée ou refusée (son auteur) ;
 *  - remboursement demandé (ou relancé) par un technicien (bureau) ;
 *  - commande de matériel : nouvelle demande (bureau), commandée, prête, récupérée ou livrée
 *    (demandeur), à aller chercher (la personne choisie), confiée à quelqu'un ;
 *  - bon : urgence créée (bureau), bon confié sans rendez-vous (nouveaux techniciens) ;
 *  - heures : semaine signée (patron et secrétaires), validée ou rouverte (le technicien) ;
 *  - agenda : événement ajouté, déplacé ou retiré ; absence (remplaçant, personne absente) ;
 *  - attestation ou devis validé (bureau), envoyé, devis accepté ou refusé (son auteur) ;
 *  - signalement (bug, modification) : nouveau (patron), traité ou répondu (son auteur) ;
 *  - rappel du soir, du lundi au vendredi à 18 h : attestations et devis à finir ;
 *  - rappel du vendredi à 17 h : heures de la semaine pas encore signées ;
 *  - sauvegardes, chaque matin à 8 h : rouge chaque jour, orange le lundi seulement.
 * Les jetons des téléphones sont dans users/{uid}/appareils (écrits par l'application).
 * Notifications explicites : locataire, téléphone, adresse, n° de bon, objet — choix de
 * Ludwig 16/12 (voir ficheBon) ; un document, un retour SAV ou une commande lié à un bon
 * relit ce bon.
 * Personne n'est prévenu de sa propre modification : les fonctions « …WithAuthContext »
 * disent quel compte de l'appli a écrit (acteurDe).
 */
import { getAuth } from "firebase-admin/auth";
import { getFirestore, Timestamp, type DocumentReference } from "firebase-admin/firestore";
import { logger } from "firebase-functions/v2";
import {
  onDocumentCreated,
  onDocumentWritten,
  onDocumentWrittenWithAuthContext,
} from "firebase-functions/v2/firestore";
import { onSchedule } from "firebase-functions/v2/scheduler";

import type { AppUser, Expense, WorkOrder } from "../partage/models";
import { idSemaine, lundiDe, noteSesHeures } from "../partage/heures";
import { lireEtatBrut } from "../sauvegardes";
import { evaluerSauvegardes } from "../sauvegardes/etat";

import {
  debutEnDirect,
  notifsAbsence,
  notifsBon,
  notifsBonSuivi,
  notifsCommande,
  notifsDocument,
  notifsEvenement,
  notifsFacture,
  notifsHeures,
  notifsRelance,
  absenteToutLaSemaine,
  acteurDe,
  alerterSauvegardes,
  niveauSauvegardes,
  notifsRetour,
  avisDuJour,
  avisPlantage,
  empreinteServeur,
  plantageDuCompte,
  notifsPlantage,
  PLANTAGE_GARDE_MS,
  texteRappel,
  texteSauvegardes,
  type AbsenceNotif,
  type CommandeNotif,
  type DocNotif,
  type EvtNotif,
  type NiveauSauvegardes,
  type SemaineNotif,
  type RelanceNotif,
  type RetourNotif,
  type Notif,
} from "./messages";

const EXPO_PUSH = "https://exp.host/--/api/v2/push/send";

type Message = {
  to: string;
  title: string;
  body: string;
  data: { url: string };
  sound: "default";
};

async function jetons(
  uid: string,
): Promise<{ token: string; ref: DocumentReference }[]> {
  const db = getFirestore();
  const user = (await db.collection("users").doc(uid).get()).data() as
    | AppUser
    | undefined;
  if (!user || user.active === false) return [];
  const snap = await db
    .collection("users")
    .doc(uid)
    .collection("appareils")
    .get();
  return snap.docs
    .map((d) => ({ token: String(d.get("token") ?? ""), ref: d.ref }))
    .filter((j) => /^Expo(nent)?PushToken\[.+\]$/.test(j.token));
}

/** Envoie les notifications ; retire les téléphones qui ne les acceptent plus. */
export async function envoyer(notifs: Notif[]): Promise<number> {
  const messages: Message[] = [];
  const refs: DocumentReference[] = [];
  for (const n of notifs) {
    for (const uid of [...new Set(n.uids)]) {
      for (const j of await jetons(uid)) {
        messages.push({
          to: j.token,
          title: n.titre,
          body: n.corps,
          data: { url: n.url },
          sound: "default",
        });
        refs.push(j.ref);
      }
    }
  }
  for (let i = 0; i < messages.length; i += 100) {
    const lot = messages.slice(i, i + 100);
    try {
      const res = await fetch(EXPO_PUSH, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(lot),
      });
      const json = (await res.json().catch(() => ({}))) as {
        data?: { status: string; details?: { error?: string } }[];
      };
      await Promise.all(
        (json.data ?? []).map((t, k) =>
          t.status === "error" && t.details?.error === "DeviceNotRegistered"
            ? refs[i + k].delete().catch(() => undefined)
            : undefined,
        ),
      );
      if (!res.ok)
        logger.warn("notifications : envoi refusé", { status: res.status });
    } catch (e) {
      logger.warn("notifications : envoi impossible", {
        message: (e as Error).message,
      });
    }
  }
  return messages.length;
}

/** Bon lié (document, retour SAV, commande) ; null s'il n'existe plus. */
async function lireBon(id?: string | null): Promise<WorkOrder | null> {
  if (!id) return null;
  const snap = await getFirestore().collection("workOrders").doc(id).get();
  return snap.exists ? (snap.data() as WorkOrder) : null;
}

/** Comptes actifs de l'équipe. */
async function actifs(): Promise<AppUser[]> {
  const snap = await getFirestore().collection("users").get();
  return snap.docs
    .map((d) => ({ ...(d.data() as AppUser), uid: d.id }))
    .filter((u) => u.active !== false);
}

/** Patron, secrétaires et techniciens avec les droits de secrétaire (actifs). */
async function bureau(): Promise<string[]> {
  return (await actifs())
    .filter(
      (u) =>
        u.role === "admin" ||
        u.role === "secretaire" ||
        u.droitsSecretaire === true,
    )
    .map((u) => u.uid);
}

/** Patron(s) actif(s). */
async function patrons(): Promise<string[]> {
  const snap = await getFirestore()
    .collection("users")
    .where("role", "==", "admin")
    .get();
  return snap.docs
    .filter((d) => (d.data() as AppUser).active !== false)
    .map((d) => d.id);
}

/** Comptes actifs au jeton « voitPlantages » (Ludwig seul ; voir scripts/voit-plantages.ts). */
async function voientPlantages(): Promise<string[]> {
  const uids: string[] = [];
  let page: string | undefined;
  do {
    const r = await getAuth().listUsers(1000, page);
    for (const u of r.users)
      if (!u.disabled && u.customClaims?.voitPlantages === true) uids.push(u.uid);
    page = r.pageToken;
  } while (page);
  if (!uids.length) return [];
  const fiches = await getFirestore().getAll(
    ...uids.map((u) => getFirestore().doc(`users/${u}`)),
  );
  return fiches
    .filter((f) => f.exists && (f.data() as AppUser).active !== false)
    .map((f) => f.id);
}

/**
 * Nouveau plantage (envoyé tout seul par l'appli) : date d'effacement (90 j), compteur par
 * empreinte, et avis à Ludwig au plus une fois par jour pour la même erreur.
 */
export const notifierPlantage = onDocumentCreated(
  "plantages/{id}",
  async (event) => {
    const snap = event.data;
    if (!snap) return;
    const p = snap.data() as {
      texte?: unknown;
      auteurUid?: unknown;
      plantage?: { ecran?: unknown; pile?: unknown };
    };
    const maintenant = Date.now();
    const supprimeLe = Timestamp.fromMillis(maintenant + PLANTAGE_GARDE_MS);
    const emp = empreinteServeur(p);
    const db = getFirestore();
    const ref = db.doc(`plantagesAvis/${emp}`);
    const refTotal = db.doc("plantagesAvis/total");
    // auteurUid = le compte connecté (vérifié par les règles)
    const refCompte = db.doc(`plantagesAvis/compte-${String(p.auteurUid)}`);
    const avis = await db.runTransaction(async (tx) => {
      const [s, t, c] = await Promise.all([tx.get(ref), tx.get(refTotal), tx.get(refCompte)]);
      const duCompte = plantageDuCompte(c.data(), maintenant);
      if (!duCompte.garder) {
        tx.set(refCompte, { ...duCompte.compte, supprimeLe });
        return null;
      }
      let a = avisPlantage(s.exists ? s.data() : undefined, maintenant);
      if (a.notifier) {
        const j = avisDuJour(t.exists ? t.data() : undefined, maintenant);
        if (j.ok && duCompte.peutPrevenir) tx.set(refTotal, { jour: j.jour, nombre: j.nombre });
        else {
          // Pas d'avis aujourd'hui : le prochain plantage de cette erreur pourra prévenir
          const avant = s.exists ? s.get("dernierAvis") : undefined;
          a = { ...a, notifier: false, dernierAvis: typeof avant === "number" ? avant : 0 };
        }
      }
      tx.set(ref, { ...a, supprimeLe });
      tx.set(refCompte, {
        ...duCompte.compte,
        avis: duCompte.compte.avis + (a.notifier ? 1 : 0),
        supprimeLe,
      });
      return a;
    });
    // Trop de plantages de ce compte aujourd'hui : effacé, la liste de Ludwig reste lisible
    if (!avis) {
      await snap.ref.delete();
      return;
    }
    await snap.ref.update({ supprimeLe, "plantage.empreinte": emp });
    if (!avis.notifier) return;
    const notifs = notifsPlantage(p, await voientPlantages(), avis.nombre);
    if (notifs.length) await envoyer(notifs);
  },
);

export const notifierRetour = onDocumentWritten(
  "retours/{id}",
  async (event) => {
    const avant = event.data?.before?.exists
      ? (event.data.before.data() as RetourNotif)
      : null;
    const apres = event.data?.after?.exists
      ? (event.data.after.data() as RetourNotif)
      : null;
    if (!apres) return;
    const auteurNom = await nomDeFiche(apres.auteurUid);
    const notifs = notifsRetour(avant, { ...apres, auteurNom }, await patrons());
    if (notifs.length) await envoyer(notifs);
  },
);

/** Patron et secrétaires seulement (les heures : pas les techniciens avec droits). */
async function patronEtSecretaires(): Promise<AppUser[]> {
  return (await actifs()).filter(
    (u) => u.role === "admin" || u.role === "secretaire",
  );
}

/** Techniciens actifs et patron marqué « technicien » : ceux qui notent leurs heures. */
async function techniciens(): Promise<string[]> {
  return (await actifs()).filter((u) => noteSesHeures(u)).map((u) => u.uid);
}

/** Qui a écrit (voir acteurDe) ; le type de firebase-functions oublie « app_user ». */
function acteur(
  event: { authType?: string; authId?: string },
  avant: { updatedBy?: string; createdBy?: string } | null,
  apres: { updatedBy?: string; createdBy?: string } | null,
): string | undefined {
  return acteurDe(
    { authType: String(event.authType ?? ""), authId: event.authId },
    avant,
    apres,
  );
}

function avantApres<T>(event: {
  data?: {
    before?: { exists: boolean; data(): unknown };
    after?: { exists: boolean; data(): unknown };
  };
}): { avant: T | null; apres: T | null } {
  return {
    avant: event.data?.before?.exists ? (event.data.before.data() as T) : null,
    apres: event.data?.after?.exists ? (event.data.after.data() as T) : null,
  };
}

export const notifierBon = onDocumentWrittenWithAuthContext(
  "workOrders/{id}",
  async (event) => {
    const { avant, apres } = avantApres<WorkOrder>(event);
    const qui = acteur(event, avant, apres);
    const now = Date.now();
    const notifs = [
      ...notifsBon(event.params.id, avant, apres, now, qui),
      ...notifsBonSuivi(
        event.params.id,
        avant,
        apres,
        !avant && apres?.urgence ? await bureau() : [],
        now,
        qui,
      ),
    ];
    if (notifs.length) await envoyer(notifs);
  },
);

export const notifierFacture = onDocumentWritten(
  "expenses/{id}",
  async (event) => {
    const avant = event.data?.before?.exists
      ? (event.data.before.data() as Expense)
      : null;
    const apres = event.data?.after?.exists
      ? (event.data.after.data() as Expense)
      : null;
    if (!apres || (avant && avant.status === apres.status)) return;
    const authorName = await nomDeFiche(apres.authorId);
    const notifs = notifsFacture(
      event.params.id,
      avant,
      { ...apres, authorName },
      avant ? [] : await bureau(),
    );
    if (notifs.length) await envoyer(notifs);
  },
);

/** Nom de confiance : celui de la fiche users/{uid} (les noms écrits par le téléphone ne comptent pas). */
async function nomDeFiche(uid: unknown): Promise<string> {
  if (typeof uid !== "string" || !uid || uid.includes("/")) return "";
  const fiche = await getFirestore().doc(`users/${uid}`).get();
  return String(fiche.get("displayName") ?? "").trim();
}

export const notifierRelance = onDocumentWritten(
  "relancesRemboursement/{uid}",
  async (event) => {
    const avant = event.data?.before?.exists
      ? (event.data.before.data() as RelanceNotif)
      : null;
    const apres = event.data?.after?.exists
      ? (event.data.after.data() as RelanceNotif)
      : null;
    if (!apres) return;
    // Nom de confiance : celui de la fiche (authorName est écrit par le téléphone)
    const nom = await nomDeFiche(event.params.uid);
    const notifs = notifsRelance(
      avant,
      { ...apres, authorId: event.params.uid, authorName: nom || "Technicien" },
      await bureau(),
    );
    if (notifs.length) await envoyer(notifs);
  },
);

export const notifierCommande = onDocumentWritten(
  "commandes/{id}",
  async (event) => {
    const avant = event.data?.before?.exists
      ? (event.data.before.data() as CommandeNotif)
      : null;
    const apres = event.data?.after?.exists
      ? (event.data.after.data() as CommandeNotif)
      : null;
    if (!apres) return;
    const db = getFirestore();
    const uids = [apres.demandePar, apres.recupereePar, apres.detenteur].filter(
      (u): u is string => !!u,
    );
    const noms: Record<string, string> = {};
    for (const u of new Set(uids)) {
      const n = (await db.collection("users").doc(u).get()).get("displayName");
      if (typeof n === "string") noms[u] = n;
    }
    const notifs = notifsCommande(
      event.params.id,
      avant,
      apres,
      avant ? [] : await bureau(),
      noms,
      await lireBon(apres.workOrderId),
    );
    if (notifs.length) await envoyer(notifs);
  },
);

/** Début de la journée (minuit, heure de Paris) en ms. */
function minuitParis(now: number): number {
  const p = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const essai = Date.parse(`${p}T00:00:00Z`);
  const h = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Paris",
      hour: "2-digit",
      hourCycle: "h23",
    }).format(essai),
  );
  return essai - h * 3_600_000;
}

export const rappelDuSoir = onSchedule(
  { schedule: "0 18 * * 1-5", timeZone: "Europe/Paris" },
  async () => {
    const db = getFirestore();
    const now = Date.now();
    const debut = minuitParis(now);
    const techs = await techniciens();
    const notifs: Notif[] = [];
    for (const uid of techs) {
      const brouillons = await db
        .collection("reports")
        .where("authorId", "==", uid)
        .where("status", "==", "brouillon")
        // Comme l'appli : les 12 derniers mois (les plus anciens sont aux archives)
        .where("createdAt", ">=", debutEnDirect(now))
        .get();
      const attestations = brouillons.docs.filter(
        (d) => d.get("type") === "attestation",
      ).length;
      const devis = brouillons.docs.filter(
        (d) => d.get("type") === "devis",
      ).length;
      const bons = (
        await db
          .collection("workOrders")
          .where("assignedTo", "array-contains", uid)
          .where("rdv.start", ">=", debut)
          .where("rdv.start", "<", now)
          .get()
      ).docs.filter((d) => d.get("status") !== "annule");
      let sansAttestation = 0;
      for (let i = 0; i < bons.length; i += 30) {
        const ids = bons.slice(i, i + 30).map((d) => d.id);
        const faits = new Set(
          (
            await db.collection("reports").where("workOrderId", "in", ids).get()
          ).docs
            .filter((d) => d.get("type") === "attestation")
            .map((d) => d.get("workOrderId") as string),
        );
        sansAttestation += ids.filter((id) => !faits.has(id)).length;
      }
      const corps = texteRappel({ attestations, devis, sansAttestation });
      if (corps)
        notifs.push({
          uids: [uid],
          theme: "rappels",
          titre: "Avant de finir la journée",
          corps,
          url: "/",
        });
    }
    const n = await envoyer(notifs);
    logger.info("rappelDuSoir", {
      techniciens: techs.length,
      rappels: notifs.length,
      envois: n,
    });
  },
);

export const notifierHeures = onDocumentWrittenWithAuthContext("heures/{id}", async (event) => {
  const { avant, apres } = avantApres<SemaineNotif>(event);
  if (!apres || (avant?.statut ?? "brouillon") === apres.statut) return;
  let bureauHeures: string[] = [];
  let nom = "";
  if (apres.statut === "signee") {
    bureauHeures = (await patronEtSecretaires()).map((u) => u.uid);
    const n = (
      await getFirestore().collection("users").doc(apres.uid).get()
    ).get("displayName");
    if (typeof n === "string") nom = n;
  }
  const notifs = notifsHeures(
    event.params.id,
    avant,
    apres,
    bureauHeures,
    nom,
    acteur(event, null, null),
  );
  if (notifs.length) await envoyer(notifs);
});

export const notifierEvenement = onDocumentWrittenWithAuthContext(
  "evenements/{id}",
  async (event) => {
    const { avant, apres } = avantApres<EvtNotif>(event);
    if (
      avant &&
      apres &&
      avant.rdv?.start === apres.rdv?.start &&
      avant.rdv?.end === apres.rdv?.end &&
      JSON.stringify(avant.assignedTo ?? []) ===
        JSON.stringify(apres.assignedTo ?? [])
    )
      return; // photos, notes… : rien à prévenir
    const tous = [avant, apres].some((e) => e && !e.assignedTo?.length);
    const equipe = tous ? (await actifs()).map((u) => u.uid) : [];
    const notifs = notifsEvenement(
      event.params.id,
      avant,
      apres,
      equipe,
      Date.now(),
      acteur(event, avant, apres),
      await lireBon((apres ?? avant)?.workOrderId),
    );
    if (notifs.length) await envoyer(notifs);
  },
);

export const notifierAbsence = onDocumentWrittenWithAuthContext(
  "absences/{id}",
  async (event) => {
    const { avant, apres } = avantApres<AbsenceNotif>(event);
    if (!apres || (avant && avant.remplacant === apres.remplacant)) return;
    const n = (
      await getFirestore().collection("users").doc(apres.uid).get()
    ).get("displayName");
    const noms: Record<string, string> =
      typeof n === "string" ? { [apres.uid]: n } : {};
    const notifs = notifsAbsence(avant, apres, noms, acteur(event, avant, apres));
    if (notifs.length) await envoyer(notifs);
  },
);

export const notifierDocument = onDocumentWrittenWithAuthContext(
  "reports/{id}",
  async (event) => {
    const { avant, apres } = avantApres<DocNotif>(event);
    if (
      !apres ||
      (avant?.status === apres.status && avant?.suiteDevis === apres.suiteDevis)
    )
      return;
    const notifs = notifsDocument(
      event.params.id,
      avant,
      apres,
      apres.status === "finalise" && avant?.status !== "finalise"
        ? await bureau()
        : [],
      acteur(event, avant, apres),
      await lireBon(apres.workOrderId),
    );
    if (notifs.length) await envoyer(notifs);
  },
);

/** Date du jour à Paris (yyyy-mm-dd) */
function jourParis(now: number): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export const rappelHeures = onSchedule(
  { schedule: "0 17 * * 5", timeZone: "Europe/Paris" },
  async () => {
    const db = getFirestore();
    const lundi = lundiDe(jourParis(Date.now()));
    const techs = await techniciens();
    const notifs: Notif[] = [];
    for (const uid of techs) {
      const sem = await db.collection("heures").doc(idSemaine(uid, lundi)).get();
      if (sem.exists && sem.get("statut") !== "brouillon") continue;
      // absent(e) toute la semaine (congés, maladie) : pas de rappel
      const absences = await db
        .collection("absences")
        .where("uid", "==", uid)
        .get();
      if (
        absenteToutLaSemaine(
          absences.docs.map((d) => ({
            du: String(d.get("du")),
            au: String(d.get("au")),
          })),
          lundi,
        )
      )
        continue;
      notifs.push({
        uids: [uid],
        theme: "rappels",
        titre: "Vos heures de la semaine",
        corps: "Pensez à remplir et signer vos heures avant de partir.",
        url: "/heures",
      });
    }
    const n = await envoyer(notifs);
    logger.info("rappelHeures", {
      lundi,
      techniciens: techs.length,
      rappels: notifs.length,
      envois: n,
    });
  },
);

export const alerteSauvegardes = onSchedule(
  { schedule: "0 8 * * *", timeZone: "Europe/Paris" },
  async () => {
    const now = Date.now();
    // une lecture ratée donne une ligne grise (lireEtatBrut ne lève pas) : « illisible »
    let pire: NiveauSauvegardes;
    try {
      pire = niveauSauvegardes(evaluerSauvegardes(await lireEtatBrut(), now));
    } catch (e) {
      // état impossible à lire : on prévient quand même, comme pour du rouge
      logger.error("alerteSauvegardes : état illisible", {
        message: (e as Error).message,
      });
      pire = "illisible";
    }
    const lundi = lundiDe(jourParis(now)) === jourParis(now);
    if (!alerterSauvegardes(pire, lundi)) return;
    const global = pire;
    const gens = await patronEtSecretaires();
    const notifs: Notif[] = [true, false].flatMap((patron) => {
      const uids = gens
        .filter((u) => (u.role === "admin") === patron)
        .map((u) => u.uid);
      return uids.length
        ? [
            {
              uids,
              theme: "sauvegardes" as const,
              ...texteSauvegardes(global, patron),
              url: patron ? "/sauvegardes" : "/",
            },
          ]
        : [];
    });
    const n = await envoyer(notifs);
    logger.info("alerteSauvegardes", { global, envois: n });
  },
);
