/**
 * Actions sur un contact : téléphone (appeler ou message), mail (écrire ou copier),
 * itinéraire (appli GPS du téléphone). Appui long sur une ligne : copier.
 */
import * as Clipboard from "expo-clipboard";
import { Linking, Platform } from "react-native";

import { Icons } from "@/components/ui/icon";
import type { Adresse } from "@/types/models";

import { askChoice } from "./choices";
import { formatAdresse, formatPhoneFr, smsLink, telLink } from "./format";
import { androidGeoUrl, IOS_SCHEMES, itineraryChoices } from "./itineraire";
import { openUrl } from "./open-url";
import { showToast } from "./toast";

/** Toucher un numéro : choisir entre appeler et envoyer un message. */
export function contactPhone(
  numero: string | null | undefined,
  nom?: string,
): void {
  const tel = telLink(numero);
  if (!tel) return;
  askChoice({
    title: nom || formatPhoneFr(numero) || String(numero),
    message: nom ? formatPhoneFr(numero) : undefined,
    choices: [
      {
        label: "Appeler",
        icon: Icons.phone,
        run: () => openUrl(tel),
        testID: "choix-appeler",
      },
      {
        label: "Envoyer un message",
        icon: Icons.message,
        run: () => openUrl(smsLink(numero)),
        testID: "choix-message",
      },
    ],
  });
}

/** Copie dans le presse-papiers, avec un message de confirmation. */
export async function copyText(
  text: string | null | undefined,
  done = "Copié",
): Promise<void> {
  if (!text) return;
  try {
    if (Platform.OS === "web" && globalThis.navigator?.clipboard)
      await navigator.clipboard.writeText(text);
    else await Clipboard.setStringAsync(text);
    showToast(done);
  } catch {
    showToast("Copie impossible");
  }
}

export const copyPhone = (numero: string | null | undefined) =>
  copyText(formatPhoneFr(numero) || numero, "Numéro copié");
export const copyMail = (mail: string | null | undefined) =>
  copyText(mail, "Adresse mail copiée");
export const copyAdresse = (adresse: Partial<Adresse> | string) =>
  copyText(
    typeof adresse === "string" ? adresse : formatAdresse(adresse),
    "Adresse copiée",
  );

/** Toucher une adresse mail : écrire un mail ou copier l'adresse. */
export function contactMail(
  mail: string | null | undefined,
  nom?: string,
): void {
  if (!mail) return;
  askChoice({
    title: nom || mail,
    message: nom ? mail : undefined,
    choices: [
      {
        label: "Envoyer un mail",
        icon: Icons.mail,
        run: () => openUrl(`mailto:${mail}`),
        testID: "choix-mail",
      },
      {
        label: "Copier l'adresse mail",
        icon: Icons.copy,
        run: () => void copyMail(mail),
        testID: "choix-copier-mail",
      },
    ],
  });
}

/** Itinéraire avec l'appli GPS du téléphone (Plans, Google Maps, Waze…). */
export async function openItinerary(
  adresse: Partial<Adresse> | string,
): Promise<void> {
  const text = typeof adresse === "string" ? adresse : formatAdresse(adresse);
  if (!text.trim()) return;
  if (Platform.OS === "android") {
    // Le système propose toutes les applis de navigation installées (avec « Toujours »)
    openUrl(androidGeoUrl(text));
    return;
  }
  let choices;
  if (Platform.OS === "ios") {
    const [google, waze] = await Promise.all(
      [IOS_SCHEMES.google, IOS_SCHEMES.waze].map((s) =>
        Linking.canOpenURL(s).catch(() => false),
      ),
    );
    choices = itineraryChoices(text, "ios", {
      apple: true,
      installed: { google, waze },
    });
  } else {
    const apple = /iPhone|iPad|iPod|Macintosh/.test(
      globalThis.navigator?.userAgent ?? "",
    );
    choices = itineraryChoices(text, "web", { apple });
  }
  askChoice({
    title: "Itinéraire",
    message: text,
    choices: choices.map((c) => ({
      label: c.label,
      icon: Icons.navigate,
      run: () => openUrl(c.url),
      testID: `gps-${c.app}`,
    })),
  });
}
