/**
 * Règles pures de l'Apple Watch côté serveur (testées) : rôle effectif, fenêtre de la
 * tournée, heure de Nice.
 */
import type { MontreDonnees } from "../partage/montre";

export type RoleMontre = "admin" | "secretaire" | "ouvrier";

/** Rôle des jetons (comme les règles Firestore) : technicien avec droits de secrétaire = secrétaire */
export function roleEffectif(claims: Record<string, unknown>): RoleMontre | null {
  const r = claims.role;
  if (r !== "admin" && r !== "secretaire" && r !== "ouvrier") return null;
  return r === "ouvrier" && claims.droitsSecretaire === true ? "secretaire" : r;
}

/**
 * Session coupée (revokeRefreshTokens : désactivation, changement de rôle) : connexion
 * ouverte avant `tokensValidAfterTime`. Une fonction appelable ne le vérifie pas d'elle-même.
 */
export function sessionCoupee(token: { auth_time?: unknown }, tokensValidAfterTime?: string): boolean {
  if (typeof token.auth_time !== "number") return true;
  if (!tokensValidAfterTime) return false;
  return token.auth_time * 1000 < Date.parse(tokensValidAfterTime);
}

/**
 * Mot de passe tapé il y a moins de 5 minutes, comme `authRecente()` des règles : sans lui, un téléphone
 * laissé ouvert suffirait à obtenir une connexion « récente », puis à changer le mot de passe.
 */
export function motDePasseRecent(
  token: { auth_time?: unknown; firebase?: { sign_in_provider?: unknown } },
  maintenant: number,
): boolean {
  return (
    typeof token.auth_time === "number" &&
    maintenant - token.auth_time * 1000 < 5 * 60_000 &&
    token.firebase?.sign_in_provider === "password"
  );
}

/** Du début du jour (heure de Nice) à J+8 */
export function fenetre(now: number): { debut: number; fin: number } {
  const jour = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const v = (t: string) => Number(jour.find((p) => p.type === t)?.value ?? 0);
  // Temps écoulé depuis minuit, heure de Nice
  const depuisMinuit = ((v("hour") * 60 + v("minute")) * 60 + v("second")) * 1000;
  const debut = now - depuisMinuit - (now % 1000);
  return { debut, fin: debut + 8 * 86_400_000 };
}

const formatHeure = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  hour: "2-digit",
  minute: "2-digit",
});

/** Le serveur tourne en UTC : les heures affichées sont refaites à l'heure de Nice */
export function aLHeureDeNice(d: MontreDonnees): MontreDonnees {
  return {
    ...d,
    rdvs: d.rdvs.map((r) => ({ ...r, heure: formatHeure.format(r.debut) })),
  };
}

/**
 * Onglet « GoPro » de la montre : Ludwig seul, par la marque « voitPlantages » de son compte
 * (même règle que `goproPermise` de l'appli). Il ne donne accès à aucune donnée.
 */
export function voitGopro(token: object | undefined): boolean {
  return (token as { voitPlantages?: unknown } | undefined)?.voitPlantages === true;
}
