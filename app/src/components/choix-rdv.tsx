/**
 * Intervention d'une commande (variante A).
 * - `ChampRdv` dans la fiche : l'intervention choisie avec « Changer », sinon un champ
 *   « Choisir l'intervention ».
 * - `ChoixRdvListe` à la place de la fiche : recherche (n° de bon, locataire, résidence),
 *   suggestions de la même résidence que le document, puis les interventions par jour,
 *   et « Pas encore de rendez-vous » en bas.
 */
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { AvatarTech } from "@/components/avatar-tech";
import { Button } from "@/components/ui/button";
import { useSurface } from "@/components/ui/glass-surface";
import { Icon, Icons } from "@/components/ui/icon";
import { ListGroup, ListRow } from "@/components/ui/list-row";
import { SearchField } from "@/components/ui/search-field";
import { MinTouchSize, Radius, Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";
import {
  chercherLiens,
  grouperParJour,
  sousTitre,
  suggestionsResidence,
} from "@/lib/choix-rdv";
import { cleLien } from "@/lib/commandes";
import type { AppUser, PlanningLien } from "@/types/models";

/** Champ de la fiche commande */
export function ChampRdv({
  value,
  plusTard,
  onOuvrir,
  erreur,
}: {
  value: PlanningLien | null;
  /** « Pas encore de rendez-vous » choisi */
  plusTard: boolean;
  onOuvrir: () => void;
  /** Rouge : on a essayé d'enregistrer sans intervention */
  erreur?: boolean;
}) {
  const { colors } = useDesign();
  const surface = useSurface({ variant: "control" });

  if (value || plusTard)
    return (
      <View style={styles.fixe}>
        <Text
          style={[styles.info, styles.flex, { color: colors.text }]}
          testID="commande-rdv-fixe"
        >
          {value
            ? `Rendez-vous : ${value.libelle}`
            : "Rendez-vous : pas encore (à rattacher plus tard)"}
        </Text>
        <Button
          title="Changer"
          variant="ghost"
          size="medium"
          onPress={onOuvrir}
          testID="commande-rdv-changer"
        />
      </View>
    );

  return (
    <View style={styles.groupe}>
      <Text
        style={[styles.label, { color: erreur ? colors.danger : colors.text }]}
      >
        Rendez-vous du planning
      </Text>
      <Pressable
        onPress={onOuvrir}
        accessibilityRole="button"
        accessibilityLabel="Choisir l'intervention"
        style={[
          styles.champ,
          surface.style,
          erreur ? { borderColor: colors.danger, borderWidth: 1.5 } : null,
        ]}
        testID="commande-rdv"
      >
        {surface.layers}
        <Icon name={Icons.search} size={20} color={colors.textSecondary} />
        <Text
          style={[styles.flex, styles.info, { color: colors.textSecondary }]}
        >
          Choisir l&apos;intervention
        </Text>
        <Icon
          name={Icons.chevronRight}
          size={18}
          color={colors.textSecondary}
        />
      </Pressable>
      <Text
        style={[
          styles.aide,
          { color: erreur ? colors.danger : colors.textSecondary },
        ]}
      >
        {erreur
          ? "Obligatoire : la commande est pour quelle intervention ?"
          : "Le bon (ou le retour SAV) pour lequel on commande."}
      </Text>
    </View>
  );
}

/** Écran de choix, affiché dans la fiche à la place du formulaire */
export function ChoixRdvListe({
  liens,
  value,
  residence,
  users,
  onChoisir,
  onRetour,
}: {
  /** Interventions proposées (prochaines d'abord) */
  liens: readonly PlanningLien[];
  value: PlanningLien | null;
  /** Résidence du document : ses interventions en tête */
  residence?: string;
  users: readonly AppUser[];
  /** null = « Pas encore de rendez-vous » */
  onChoisir: (l: PlanningLien | null) => void;
  onRetour: () => void;
}) {
  const { colors } = useDesign();
  const [recherche, setRecherche] = useState("");
  // Heure à l'ouverture, pour « Aujourd'hui », « Demain »
  const [now] = useState(() => Date.now());
  const parUid = useMemo(
    () => new Map(users.map((u) => [u.uid, u] as const)),
    [users],
  );

  const tous =
    value && !liens.some((o) => cleLien(o) === cleLien(value))
      ? [value, ...liens]
      : liens;
  const cherche = !!recherche.trim();
  const trouves = chercherLiens(tous, recherche);
  const suggestions = cherche
    ? []
    : suggestionsResidence(tous, residence, value);
  const dejaVus = new Set(suggestions.map(cleLien));
  const groupes = grouperParJour(
    trouves.filter((l) => !dejaVus.has(cleLien(l))),
    now,
  );

  const ligne = (l: PlanningLien, avecDate = false) => {
    const choisi = !!value && cleLien(value) === cleLien(l);
    const sav = l.type === "evenement";
    return (
      <ListRow
        key={cleLien(l)}
        title={
          sav
            ? `Retour SAV${l.reference ? ` · ${l.reference}` : ""}`
            : l.reference || sousTitre(l, avecDate)
        }
        subtitle={sousTitre(l, avecDate)}
        left={
          <AvatarTech
            assignedTo={(l.equipe ?? []).filter((u) => u !== "tous")}
            users={parUid}
          />
        }
        right={
          choisi ? (
            <Icon name={Icons.check} size={22} color={colors.primary} />
          ) : undefined
        }
        chevron={false}
        onPress={() => onChoisir(l)}
        accessibilityLabel={`${choisi ? "Choisi, " : ""}${l.reference ?? ""} ${l.libelle}`}
        testID={`commande-rdv-${l.id}`}
      />
    );
  };

  return (
    <View style={styles.ecran} testID="choix-rdv">
      <View style={styles.entete}>
        <Button
          title="Retour"
          icon={Icons.back}
          variant="ghost"
          size="medium"
          onPress={onRetour}
          testID="choix-rdv-retour"
        />
      </View>
      <SearchField
        value={recherche}
        onChangeText={setRecherche}
        placeholder="N° de bon, locataire, résidence…"
        testID="commande-rdv-recherche"
      />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.liste}
        keyboardShouldPersistTaps="handled"
      >
        {suggestions.length ? (
          <View style={styles.section}>
            <Text style={[styles.titreGroupe, { color: colors.textSecondary }]}>
              {value ? "Suggestions" : "Même résidence que le document"}
            </Text>
            <ListGroup>{suggestions.map((l) => ligne(l, true))}</ListGroup>
          </View>
        ) : null}
        {groupes.map((g) => (
          <View key={g.titre} style={styles.section}>
            <Text style={[styles.titreGroupe, { color: colors.textSecondary }]}>
              {g.titre}
            </Text>
            <ListGroup>{g.liens.map((l) => ligne(l))}</ListGroup>
          </View>
        ))}
        {!suggestions.length && !groupes.length ? (
          <Text style={[styles.info, { color: colors.textSecondary }]}>
            {cherche
              ? "Aucune intervention trouvée (bons des 30 derniers jours et des 60 prochains)."
              : "Aucune intervention dans le planning."}
          </Text>
        ) : null}
      </ScrollView>
      <Button
        title="Pas encore de rendez-vous"
        variant="secondary"
        onPress={() => onChoisir(null)}
        fullWidth
        testID="commande-rdv-plus-tard"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  groupe: { gap: Spacing.two },
  fixe: { flexDirection: "row", alignItems: "center", gap: Spacing.two },
  flex: { flex: 1 },
  info: { fontSize: Type.body, lineHeight: 24 },
  label: { fontSize: Type.body, fontWeight: "600" },
  aide: { fontSize: Type.small, lineHeight: 20 },
  champ: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    minHeight: MinTouchSize + 4,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.medium,
  },
  ecran: { gap: Spacing.three, height: 640, maxHeight: "100%" },
  entete: { flexDirection: "row" },
  liste: { gap: Spacing.three, paddingBottom: Spacing.three },
  section: { gap: Spacing.two },
  titreGroupe: {
    fontSize: Type.caption,
    fontWeight: "700",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
});
