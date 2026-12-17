/**
 * Carte « maintenant » de Ma journée : l'intervention en cours ou la suivante, en pleine
 * couleur de la personne (celle choisie dans son compte, sinon l'accent de l'appli), avec UN gros bouton qui change selon l'étape (J'y vais, Je commence,
 * Faire l'attestation, Terminé) et la rangée de l'agenda : Y aller, Appeler, Prévenir.
 * La résidence est dans une bulle, juste au-dessus des codes d'accès.
 */
import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { ActionsRdv } from "@/components/actions-rdv";
import { BulleBailleur } from "@/components/bulle-bailleur";
import { Button } from "@/components/ui/button";
import { useSurface } from "@/components/ui/glass-surface";
import { Icon, Icons, type IconName } from "@/components/ui/icon";
import { PressableScale } from "@/components/ui/pressable-scale";
import {
  avecAlpha,
  Radius,
  Spacing,
  teinteDouce,
  Type,
} from "@/constants/theme";
import { useAuth } from "@/hooks/use-auth";
import { useDesign } from "@/hooks/use-design";
import { accesDuBon } from "@/lib/acces";
import { quiOuOu } from "@/lib/bonLabels";
import {
  consignes,
  decouperAdresse,
  texteAFaire,
} from "@/lib/carte-intervention";
import { openItinerary } from "@/lib/contact-actions";
import { formatTime } from "@/lib/format";
import {
  changerStatutIntervention,
  heureDebut,
  prochaineEtape,
  type Etape,
} from "@/lib/statut-intervention";
import { texteSur } from "@/lib/technicien";
import { showToast } from "@/lib/toast";
import type { Contact, Report, WorkOrder } from "@/types/models";

type Props = {
  wo: WorkOrder;
  uid: string;
  reports: readonly Report[];
  contacts: readonly Contact[];
  now: number;
  /** Déjà parti vers ce rendez-vous (« J'y vais » touché) */
  parti: boolean;
  onParti: () => void;
  /** Heures notées en appuyant sur « Je commence » (par bon) */
  debuts: Readonly<Record<string, number>>;
  onCommence: (heure: number) => void;
};

const BOUTON: Record<
  Exclude<Etape, "fait">,
  { titre: string; icon: IconName }
> = {
  y_aller: { titre: "J'y vais", icon: Icons.navigate },
  commencer: { titre: "Je commence", icon: Icons.enCours },
  attestation: { titre: "Faire l'attestation", icon: Icons.rediger },
  finir_attestation: { titre: "Finir l'attestation", icon: Icons.rediger },
  terminer: { titre: "Terminé", icon: Icons.check },
};

/** « 16:00 », ou « le 12/12 à 16:00 » si ce n'était pas aujourd'hui */
function depuis(ms: number, now: number): string {
  const a = new Date(ms);
  if (a.toDateString() === new Date(now).toDateString()) return formatTime(ms);
  const n = (x: number) => String(x).padStart(2, "0");
  return `le ${n(a.getDate())}/${n(a.getMonth() + 1)} à ${formatTime(ms)}`;
}

export function CarteMaintenant({
  wo,
  uid,
  reports,
  contacts,
  now,
  parti,
  onParti,
  debuts,
  onCommence,
}: Props) {
  const { colors, isGlass, scheme } = useDesign();
  // Couleur choisie par la personne (Romain : violet…), sinon l'accent de l'appli
  const { user } = useAuth();
  const base = user?.color || colors.primary;
  // Style verre : carte vitrée teintée de cette couleur ; sinon carte pleine de cette couleur
  const surface = useSurface({ variant: "card", radius: Radius.large });
  const [occupe, setOccupe] = useState(false);
  const { etape, attestationId } = prochaineEtape(wo, reports, { now, parti });
  const fg = isGlass ? colors.text : texteSur(base);
  const doux = isGlass
    ? { color: colors.textSecondary }
    : { color: fg, opacity: 0.82 };

  // Heure notée sur cet appareil, sinon repli sur `updatedAt` (voir heureDebut)
  const debut = heureDebut(wo, debuts);
  const etat =
    wo.status === "en_cours"
      ? `En cours depuis ${depuis(debut ?? now, now)}`
      : wo.rdv && now >= wo.rdv.start
        ? `À commencer, prévue à ${formatTime(wo.rdv.start)}`
        : "Prochaine intervention";

  // Rue et ville (sans code postal) ; résidence, bâtiment, appartement… en bulles
  const { voie, precisions } = decouperAdresse(wo.adresse?.rue);
  const lieu = [voie, wo.adresse?.ville?.trim()].filter(Boolean).join(", ");
  const residence = wo.residence?.trim() || "";
  // Tout ce qu'il y a à faire : l'objet complet du bon, puis les consignes
  const aFaire = texteAFaire(wo.objet);
  const { codes, notes } = accesDuBon(wo, [...contacts]);
  const aRetenir = consignes(wo.notes, notes);
  const etiquette = avecAlpha(isGlass ? base : fg, 0.14);
  const accent = isGlass ? base : fg;

  const changer = async (action: "commencer" | "terminer") => {
    setOccupe(true);
    try {
      await changerStatutIntervention(wo, action, uid);
      if (action === "commencer") onCommence(Date.now());
      showToast(
        action === "commencer"
          ? "C'est parti, intervention en cours"
          : "Intervention terminée",
      );
    } catch (e) {
      showToast(
        e instanceof Error && e.message
          ? e.message
          : "Impossible d'enregistrer.",
      );
    } finally {
      setOccupe(false);
    }
  };

  const action = () => {
    switch (etape) {
      case "y_aller":
        onParti();
        void openItinerary(wo.adresse);
        return;
      case "commencer":
        return void changer("commencer");
      case "terminer":
        return void changer("terminer");
      case "finir_attestation":
        return router.push(`/document/${attestationId}`);
      case "attestation":
        return router.push({
          pathname: "/document/nouveau",
          params: { wo: wo.id, type: "attestation" },
        });
    }
  };

  const bouton = etape === "fait" ? null : BOUTON[etape];

  return (
    <View
      style={[
        styles.carte,
        isGlass
          ? [
              surface.style,
              teinteDouce(base, scheme),
              { borderWidth: 1.5 },
            ]
          : { backgroundColor: base },
      ]}
      testID={`maintenant-${wo.id}`}
    >
      {isGlass ? surface.layers : null}
      <PressableScale
        onPress={() =>
          router.push({ pathname: "/bon/[id]", params: { id: wo.id } })
        }
        accessibilityRole="button"
        accessibilityLabel={`${etat}. ${quiOuOu(wo)}. Ouvrir le bon`}
        style={styles.infos}
        pressedScale={0.99}
        testID={`maintenant-ouvrir-${wo.id}`}
      >
        <View style={styles.ligneEtat}>
          <Text style={[styles.etat, styles.flex, doux]}>{etat}</Text>
          {wo.bailleur?.trim() ? (
            <BulleBailleur bailleur={wo.bailleur} size={32} />
          ) : null}
        </View>
        <Text style={[styles.qui, { color: fg }]}>{quiOuOu(wo)}</Text>
        {lieu ? <Text style={[styles.texte, doux]}>{lieu}</Text> : null}
      </PressableScale>

      {aFaire || aRetenir.length ? (
        <View
          style={[
            styles.encadre,
            {
              backgroundColor: avecAlpha(
                isGlass ? colors.text : "#000000",
                0.12,
              ),
            },
          ]}
          testID={`maintenant-a-faire-${wo.id}`}
        >
          <Text style={[styles.titreEncadre, { color: accent }]}>À faire</Text>
          {aFaire ? (
            <Text style={[styles.texte, { color: fg }]} numberOfLines={8}>
              {aFaire}
            </Text>
          ) : null}
          {aRetenir.map((n) => (
            <View key={n} style={styles.consigne}>
              <Icon
                name={Icons.warning}
                size={16}
                color={isGlass ? colors.warning : fg}
              />
              <Text
                style={[
                  styles.texteConsigne,
                  isGlass ? { color: colors.warning } : { color: fg },
                ]}
              >
                {n}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      {residence ? (
        <View
          style={styles.etiquettes}
          testID={`maintenant-residence-${wo.id}`}
        >
          <View
            style={[styles.etiquette, { backgroundColor: etiquette }]}
            accessible
            accessibilityLabel={`Résidence ${residence}`}
          >
            <Icon name={Icons.residence} size={15} color={accent} />
            <Text style={[styles.residence, { color: fg }]}>{residence}</Text>
          </View>
        </View>
      ) : null}

      {codes.length || precisions ? (
        <View style={styles.etiquettes} testID={`maintenant-acces-${wo.id}`}>
          {codes.map((k) => (
            <View
              key={k.code}
              style={[styles.etiquette, { backgroundColor: etiquette }]}
              accessible
              accessibilityLabel={`${k.label} ${k.code.split("").join(" ")}`}
            >
              <Icon name={Icons.key} size={15} color={accent} />
              <Text style={[styles.etiquetteTexte, doux]}>{k.label}</Text>
              <Text style={[styles.code, { color: fg }]} selectable>
                {k.code}
              </Text>
            </View>
          ))}
          {precisions ? (
            <View style={[styles.etiquette, { backgroundColor: etiquette }]}>
              <Icon name={Icons.location} size={15} color={accent} />
              <Text style={[styles.etiquetteTexte, { color: fg }]}>
                {precisions}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {bouton ? (
        <Button
          title={bouton.titre}
          icon={bouton.icon}
          onPress={action}
          // Pendant « J'y vais », c'est le bouton secondaire « Je commence » qui tourne
          loading={occupe && etape !== "y_aller"}
          disabled={occupe}
          variant={isGlass ? "primary" : "inverse"}
          couleur={base}
          size="xl"
          fullWidth
          testID={`etape-${etape}`}
        />
      ) : null}

      <ActionsRdv
        wo={wo}
        yAllerSecondaire
        surAccent={!isGlass}
        compact
        couleur={base}
      />

      {etape === "y_aller" ? (
        <View style={styles.secondaires}>
          <Secondaire
            titre="Je commence"
            icon={Icons.enCours}
            run={() => void changer("commencer")}
            couleur={base}
            loading={occupe}
            testID={`commencer-${wo.id}`}
          />
        </View>
      ) : null}
    </View>
  );
}

/** Bouton secondaire sur la carte d'accent (contour clair ; en verre, bouton vitré), serré pour tenir à deux par ligne */
function Secondaire({
  titre,
  icon,
  run,
  couleur,
  loading,
  testID,
}: {
  titre: string;
  icon: IconName;
  run: () => void;
  couleur: string;
  loading?: boolean;
  testID?: string;
}) {
  const { isGlass } = useDesign();
  return (
    <Button
      title={titre}
      icon={icon}
      onPress={run}
      loading={loading}
      variant={isGlass ? "secondary" : "inverseOutline"}
      couleur={couleur}
      size="medium"
      style={styles.secondaire}
      testID={testID}
    />
  );
}

const styles = StyleSheet.create({
  carte: {
    borderRadius: Radius.large,
    padding: Spacing.three,
    gap: Spacing.three,
  },
  infos: { gap: Spacing.one },
  etat: { fontSize: Type.small, fontWeight: "700" },
  ligneEtat: { flexDirection: "row", alignItems: "center", gap: Spacing.two },
  flex: { flex: 1 },
  qui: { fontSize: Type.header, fontWeight: "800" },
  texte: { fontSize: Type.body, lineHeight: 23 },
  encadre: {
    borderRadius: Radius.medium,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  titreEncadre: {
    fontSize: Type.caption,
    fontWeight: "800",
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },
  consigne: {
    flexDirection: "row",
    gap: Spacing.two,
    alignItems: "flex-start",
  },
  texteConsigne: {
    flex: 1,
    fontSize: Type.small,
    lineHeight: 21,
    fontWeight: "600",
  },
  etiquettes: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.two },
  etiquette: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.one + 2,
    borderRadius: Radius.medium,
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: Spacing.one + 2,
  },
  etiquetteTexte: { fontSize: Type.small, fontWeight: "600" },
  residence: { fontSize: Type.body, fontWeight: "700" },
  code: {
    fontSize: Type.body,
    fontWeight: "800",
    letterSpacing: 1.5,
    fontVariant: ["tabular-nums"],
  },
  secondaires: { flexDirection: "row", gap: Spacing.two },
  secondaire: { flex: 1, paddingHorizontal: Spacing.two },
});
