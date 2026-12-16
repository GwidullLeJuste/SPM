/**
 * Notifications sur les téléphones de l'équipe (service de notifications d'Expo) :
 *  - bon : nouveau rendez-vous, rendez-vous déplacé ou retiré (techniciens concernés) ;
 *  - facture : nouvelle facture à traiter (bureau), remboursée ou refusée (son auteur) ;
 *  - remboursement demandé (ou relancé) par un technicien (bureau) ;
 *  - commande de matériel : nouvelle demande (bureau), commandée, prête, récupérée ou livrée
 *    (demandeur), à aller chercher (la personne choisie), confiée à quelqu'un ;
 *  - signalement (bug, modification) : nouveau (patron), traité ou répondu (son auteur) ;
 *  - rappel du soir, du lundi au vendredi à 18 h : attestations et devis à finir.
 * Les jetons des téléphones sont dans users/{uid}/appareils (écrits par l'application).
 */
import { getFirestore, type DocumentReference } from "firebase-admin/firestore";
import { logger } from "firebase-functions/v2";
import { onDocumentWritten } from "firebase-functions/v2/firestore";
import { onSchedule } from "firebase-functions/v2/scheduler";

import type { AppUser, Expense, WorkOrder } from "../shared/models";

import {
  notifsBon,
  notifsCommande,
  notifsFacture,
  notifsRelance,
  notifsRetour,
  texteRappel,
  type CommandeNotif,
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

/** Patron, secrétaires et techniciens avec les droits de secrétaire (actifs). */
async function bureau(): Promise<string[]> {
  const snap = await getFirestore().collection("users").get();
  return snap.docs
    .map((d) => ({ ...(d.data() as AppUser), uid: d.id }))
    .filter(
      (u) =>
        u.active !== false &&
        (u.role === "admin" ||
          u.role === "secretaire" ||
          u.droitsSecretaire === true),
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
    const notifs = notifsRetour(avant, apres, await patrons());
    if (notifs.length) await envoyer(notifs);
  },
);

export const notifierBon = onDocumentWritten(
  "workOrders/{id}",
  async (event) => {
    const avant = event.data?.before?.exists
      ? (event.data.before.data() as WorkOrder)
      : null;
    const apres = event.data?.after?.exists
      ? (event.data.after.data() as WorkOrder)
      : null;
    const notifs = notifsBon(event.params.id, avant, apres, Date.now());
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
    const notifs = notifsFacture(
      event.params.id,
      avant,
      apres,
      avant ? [] : await bureau(),
    );
    if (notifs.length) await envoyer(notifs);
  },
);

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
    const notifs = notifsRelance(avant, apres, await bureau());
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
    const techs = (
      await db.collection("users").where("role", "==", "ouvrier").get()
    ).docs.filter((d) => d.get("active") !== false);
    const notifs: Notif[] = [];
    for (const t of techs) {
      const uid = t.id;
      const brouillons = await db
        .collection("reports")
        .where("authorId", "==", uid)
        .where("status", "==", "brouillon")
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
