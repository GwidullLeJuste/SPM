/**
 * Choix multiples en puces (type de l'élément, lieux d'une attestation) : on touche pour
 * cocher ou décocher, et « Ajouter » garde un choix tapé à la main. Lecture seule : seulement
 * les choix gardés.
 */
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Chip } from "@/components/ui/chip";
import { Icons } from "@/components/ui/icon";
import { IconButton } from "@/components/ui/icon-button";
import { TextField } from "@/components/ui/text-field";
import { Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";
import {
  avecLesAutres,
  basculer,
  MAX_LONGUEUR,
  memeChoix as pareil,
} from "@/lib/types-lieux";

type Props = {
  titre: string;
  aide?: string;
  proposes: readonly string[];
  choisis: string[];
  lectureSeule?: boolean;
  placeholder: string;
  onChange: (liste: string[]) => void;
  testID?: string;
};

export function ChoixMultiples({
  titre,
  aide,
  proposes,
  choisis,
  lectureSeule,
  placeholder,
  onChange,
  testID,
}: Props) {
  const { colors } = useDesign();
  const [autre, setAutre] = useState("");
  const options = lectureSeule ? choisis : avecLesAutres(proposes, choisis);
  const ajouter = () => {
    const t = autre.trim();
    if (!t) return;
    // Déjà là : on ne le décoche pas en voulant l'ajouter
    if (!choisis.some((c) => pareil(c, t))) onChange(basculer(choisis, t));
    setAutre("");
  };

  return (
    <View style={styles.groupe} testID={testID}>
      <Text style={[styles.titre, { color: colors.text }]}>
        {titre}
        {choisis.length ? (
          <Text style={{ color: colors.textSecondary }}>
            {" "}
            · {choisis.length}
          </Text>
        ) : null}
      </Text>
      {aide && !lectureSeule ? (
        <Text style={[styles.aide, { color: colors.textSecondary }]}>
          {aide}
        </Text>
      ) : null}
      {lectureSeule && !choisis.length ? (
        <Text style={[styles.aide, { color: colors.textSecondary }]}>
          Non précisé
        </Text>
      ) : (
        <View style={styles.puces}>
          {options.map((o) => (
            <Chip
              key={o}
              label={o}
              selected={choisis.some((c) => pareil(c, o))}
              onPress={
                lectureSeule ? undefined : () => onChange(basculer(choisis, o))
              }
              icon={
                choisis.some((c) => pareil(c, o)) ? Icons.check : undefined
              }
              testID={testID ? `${testID}-${o}` : undefined}
            />
          ))}
        </View>
      )}
      {lectureSeule ? null : (
        <View style={styles.ligne}>
          <TextField
            label="Autre"
            value={autre}
            placeholder={placeholder}
            maxLength={MAX_LONGUEUR}
            onChangeText={setAutre}
            onSubmitEditing={ajouter}
            returnKeyType="done"
            containerStyle={styles.flex}
            testID={testID ? `${testID}-autre` : undefined}
          />
          <IconButton
            icon={Icons.add}
            accessibilityLabel={`Ajouter à ${titre.toLowerCase()}`}
            onPress={ajouter}
            disabled={!autre.trim()}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  groupe: { gap: Spacing.two },
  titre: { fontSize: Type.body, fontWeight: "600" },
  aide: { fontSize: Type.small },
  puces: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.two },
  ligne: { flexDirection: "row", alignItems: "flex-end", gap: Spacing.two },
  flex: { flex: 1 },
});
