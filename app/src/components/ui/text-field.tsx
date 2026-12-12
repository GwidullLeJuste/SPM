import { useState, type Ref } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputInstance, type TextInputProps, type ViewStyle } from 'react-native';

import { Icon, Icons } from '@/components/ui/icon';
import { MinTouchSize, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type TextFieldProps = Omit<TextInputProps, 'ref'> & {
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
  ...rest
}: TextFieldProps) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);
  const secure = secureToggle ? hidden : secureTextEntry;
  const borderColor = error ? theme.danger : focused ? theme.primary : theme.border;

  return (
    <View style={[styles.container, containerStyle]}>
      <Text style={[styles.label, { color: theme.text }]}>
        {label}
        {required ? <Text style={{ color: theme.danger }}> *</Text> : null}
      </Text>
      <View style={[styles.inputRow, { borderColor, backgroundColor: theme.backgroundElement }]}>
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          accessibilityHint={hint}
          placeholderTextColor={theme.textSecondary}
          secureTextEntry={secure}
          multiline={multiline}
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
            multiline && styles.multiline,
            style,
          ]}
          {...rest}
        />
        {secureToggle ? (
          <Pressable
            onPress={() => setHidden((h) => !h)}
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Afficher le mot de passe' : 'Masquer le mot de passe'}
            hitSlop={8}
            style={styles.toggle}>
            <Icon name={hidden ? Icons.eye : Icons.eyeOff} size={22} color={theme.textSecondary} />
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text style={[styles.helper, { color: theme.danger }]} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : hint ? (
        <Text style={[styles.helper, { color: theme.textSecondary }]}>{hint}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: Spacing.one, alignSelf: 'stretch' },
  label: { fontSize: 16, fontWeight: '600' },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderRadius: Radius.medium,
    minHeight: MinTouchSize,
  },
  input: {
    flex: 1,
    fontSize: 18,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    minHeight: MinTouchSize,
  },
  multiline: { minHeight: 110, textAlignVertical: 'top', paddingTop: Spacing.three },
  toggle: { width: MinTouchSize, height: MinTouchSize, alignItems: 'center', justifyContent: 'center' },
  helper: { fontSize: 14 },
});
