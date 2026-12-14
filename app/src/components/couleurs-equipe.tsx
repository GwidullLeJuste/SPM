/**
 * Couleur des techniciens (pastilles des bons, agenda, fiche du bon).
 * Chacun choisit seul sa propre couleur (MaCouleur) ; le patron ne change pas celle des autres.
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
import { Deroulant } from "@/components/ui/deroulant";
import { setMaCouleur } from "@/services/users";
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

/** Choisir sa propre couleur, dans un choix déroulant. */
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
  const nomActuel =
    COULEURS_TECH.find((c) => c.hex.toUpperCase() === actuelle.toUpperCase())
      ?.nom ?? "Pas encore choisie";

  return (
    <View style={styles.group} testID="ma-couleur">
      <Deroulant
        label="Ma couleur"
        valeur={nomActuel}
        apercu={
          actuelle ? (
            <View style={[styles.mini, { backgroundColor: actuelle }]} />
          ) : null
        }
        testID="deroulant-ma-couleur"
      >
        <Text style={[styles.meta, { color: colors.textSecondary }]}>
          Elle colore tes rendez-vous dans l&apos;agenda et tes bons. Une
          couleur barrée est trop proche de celle d&apos;un collègue. Le bleu,
          le rouge, le gris, le rose, le vert clair et l&apos;orange sont
          réservés à l&apos;agenda.
        </Text>
        <ChoixCouleur
          personne={moi}
          equipe={vue}
          actuelle={actuelle}
          onChoisir={(hex) => choisir(user.uid, "ta couleur", hex)}
        />
      </Deroulant>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: Spacing.two },
  label: { fontSize: Type.body, fontWeight: "600" },
  meta: { fontSize: Type.small, lineHeight: 20 },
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
  mini: { width: 22, height: 22, borderRadius: 11 },
  barre: {
    width: 30,
    height: 2.5,
    borderRadius: 2,
    transform: [{ rotate: "-45deg" }],
  },
});
