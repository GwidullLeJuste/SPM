/**
 * Choix d'un rendez-vous : date (jj/mm/aaaa), heure, durée, ouvriers.
 * Utilisé par la saisie d'un bon et par « Planifier » dans l'Agenda.
 */
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Chip } from '@/components/ui/chip';
import { Select, type SelectOption } from '@/components/ui/select';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { TextField } from '@/components/ui/text-field';
import { Spacing, Type } from '@/constants/theme';
import { useDesign } from '@/hooks/use-design';
import { DURATION_OPTIONS, TIME_OPTIONS, makeSlot, parseDateFr } from '@/lib/calendar';
import { formatDateLongFr } from '@/lib/format';
import type { AppUser, CalendarSlot } from '@/types/models';

export interface RdvValue {
  /** Saisie libre jj/mm/aaaa */
  dateText: string;
  time: string;
  duration: (typeof DURATION_OPTIONS)[number]['value'];
  assignedTo: string[];
}

/** Créneau correspondant à la saisie, ou null si la date est invalide. */
export function rdvSlot(v: RdvValue): CalendarSlot | null {
  const iso = parseDateFr(v.dateText);
  return iso ? makeSlot(iso, v.time, Number(v.duration)) : null;
}

export function Label({ children }: { children: string }) {
  const { colors } = useDesign();
  return <Text style={[styles.label, { color: colors.textSecondary }]}>{children}</Text>;
}

export function RdvPicker({
  value,
  onChange,
  ouvriers,
}: {
  value: RdvValue;
  onChange: (v: RdvValue) => void;
  /** Ouvriers proposés (vide pour un ouvrier qui se planifie lui-même) */
  ouvriers: AppUser[];
}) {
  const { colors } = useDesign();
  const iso = parseDateFr(value.dateText);
  const set = (patch: Partial<RdvValue>) => onChange({ ...value, ...patch });

  return (
    <View style={styles.wrap}>
      <TextField
        label="Date du rendez-vous"
        value={value.dateText}
        onChangeText={(dateText) => set({ dateText })}
        placeholder="jj/mm/aaaa"
        keyboardType="numbers-and-punctuation"
        error={value.dateText && !iso ? 'Date invalide (jj/mm/aaaa)' : null}
        hint={iso ? formatDateLongFr(iso) : undefined}
      />
      <Label>Heure</Label>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {TIME_OPTIONS.map((t) => (
          <Chip key={t} label={t} selected={value.time === t} onPress={() => set({ time: t })} />
        ))}
      </ScrollView>
      <Label>Durée</Label>
      <SegmentedControl
        options={DURATION_OPTIONS}
        value={value.duration}
        onChange={(duration) => set({ duration })}
        accessibilityLabel="Durée"
      />
      {ouvriers.length > 0 ? (
        <AssigneePicker value={value.assignedTo} onChange={(assignedTo) => set({ assignedTo })} ouvriers={ouvriers} />
      ) : null}
    </View>
  );
}

/**
 * Assignation d'un rendez-vous : « Personne » ou un ou plusieurs ouvriers.
 * Un rendez-vous sans ouvrier reste dans l'Agenda (filtre « Non assignés »).
 */
export function AssigneePicker({
  value,
  onChange,
  ouvriers,
  label = 'Assigné à',
}: {
  value: string[];
  onChange: (v: string[]) => void;
  ouvriers: AppUser[];
  label?: string;
}) {
  const options: SelectOption<string>[] = [
    { value: NONE, label: 'Personne' },
    ...ouvriers.map((u) => ({ value: u.uid, label: u.displayName, color: u.color })),
  ];
  // Plusieurs ouvriers déjà assignés (anciens bons) : on les affiche tels quels
  if (value.length > 1) {
    const names = value.map((id) => ouvriers.find((u) => u.uid === id)?.displayName).filter(Boolean).join(', ');
    options.unshift({ value: MANY, label: names || 'Plusieurs ouvriers' });
  }
  return (
    <Select
      label={label}
      value={value.length === 0 ? NONE : value.length > 1 ? MANY : value[0]}
      options={options}
      onChange={(v) => {
        if (v === MANY) return;
        onChange(v === NONE ? [] : [v]);
      }}
      hint={value.length === 0 ? "Non assigné : visible dans l'Agenda, à attribuer plus tard." : undefined}
      testID="assigne-a"
    />
  );
}

const NONE = '__personne__';
const MANY = '__plusieurs__';

const styles = StyleSheet.create({
  wrap: { gap: Spacing.two },
  row: { gap: Spacing.two, paddingVertical: Spacing.one },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  label: { fontSize: Type.caption, fontWeight: '700', letterSpacing: 0.5, textTransform: 'uppercase', marginTop: Spacing.two },
  hint: { fontSize: Type.small },
});
