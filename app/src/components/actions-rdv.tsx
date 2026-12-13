/**
 * Gros boutons sur un rendez-vous : « Y aller » (Plans, Waze, Google Maps…), « Appeler »
 * (numéro copié et appli Téléphone ouverte, prête à appeler) et « Prévenir » (SMS au
 * locataire ou au gardien, texte prérempli à relire avant l'envoi).
 */
import { Platform, StyleSheet, View } from "react-native";

import { Icons, type IconName } from "@/components/ui/icon";
import { Tuile } from "@/components/ui/tuile";
import { Spacing } from "@/constants/theme";
import { askChoice } from "@/lib/choices";
import { copyText, openItinerary } from "@/lib/contact-actions";
import { formatAdresse, formatPhoneFr, telLink } from "@/lib/format";
import {
  destinataireMessage,
  messageRendezVous,
  smsAvecTexte,
} from "@/lib/message-locataire";
import { openUrl } from "@/lib/open-url";
import { showToast } from "@/lib/toast";
import { getEntreprise } from "@/services/entreprise";
import type { WorkOrder } from "@/types/models";

type Props = {
  wo: Pick<
    WorkOrder,
    | "id"
    | "adresse"
    | "rdv"
    | "objet"
    | "bailleur"
    | "locataire"
    | "contactSurPlace"
  >;
};

export function ActionsRdv({ wo }: Props) {
  const adresse = formatAdresse(wo.adresse);
  const dest = destinataireMessage(wo);
  const aAppeler = numerosRdv(wo);
  if (!adresse && !dest && !aAppeler.length) return null;

  /** Copie le numéro puis ouvre l'appli Téléphone avec ce numéro : il reste à toucher le bouton vert */
  const composer = (numero: string) => {
    const tel = telLink(numero);
    void copyText(formatPhoneFr(numero) || numero, "Numéro copié");
    if (tel) openUrl(tel);
  };
  const appeler = () => {
    if (aAppeler.length === 1) return composer(aAppeler[0].numero);
    askChoice({
      title: "Appeler",
      choices: aAppeler.map((a, i) => ({
        label: `${a.qui} · ${formatPhoneFr(a.numero) || a.numero}`,
        icon: Icons.phone,
        run: () => composer(a.numero),
        testID: `appeler-choix-${i}`,
      })),
    });
  };

  const prevenir = async () => {
    if (!dest) return;
    try {
      const entreprise = await getEntreprise();
      const url = smsAvecTexte(
        dest.telephone,
        messageRendezVous(wo, entreprise),
        Platform.OS,
      );
      if (url) openUrl(url);
    } catch {
      showToast("Le message n'a pas pu être préparé.");
    }
  };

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
            primary: true,
            run: () => void openItinerary(wo.adresse),
          },
        ]
      : []),
    ...(aAppeler.length
      ? [{ key: "appeler", title: "Appeler", icon: Icons.phone, run: appeler }]
      : []),
    ...(dest
      ? [
          {
            key: "prevenir",
            title: "Prévenir",
            icon: Icons.message,
            run: () => void prevenir(),
          },
        ]
      : []),
  ];

  // Tuiles (icône au-dessus du texte) : la rangée tient toujours sur l'écran
  return (
    <View style={styles.row}>
      {actions.map((a) => (
        <Tuile
          key={a.key}
          title={a.title}
          icon={a.icon}
          primary={a.primary}
          run={a.run}
          testID={`${a.key}-${wo.id}`}
        />
      ))}
    </View>
  );
}

/** Numéros à appeler pour le rendez-vous : locataire, puis gestionnaire (ou gardien) */
function numerosRdv(
  wo: Pick<WorkOrder, "locataire" | "contactSurPlace">,
): { qui: string; numero: string }[] {
  const l: { qui: string; numero: string }[] = [];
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

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: Spacing.two },
});
