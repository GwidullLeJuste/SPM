/**
 * Haut de l'onglet « Classeur » : 6 gros boutons (icône + nom entier) pour choisir
 * Attestations, Devis, Bons, Factures, Commandes ou Annuaire. 3 par ligne sur téléphone,
 * tous sur une ligne sur grand écran.
 */
import { StyleSheet, Text, View } from "react-native";

import { useSurface } from "@/components/ui/glass-surface";
import { Icon, Icons, type IconName } from "@/components/ui/icon";
import { PressableScale } from "@/components/ui/pressable-scale";
import { MinTouchSize, Radius, Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";
import { useIsDesktop } from "@/hooks/use-layout-format";

export type ChoixClasseur =
  | "attestation"
  | "devis"
  | "bt"
  | "facture"
  | "commande"
  | "annuaire";

const CHOIX: readonly { value: ChoixClasseur; label: string; icon: IconName }[] =
  [
    { value: "attestation", label: "Attestations", icon: Icons.attestation },
    { value: "devis", label: "Devis", icon: Icons.devis },
    { value: "bt", label: "Bons", icon: Icons.bon },
    { value: "facture", label: "Factures", icon: Icons.facture },
    { value: "commande", label: "Commandes", icon: Icons.commander },
    { value: "annuaire", label: "Annuaire", icon: Icons.directory },
  ];

export function ChoixClasseurGrille({
  value,
  onChange,
}: {
  value: ChoixClasseur;
  onChange: (v: ChoixClasseur) => void;
}) {
  const desktop = useIsDesktop();
  const parLigne = desktop ? CHOIX.length : 3;
  const lignes: (typeof CHOIX)[number][][] = [];
  for (let i = 0; i < CHOIX.length; i += parLigne)
    lignes.push(CHOIX.slice(i, i + parLigne));
  return (
    <View
      style={styles.grille}
      accessibilityRole="radiogroup"
      accessibilityLabel="Rubrique du classeur"
      testID="choix-classeur"
    >
      {lignes.map((ligne) => (
        <View key={ligne[0].value} style={styles.ligne}>
          {ligne.map((c) => (
            <Bouton
              key={c.value}
              label={c.label}
              icon={c.icon}
              selected={c.value === value}
              onPress={() => onChange(c.value)}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

function Bouton({
  label,
  icon,
  selected,
  onPress,
}: {
  label: string;
  icon: IconName;
  selected: boolean;
  onPress: () => void;
}) {
  const { colors } = useDesign();
  const surface = useSurface({ variant: "control", radius: Radius.large });
  const couleur = selected ? colors.primary : colors.text;
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ selected, checked: selected }}
      style={[
        styles.bouton,
        surface.style,
        selected && {
          backgroundColor: colors.primarySoft,
          borderColor: colors.primary,
        },
      ]}
    >
      {selected ? null : surface.layers}
      <Icon name={icon} size={24} color={couleur} />
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.85}
        style={[styles.label, { color: couleur }, selected && styles.gras]}
      >
        {label}
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  grille: { gap: Spacing.two, alignSelf: "stretch" },
  ligne: { flexDirection: "row", gap: Spacing.two },
  bouton: {
    flex: 1,
    minHeight: MinTouchSize + 20,
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.one,
    paddingHorizontal: Spacing.one,
    paddingVertical: Spacing.two,
    borderWidth: 1.5,
    overflow: "hidden",
  },
  label: { fontSize: Type.small, fontWeight: "600" },
  gras: { fontWeight: "800" },
});
