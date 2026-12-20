/**
 * Agenda sur le téléphone : chaque personne a un lien secret d'abonnement (.ics)
 * qui ne contient que SES rendez-vous (bons où elle est assignée) et les événements sans bon
 * qui la concernent (ou toute l'équipe).
 *   getCalendarLink()        -> { url }   crée le lien s'il n'existe pas
 *   resetCalendarLink()      -> { url }   nouveau lien, l'ancien cesse de marcher
 *   calendarFeed (HTTP GET)  /calendarFeed/<jeton>.ics
 * Jetons rangés dans calendarFeeds/{uid} (aucun accès depuis l'app, cf. firestore.rules).
 * Un compte désactivé ne reçoit plus rien.
 */
import { randomBytes } from 'node:crypto';
import { onCall, onRequest, HttpsError } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions/v2';
import { getFirestore } from 'firebase-admin/firestore';
import type { AppUser, Evenement, WorkOrder } from '../partage/models';
import { buildIcs } from './ics';

const FEEDS = 'calendarFeeds';
const REGION = 'europe-west1';
const PAST_DAYS = 60;
/** Fenêtre et plafond du flux : jamais toute la base à chaque passage de l'agenda. */
const FUTURE_DAYS = 400;
const MAX_PAR_REQUETE = 500;

function feedUrl(token: string): string {
  const project = process.env.GCLOUD_PROJECT ?? process.env.GCP_PROJECT ?? '';
  return `https://${REGION}-${project}.cloudfunctions.net/calendarFeed/${token}.ics`;
}

function newToken(): string {
  return randomBytes(24).toString('base64url');
}

async function linkFor(uid: string, reset: boolean): Promise<string> {
  const ref = getFirestore().collection(FEEDS).doc(uid);
  const snap = await ref.get();
  let token = snap.exists ? (snap.get('token') as string | undefined) : undefined;
  if (!token || reset) {
    token = newToken();
    await ref.set({ token, createdAt: Date.now() });
  }
  return feedUrl(token);
}

function requireUid(auth: { uid: string; token: Record<string, unknown> } | undefined): string {
  if (!auth) throw new HttpsError('unauthenticated', 'Vous devez être connecté.');
  if (!['admin', 'ouvrier', 'secretaire'].includes(String(auth.token.role))) {
    throw new HttpsError('permission-denied', 'Compte sans rôle.');
  }
  return auth.uid;
}

export const getCalendarLink = onCall(async (request): Promise<{ url: string }> => {
  return { url: await linkFor(requireUid(request.auth), false) };
});

export const resetCalendarLink = onCall(async (request): Promise<{ url: string }> => {
  return { url: await linkFor(requireUid(request.auth), true) };
});

export const calendarFeed = onRequest({ cors: false }, async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.status(405).send('Méthode non autorisée');
    return;
  }
  const token = /([A-Za-z0-9_-]{20,})(?:\.ics)?\/?$/.exec(req.path)?.[1];
  if (!token) {
    res.status(404).send('Lien inconnu');
    return;
  }
  const db = getFirestore();
  const found = await db.collection(FEEDS).where('token', '==', token).limit(1).get();
  if (found.empty) {
    res.status(404).send('Lien inconnu ou remplacé');
    return;
  }
  const uid = found.docs[0].id;
  const user = (await db.collection('users').doc(uid).get()).data() as AppUser | undefined;
  if (!user || user.active === false) {
    res.status(404).send('Compte désactivé');
    return;
  }
  const since = Date.now() - PAST_DAYS * 86_400_000;
  const jusqua = Date.now() + FUTURE_DAYS * 86_400_000;
  // Seulement les rendez-vous récents (index assignedTo + rdv.start) : jamais tout l'historique
  // à chaque passage de l'agenda du téléphone. Marge d'un jour pour un RDV commencé avant `since`.
  const snap = await db
    .collection('workOrders')
    .where('assignedTo', 'array-contains', uid)
    .where('rdv.start', '>=', since - 86_400_000)
    .where('rdv.start', '<', jusqua)
    .orderBy('rdv.start', 'desc') // au-delà du plafond, ce sont les plus anciens qui sautent
    .limit(MAX_PAR_REQUETE)
    .get();
  const bons = snap.docs
    .map((d) => ({ ...(d.data() as Omit<WorkOrder, 'id'>), id: d.id }))
    .filter((w) => typeof w.rdv?.end === 'number' && w.rdv.end >= since);
  // Événements sans bon : ceux où la personne est nommée, et ceux pour toute l'équipe (liste vide)
  const [miens, equipe] = await Promise.all([
    ...[
      db.collection('evenements').where('assignedTo', 'array-contains', uid),
      db.collection('evenements').where('assignedTo', '==', []),
    ].map((q) =>
      q
        .where('rdv.start', '>=', since - 86_400_000)
        .where('rdv.start', '<', jusqua)
        .orderBy('rdv.start', 'desc')
        .limit(MAX_PAR_REQUETE)
        .get(),
    ),
  ]);
  const vus = new Set<string>();
  const evenements = [...miens.docs, ...equipe.docs]
    .filter((d) => (vus.has(d.id) ? false : (vus.add(d.id), true)))
    .map((d) => ({ ...(d.data() as Omit<Evenement, 'id'>), id: d.id }))
    .filter((e) => typeof e.rdv?.end === 'number' && e.rdv.end >= since);
  const first = user.displayName?.split(' ')[0] ?? '';
  const ics = buildIcs(bons, { calendarName: first ? `SPM – ${first}` : 'SPM – Mon planning' }, evenements);
  logger.info('calendarFeed', { uid, bons: bons.length, evenements: evenements.length });
  res.set('Content-Type', 'text/calendar; charset=utf-8');
  res.set('Content-Disposition', 'inline; filename="spm-planning.ics"');
  res.set('Cache-Control', 'private, max-age=300');
  res.status(200).send(ics);
});
