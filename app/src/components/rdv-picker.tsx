/**
 * Choix d'un rendez-vous : date (jj/mm/aaaa), heure, durée, ouvriers.
 * Utilisé par la saisie d'un bon et par « Planifier » dans l'Agenda.
 */
import { StyleSheet, Text, View } from "react-native";

import { MultiSelect, Select, type SelectOption } from "@/components/ui/select";
import { TextField } from "@/components/ui/text-field";
import { Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";
import {
  DURATION_OPTIONS,
  TIME_OPTIONS,
  makeSlot,
  parseDateFr,
} from "@/lib/calendar";
import { absenceSur, MOTIF_LABELS, periodeAbsence } from "@/lib/absences";
import { formatDateLongFr } from "@/lib/format";
import type { Absence, AppUser, CalendarSlot } from "@/types/models";

export interface RdvValue {
  /** Saisie libre jj/mm/aaaa */
  dateText: string;
  time: string;
  duration: (typeof DURATION_OPTIONS)[number]["value"];
  assignedTo: string[];
}

/** Créneau correspondant à la saisie, ou null si la date est invalide. */
export function rdvSlot(v: RdvValue): CalendarSlot | null {
  const iso = parseDateFr(v.dateText);
  return iso ? makeSlot(iso, v.time, Number(v.duration)) : null;
}

export function Label({ children }: { children: string }) {
  const { colors } = useDesign();
  return (
    <Text style={[styles.label, { color: colors.textSecondary }]}>
      {children}
    </Text>
  );
}

export function RdvPicker({
  value,
  onChange,
  ouvriers,
  absences,
}: {
  value: RdvValue;
  onChange: (v: RdvValue) => void;
  /** Ouvriers proposés (vide pour un ouvrier qui se planifie lui-même) */
  ouvriers: AppUser[];
  /** Congés / maladie : ces personnes ne peuvent pas être choisies ce jour-là */
  absences?: Absence[];
}) {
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
        error={value.dateText && !iso ? "Date invalide (jj/mm/aaaa)" : null}
        hint={iso ? formatDateLongFr(iso) : undefined}
      />
      <Select
        label="Heure"
        value={value.time}
        options={TIME_OPTIONS.map((t) => ({ value: t, label: t }))}
        onChange={(time) => set({ time })}
        testID="choix-heure"
      />
      <Select
        label="Durée"
        value={value.duration}
        options={DURATION_OPTIONS.map((d) => ({
          value: d.value,
          label: d.label,
        }))}
        onChange={(duration) =>
          set({ duration: duration as typeof value.duration })
        }
        testID="choix-duree"
      />
      {ouvriers.length > 0 ? (
        <AssigneePicker
          value={value.assignedTo}
          onChange={(assignedTo) => set({ assignedTo })}
          ouvriers={ouvriers}
          absences={absences}
          slot={iso ? rdvSlot(value) : null}
        />
      ) : null}
    </View>
  );
}

/**
 * Assignation d'un rendez-vous : « Personne » ou un ou plusieurs ouvriers (même créneau pour tous).
 * Un rendez-vous sans ouvrier reste dans l'Agenda (filtre « Non assignés »).
 */
export function AssigneePicker({
  value,
  onChange,
  ouvriers,
  label = "Assigné à",
  absences,
  slot,
}: {
  value: string[];
  onChange: (v: string[]) => void;
  ouvriers: AppUser[];
  label?: string;
  /** Congés / maladie : personnes grisées sur le créneau `slot` */
  absences?: Absence[];
  slot?: CalendarSlot | null;
}) {
  const absenceDe = (uid: string) =>
    absences && slot ? absenceSur(absences, uid, slot) : null;
  const options: SelectOption<string>[] = [
    { value: NONE, label: "Personne" },
    ...ouvriers.map((u) => {
      const a = absenceDe(u.uid);
      return {
        value: u.uid,
        label: u.displayName,
        color: u.color,
        disabled: !!a,
        detail: a
          ? `${MOTIF_LABELS[a.motif]} ${periodeAbsence(a)}`
          : undefined,
      };
    }),
  ];
  const absentsChoisis = value
    .map((uid) => ({ uid, a: absenceDe(uid) }))
    .filter((x) => x.a);
  const nom = (uid: string) =>
    ouvriers.find((u) => u.uid === uid)?.displayName ?? "";
  return (
    <MultiSelect
      label={label}
      values={value}
      options={options}
      clearValue={NONE}
      onChange={onChange}
      error={
        absentsChoisis.length
          ? absentsChoisis
              .map(
                ({ uid, a }) =>
                  `${nom(uid)} est absent (${MOTIF_LABELS[a!.motif].toLowerCase()} ${periodeAbsence(a!)}).`,
              )
              .join(" ")
          : null
      }
      hint={
        value.length === 0
          ? "Non assigné : visible dans l'Agenda, à attribuer plus tard."
          : value.length > 1
            ? `${value.length} personnes sur ce rendez-vous : il apparaît dans le planning de chacune.`
            : "Touchez plusieurs noms pour planifier plusieurs personnes."
      }
      testID="assigne-a"
    />
  );
}

const NONE = "__personne__";

const styles = StyleSheet.create({
  wrap: { gap: Spacing.two },
  row: { gap: Spacing.two, paddingVertical: Spacing.one },
  wrapRow: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.two },
  label: {
    fontSize: Type.caption,
    fontWeight: "700",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    marginTop: Spacing.two,
  },
  hint: { fontSize: Type.small },
});
