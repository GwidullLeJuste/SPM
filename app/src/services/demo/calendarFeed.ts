/**
 * MODE DÉMO — remplace services/calendarFeed.ts. Pas de serveur : le lien est montré
 * pour essayer l'écran, il ne marche qu'une fois l'application en ligne (Firebase).
 */
import type { CalendarLink } from "../calendarFeed";
import { requireUid } from "./workOrders";

function link(suffix: string): CalendarLink {
  return {
    url: `https://europe-west1-spm-demo.cloudfunctions.net/calendarFeed/demo-${requireUid()}${suffix}.ics`,
    demo: true,
  };
}

let n = 0;
export async function getCalendarLink(): Promise<CalendarLink> {
  return link(n ? `-${n}` : "");
}

export async function resetCalendarLink(): Promise<CalendarLink> {
  n += 1;
  return link(`-${n}`);
}
