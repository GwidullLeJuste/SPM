/**
 * Action en tuile : icône au-dessus, texte court dessous ; les tuiles d'une rangée se
 * partagent la largeur et tiennent toujours sur l'écran.
 */
import { StyleSheet, Text } from "react-native";

import { Icon, type IconName } from "@/components/ui/icon";
import { PressableScale } from "@/components/ui/pressable-scale";
import { Radius, Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";

export function Tuile({
  title,
  icon,
  primary,
  run,
  testID,
}: {
  title: string;
  icon: IconName;
  primary?: boolean;
  run: () => void;
  testID: string;
}) {
  const { colors } = useDesign();
  const fg = primary ? colors.onPrimary : colors.primary;
  return (
    <PressableScale
      onPress={run}
      accessibilityRole="button"
      accessibilityLabel={title}
      testID={testID}
      style={[
        styles.tuile,
        { backgroundColor: primary ? colors.primary : colors.primarySoft },
      ]}
    >
      <Icon name={icon} size={24} color={fg} />
      <Text style={[styles.tuileTexte, { color: fg }]} numberOfLines={1}>
        {title}
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  tuile: {
    flex: 1,
    minWidth: 0,
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.one,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.one,
    borderRadius: Radius.large,
    minHeight: 64,
  },
  tuileTexte: { fontSize: Type.small, fontWeight: "600" },
});
