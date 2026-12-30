/**
 * Carte « Prochaine intervention » de Ma journée, en verre : l'heure en grand, le temps qui reste,
 * le locataire, puis « Y aller », « Appeler » et « SMS ». Dessous : ce qu'il y a à faire, les codes
 * d'accès et le bouton de l'étape (Je commence, Faire l'attestation, Terminé).
 */
import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { appelerRdv, numerosRdv } from "@/components/actions-rdv";
import { SmsSheet } from "@/components/sms-sheet";
import { BulleBailleur } from "@/components/bulle-bailleur";
import { Button } from "@/components/ui/button";
import { useSurface } from "@/components/ui/glass-surface";
import { Icon, Icons, type IconName } from "@/components/ui/icon";
import { PressableScale } from "@/components/ui/pressable-scale";
import { Radius, Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";
import { accesDuBon } from "@/lib/acces";
import { objetCourt, quiOuOu } from "@/lib/bonLabels";
import {
  consignes,
  decouperAdresse,
  texteAFaire,
} from "@/lib/carte-intervention";
import { openItinerary } from "@/lib/contact-actions";
import { formatTime } from "@/lib/format";
import { destinataireMessage } from "@/lib/message-locataire";
import {
  changerStatutIntervention,
  heureDebut,
  prochaineEtape,
  type Etape,
} from "@/lib/statut-intervention";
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
  y_aller: { titre: "Je commence", icon: Icons.enCours },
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
  const { colors } = useDesign();
  const surface = useSurface({ variant: "card", radius: Radius.card });
  const [occupe, setOccupe] = useState(false);
  const [sms, setSms] = useState(false);
  const { etape, attestationId } = prochaineEtape(wo, reports, { now, parti });

  // Heure notée sur cet appareil, sinon repli sur `updatedAt` (voir heureDebut)
  const debut = heureDebut(wo, debuts);
  const etat =
    wo.status === "en_cours"
      ? `En cours depuis ${depuis(debut ?? now, now)}`
      : wo.rdv && now >= wo.rdv.start
        ? `À commencer, prévue à ${formatTime(wo.rdv.start)}`
        : "Prochaine intervention";
  const attente = wo.rdv && wo.status !== "en_cours" ? wo.rdv.start - now : 0;

  // Rue et ville (sans code postal) ; résidence, bâtiment, appartement… en étiquettes
  const { voie, precisions } = decouperAdresse(wo.adresse?.rue);
  const lieu = [voie, wo.adresse?.ville?.trim()].filter(Boolean).join(", ");
  const residence = wo.residence?.trim() || "";
  // Tout ce qu'il y a à faire : l'objet complet du bon, puis les consignes
  const aFaire = texteAFaire(wo.objet);
  const { codes, notes } = accesDuBon(wo, [...contacts]);
  const aRetenir = consignes(wo.notes, notes);
  const etiquette = colors.primarySoft;
  const numeros = numerosRdv(wo);
  const dest = destinataireMessage(wo);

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

  const yAller = () => {
    if (etape === "y_aller") onParti();
    void openItinerary(wo.adresse);
  };

  const action = () => {
    switch (etape) {
      case "y_aller":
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
    <View style={[surface.style, styles.carte]} testID={`maintenant-${wo.id}`}>
      {surface.layers}
      <PressableScale
        onPress={() =>
          router.push({ pathname: "/bon/[id]", params: { id: wo.id } })
        }
        accessibilityRole="button"
        accessibilityLabel={`${etat}. ${wo.rdv ? `${formatTime(wo.rdv.start)}, ` : ""}${quiOuOu(wo)}. Ouvrir le bon`}
        style={styles.infos}
        pressedScale={0.99}
        testID={`maintenant-ouvrir-${wo.id}`}
      >
        <View style={styles.ligneEtat}>
          <Text
            style={[styles.etat, styles.flex, { color: colors.textSecondary }]}
          >
            {etat}
          </Text>
          {wo.bailleur?.trim() ? (
            <BulleBailleur bailleur={wo.bailleur} size={40} />
          ) : null}
        </View>
        {wo.rdv ? (
          <View style={styles.ligneHeure}>
            <Text style={[styles.heure, { color: colors.text }]}>
              {formatTime(wo.rdv.start)}
            </Text>
            {attente > 0 && attente < 12 * 3_600_000 ? (
              <Text style={[styles.dans, { color: colors.textSecondary }]}>
                {dansCombien(attente)}
              </Text>
            ) : null}
          </View>
        ) : null}
        <Text style={[styles.qui, { color: colors.text }]}>{quiOuOu(wo)}</Text>
        <Text style={[styles.texte, { color: colors.textSecondary }]}>
          {[lieu, objetCourt(wo.objet, 60)].filter(Boolean).join(" · ")}
        </Text>
        {attente > 0 && attente < FENETRE ? (
          <View
            style={[styles.jauge, { backgroundColor: colors.primarySoft }]}
            accessibilityElementsHidden
          >
            <View
              style={[
                styles.jaugeFaite,
                {
                  backgroundColor: colors.primary,
                  width: `${Math.round((1 - attente / FENETRE) * 100)}%`,
                },
              ]}
            />
          </View>
        ) : null}
      </PressableScale>

      <View style={styles.trois}>
        <Button
          title="Y aller"
          icon={Icons.navigate}
          variant="primary"
          size="medium"
          onPress={yAller}
          disabled={!lieu}
          accessibilityHint={lieu ? undefined : "Aucune adresse sur ce bon"}
          style={styles.tiers}
          texteDessous
          testID={etape === "y_aller" ? "etape-y_aller" : `y-aller-${wo.id}`}
        />
        <Button
          title="Appeler"
          icon={Icons.phone}
          variant="secondary"
          size="medium"
          onPress={() => appelerRdv(numeros)}
          disabled={!numeros.length}
          accessibilityHint={
            numeros.length ? undefined : "Aucun numéro sur ce bon"
          }
          style={styles.tiers}
          texteDessous
          testID={`appeler-${wo.id}`}
        />
        <Button
          title="SMS"
          icon={Icons.message}
          variant="secondary"
          size="medium"
          onPress={() => setSms(true)}
          disabled={!dest}
          accessibilityHint={dest ? undefined : "Aucun numéro sur ce bon"}
          style={styles.tiers}
          texteDessous
          testID={`sms-${wo.id}`}
        />
      </View>

      {aFaire || aRetenir.length ? (
        <View
          style={[styles.encadre, { backgroundColor: etiquette }]}
          testID={`maintenant-a-faire-${wo.id}`}
        >
          <Text style={[styles.titreEncadre, { color: colors.text }]}>
            À faire
          </Text>
          {aFaire ? (
            <Text
              style={[styles.texte, { color: colors.text }]}
              numberOfLines={8}
            >
              {aFaire}
            </Text>
          ) : null}
          {aRetenir.map((n) => (
            <View key={n} style={styles.consigne}>
              <Icon name={Icons.warning} size={16} color={colors.text} />
              <Text style={[styles.texteConsigne, { color: colors.text }]}>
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
            <Icon name={Icons.residence} size={15} color={colors.text} />
            <Text style={[styles.residence, { color: colors.text }]}>
              {residence}
            </Text>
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
              <Icon name={Icons.key} size={15} color={colors.text} />
              <Text
                style={[
                  styles.etiquetteTexte,
                  { color: colors.textSecondary },
                ]}
              >
                {k.label}
              </Text>
              <Text style={[styles.code, { color: colors.text }]} selectable>
                {k.code}
              </Text>
            </View>
          ))}
          {precisions ? (
            <View style={[styles.etiquette, { backgroundColor: etiquette }]}>
              <Icon name={Icons.location} size={15} color={colors.text} />
              <Text style={[styles.etiquetteTexte, { color: colors.text }]}>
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
          loading={occupe}
          disabled={occupe}
          // « Y aller » est le bouton principal tant qu'on n'est pas sur place
          variant={etape === "y_aller" ? "secondary" : "primary"}
          fullWidth
          testID={
            etape === "y_aller" ? `commencer-${wo.id}` : `etape-${etape}`
          }
        />
      ) : null}

      {sms ? <SmsSheet wo={wo} onClose={() => setSms(false)} /> : null}
    </View>
  );
}

/** Fenêtre de la jauge : elle se remplit pendant les deux heures avant le rendez-vous */
const FENETRE = 2 * 3_600_000;

/** « dans 25 min », « dans 2 h 05 » */
function dansCombien(ms: number): string {
  const m = Math.max(1, Math.round(ms / 60_000));
  return m < 60
    ? `dans ${m} min`
    : `dans ${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`;
}

const styles = StyleSheet.create({
  carte: { padding: Spacing.three, gap: Spacing.three },
  infos: { gap: Spacing.one },
  etat: { fontSize: Type.small, fontWeight: "700" },
  ligneEtat: { flexDirection: "row", alignItems: "center", gap: Spacing.two },
  flex: { flex: 1 },
  ligneHeure: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: Spacing.two,
  },
  heure: {
    fontSize: 52,
    fontWeight: "800",
    letterSpacing: -1,
    fontVariant: ["tabular-nums"],
  },
  dans: { fontSize: Type.bodyLarge, fontWeight: "600" },
  qui: { fontSize: Type.header, fontWeight: "800" },
  texte: { fontSize: Type.body, lineHeight: 23 },
  jauge: {
    height: 4,
    borderRadius: 2,
    overflow: "hidden",
    marginTop: Spacing.two,
  },
  jaugeFaite: { height: 4, borderRadius: 2 },
  trois: { flexDirection: "row", gap: Spacing.two },
  tiers: { flex: 1, minHeight: 52, paddingHorizontal: Spacing.one },
  encadre: {
    borderRadius: Radius.large,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  titreEncadre: { fontSize: Type.small, fontWeight: "800" },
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
});
