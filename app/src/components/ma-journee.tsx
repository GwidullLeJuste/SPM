/**
 * Accueil du technicien, « Ma journée » : « Bonjour <prénom> », la carte de l'intervention à
 * faire maintenant (`CarteMaintenant`), trois tuiles, puis « La journée » en liste. Journée
 * vide : la première intervention du prochain jour qui en a une.
 */
import { BoutonParametres } from "@/components/bouton-parametres";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { AvatarTech } from "@/components/avatar-tech";
import { BulleBailleur } from "@/components/bulle-bailleur";
import { CarteMaintenant } from "@/components/ma-journee-carte";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useSurface } from "@/components/ui/glass-surface";
import { Icon, Icons, type IconName } from "@/components/ui/icon";
import { PressableScale } from "@/components/ui/pressable-scale";
import { OmbreSurFond, Spacing, Type } from "@/constants/theme";
import { useAuth } from "@/hooks/use-auth";
import { useDebutsIntervention } from "@/hooks/use-debuts-intervention";
import { useDesign } from "@/hooks/use-design";
import { objetCourt, quiOuOu } from "@/lib/bonLabels";
import { formatDateLongFr, formatTime } from "@/lib/format";
import { jourParle } from "@/lib/message-locataire";
import {
  etatDuBon,
  interventionCourante,
  interventionsDuJour,
  premiereDuProchainJour,
} from "@/lib/statut-intervention";
import type { Contact, Report, WorkOrder } from "@/types/models";

type Props = {
  uid: string;
  /** Tous les bons (faits compris) : la frise montre aussi ce qui est déjà fait */
  bons: readonly WorkOrder[];
  reports: readonly Report[];
  contacts: readonly Contact[];
  now: number;
  /** Tuiles « à finir » sous la carte (en plus de « N sur M faites ») */
  tuiles: readonly Tuile[];
};

type Tuile = {
  id: string;
  icone: IconName;
  valeur: string;
  libelle: string;
  onPress: () => void;
};

function majuscule(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

/** « 12/12 » quand l'heure n'est pas celle d'aujourd'hui (en cours oubliée, rdv de la veille) */
function autreJour(ms: number, now: number): string | null {
  const a = new Date(ms);
  const b = new Date(now);
  if (a.toDateString() === b.toDateString()) return null;
  const n = (x: number) => String(x).padStart(2, "0");
  return `${n(a.getDate())}/${n(a.getMonth() + 1)}`;
}

const openBon = (id: string) =>
  router.push({ pathname: "/bon/[id]", params: { id } });

export function MaJournee({
  uid,
  bons,
  reports,
  contacts,
  now,
  tuiles,
}: Props) {
  const { colors, fondImage } = useDesign();
  const { user } = useAuth();
  const surface = useSurface({ variant: "card" });
  const surFond = [{ color: colors.surFond }, fondImage && OmbreSurFond];
  const prenom = user?.displayName.trim().split(/\s+/)[0] ?? "";
  const { debuts, noter } = useDebutsIntervention();
  /** Bons pour lesquels « J'y vais » a été touché (gardé tant que l'écran est monté) */
  const [partis, setPartis] = useState<Readonly<Record<string, true>>>({});
  const duJour = useMemo(
    () => interventionsDuJour(bons, uid, now),
    [bons, uid, now],
  );
  const courante = interventionCourante(duJour);
  const demain = useMemo(
    () => (duJour.length ? null : premiereDuProchainJour(bons, uid, now)),
    [duJour.length, bons, uid, now],
  );

  const faites = duJour.filter((w) => etatDuBon(w) === "fait").length;
  const toutes: Tuile[] = [
    ...(duJour.length
      ? [
          {
            id: "faites",
            icone: Icons.check,
            valeur: `${faites} sur ${duJour.length}`,
            libelle: faites > 1 ? "faites" : "faite",
            onPress: () => openBon((courante ?? duJour[duJour.length - 1]).id),
          },
        ]
      : []),
    ...tuiles,
  ];

  return (
    <View style={styles.page} testID="ma-journee">
      <View style={styles.tete}>
        <View style={styles.flex}>
          <Text style={[styles.date, surFond]}>
            {majuscule(formatDateLongFr(now).replace(/ \d{4}$/, ""))}
          </Text>
          <Text style={[styles.titre, surFond]} accessibilityRole="header">
            {prenom ? `Bonjour ${prenom}` : "Ma journée"}
          </Text>
        </View>
        <BoutonParametres />
        {user ? (
          <AvatarTech
            assignedTo={[user.uid]}
            users={new Map([[user.uid, user]])}
            prefixe="Connecté :"
            size={44}
          />
        ) : null}
      </View>

      {courante ? (
        <CarteMaintenant
          wo={courante}
          uid={uid}
          reports={reports}
          contacts={contacts}
          now={now}
          parti={!!partis[courante.id]}
          onParti={() => setPartis((p) => ({ ...p, [courante.id]: true }))}
          debuts={debuts}
          onCommence={(h) => noter(courante.id, h)}
        />
      ) : null}

      {toutes.length ? (
        <View style={styles.tuiles}>
          {toutes.map((t) => (
            <Card key={t.id} style={styles.tuile} testID={`tuile-${t.id}`}>
              <PressableScale
                onPress={t.onPress}
                accessibilityRole="button"
                accessibilityLabel={`${t.valeur} ${t.libelle}`}
                style={styles.tuileContenu}
              >
                <View
                  style={[
                    styles.pastilleIcone,
                    { backgroundColor: colors.primarySoft },
                  ]}
                >
                  <Icon name={t.icone} size={18} color={colors.text} />
                </View>
                <Text style={[styles.valeur, { color: colors.text }]}>
                  {t.valeur}
                </Text>
                <Text
                  style={[styles.libelle, { color: colors.textSecondary }]}
                >
                  {t.libelle}
                </Text>
              </PressableScale>
            </Card>
          ))}
        </View>
      ) : null}

      {duJour.length ? (
        <View style={styles.bloc}>
          <Text style={[styles.section, surFond]} accessibilityRole="header">
            La journée
          </Text>
          <View style={[surface.style, styles.liste]}>
            {surface.layers}
            {duJour.map((wo, i) => {
              const etat = etatDuBon(wo);
              const fait = etat === "fait";
              const debut = wo.rdv ? formatTime(wo.rdv.start) : "";
              // Rendez-vous d'un autre jour : la date à la place de l'heure
              const jour = wo.rdv ? autreJour(wo.rdv.start, now) : null;
              const droite = fait
                ? "Faite"
                : etat === "en_cours"
                  ? "En cours"
                  : (jour ?? debut);
              return (
                <PressableScale
                  key={wo.id}
                  onPress={() => openBon(wo.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`${jour ? `Le ${jour}, ` : ""}${debut ? `${debut}, ` : ""}${quiOuOu(wo)}${fait ? ", faite" : etat === "en_cours" ? ", en cours" : ""}. Ouvrir le bon`}
                  pressedScale={0.99}
                  style={[
                    styles.ligne,
                    i > 0 && {
                      borderTopWidth: StyleSheet.hairlineWidth,
                      borderTopColor: colors.separator,
                    },
                  ]}
                  testID={`journee-ouvrir-${wo.id}`}
                >
                  {wo.bailleur?.trim() ? (
                    <BulleBailleur bailleur={wo.bailleur} size={40} />
                  ) : null}
                  <View style={styles.flex}>
                    <Text
                      style={[
                        styles.qui,
                        { color: fait ? colors.textSecondary : colors.text },
                        fait && styles.barre,
                      ]}
                      numberOfLines={1}
                    >
                      {quiOuOu(wo)}
                    </Text>
                    <Text
                      style={[styles.objet, { color: colors.textSecondary }]}
                      numberOfLines={1}
                    >
                      {[objetCourt(wo.objet, 40), wo.adresse?.ville]
                        .filter(Boolean)
                        .join(", ")}
                    </Text>
                  </View>
                  {fait ? (
                    <Icon
                      name={Icons.check}
                      size={18}
                      color={colors.textSecondary}
                    />
                  ) : null}
                  <Text
                    style={[styles.droite, { color: colors.textSecondary }]}
                  >
                    {droite}
                  </Text>
                </PressableScale>
              );
            })}
          </View>
        </View>
      ) : (
        <Card style={styles.vide} testID="ma-journee-vide">
          <View
            style={[styles.videIcone, { backgroundColor: colors.successSoft }]}
          >
            <Icon name={Icons.success} size={30} color={colors.success} />
          </View>
          <Text style={[styles.videTitre, { color: colors.text }]}>
            Rien de prévu aujourd&apos;hui
          </Text>
          {demain?.rdv ? (
            <>
              <Text style={[styles.videTexte, { color: colors.textSecondary }]}>
                Prochaine intervention {jourParle(demain.rdv.start, now)} à{" "}
                {formatTime(demain.rdv.start)} : {quiOuOu(demain)}
                {demain.residence ? `, ${demain.residence}` : ""}.
              </Text>
              <Button
                title="Voir le bon"
                variant="secondary"
                onPress={() => openBon(demain.id)}
                fullWidth
                testID="ma-journee-prochaine"
              />
            </>
          ) : (
            <Text style={[styles.videTexte, { color: colors.textSecondary }]}>
              Aucune intervention prévue pour l&apos;instant.
            </Text>
          )}
        </Card>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: Spacing.three },
  tete: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: Spacing.two,
    marginTop: Spacing.two,
  },
  flex: { flex: 1 },
  date: { fontSize: Type.small, fontWeight: "700" },
  titre: { fontSize: Type.largeTitle, fontWeight: "800", letterSpacing: -0.3 },
  tuiles: { flexDirection: "row", gap: Spacing.two },
  tuile: { flex: 1, padding: 0 },
  tuileContenu: { padding: Spacing.two + 4, gap: 4, minHeight: 116 },
  pastilleIcone: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  valeur: {
    fontSize: Type.header,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  libelle: { fontSize: Type.small },
  bloc: { gap: Spacing.two },
  section: { fontSize: Type.section, fontWeight: "800" },
  liste: { overflow: "hidden" },
  ligne: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two + 4,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  qui: { fontSize: Type.body, fontWeight: "700" },
  barre: { textDecorationLine: "line-through" },
  objet: { fontSize: Type.small },
  droite: {
    fontSize: Type.body,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  vide: {
    alignItems: "center",
    gap: Spacing.two,
    paddingVertical: Spacing.four,
  },
  videIcone: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  videTitre: { fontSize: Type.section, fontWeight: "700" },
  videTexte: { fontSize: Type.body, textAlign: "center", lineHeight: 24 },
});
