import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { AppBackground } from "@/components/ui/app-background";
import { Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";

export type LoadingViewProps = {
  /** Texte sous l'indicateur (défaut « Chargement… ») */
  message?: string;
};

/** Indicateur de chargement plein écran. */
export function LoadingView({ message = "Chargement…" }: LoadingViewProps) {
  const { colors } = useDesign();
  return (
    <View
      style={styles.container}
      accessibilityRole="progressbar"
      accessibilityLabel={message}
    >
      <AppBackground />
      <ActivityIndicator size="large" color={colors.primary} />
      <Text style={[styles.text, { color: colors.textSecondary }]}>
        {message}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.three,
  },
  text: { fontSize: Type.body },
});
