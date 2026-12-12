/**
 * Journée sur une grille horaire : une ligne par heure, chaque rendez-vous à son heure,
 * hauteur selon la durée, couleur du technicien. Rendez-vous simultanés côte à côte.
 * Trait rouge à l'heure actuelle ; un appui sur une heure libre propose d'y planifier un bon.
 */
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PressableScale } from '@/components/ui/pressable-scale';
import { Radius, Spacing, Type } from '@/constants/theme';
import { useDesign } from '@/hooks/use-design';
import { formatTime } from '@/lib/format';
import { placer, plageHeures } from '@/lib/timeline';
import type { WorkOrder } from '@/types/models';

/** Hauteur d'une heure (px) */
const HEURE_PX = 76;
const GOUTTIERE = 54;

export type DayTimelineProps = {
  /** Jour affiché (aaaa-mm-jj) */
  day: string;
  isToday: boolean;
  events: WorkOrder[];
  colorOf: (wo: WorkOrder) => string;
  namesOf: (wo: WorkOrder) => string;
  titleOf: (wo: WorkOrder) => string;
  subOf: (wo: WorkOrder) => string;
  onPress: (wo: WorkOrder) => void;
  /** Appui sur une heure libre (« 14:00 ») */
  onPressHour?: (time: string) => void;
};

export function DayTimeline({ day, isToday, events, colorOf, namesOf, titleOf, subOf, onPress, onPressHour }: DayTimelineProps) {
  const { colors } = useDesign();
  const jour0 = useMemo(() => new Date(`${day}T00:00:00`).getTime(), [day]);
  const creneaux = useMemo(() => events.filter((w) => w.rdv).map((w) => ({ id: w.id, start: w.rdv!.start, end: w.rdv!.end })), [events]);
  const { debut, fin } = plageHeures(creneaux, jour0);
  const places = useMemo(() => placer(creneaux, jour0, debut), [creneaux, jour0, debut]);
  const parId = useMemo(() => new Map(events.map((w) => [w.id, w])), [events]);

  const [maintenant, setMaintenant] = useState(() => Date.now());
  useEffect(() => {
    if (!isToday) return;
    const t = setInterval(() => setMaintenant(Date.now()), 60_000);
    return () => clearInterval(t);
  }, [isToday]);
  const minMaintenant = (maintenant - jour0) / 60_000 - debut * 60;
  const heures = Array.from({ length: fin - debut }, (_, i) => debut + i);
  const px = (min: number) => (min / 60) * HEURE_PX;

  return (
    <View style={[styles.grille, { height: heures.length * HEURE_PX }]} testID="grille-jour">
      {heures.map((h, i) => {
        const label = `${String(h).padStart(2, '0')}:00`;
        return (
          <Pressable
            key={h}
            onPress={onPressHour ? () => onPressHour(label) : undefined}
            accessibilityRole={onPressHour ? 'button' : undefined}
            accessibilityLabel={onPressHour ? `Planifier un bon à ${h} heures` : undefined}
            testID={`heure-${h}`}
            style={({ pressed }) => [
              styles.heure,
              { top: i * HEURE_PX, height: HEURE_PX, borderTopColor: colors.separator },
              pressed && onPressHour ? { backgroundColor: colors.backgroundSelected } : null,
            ]}>
            <Text style={[styles.heureTexte, { color: colors.textSecondary }]}>{label}</Text>
            <View style={[styles.demi, { top: HEURE_PX / 2, left: GOUTTIERE, borderTopColor: colors.separator }]} />
          </Pressable>
        );
      })}

      <View pointerEvents="box-none" style={[styles.zone, { left: GOUTTIERE }]}>
        {places.map((p) => {
          const wo = parId.get(p.id)!;
          const couleur = colorOf(wo);
          const hauteur = Math.max(px(p.dureeMin) - 3, 30);
          const qui = namesOf(wo);
          return (
            <PressableScale
              key={p.id}
              onPress={() => onPress(wo)}
              testID={`rdv-${wo.id}`}
              accessibilityRole="button"
              accessibilityLabel={`${formatTime(wo.rdv!.start)} à ${formatTime(wo.rdv!.end)}, ${titleOf(wo)}, ${subOf(wo)}${qui ? `, ${qui}` : ''}`}
              style={({ hovered }) => [
                styles.rdv,
                hovered ? { opacity: 0.85 } : null,
                {
                  top: px(p.debutMin) + 1,
                  height: hauteur,
                  left: `${(p.colonne / p.colonnes) * 100}%`,
                  width: `${100 / p.colonnes}%`,
                  backgroundColor: colors.card,
                  borderLeftColor: couleur,
                },
              ]}>
              <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: couleur, opacity: 0.16 }]} />
              <Text style={[styles.rdvTitre, { color: colors.text }]} numberOfLines={hauteur < 50 ? 1 : 2}>
                <Text style={{ color: couleur, fontWeight: '800' }}>
                  {formatTime(wo.rdv!.start)}–{formatTime(wo.rdv!.end)}
                </Text>{' '}
                {titleOf(wo)}
              </Text>
              {hauteur >= 50 ? (
                <Text style={[styles.rdvSub, { color: colors.textSecondary }]} numberOfLines={hauteur >= 90 ? 2 : 1}>
                  {subOf(wo)}
                </Text>
              ) : null}
              {hauteur >= 100 && qui ? (
                <Text style={[styles.rdvQui, { color: couleur }]} numberOfLines={1}>
                  {qui}
                </Text>
              ) : null}
            </PressableScale>
          );
        })}
      </View>

      {isToday && minMaintenant >= 0 && minMaintenant <= heures.length * 60 ? (
        <View pointerEvents="none" style={[styles.maintenant, { top: px(minMaintenant), left: GOUTTIERE - 6 }]} testID="maintenant">
          <View style={[styles.pointMaintenant, { backgroundColor: colors.danger }]} />
          <View style={[styles.traitMaintenant, { backgroundColor: colors.danger }]} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  grille: { position: 'relative', width: '100%' },
  heure: { position: 'absolute', left: 0, right: 0, borderTopWidth: StyleSheet.hairlineWidth },
  heureTexte: { width: GOUTTIERE - 8, fontSize: Type.caption, fontWeight: '600', marginTop: -9, textAlign: 'right', fontVariant: ['tabular-nums'] },
  demi: { position: 'absolute', right: 0, borderTopWidth: StyleSheet.hairlineWidth, borderStyle: 'dashed', opacity: 0.6 },
  zone: { position: 'absolute', top: 0, bottom: 0, right: 0 },
  rdv: {
    position: 'absolute',
    borderLeftWidth: 4,
    borderRadius: Radius.small,
    paddingHorizontal: Spacing.two,
    paddingVertical: 4,
    overflow: 'hidden',
    gap: 1,
    marginRight: 2,
  },
  rdvTitre: { fontSize: Type.small, fontWeight: '700' },
  rdvSub: { fontSize: Type.caption },
  rdvQui: { fontSize: Type.caption, fontWeight: '700' },
  maintenant: { position: 'absolute', right: 0, flexDirection: 'row', alignItems: 'center', marginTop: -5 },
  pointMaintenant: { width: 10, height: 10, borderRadius: 5 },
  traitMaintenant: { flex: 1, height: 2 },
});
