/**
 * Barre fixée en bas de l'écran pendant la sélection de documents « À envoyer » :
 * « Annuler » et « Marquer N comme envoyés ». Posée au-dessus de la barre d'onglets
 * (téléphone) ou en bas de la colonne de contenu (ordinateur).
 */
import { StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/ui/button";
import { GlassSurface } from "@/components/ui/glass-surface";
import { Icons } from "@/components/ui/icon";
import { Layout, Spacing, Type } from "@/constants/theme";
import { useChromeInsets } from "@/hooks/use-chrome-insets";
import { useDesign } from "@/hooks/use-design";
import { useIsDesktop } from "@/hooks/use-layout-format";

/** Hauteur réservée en bas de la liste pour que la barre ne cache pas la dernière ligne */
export const HAUTEUR_BARRE_ENVOI = 96;

export function BarreEnvoi({
  nombre,
  occupe,
  onMarquer,
  onAnnuler,
}: {
  nombre: number;
  occupe: boolean;
  onMarquer: () => void;
  onAnnuler: () => void;
}) {
  const { colors } = useDesign();
  const { bottom } = useChromeInsets();
  const desktop = useIsDesktop();
  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.place,
        { bottom: bottom + Spacing.two },
        desktop && styles.placeOrdi,
      ]}
    >
      <GlassSurface variant="bar" style={styles.barre} testID="barre-envoi">
        {desktop ? (
          <Text
            style={[styles.compte, { color: colors.textSecondary }]}
            accessibilityLiveRegion="polite"
          >
            {nombre
              ? `${nombre} sélectionné${nombre > 1 ? "s" : ""}`
              : "Cochez les documents envoyés"}
          </Text>
        ) : null}
        <Button
          title="Annuler"
          variant="ghost"
          size="medium"
          onPress={onAnnuler}
          disabled={occupe}
          testID="annuler-selection"
        />
        <Button
          title={
            !nombre
              ? "Cochez des documents"
              : desktop
                ? `Marquer ${nombre} comme envoyé${nombre > 1 ? "s" : ""}`
                : // Téléphone : libellé court pour tenir sur une ligne
                  `Marquer ${nombre} envoyé${nombre > 1 ? "s" : ""}`
          }
          // Téléphone : sans icône, pour que le libellé tienne sur une ligne
          icon={desktop ? Icons.mail : undefined}
          size="medium"
          disabled={!nombre}
          loading={occupe}
          onPress={onMarquer}
          style={desktop ? undefined : styles.flex}
          testID="marquer-selection-envoyes"
        />
      </GlassSurface>
    </View>
  );
}

const styles = StyleSheet.create({
  place: {
    position: "absolute",
    left: Layout.chromeMargin,
    right: Layout.chromeMargin,
  },
  placeOrdi: {
    left: 0,
    right: 0,
    alignItems: "center",
    paddingHorizontal: Spacing.four,
  },
  barre: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    padding: Spacing.two,
    width: "100%",
    maxWidth: Layout.desktopMaxWidth - 2 * Spacing.four,
  },
  compte: { flex: 1, fontSize: Type.body, paddingLeft: Spacing.two },
  flex: { flex: 1 },
});
