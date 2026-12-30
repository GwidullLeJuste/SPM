/**
 * Journée en liste (téléphone en portrait) : heure de début et de fin à gauche, carte en verre à
 * droite avec la pastille de chaque personne prévue. Fait : pâli et barré. Aujourd'hui : un trait
 * rouge marque l'heure actuelle.
 */
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { AvatarTech } from "@/components/avatar-tech";
import { BulleBailleur } from "@/components/bulle-bailleur";
import {
  enAlerte,
  texteEtat,
  type TimelineItem,
} from "@/components/day-timeline";
import { Card } from "@/components/ui/card";
import { Icon, Icons } from "@/components/ui/icon";
import { PressableScale } from "@/components/ui/pressable-scale";
import { OmbreSurFond, Radius, Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";
import { formatTime } from "@/lib/format";
import type { AppUser } from "@/types/models";

export function AgendaListe({
  items,
  isToday,
  users,
}: {
  items: readonly TimelineItem[];
  isToday: boolean;
  users: Map<string, AppUser>;
}) {
  const { colors, fondImage } = useDesign();
  const [maintenant, setMaintenant] = useState(() => Date.now());
  useEffect(() => {
    if (!isToday) return;
    const t = setInterval(() => setMaintenant(Date.now()), 60_000);
    return () => clearInterval(t);
  }, [isToday]);

  const tries = [...items].sort((a, b) => a.start - b.start);
  const surFond = [{ color: colors.surFond }, fondImage && OmbreSurFond];
  // Le trait se place avant le premier rendez-vous pas encore commencé
  const suivant = tries.findIndex((it) => it.start > maintenant);
  const place = suivant < 0 ? tries.length : suivant;

  const trait = (
    <View style={styles.maintenant} key="maintenant" testID="maintenant">
      <Text
        style={[
          styles.heureMaintenant,
          { backgroundColor: colors.danger, color: colors.onDanger },
        ]}
      >
        {formatTime(maintenant)}
      </Text>
      <View style={[styles.trait, { backgroundColor: colors.danger }]} />
    </View>
  );

  const lignes = tries.map((it) => {
    const etat = texteEtat(it);
    const alerte = enAlerte(it);
    return (
      <View style={styles.ligne} key={it.id}>
        <View style={styles.heures}>
          <Text style={[styles.debut, surFond]} numberOfLines={1}>
            {formatTime(it.start)}
          </Text>
          <Text style={[styles.fin, surFond]} numberOfLines={1}>
            {formatTime(it.end)}
          </Text>
        </View>
        <Card
          style={[
            styles.carte,
            it.fait && styles.fait,
            alerte && { borderWidth: 2, borderColor: colors.danger },
          ]}
        >
          <PressableScale
            onPress={it.onPress}
            pressedScale={0.99}
            style={styles.contenu}
            accessibilityRole="button"
            accessibilityLabel={[
              `${formatTime(it.start)} à ${formatTime(it.end)}`,
              it.libre ? "événement" : "",
              it.title,
              it.sub,
              it.who,
              etat,
              it.fait ? "fait" : "",
            ]
              .filter(Boolean)
              .join(", ")}
            testID={`rdv-${it.id}`}
          >
            {it.bailleur?.trim() ? (
              <BulleBailleur bailleur={it.bailleur} size={36} />
            ) : (
              <Icon
                name={Icons.calendar}
                size={24}
                color={colors.textSecondary}
              />
            )}
            <View style={styles.textes}>
              <Text
                style={[
                  styles.titre,
                  { color: colors.text },
                  it.fait && styles.barre,
                ]}
                numberOfLines={2}
              >
                {it.title}
              </Text>
              {it.sub ? (
                <Text
                  style={[styles.sous, { color: colors.textSecondary }]}
                  numberOfLines={2}
                >
                  {it.sub}
                </Text>
              ) : null}
              {etat ? (
                <Text
                  style={[
                    styles.etat,
                    {
                      color: it.materiel?.nonFaisable
                        ? colors.danger
                        : colors.text,
                    },
                  ]}
                  testID={`rdv-etat-${it.id}`}
                >
                  {etat}
                </Text>
              ) : null}
            </View>
            <View style={styles.avatars}>
              {it.qui.map((uid, i) => (
                <View key={uid} style={i > 0 && styles.chevauche}>
                  <AvatarTech
                    assignedTo={[uid]}
                    users={users}
                    size={30}
                    testID={`rdv-intervenant-${it.id}`}
                  />
                </View>
              ))}
            </View>
          </PressableScale>
        </Card>
      </View>
    );
  });
  if (isToday) lignes.splice(place, 0, trait);

  return (
    <View style={styles.liste} testID="liste-jour">
      {lignes}
      {tries.length ? null : (
        <Card style={styles.vide}>
          <Text style={[styles.sous, { color: colors.textSecondary }]}>
            Aucun rendez-vous ce jour.
          </Text>
        </Card>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  liste: { gap: Spacing.two },
  ligne: { flexDirection: "row", alignItems: "center", gap: Spacing.two },
  // Largeur prise sur le texte (jamais coupé, même avec le texte agrandi du téléphone) ; les
  // chiffres ont tous la même largeur, donc les cartes restent alignées
  heures: { minWidth: 50, flexShrink: 0 },
  debut: {
    fontSize: Type.body,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  fin: { fontSize: Type.small, fontVariant: ["tabular-nums"] },
  carte: { flex: 1, padding: 0 },
  contenu: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    padding: Spacing.two + 2,
    minHeight: 68,
  },
  textes: { flex: 1, minWidth: 0 },
  titre: { fontSize: Type.body, fontWeight: "700" },
  sous: { fontSize: Type.small, lineHeight: 20 },
  etat: { fontSize: Type.small, fontWeight: "700" },
  fait: { opacity: 0.55 },
  barre: { textDecorationLine: "line-through" },
  avatars: { flexDirection: "row" },
  chevauche: { marginLeft: -4 },
  maintenant: { flexDirection: "row", alignItems: "center" },
  heureMaintenant: {
    fontSize: Type.small,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.two,
    paddingVertical: 2,
    overflow: "hidden",
  },
  trait: { flex: 1, height: 2 },
  vide: { padding: Spacing.three, alignItems: "center" },
});
