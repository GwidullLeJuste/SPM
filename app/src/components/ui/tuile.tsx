/**
 * Action en tuile : icône au-dessus, texte court dessous ; les tuiles d'une rangée se
 * partagent la largeur et tiennent toujours sur l'écran. Pas de décor : fond plein accent
 * pour l'action principale, fond doux sinon ; texte lisible (17) qui rétrécit un peu au besoin.
 * Style verre : tuile vitrée, et teinte douce de l'accent pour l'action principale.
 */
import { StyleSheet, Text } from "react-native";

import { couleursDe } from "@/components/ui/button";
import { useSurface } from "@/components/ui/glass-surface";
import { Icon, type IconName } from "@/components/ui/icon";
import { PressableScale } from "@/components/ui/pressable-scale";
import {
  avecAlpha,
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
  surAccent,
  compact,
  couleur,
  iconeSeule,
  run,
  testID,
}: {
  title: string;
  icon: IconName;
  primary?: boolean;
  /** Posée sur une carte pleine couleur d'accent : fond clair translucide, texte blanc */
  surAccent?: boolean;
  /** Plus basse (bulles de Ma journée) */
  compact?: boolean;
  /** Couleur de la personne (bulles de Ma journée seulement) à la place de l'accent */
  couleur?: string;
  /** Icône seule, plus grosse (le titre reste lu par VoiceOver) : Y aller, Appeler, SMS */
  iconeSeule?: boolean;
  run: () => void;
  testID: string;
}) {
  const { colors: systeme, isGlass, scheme } = useDesign();
  const colors = couleur ? couleursDe(systeme, couleur) : systeme;
  const verre = useSurface({ variant: "control", radius: Radius.large });
  const accent = surAccent && !isGlass;
  const fg =
    accent || (primary && !isGlass) ? colors.onPrimary : colors.primary;
  return (
    <PressableScale
      onPress={run}
      accessibilityRole="button"
      accessibilityLabel={title}
      testID={testID}
      style={({ pressed, hovered }) => [
        styles.tuile,
        compact && styles.compact,
        iconeSeule && styles.iconeSeule,
        accent
          ? {
              backgroundColor: avecAlpha(
                colors.onPrimary,
                pressed || hovered ? 0.26 : 0.16,
              ),
            }
          : isGlass
            ? primary
              ? teinteDouce(colors.primary, scheme, pressed || hovered)
              : couleur
                ? teinteDouce(couleur, scheme, pressed || hovered)
                : verre.style
            : {
                backgroundColor: primary ? colors.primary : colors.primarySoft,
              },
      ]}
    >
      {isGlass && !primary && !couleur ? verre.layers : null}
      <Icon name={icon} size={iconeSeule ? 28 : compact ? 20 : 24} color={fg} />
      {iconeSeule ? null : (
        <Text
          style={[
            styles.tuileTexte,
            compact && styles.compactTexte,
            ChiffresAlignes,
            { color: fg },
          ]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.88}
        >
          {title}
        </Text>
      )}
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
  compact: { minHeight: 54, paddingVertical: Spacing.one + 2, gap: 2 },
  compactTexte: { fontSize: Type.small },
  iconeSeule: { minHeight: 56 },
});
