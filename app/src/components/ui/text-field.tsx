import { useCallback, useLayoutEffect, useRef, useState, type Ref } from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputInstance,
  type TextInputProps,
  type ViewStyle,
} from "react-native";

import { useSurface } from "@/components/ui/glass-surface";
import { Icon, Icons } from "@/components/ui/icon";
import { MinTouchSize, Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";

export type TextFieldProps = Omit<TextInputProps, "ref"> & {
  ref?: Ref<TextInputInstance>;
  label: string;
  /** Message d'erreur affiché sous le champ (bordure rouge) */
  error?: string | null;
  /** Texte d'aide affiché sous le champ */
  hint?: string;
  required?: boolean;
  /** Ajoute un bouton afficher / masquer (pour les mots de passe) */
  secureToggle?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
};

export function TextField({
  ref,
  label,
  error,
  hint,
  required,
  secureToggle,
  secureTextEntry,
  containerStyle,
  style,
  multiline,
  onFocus,
  onBlur,
  onChangeText,
  onLayout,
  ...rest
}: TextFieldProps) {
  const { colors: theme } = useDesign();
  const surface = useSurface({ variant: "control" });
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);
  const secure = secureToggle ? hidden : secureTextEntry;
  const [largeur, setLargeur] = useState(0);
  const noeud = useRef<TextInputInstance | null>(null);
  const brancherRef = useCallback(
    (n: TextInputInstance | null) => {
      noeud.current = n;
      if (typeof ref === "function") ref(n);
      else if (ref) (ref as { current: TextInputInstance | null }).current = n;
    },
    [ref],
  );
  // Web : une zone de texte ne grandit pas toute seule. On lui donne la
  // hauteur de tout son texte (même rempli automatiquement), sans défilement
  // à l'intérieur : la suite de la page descend.
  useLayoutEffect(() => {
    if (!multiline || Platform.OS !== "web") return;
    const el = noeud.current as unknown as HTMLTextAreaElement | null;
    if (!el || !el.style) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [multiline, rest.value, rest.defaultValue, largeur]);
  const borderColor = error
    ? theme.danger
    : focused
      ? theme.primary
      : undefined;

  return (
    <View style={[styles.container, containerStyle]}>
      <Text style={[styles.label, { color: theme.text }]}>
        {label}
        {required ? <Text style={{ color: theme.danger }}> *</Text> : null}
      </Text>
      <View
        style={[
          styles.inputRow,
          surface.style,
          styles.inputBorder,
          borderColor ? { borderColor } : null,
        ]}
      >
        {surface.layers}
        <TextInput
          ref={brancherRef}
          accessibilityLabel={label}
          accessibilityHint={hint}
          placeholderTextColor={theme.textSecondary}
          secureTextEntry={secure}
          multiline={multiline}
          // iOS / Android : le champ prend la hauteur du texte, sans défiler dedans
          scrollEnabled={multiline ? false : undefined}
          onLayout={
            multiline && Platform.OS === "web"
              ? (e) => {
                  const w = Math.round(e.nativeEvent.layout.width);
                  if (w !== largeur) setLargeur(w);
                  onLayout?.(e);
                }
              : onLayout
          }
          onChangeText={
            multiline && Platform.OS === "web"
              ? (t) => {
                  const el = noeud.current as unknown as HTMLTextAreaElement | null;
                  if (el?.style) {
                    el.style.height = "auto";
                    el.style.height = `${el.scrollHeight}px`;
                  }
                  onChangeText?.(t);
                }
              : onChangeText
          }
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[
            styles.input,
            { color: theme.text },
            // Web : pas de contour carré du navigateur, le cadre du champ passe en couleur
            Platform.OS === "web" ? ({ outlineWidth: 0 } as object) : null,
            multiline && styles.multiline,
            style,
          ]}
          {...rest}
        />
        {secureToggle ? (
          <Pressable
            onPress={() => setHidden((h) => !h)}
            accessibilityRole="button"
            accessibilityLabel={
              hidden ? "Afficher le mot de passe" : "Masquer le mot de passe"
            }
            hitSlop={8}
            style={styles.toggle}
          >
            <Icon
              name={hidden ? Icons.eye : Icons.eyeOff}
              size={22}
              color={theme.textSecondary}
            />
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text
          style={[styles.helper, { color: theme.danger }]}
          accessibilityLiveRegion="polite"
        >
          {error}
        </Text>
      ) : hint ? (
        <Text style={[styles.helper, { color: theme.textSecondary }]}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: Spacing.one, alignSelf: "stretch" },
  label: { fontSize: Type.body, fontWeight: "600" },
  inputBorder: { borderWidth: 1.5 },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: MinTouchSize,
  },
  input: {
    flex: 1,
    minWidth: 0,
    // Au-dessus des calques du verre (sur le web, un champ non positionné passe dessous)
    position: "relative",
    fontSize: Type.bodyLarge,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    minHeight: MinTouchSize,
  },
  multiline: {
    minHeight: 110,
    textAlignVertical: "top",
    paddingTop: Spacing.three,
    paddingBottom: Spacing.three,
    // Web : pas de barre de défilement ni de poignée de redimensionnement
    ...(Platform.OS === "web" ? ({ overflow: "hidden", resize: "none" } as object) : null),
  },
  toggle: {
    width: MinTouchSize,
    height: MinTouchSize,
    alignItems: "center",
    justifyContent: "center",
  },
  helper: { fontSize: Type.small },
});
