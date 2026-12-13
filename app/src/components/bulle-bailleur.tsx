/**
 * Bulle du bailleur, sous la pastille de l'intervenant dans une ligne de bon :
 * sigle (ERI, CDC, CAH…) sur la couleur du bailleur.
 */
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Pastille } from "@/components/ui/pastille";

const normaliser = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[’']/g, " ");

const CONNUS: { test: RegExp; sigle: string; court: string; couleur: string }[] =
  [
    { test: /erilia/, sigle: "ERI", court: "Erilia", couleur: "#0A6FD6" },
    { test: /cdc/, sigle: "CDC", court: "CDC", couleur: "#2E9E5B" },
    {
      test: /cote d\s*azur habitat/,
      sigle: "CAH",
      court: "Côte d'Azur",
      couleur: "#C2410C",
    },
    { test: /batig/, sigle: "BAT", court: "Batigère", couleur: "#7C3AED" },
    {
      test: /metropole|ville de nice/,
      sigle: "MNCA",
      court: "Métropole",
      couleur: "#B91C1C",
    },
  ];

const AUTRES = ["#0E7490", "#A16207", "#BE185D", "#4D7C0F", "#475569"];

export function bailleurVisuel(nom: string) {
  const n = normaliser(nom);
  const connu = CONNUS.find((c) => c.test.test(n));
  if (connu) return connu;
  const mots = nom.trim().split(/\s+/).filter(Boolean);
  const sigle =
    mots.length > 1
      ? mots
          .slice(0, 3)
          .map((m) => m[0])
          .join("")
          .toUpperCase()
      : nom.trim().slice(0, 3).toUpperCase();
  let h = 0;
  for (const c of n) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return {
    sigle,
    court: mots[0] ?? nom,
    couleur: AUTRES[h % AUTRES.length],
  };
}

export function BulleBailleur({
  bailleur,
  forme = "rond",
  testID,
}: {
  bailleur: string;
  /** « rond » : même pastille que l'intervenant ; « pilule » : nom court dans une étiquette */
  forme?: "rond" | "pilule";
  testID?: string;
}) {
  const v = bailleurVisuel(bailleur);
  if (forme === "rond") {
    return (
      <Pastille
        couleur={v.couleur}
        size={36}
        accessible
        accessibilityLabel={`Bailleur : ${bailleur}`}
        testID={testID}
      >
        {(fg) => (
          <Text
            style={[
              styles.sigle,
              { color: fg },
              v.sigle.length > 3 && { fontSize: 9 },
            ]}
            numberOfLines={1}
          >
            {v.sigle}
          </Text>
        )}
      </Pastille>
    );
  }
  return (
    <View
      style={[styles.pilule, { backgroundColor: v.couleur }]}
      accessible
      accessibilityLabel={`Bailleur : ${bailleur}`}
      testID={testID}
    >
      <Text style={styles.court} numberOfLines={1}>
        {v.court}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  sigle: { color: "#FFFFFF", fontSize: 11, fontWeight: "800" },
  pilule: {
    maxWidth: 64,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    alignItems: "center",
  },
  court: { color: "#FFFFFF", fontSize: 10, fontWeight: "700" },
  colonne: { alignItems: "center", gap: 4 },
});

/** Pastille de l'intervenant avec, dessous, la bulle du bailleur (rien de plus sans bailleur). */
export function AvecBailleur({
  left,
  bailleur,
  forme,
  testID,
}: {
  left: ReactNode;
  bailleur?: string | null;
  forme?: "rond" | "pilule";
  testID?: string;
}) {
  if (!bailleur?.trim()) return <>{left}</>;
  return (
    <View style={styles.colonne}>
      {left}
      <BulleBailleur bailleur={bailleur} forme={forme} testID={testID} />
    </View>
  );
}
