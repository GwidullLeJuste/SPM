/**
 * Action en tuile : icône au-dessus, texte court dessous ; les tuiles d'une rangée se
 * partagent la largeur et tiennent toujours sur l'écran. Pas de décor : fond plein accent
 * pour l'action principale, fond doux sinon ; texte lisible (17) qui rétrécit un peu au besoin.
 * Style verre : tuile vitrée, et teinte douce de l'accent pour l'action principale.
 */
import { StyleSheet, Text } from "react-native";

import { useSurface } from "@/components/ui/glass-surface";
import { Icon, type IconName } from "@/components/ui/icon";
import { PressableScale } from "@/components/ui/pressable-scale";
import {
  ChiffresAlignes,
  Radius,
  Spacing,
  teinteDouce,
  Type,
} from "@/constants/theme";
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
  const { colors, isGlass, scheme } = useDesign();
  const verre = useSurface({ variant: "control", radius: Radius.large });
  const fg = primary && !isGlass ? colors.onPrimary : colors.primary;
  return (
    <PressableScale
      onPress={run}
      accessibilityRole="button"
      accessibilityLabel={title}
      testID={testID}
      style={({ pressed, hovered }) => [
        styles.tuile,
        isGlass
          ? primary
            ? teinteDouce(colors.primary, scheme, pressed || hovered)
            : verre.style
          : { backgroundColor: primary ? colors.primary : colors.primarySoft },
      ]}
    >
      {isGlass && !primary ? verre.layers : null}
      <Icon name={icon} size={24} color={fg} />
      <Text
        style={[styles.tuileTexte, ChiffresAlignes, { color: fg }]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.88}
      >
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
    minHeight: 68,
  },
  tuileTexte: { fontSize: Type.body, fontWeight: "600" },
});
