import type { Ref } from "react";
import {
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type StyleProp,
  type TextInputInstance,
  type TextInputProps,
  type ViewStyle,
} from "react-native";

import { useSurface } from "@/components/ui/glass-surface";
import { Icon, Icons } from "@/components/ui/icon";
import { MinTouchSize, Radius, Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";

export type SearchFieldProps = Omit<TextInputProps, "ref" | "style"> & {
  ref?: Ref<TextInputInstance>;
  value: string;
  onChangeText: (text: string) => void;
  /** Défaut « Rechercher… » */
  placeholder?: string;
  /** Appelé quand on vide le champ avec la croix (en plus de onChangeText('')) */
  onClear?: () => void;
  style?: StyleProp<ViewStyle>;
};

/** Champ de recherche en pilule, loupe à gauche, croix pour effacer. */
export function SearchField({
  ref,
  value,
  onChangeText,
  placeholder = "Rechercher…",
  onClear,
  style,
  accessibilityLabel,
  ...rest
}: SearchFieldProps) {
  const { colors } = useDesign();
  const surface = useSurface({ variant: "control", radius: Radius.pill });

  return (
    <View style={[styles.row, surface.style, style]}>
      {surface.layers}
      <Icon name={Icons.search} size={20} color={colors.textSecondary} />
      <TextInput
        ref={ref}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textSecondary}
        accessibilityLabel={accessibilityLabel ?? placeholder.replace("…", "")}
        returnKeyType="search"
        autoCorrect={false}
        clearButtonMode="never"
        style={[styles.input, { color: colors.text }]}
        {...rest}
      />
      {value ? (
        <Pressable
          onPress={() => {
            onChangeText("");
            onClear?.();
          }}
          accessibilityRole="button"
          accessibilityLabel="Effacer la recherche"
          hitSlop={8}
          style={({ pressed }) => [
            styles.clear,
            { backgroundColor: colors.backgroundSelected },
            pressed && { opacity: 0.6 },
          ]}
        >
          <Icon name={Icons.close} size={16} color={colors.textSecondary} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    minHeight: MinTouchSize,
    paddingLeft: Spacing.three,
    paddingRight: Spacing.two,
  },
  input: {
    flex: 1,
    minWidth: 0,
    position: "relative",
    fontSize: Type.body,
    minHeight: MinTouchSize,
    paddingVertical: 0,
  },
  clear: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
});
