/**
 * Menu déroulant : un champ qui affiche le choix actuel ; au toucher, la liste s'ouvre
 * juste en dessous et un choix la referme. Fonctionne aussi dans une feuille (Sheet).
 */
import { useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { useSurface } from "@/components/ui/glass-surface";
import { Icon, Icons } from "@/components/ui/icon";
import { MinTouchSize, Radius, Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";

export interface SelectOption<T extends string> {
  value: T;
  label: string;
  /** Pastille de couleur devant le libellé (couleur de l'ouvrier) */
  color?: string;
  /** Choix multiple : option grisée, qu'on ne peut pas cocher (ex. personne en congés) */
  disabled?: boolean;
  /** Petite ligne sous le libellé (ex. « Congés du 22/12 au 02/01 ») */
  detail?: string;
}

export function Select<T extends string>({
  label,
  value,
  options,
  onChange,
  placeholder = "Choisir…",
  hint,
  required,
  error,
  testID,
  style,
}: {
  label: string;
  value: T | null;
  options: SelectOption<T>[];
  onChange: (v: T) => void;
  placeholder?: string;
  hint?: string;
  /** Astérisque rouge après le libellé */
  required?: boolean;
  /** Message d'erreur : libellé et bordure en rouge, à la place de l'aide */
  error?: string | null;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useDesign();
  const surface = useSurface({ variant: "control" });
  const list = useSurface({ variant: "card" });
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value);

  return (
    <View style={[styles.container, style]}>
      <Text
        style={[styles.label, { color: error ? colors.danger : colors.text }]}
      >
        {label}
        {required ? <Text style={{ color: colors.danger }}> *</Text> : null}
      </Text>
      <Pressable
        testID={testID}
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="combobox"
        accessibilityLabel={label}
        accessibilityValue={{ text: current?.label ?? placeholder }}
        accessibilityState={{ expanded: open }}
        style={[
          styles.field,
          surface.style,
          styles.border,
          open ? { borderColor: colors.primary } : null,
          error && !open ? { borderColor: colors.danger } : null,
        ]}
      >
        {surface.layers}
        {current?.color ? (
          <View style={[styles.dot, { backgroundColor: current.color }]} />
        ) : null}
        <Text
          numberOfLines={1}
          style={[
            styles.value,
            { color: current ? colors.text : colors.textSecondary },
          ]}
        >
          {current?.label ?? placeholder}
        </Text>
        <View style={open ? styles.flip : null}>
          <Icon
            name={Icons.chevronDown}
            size={22}
            color={colors.textSecondary}
          />
        </View>
      </Pressable>
      {open ? (
        <View
          style={[styles.list, list.style, styles.border]}
          accessibilityRole="menu"
        >
          {list.layers}
          <ScrollView
            style={styles.scroll}
            nestedScrollEnabled
            keyboardShouldPersistTaps="handled"
          >
            {options.map((o, i) => {
              const on = o.value === value;
              return (
                <Pressable
                  key={o.value}
                  onPress={() => {
                    onChange(o.value);
                    setOpen(false);
                  }}
                  accessibilityRole="menuitem"
                  accessibilityState={{ selected: on }}
                  testID={testID ? `${testID}-${o.value}` : undefined}
                  style={({ pressed }) => [
                    styles.item,
                    i > 0 && {
                      borderTopWidth: StyleSheet.hairlineWidth,
                      borderTopColor: colors.separator,
                    },
                    (pressed || on) && {
                      backgroundColor: colors.primary + "14",
                    },
                  ]}
                >
                  {o.color ? (
                    <View style={[styles.dot, { backgroundColor: o.color }]} />
                  ) : (
                    <View style={styles.dotSpace} />
                  )}
                  <Text
                    style={[
                      styles.itemText,
                      {
                        color: on ? colors.primary : colors.text,
                        fontWeight: on ? "700" : "500",
                      },
                    ]}
                  >
                    {o.label}
                  </Text>
                  {on ? (
                    <Icon name={Icons.check} size={20} color={colors.primary} />
                  ) : null}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}
      {error ? (
        <Text style={[styles.hint, { color: colors.danger }]}>{error}</Text>
      ) : hint ? (
        <Text style={[styles.hint, { color: colors.textSecondary }]}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * Menu déroulant à choix multiples (plusieurs ouvriers sur un même rendez-vous) :
 * chaque toucher coche ou décoche, la liste reste ouverte ; « Terminé » la referme.
 * `clearValue` : option qui vide la sélection (ex. « Personne »).
 */
export function MultiSelect<T extends string>({
  label,
  values,
  options,
  onChange,
  clearValue,
  placeholder = "Choisir…",
  hint,
  error,
  testID,
}: {
  label: string;
  values: T[];
  options: SelectOption<T>[];
  onChange: (v: T[]) => void;
  clearValue?: T;
  placeholder?: string;
  hint?: string;
  /** Message d'erreur en rouge, à la place de l'aide */
  error?: string | null;
  testID?: string;
}) {
  const { colors } = useDesign();
  const surface = useSurface({ variant: "control" });
  const list = useSurface({ variant: "card" });
  const [open, setOpen] = useState(false);
  const chosen = options.filter((o) => values.includes(o.value));
  const clear =
    clearValue !== undefined
      ? options.find((o) => o.value === clearValue)
      : undefined;
  const text = chosen.length
    ? chosen.map((o) => o.label).join(", ")
    : (clear?.label ?? placeholder);
  const toggle = (v: T) => {
    if (
      options.find((o) => o.value === v)?.disabled &&
      !values.includes(v)
    )
      return;
    if (v === clearValue) onChange([]);
    else
      onChange(
        values.includes(v) ? values.filter((x) => x !== v) : [...values, v],
      );
  };

  return (
    <View style={styles.container}>
      <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
      <Pressable
        testID={testID}
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="combobox"
        accessibilityLabel={label}
        accessibilityValue={{ text }}
        accessibilityState={{ expanded: open }}
        style={[
          styles.field,
          surface.style,
          styles.border,
          open ? { borderColor: colors.primary } : null,
        ]}
      >
        {surface.layers}
        {chosen
          .slice(0, 4)
          .map((o) =>
            o.color ? (
              <View
                key={o.value}
                style={[
                  styles.dot,
                  styles.dotStack,
                  { backgroundColor: o.color },
                ]}
              />
            ) : null,
          )}
        <Text
          numberOfLines={1}
          style={[
            styles.value,
            {
              color:
                chosen.length || clear ? colors.text : colors.textSecondary,
            },
          ]}
        >
          {text}
        </Text>
        <View style={open ? styles.flip : null}>
          <Icon
            name={Icons.chevronDown}
            size={22}
            color={colors.textSecondary}
          />
        </View>
      </Pressable>
      {open ? (
        <View
          style={[styles.list, list.style, styles.border]}
          accessibilityRole="menu"
        >
          {list.layers}
          <ScrollView
            style={styles.scroll}
            nestedScrollEnabled
            keyboardShouldPersistTaps="handled"
          >
            {options.map((o, i) => {
              const on =
                o.value === clearValue
                  ? values.length === 0
                  : values.includes(o.value);
              const grise = !!o.disabled && !on;
              return (
                <Pressable
                  key={o.value}
                  onPress={() => toggle(o.value)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on, disabled: grise }}
                  accessibilityHint={o.detail}
                  testID={testID ? `${testID}-${o.value}` : undefined}
                  style={({ pressed }) => [
                    styles.item,
                    i > 0 && {
                      borderTopWidth: StyleSheet.hairlineWidth,
                      borderTopColor: colors.separator,
                    },
                    (pressed || on) &&
                      !grise && {
                        backgroundColor: colors.primary + "14",
                      },
                    grise && styles.grise,
                  ]}
                >
                  {o.color ? (
                    <View style={[styles.dot, { backgroundColor: o.color }]} />
                  ) : (
                    <View style={styles.dotSpace} />
                  )}
                  <View style={styles.itemTexts}>
                    <Text
                      style={[
                        styles.itemLabel,
                        {
                          color: on ? colors.primary : colors.text,
                          fontWeight: on ? "700" : "500",
                        },
                      ]}
                    >
                      {o.label}
                    </Text>
                    {o.detail ? (
                      <Text
                        style={[
                          styles.itemDetail,
                          { color: on ? colors.danger : colors.textSecondary },
                        ]}
                      >
                        {o.detail}
                      </Text>
                    ) : null}
                  </View>
                  <Icon
                    name={on ? Icons.success : Icons.check}
                    size={20}
                    color={on ? colors.primary : "transparent"}
                  />
                </Pressable>
              );
            })}
          </ScrollView>
          <Pressable
            onPress={() => setOpen(false)}
            accessibilityRole="button"
            style={[
              styles.item,
              styles.done,
              { borderTopColor: colors.separator },
            ]}
            testID={testID ? `${testID}-ok` : undefined}
          >
            <Text
              style={[
                styles.itemText,
                styles.doneText,
                { color: colors.primary },
              ]}
            >
              Terminé
            </Text>
          </Pressable>
        </View>
      ) : null}
      {error ? (
        <Text style={[styles.hint, { color: colors.danger }]}>{error}</Text>
      ) : hint ? (
        <Text style={[styles.hint, { color: colors.textSecondary }]}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: Spacing.one, alignSelf: "stretch" },
  label: { fontSize: Type.body, fontWeight: "600" },
  border: { borderWidth: 1.5 },
  field: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    minHeight: MinTouchSize,
    paddingHorizontal: Spacing.three,
  },
  value: { flex: 1, fontSize: Type.bodyLarge },
  flip: { transform: [{ rotate: "180deg" }] },
  list: { borderRadius: Radius.medium, overflow: "hidden" },
  scroll: { maxHeight: 300 },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    minHeight: MinTouchSize,
    paddingHorizontal: Spacing.three,
  },
  itemText: { flex: 1, fontSize: Type.bodyLarge },
  itemTexts: { flex: 1, paddingVertical: Spacing.one },
  itemLabel: { fontSize: Type.bodyLarge },
  itemDetail: { fontSize: Type.small },
  grise: { opacity: 0.5 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  dotSpace: { width: 12 },
  dotStack: { marginRight: -Spacing.one },
  done: { borderTopWidth: StyleSheet.hairlineWidth, justifyContent: "center" },
  doneText: { textAlign: "center", fontWeight: "700" },
  hint: { fontSize: Type.small },
});
