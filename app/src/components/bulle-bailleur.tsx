/**
 * Bulle du bailleur, sous la pastille de l'intervenant dans une ligne de bon :
 * logo du bailleur quand il est connu (Erilia, CDC Habitat, Batigère, Fac-Habitat, Crous,
 * Régie Parcs d'Azur, Enedis, Métropole), sinon sigle sur la couleur du bailleur.
 */
import type { ReactNode } from "react";
import { Image } from "expo-image";
import { StyleSheet, Text, View } from "react-native";

import { Pastille } from "@/components/ui/pastille";

const normaliser = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’']/g, " ");

const CONNUS: {
  test: RegExp;
  sigle: string;
  court: string;
  couleur: string;
  /** Logo du bailleur (carré, prévu pour être montré dans un rond) */
  logo?: number;
}[] = [
  {
    test: /erilia/,
    sigle: "ERI",
    court: "Erilia",
    couleur: "#E2001A",
    logo: require("../../assets/images/bailleurs/erilia.png"),
  },
  {
    test: /cdc/,
    sigle: "CDC",
    court: "CDC",
    couleur: "#E2071B",
    logo: require("../../assets/images/bailleurs/cdc-habitat.png"),
  },
  {
    test: /batig/,
    sigle: "BAT",
    court: "Batigère",
    couleur: "#D7282F",
    logo: require("../../assets/images/bailleurs/batigere.png"),
  },
  {
    test: /fac.?habitat|smerra/,
    sigle: "FAC",
    court: "Fac-Habitat",
    couleur: "#8DB92E",
    logo: require("../../assets/images/bailleurs/fac-habitat.png"),
  },
  {
    test: /crous/,
    sigle: "CROUS",
    court: "Crous",
    couleur: "#E30613",
    logo: require("../../assets/images/bailleurs/crous.png"),
  },
  {
    test: /parcs? d\s*azur|azur parking/,
    sigle: "RPA",
    court: "Parcs d'Azur",
    couleur: "#004C96",
    logo: require("../../assets/images/bailleurs/parcs-dazur.png"),
  },
  {
    test: /enedis/,
    sigle: "ENE",
    court: "Enedis",
    couleur: "#1423DC",
    logo: require("../../assets/images/bailleurs/enedis.png"),
  },
  {
    test: /metropole|ville de nice/,
    sigle: "MNCA",
    court: "Métropole",
    couleur: "#0073CF",
    logo: require("../../assets/images/bailleurs/metropole.png"),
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
  size = 36,
  testID,
}: {
  bailleur: string;
  /** Diamètre du rond (36 par défaut, comme la pastille de l'intervenant) */
  size?: number;
  /** « rond » : même pastille que l'intervenant ; « pilule » : nom court dans une étiquette */
  forme?: "rond" | "pilule";
  testID?: string;
}) {
  const v = bailleurVisuel(bailleur);
  if (forme === "rond" && "logo" in v && v.logo) {
    return (
      <View
        style={[
          styles.logoRond,
          { width: size, height: size, borderRadius: size / 2 },
        ]}
        accessible
        accessibilityLabel={`Bailleur : ${bailleur}`}
        testID={testID}
      >
        <Image source={v.logo} style={styles.logo} contentFit="cover" />
      </View>
    );
  }
  if (forme === "rond") {
    return (
      <Pastille
        couleur={v.couleur}
        size={size}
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
              size < 30 && { fontSize: v.sigle.length > 3 ? 6 : 8 },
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
  logoRond: {
    overflow: "hidden",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(0,0,0,0.15)",
    backgroundColor: "#FFFFFF",
  },
  logo: { width: "100%", height: "100%" },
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
