/** Télé du bureau : association par le code qu'elle affiche (voir functions/src/tv). */
import { appelServeur } from "./users";

export async function associerTele(code: string): Promise<void> {
  await appelServeur<{ code: string }, { ok: true }>("tvAssocier", { code });
}

export async function retirerTeles(): Promise<void> {
  await appelServeur<Record<string, never>, { ok: true }>("tvRetirer", {});
}
