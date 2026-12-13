/**
 * Journée sur une grille horaire : une ligne par heure, chaque rendez-vous à son heure,
 * hauteur selon la durée, couleur du technicien. Rendez-vous simultanés côte à côte.
 * Aujourd'hui : heure en cours surlignée, trait rouge avec l'heure exacte, rendez-vous en cours
 * encadrés et marqués « En cours », rendez-vous passés estompés ; un appui sur une heure libre propose d'y planifier un bon.
 */
import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { PressableScale } from "@/components/ui/pressable-scale";
import { Radius, Spacing, teinteDouce, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";
import { formatTime } from "@/lib/format";
import { placer, plageHeures } from "@/lib/timeline";

/** Hauteur d'une heure (px) */
const HEURE_PX = 76;
const GOUTTIERE = 54;

/** Un rendez-vous de la grille : bon planifié ou événement sans bon. */
export type TimelineItem = {
  id: string;
  start: number;
  end: number;
  color: string;
  title: string;
  sub: string;
  who: string;
  /** Événement sans bon : bloc hachuré plus clair */
  libre?: boolean;
  /** Matériel commandé pour ce rendez-vous : non faisable (rouge), à récupérer (surligné), prêt */
  materiel?: { ton: "danger" | "warning" | "success"; court: string };
  onPress: () => void;
};

export type DayTimelineProps = {
  /** Jour affiché (aaaa-mm-jj) */
  day: string;
  isToday: boolean;
  items: TimelineItem[];
  /** Appui sur une heure libre (« 14:00 ») */
  onPressHour?: (time: string) => void;
  /** Aujourd'hui : position (px depuis le haut de la grille) du trait de l'heure actuelle */
  onMaintenant?: (y: number) => void;
};

export function DayTimeline({
  day,
  isToday,
  items,
  onPressHour,
  onMaintenant,
}: DayTimelineProps) {
  const { colors, isGlass, scheme } = useDesign();
  const jour0 = useMemo(() => new Date(`${day}T00:00:00`).getTime(), [day]);
  const creneaux = useMemo(
    () => items.map((it) => ({ id: it.id, start: it.start, end: it.end })),
    [items],
  );
  const { debut, fin } = plageHeures(creneaux, jour0);
  const places = useMemo(
    () => placer(creneaux, jour0, debut),
    [creneaux, jour0, debut],
  );
  const parId = useMemo(() => new Map(items.map((it) => [it.id, it])), [items]);

  const [maintenant, setMaintenant] = useState(() => Date.now());
  useEffect(() => {
    if (!isToday) return;
    const t = setInterval(() => setMaintenant(Date.now()), 60_000);
    return () => clearInterval(t);
  }, [isToday]);
  const minMaintenant = (maintenant - jour0) / 60_000 - debut * 60;
  const heures = Array.from({ length: fin - debut }, (_, i) => debut + i);
  const heureCourante = isToday ? new Date(maintenant).getHours() : -1;
  const px = (min: number) => (min / 60) * HEURE_PX;
  const yMaintenant =
    isToday && minMaintenant >= 0 && minMaintenant <= heures.length * 60
      ? Math.round(px(minMaintenant))
      : null;
  useEffect(() => {
    if (yMaintenant !== null) onMaintenant?.(yMaintenant);
    // seulement quand le jour change : on ne suit pas chaque minute
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day, yMaintenant !== null]);

  return (
    <View
      style={[styles.grille, { height: heures.length * HEURE_PX }]}
      testID="grille-jour"
    >
      {heures.map((h, i) => {
        const label = `${String(h).padStart(2, "0")}:00`;
        const courante = h === heureCourante;
        return (
          <Pressable
            key={h}
            onPress={onPressHour ? () => onPressHour(label) : undefined}
            accessibilityRole={onPressHour ? "button" : undefined}
            accessibilityLabel={
              onPressHour ? `Planifier un bon à ${h} heures` : undefined
            }
            testID={`heure-${h}`}
            style={({ pressed }) => [
              styles.heure,
              {
                top: i * HEURE_PX,
                height: HEURE_PX,
                borderTopColor: colors.separator,
              },
              courante
                ? {
                    backgroundColor: isGlass
                      ? `${colors.danger}2E`
                      : colors.dangerSoft,
                  }
                : null,
              pressed && onPressHour
                ? { backgroundColor: colors.backgroundSelected }
                : null,
            ]}
          >
            <Text
              style={[
                styles.heureTexte,
                { color: colors.textSecondary },
                courante && { color: colors.danger, fontWeight: "800" },
              ]}
            >
              {label}
            </Text>
            <View
              style={[
                styles.demi,
                {
                  top: HEURE_PX / 2,
                  left: GOUTTIERE,
                  borderTopColor: colors.separator,
                },
              ]}
            />
          </Pressable>
        );
      })}

      <View pointerEvents="box-none" style={[styles.zone, { left: GOUTTIERE }]}>
        {places.map((p) => {
          const it = parId.get(p.id)!;
          const couleur = it.color;
          const hauteur = Math.max(px(p.dureeMin) - 3, 30);
          const qui = it.who;
          const horaire = `${formatTime(it.start)}–${formatTime(it.end)}`;
          const enCours =
            isToday && it.start <= maintenant && maintenant < it.end;
          const passe = isToday && it.end <= maintenant;
          return (
            <PressableScale
              key={p.id}
              onPress={it.onPress}
              testID={enCours ? `rdv-en-cours-${it.id}` : `rdv-${it.id}`}
              accessibilityRole="button"
              accessibilityLabel={`${enCours ? "En ce moment, " : ""}${formatTime(it.start)} à ${formatTime(it.end)}, ${it.libre ? "événement, " : ""}${it.title}${it.sub ? `, ${it.sub}` : ""}${qui ? `, ${qui}` : ""}${it.materiel ? `, ${it.materiel.court}` : ""}`}
              style={({ hovered }) => [
                styles.rdv,
                hovered ? { opacity: 0.85 } : null,
                {
                  top: px(p.debutMin) + 1,
                  height: hauteur,
                  left: `${(p.colonne / p.colonnes) * 100}%`,
                  width: `${100 / p.colonnes}%`,
                  // Avec l'effet verre, le rendez-vous laisse voir le fond
                  backgroundColor: isGlass ? colors.glass : colors.card,
                  borderLeftColor: couleur,
                },
                it.libre
                  ? {
                      borderStyle: "dashed",
                      borderWidth: 1.5,
                      borderLeftWidth: 4,
                      borderColor: couleur,
                    }
                  : null,
                passe ? { opacity: 0.55 } : null,
                it.materiel && it.materiel.ton !== "success"
                  ? {
                      borderWidth: 2,
                      borderLeftWidth: 4,
                      borderStyle: "solid",
                      borderColor: colors[it.materiel.ton],
                      borderLeftColor: couleur,
                    }
                  : null,
                enCours
                  ? [
                      styles.rdvEnCours,
                      { borderColor: colors.danger, borderLeftColor: couleur },
                    ]
                  : null,
              ]}
            >
              <View
                pointerEvents="none"
                style={[
                  StyleSheet.absoluteFill,
                  it.materiel && it.materiel.ton !== "success"
                    ? {
                        backgroundColor: colors[`${it.materiel.ton}Soft`],
                        opacity: 1,
                      }
                    : {
                        backgroundColor: couleur,
                        opacity: enCours ? 0.3 : 0.16,
                      },
                ]}
              />
              {it.materiel ? (
                <Text
                  style={[
                    styles.badgeEnCours,
                    it.materiel.ton === "success"
                      ? {
                          backgroundColor: colors.successSoft,
                          color: colors.success,
                        }
                      : isGlass
                        ? {
                            ...teinteDouce(colors[it.materiel.ton], scheme),
                            color: colors[it.materiel.ton],
                          }
                        : {
                            backgroundColor: colors[it.materiel.ton],
                            color: colors.onPrimary,
                          },
                  ]}
                  numberOfLines={1}
                  testID={`rdv-materiel-${it.id}`}
                >
                  {it.materiel.court}
                </Text>
              ) : null}
              {enCours ? (
                <Text
                  style={[
                    styles.badgeEnCours,
                    isGlass
                      ? {
                          ...teinteDouce(colors.danger, scheme),
                          color: colors.danger,
                        }
                      : {
                          backgroundColor: colors.danger,
                          color: colors.onPrimary,
                        },
                  ]}
                  numberOfLines={1}
                >
                  En cours
                </Text>
              ) : null}
              <Text
                style={[styles.rdvTitre, { color: colors.text }]}
                numberOfLines={hauteur < 50 ? 1 : 2}
              >
                <Text style={{ color: couleur, fontWeight: "800" }}>
                  {horaire}
                </Text>{" "}
                {it.title}
              </Text>
              {hauteur >= 50 && it.sub ? (
                <Text
                  style={[styles.rdvSub, { color: colors.textSecondary }]}
                  numberOfLines={hauteur >= 90 ? 2 : 1}
                >
                  {it.sub}
                </Text>
              ) : null}
              {hauteur >= 100 && qui ? (
                <Text
                  style={[styles.rdvQui, { color: couleur }]}
                  numberOfLines={1}
                >
                  {qui}
                </Text>
              ) : null}
            </PressableScale>
          );
        })}
      </View>

      {isToday && minMaintenant >= 0 && minMaintenant <= heures.length * 60 ? (
        <View
          pointerEvents="none"
          style={[styles.maintenant, { top: px(minMaintenant), left: 0 }]}
          testID="maintenant"
        >
          <Text
            style={[
              styles.heureMaintenant,
              isGlass
                ? {
                    ...teinteDouce(colors.danger, scheme),
                    color: colors.danger,
                  }
                : { backgroundColor: colors.danger, color: colors.onPrimary },
            ]}
          >
            {formatTime(maintenant)}
          </Text>
          <View
            style={[styles.pointMaintenant, { backgroundColor: colors.danger }]}
          />
          <View
            style={[styles.traitMaintenant, { backgroundColor: colors.danger }]}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  grille: { position: "relative", width: "100%" },
  heure: {
    position: "absolute",
    left: 0,
    right: 0,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  heureTexte: {
    width: GOUTTIERE - 8,
    fontSize: Type.caption,
    fontWeight: "600",
    marginTop: -9,
    textAlign: "right",
    fontVariant: ["tabular-nums"],
  },
  demi: {
    position: "absolute",
    right: 0,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderStyle: "dashed",
    opacity: 0.6,
  },
  zone: { position: "absolute", top: 0, bottom: 0, right: 0 },
  rdv: {
    position: "absolute",
    borderLeftWidth: 4,
    borderRadius: Radius.small,
    paddingHorizontal: Spacing.two,
    paddingVertical: 4,
    overflow: "hidden",
    gap: 1,
    marginRight: 2,
  },
  rdvTitre: { fontSize: Type.small, fontWeight: "700" },
  rdvSub: { fontSize: Type.caption },
  rdvQui: { fontSize: Type.caption, fontWeight: "700" },
  maintenant: {
    position: "absolute",
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    marginTop: -10,
    zIndex: 2,
  },
  heureMaintenant: {
    width: GOUTTIERE - 6,
    textAlign: "center",
    fontSize: Type.caption,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
    borderRadius: Radius.pill,
    paddingVertical: 2,
    overflow: "hidden",
  },
  pointMaintenant: { width: 12, height: 12, borderRadius: 6 },
  traitMaintenant: { flex: 1, height: 3 },
  rdvEnCours: { borderWidth: 2, borderLeftWidth: 4, zIndex: 1 },
  badgeEnCours: {
    alignSelf: "flex-start",
    fontSize: 11,
    fontWeight: "800",
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: Radius.pill,
    overflow: "hidden",
    marginBottom: 2,
  },
});
