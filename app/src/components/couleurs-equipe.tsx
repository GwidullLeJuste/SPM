/**
 * Couleur des techniciens (pastilles des bons, agenda, fiche du bon).
 * - Patron : la couleur de chaque technicien (CouleursEquipe).
 * - Technicien : sa propre couleur (MaCouleur), depuis Compte ou l'agenda.
 * Une couleur trop proche de celle d'un collègue est grisée : deux personnes restent faciles à distinguer.
 */
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Spacing, Type } from "@/constants/theme";
import { useAuth } from "@/hooks/use-auth";
import { useUsers } from "@/hooks/use-collection";
import { useDesign } from "@/hooks/use-design";
import { COULEURS_TECH, couleurTropProche } from "@/lib/technicien";
import { showToast } from "@/lib/toast";
import { setMaCouleur, updateUser } from "@/services/users";
import type { AppUser } from "@/types/models";

type Equipier = Pick<AppUser, "uid" | "displayName" | "color">;

/** Pastilles de couleur d'une personne ; celles trop proches d'un collègue ne se choisissent pas. */
export function ChoixCouleur({
  personne,
  equipe,
  actuelle,
  onChoisir,
}: {
  personne: Equipier;
  equipe: readonly Equipier[];
  actuelle: string;
  onChoisir: (hex: string) => void;
}) {
  const { colors } = useDesign();
  return (
    <View
      style={styles.palette}
      accessibilityRole="radiogroup"
      accessibilityLabel={`Couleur de ${personne.displayName}`}
    >
      {COULEURS_TECH.map((c) => {
        const actif = actuelle.toUpperCase() === c.hex.toUpperCase();
        const proche = actif
          ? null
          : couleurTropProche(c.hex, personne.uid, equipe);
        return (
          <Pressable
            key={c.hex}
            testID={`couleur-${personne.uid}-${c.hex.slice(1)}`}
            accessibilityRole="radio"
            accessibilityState={{ checked: actif, disabled: !!proche }}
            accessibilityLabel={
              proche
                ? `${c.nom}, trop proche de la couleur de ${proche.displayName}`
                : c.nom
            }
            hitSlop={3}
            onPress={() =>
              proche
                ? showToast(
                    `${c.nom} : trop proche de la couleur de ${proche.displayName}.`,
                  )
                : onChoisir(c.hex)
            }
            style={[
              styles.pastille,
              {
                backgroundColor: c.hex,
                borderColor: actif ? colors.text : "transparent",
              },
              proche ? styles.prise : null,
            ]}
          >
            {proche ? (
              <View style={[styles.barre, { backgroundColor: colors.text }]} />
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** Équipe colorée : techniciens actifs (les secrétaires n'ont pas de rendez-vous). */
function useEquipe() {
  const { data } = useUsers(true);
  return (data ?? []).filter((u) => u.active && u.role !== "secretaire");
}

/** Enregistre une couleur en l'affichant tout de suite ; revient en arrière en cas d'échec. */
function useCouleursLocales(
  enregistrer: (uid: string, hex: string) => Promise<unknown>,
) {
  const [local, setLocal] = useState<Record<string, string>>({});
  const choisir = async (uid: string, nom: string, hex: string) => {
    setLocal((l) => ({ ...l, [uid]: hex }));
    try {
      await enregistrer(uid, hex);
    } catch {
      setLocal((l) => {
        const { [uid]: _, ...rest } = l;
        return rest;
      });
      showToast(`La couleur de ${nom} n'a pas pu être enregistrée.`);
    }
  };
  return { local, choisir };
}

export function CouleursEquipe() {
  const { colors } = useDesign();
  const equipe = useEquipe();
  const { local, choisir } = useCouleursLocales((uid, color) =>
    updateUser({ uid, color }),
  );
  if (!equipe.length) return null;
  // Couleurs affichées (choix en cours compris), pour griser les couleurs trop proches
  const vue = equipe.map((u) => ({ ...u, color: local[u.uid] ?? u.color }));

  return (
    <View style={styles.group} testID="couleurs-equipe">
      <Text style={[styles.label, { color: colors.text }]}>
        Couleur des techniciens
      </Text>
      <Text style={[styles.meta, { color: colors.textSecondary }]}>
        Elle colore les bons assignés : pastille dans les listes, liseré de la
        fiche, rendez-vous de l&apos;agenda. Une couleur barrée est trop proche
        de celle d&apos;un collègue.
      </Text>
      {vue.map((u) => (
        <View key={u.uid} style={styles.ligne}>
          <Text style={[styles.nom, { color: colors.text }]} numberOfLines={1}>
            {u.displayName}
          </Text>
          <ChoixCouleur
            personne={u}
            equipe={vue}
            actuelle={u.color ?? ""}
            onChoisir={(hex) => choisir(u.uid, u.displayName, hex)}
          />
        </View>
      ))}
    </View>
  );
}

/** Technicien : choisir sa propre couleur. */
export function MaCouleur() {
  const { colors } = useDesign();
  const { user } = useAuth();
  const equipe = useEquipe();
  const { local, choisir } = useCouleursLocales((uid, hex) =>
    setMaCouleur(uid, hex),
  );
  if (!user) return null;
  const moi = equipe.find((u) => u.uid === user.uid) ?? user;
  const actuelle = local[user.uid] ?? moi.color ?? "";
  const vue = equipe.map((u) =>
    u.uid === user.uid ? { ...u, color: actuelle } : u,
  );

  return (
    <View style={styles.group} testID="ma-couleur">
      <Text style={[styles.label, { color: colors.text }]}>Ma couleur</Text>
      <Text style={[styles.meta, { color: colors.textSecondary }]}>
        Elle colore tes rendez-vous dans l&apos;agenda et tes bons. Une couleur
        barrée est trop proche de celle d&apos;un collègue.
      </Text>
      <ChoixCouleur
        personne={moi}
        equipe={vue}
        actuelle={actuelle}
        onChoisir={(hex) => choisir(user.uid, "ta couleur", hex)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: Spacing.two },
  label: { fontSize: Type.body, fontWeight: "600" },
  meta: { fontSize: Type.small, lineHeight: 20 },
  ligne: { gap: Spacing.one },
  nom: { fontSize: Type.body, fontWeight: "600" },
  palette: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.two },
  pastille: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  prise: { opacity: 0.3 },
  barre: {
    width: 30,
    height: 2.5,
    borderRadius: 2,
    transform: [{ rotate: "-45deg" }],
  },
});
