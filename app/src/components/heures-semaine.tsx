/**
 * Une semaine d'heures : total, heures au-delà de 39 h, et les 7 jours (heures notées,
 * congés repris du planning, « À remplir », repos). Lecture seule ou jours à toucher.
 */
import { StyleSheet, Text, View } from "react-native";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { IconButton } from "@/components/ui/icon-button";
import { Icons } from "@/components/ui/icon";
import { ListGroup, ListRow } from "@/components/ui/list-row";
import { ChiffresAlignes, Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";
import { MOTIF_LABELS } from "@/lib/absences";
import {
  auDela,
  ecartJour,
  type JourAffiche,
  jourCourt,
  jourFerie,
  journeeNormale,
  texteDuree,
  textePlages,
  titreSemaine,
  totalSemaine,
} from "@/lib/heures";

/** Total de la semaine et heures au-delà de 39 h */
export function ResumeSemaine({ jours }: { jours: JourAffiche[] }) {
  const { colors } = useDesign();
  const total = totalSemaine(jours);
  const plus = auDela(total);
  return (
    <Card>
      <View style={styles.resume}>
        <View style={styles.flex}>
          <Text
            style={[styles.gros, ChiffresAlignes, { color: colors.text }]}
            testID="heures-total-semaine"
          >
            {texteDuree(total)}
          </Text>
          <Text style={[styles.petit, { color: colors.textSecondary }]}>
            Cette semaine
          </Text>
        </View>
        <View style={styles.flex}>
          <Text
            style={[
              styles.gros,
              ChiffresAlignes,
              { color: plus ? colors.warning : colors.text },
            ]}
          >
            {texteDuree(plus)}
          </Text>
          <Text style={[styles.petit, { color: colors.textSecondary }]}>
            Au-delà de 39 h
          </Text>
        </View>
      </View>
    </Card>
  );
}

/** ‹ Semaine du 14 – 20 déc. › */
export function NavSemaine({
  lundi,
  onDecaler,
  titre,
}: {
  lundi: string;
  onDecaler: (n: number) => void;
  titre?: string;
}) {
  const { colors } = useDesign();
  return (
    <View style={styles.nav}>
      <IconButton
        icon={Icons.chevronLeft}
        accessibilityLabel="Semaine d'avant"
        onPress={() => onDecaler(-1)}
        testID="semaine-avant"
      />
      <Text
        style={[styles.navTitre, { color: colors.text }]}
        accessibilityRole="header"
      >
        {titre ?? `Semaine du ${titreSemaine(lundi)}`}
      </Text>
      <IconButton
        icon={Icons.chevronRight}
        accessibilityLabel="Semaine d'après"
        onPress={() => onDecaler(1)}
        testID="semaine-apres"
      />
    </View>
  );
}

export function JoursSemaine({
  jours,
  aujourdhui,
  onJour,
}: {
  jours: JourAffiche[];
  aujourdhui: string;
  /** Absent : lecture seule */
  onJour?: (iso: string) => void;
}) {
  const { colors } = useDesign();
  return (
    <ListGroup>
      {jours.map((j) => {
        const { nom, date } = jourCourt(j.iso);
        const ecart = ecartJour(j);
        const titre =
          j.etat === "rempli" && j.jour
            ? textePlages(j.jour.plages)
            : j.etat === "absent" && j.absence
              ? MOTIF_LABELS[j.absence]
              : j.etat === "a_remplir"
                ? "À remplir"
                : j.etat === "ferie"
                  ? `Férié · ${jourFerie(j.iso) ?? ""}`
                  : "Repos";
        return (
          <ListRow
            key={j.iso}
            testID={`jour-${j.iso}`}
            title={titre}
            subtitle={
              j.etat === "rempli" &&
              j.jour?.plages.length === 1 &&
              journeeNormale(j.iso).length > 1
                ? "Sans pause"
                : undefined
            }
            subtitleSmall
            left={
              <View style={styles.jour}>
                <Text
                  style={[
                    styles.jourNom,
                    {
                      color:
                        j.iso === aujourdhui ? colors.primary : colors.text,
                    },
                  ]}
                >
                  {nom}
                </Text>
                <Text style={[styles.petit, { color: colors.textSecondary }]}>
                  {date}
                </Text>
              </View>
            }
            right={
              <View style={styles.droite}>
                {j.etat === "rempli" ? (
                  <Text
                    style={[
                      styles.duree,
                      ChiffresAlignes,
                      { color: colors.text },
                    ]}
                  >
                    {texteDuree(j.minutes)}
                  </Text>
                ) : null}
                {ecart > 0 ? (
                  <Badge label={`+${texteDuree(ecart)}`} tone="warning" />
                ) : j.etat === "absent" ? (
                  <Badge label="Absent" tone="primary" />
                ) : null}
              </View>
            }
            onPress={onJour ? () => onJour(j.iso) : undefined}
            chevron={false}
            accessibilityLabel={`${nom} ${date} : ${titre}${j.etat === "rempli" ? `, ${texteDuree(j.minutes)}` : ""}`}
          />
        );
      })}
    </ListGroup>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  resume: { flexDirection: "row", gap: Spacing.three },
  gros: { fontSize: Type.title, fontWeight: "800" },
  petit: { fontSize: Type.small },
  nav: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.two,
  },
  navTitre: {
    flex: 1,
    textAlign: "center",
    fontSize: Type.bodyLarge,
    fontWeight: "700",
  },
  jour: { width: 52 },
  jourNom: { fontSize: Type.body, fontWeight: "700" },
  droite: { alignItems: "flex-end", gap: Spacing.one },
  duree: { fontSize: Type.body, fontWeight: "800" },
});
