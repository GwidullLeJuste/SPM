/**
 * Lien d'abonnement au planning (Apple Calendrier, Google Agenda…) : un lien secret
 * par personne, qui ne montre que ses rendez-vous. Voir functions/src/calendar.
 */
import { httpsCallable } from "firebase/functions";

import { functions } from "./firebase";
import { callableErrorMessage } from "./users";

export type CalendarLink = { url: string; demo?: boolean };

async function call(
  name: "getCalendarLink" | "resetCalendarLink",
): Promise<CalendarLink> {
  try {
    const res = await httpsCallable<Record<string, never>, { url: string }>(
      functions,
      name,
    )({});
    return { url: res.data.url };
  } catch (e) {
    throw new Error(callableErrorMessage(e), { cause: e });
  }
}

/** Lien de l'utilisateur connecté (créé au premier appel). */
export function getCalendarLink(): Promise<CalendarLink> {
  return call("getCalendarLink");
}

/** Remplace le lien : l'ancien cesse de fonctionner (téléphone perdu, lien partagé par erreur). */
export function resetCalendarLink(): Promise<CalendarLink> {
  return call("resetCalendarLink");
}
