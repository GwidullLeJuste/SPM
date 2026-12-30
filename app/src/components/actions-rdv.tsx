/**
 * Gros boutons sur un rendez-vous : « Y aller » (Plans, Waze, Google Maps…), « Appeler »
 * (numéro copié et appli Téléphone ouverte, prête à appeler) et « SMS » (messages tout prêts
 * au locataire ou au gardien, à relire avant l'envoi).
 */
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { SmsSheet } from "@/components/sms-sheet";

import { Icons, type IconName } from "@/components/ui/icon";
import { Tuile } from "@/components/ui/tuile";
import { Spacing } from "@/constants/theme";
import { askChoice } from "@/lib/choices";
import { copyText, openItinerary } from "@/lib/contact-actions";
import { formatAdresse, formatPhoneFr, telLink } from "@/lib/format";
import {
  destinataireMessage,
  type messagesRapides,
} from "@/lib/message-locataire";
import { openUrl } from "@/lib/open-url";
import type { WorkOrder } from "@/types/models";

type Props = {
  wo: Parameters<typeof messagesRapides>[0] &
    Pick<WorkOrder, "id" | "adresse" | "locataire" | "contactSurPlace">;
  /** « Y aller » en tuile douce comme les autres (quand un autre gros bouton est l'action principale) */
  yAllerSecondaire?: boolean;
};

export function ActionsRdv({ wo, yAllerSecondaire = false }: Props) {
  const [sms, setSms] = useState(false);
  const adresse = formatAdresse(wo.adresse);
  const dest = destinataireMessage(wo);
  const aAppeler = numerosRdv(wo);
  if (!adresse && !dest && !aAppeler.length) return null;

  const actions: {
    key: string;
    title: string;
    icon: IconName;
    primary?: boolean;
    run: () => void;
  }[] = [
    ...(adresse
      ? [
          {
            key: "y-aller",
            title: "Y aller",
            icon: Icons.navigate,
            primary: !yAllerSecondaire,
            run: () => void openItinerary(wo.adresse),
          },
        ]
      : []),
    ...(aAppeler.length
      ? [
          {
            key: "appeler",
            title: "Appeler",
            icon: Icons.phone,
            run: () => appelerRdv(aAppeler),
          },
        ]
      : []),
    ...(dest
      ? [
          {
            key: "sms",
            title: "SMS",
            icon: Icons.message,
            run: () => setSms(true),
          },
        ]
      : []),
  ];

  // Icônes seules (choix de Ludwig 30/12) : le titre reste lu par VoiceOver
  return (
    <View style={styles.row}>
      {actions.map((a) => (
        <Tuile
          key={a.key}
          title={a.title}
          icon={a.icon}
          primary={a.primary}
          iconeSeule
          run={a.run}
          testID={`${a.key}-${wo.id}`}
        />
      ))}
      {sms ? <SmsSheet wo={wo} onClose={() => setSms(false)} /> : null}
    </View>
  );
}

/** Un numéro à appeler pour le rendez-vous, avec qui l'on appelle */
type NumeroRdv = { qui: string; numero: string };

/** Numéros à appeler pour le rendez-vous : locataire, puis gestionnaire (ou gardien) */
export function numerosRdv(
  wo: Pick<WorkOrder, "locataire" | "contactSurPlace">,
): NumeroRdv[] {
  const l: NumeroRdv[] = [];
  const loc = wo.locataire;
  if (loc?.telephone?.trim())
    l.push({
      qui: loc.nom?.trim() || "Locataire",
      numero: loc.telephone.trim(),
    });
  const c = wo.contactSurPlace;
  if (c?.telephone?.trim() && !l.some((x) => x.numero === c.telephone!.trim()))
    l.push({
      qui: c.nom?.trim() ? `${c.nom.trim()} (${c.role})` : c.role,
      numero: c.telephone.trim(),
    });
  return l;
}

/** Copie le numéro puis ouvre l'appli Téléphone avec ce numéro : il reste à toucher le bouton vert */
function composerNumero(numero: string): void {
  const tel = telLink(numero);
  void copyText(formatPhoneFr(numero) || numero, "Numéro copié");
  if (tel) openUrl(tel);
}

/** « Appeler » : un seul numéro, il est composé ; sinon, on choisit qui appeler */
export function appelerRdv(aAppeler: readonly NumeroRdv[]): void {
  if (!aAppeler.length) return;
  if (aAppeler.length === 1) return composerNumero(aAppeler[0].numero);
  askChoice({
    title: "Appeler",
    choices: aAppeler.map((a, i) => ({
      label: `${a.qui} · ${formatPhoneFr(a.numero) || a.numero}`,
      icon: Icons.phone,
      run: () => composerNumero(a.numero),
      testID: `appeler-choix-${i}`,
    })),
  });
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: Spacing.two },
});
