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
  /** « Y aller » en tuile douce comme les autres (quand un autre gros bouton est l'action principale) */
  yAllerSecondaire?: boolean;
  /** Sur une carte pleine couleur d'accent (carte « maintenant » de Ma journée) */
  surAccent?: boolean;
  /** Tuiles plus basses (bulles de Ma journée) */
  compact?: boolean;
  /** Couleur de la personne (bulles de Ma journée seulement) */
  couleur?: string;
};

export function ActionsRdv({
  wo,
  yAllerSecondaire = false,
  surAccent = false,
  compact = false,
  couleur,
}: Props) {
  const adresse = formatAdresse(wo.adresse);
  const dest = destinataireMessage(wo);
  const aAppeler = numerosRdv(wo);
  if (!adresse && !dest && !aAppeler.length) return null;

  const appeler = () => appelerRdv(aAppeler);
  const prevenir = () => prevenirRdv(wo, dest);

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
          surAccent={surAccent}
          compact={compact}
          couleur={couleur}
          run={a.run}
          testID={`${a.key}-${wo.id}`}
        />
      ))}
    </View>
  );
}

/** Un numéro à appeler pour le rendez-vous, avec qui l'on appelle */
export type NumeroRdv = { qui: string; numero: string };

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
export function composerNumero(numero: string): void {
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

/** « Prévenir » : SMS prérempli (rendez-vous) au locataire ou au gardien, à relire avant l'envoi */
export async function prevenirRdv(
  wo: Parameters<typeof messageRendezVous>[0],
  dest: ReturnType<typeof destinataireMessage>,
): Promise<void> {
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
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: Spacing.two },
});
