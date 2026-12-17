/**
 * Plantages de l'appli (envoyés tout seuls, sans service extérieur), regroupés par erreur.
 * Ludwig seul (jeton « voitPlantages ») : le serveur refuse la lecture à tous les autres.
 * Voir services/plantages.ts.
 */
import { Stack } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Icon, Icons } from "@/components/ui/icon";
import { Screen } from "@/components/ui/screen";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Sheet } from "@/components/ui/sheet";
import { Radius, Spacing, Type } from "@/constants/theme";
import { useAuth } from "@/hooks/use-auth";
import { useDesign } from "@/hooks/use-design";
import { regrouperPlantages } from "@/lib/plantages";
import { texteContexte } from "@/lib/retours";
import { showToast } from "@/lib/toast";
import {
  classerPlantages,
  effacerPlantages,
  subscribePlantages,
} from "@/services/plantages";
import type { Plantage } from "@/types/models";

const quand = (ms: number) =>
  new Date(ms).toLocaleString("fr-FR", {
    dateStyle: "short",
    timeStyle: "short",
  });

export default function PlantagesScreen() {
  const { user } = useAuth();
  const { colors } = useDesign();
  const autorise = user?.voitPlantages === true;
  const [liste, setListe] = useState<Plantage[]>([]);
  const [filtre, setFiltre] = useState<"ouverts" | "faits">("ouverts");
  const [ouvert, setOuvert] = useState<string | null>(null);

  useEffect(() => {
    if (!autorise) return;
    return subscribePlantages(setListe, () =>
      showToast("Les plantages n'ont pas pu être chargés."),
    );
  }, [autorise]);

  const groupes = useMemo(() => regrouperPlantages(liste), [liste]);
  const affiches = groupes.filter((g) =>
    filtre === "ouverts" ? g.ouverts > 0 : g.ouverts === 0,
  );
  const groupe = groupes.find((g) => g.dernier.plantage.empreinte === ouvert);
  const idsDe = (emp: string) =>
    liste.filter((p) => p.plantage.empreinte === emp).map((p) => p.id);

  const classer = async (statut: Plantage["statut"]) => {
    if (!ouvert) return;
    try {
      await classerPlantages(idsDe(ouvert), statut);
      setOuvert(null);
    } catch {
      showToast("L'enregistrement a été refusé.");
    }
  };
  const effacer = async () => {
    if (!ouvert) return;
    try {
      await effacerPlantages(idsDe(ouvert));
      setOuvert(null);
    } catch {
      showToast("Les plantages n'ont pas pu être effacés.");
    }
  };

  if (!autorise)
    return (
      <Screen testID="plantages">
        <Stack.Screen options={{ title: "Plantages" }} />
        <Text style={[styles.meta, { color: colors.textSecondary }]}>
          Réservé.
        </Text>
      </Screen>
    );

  const d = groupe?.dernier;
  return (
    <Screen testID="plantages">
      <Stack.Screen options={{ title: "Plantages" }} />
      <Text style={[styles.meta, { color: colors.textSecondary }]}>
        Envoyés tout seuls par l&apos;appli, sans contenu des documents. Vous
        seul les voyez. Effacés après 90 jours.
      </Text>
      <SegmentedControl
        options={[
          { value: "ouverts", label: "À regarder" },
          { value: "faits", label: "Corrigés" },
        ]}
        value={filtre}
        onChange={setFiltre}
        accessibilityLabel="Filtre"
      />
      {affiches.length ? (
        affiches.map((g) => (
          <Card
            key={g.dernier.plantage.empreinte}
            onPress={() => setOuvert(g.dernier.plantage.empreinte)}
            style={styles.ligne}
            accessibilityLabel={`Plantage, ${g.fois} fois`}
          >
            <View style={styles.ligneHaut}>
              <Icon name={Icons.warning} size={18} color={colors.danger} />
              <Text
                style={[
                  styles.meta,
                  styles.flex,
                  { color: colors.textSecondary },
                ]}
              >
                {quand(g.dernier.createdAt)} · {g.dernier.plantage.ecran}
              </Text>
              <Badge
                label={`${g.fois} fois`}
                tone={g.ouverts ? "danger" : "neutral"}
              />
            </View>
            <Text
              style={[styles.texte, { color: colors.text }]}
              numberOfLines={3}
            >
              {g.dernier.texte}
            </Text>
          </Card>
        ))
      ) : (
        <Text style={[styles.meta, { color: colors.textSecondary }]}>
          {filtre === "ouverts" ? "Aucun plantage à regarder." : "Rien ici."}
        </Text>
      )}

      <Sheet visible={!!d} onClose={() => setOuvert(null)} title="Plantage">
        {d && groupe ? (
          <View style={styles.carte}>
            <Text style={[styles.texte, { color: colors.text }]} selectable>
              {d.texte}
            </Text>
            <Text
              style={[styles.meta, { color: colors.textSecondary }]}
              selectable
            >
              {groupe.fois} fois · dernière le {quand(d.createdAt)} (
              {d.auteurNom || "?"}) · écran {d.plantage.ecran} ·{" "}
              {texteContexte(d.contexte)} · empreinte {d.plantage.empreinte}
            </Text>
            {d.plantage.pile ? (
              <Text
                style={[
                  styles.pile,
                  {
                    color: colors.textSecondary,
                    backgroundColor: colors.backgroundSelected,
                  },
                ]}
                selectable
              >
                {d.plantage.pile}
              </Text>
            ) : null}
            <View style={styles.boutons}>
              {groupe.ouverts ? (
                <Button
                  title="Corrigé"
                  icon={Icons.check}
                  onPress={() => classer("fait")}
                />
              ) : (
                <Button
                  title="Rouvrir"
                  icon={Icons.retour}
                  variant="secondary"
                  onPress={() => classer("nouveau")}
                />
              )}
              <Button
                title="Effacer"
                icon={Icons.supprimer}
                variant="danger"
                onPress={effacer}
              />
            </View>
          </View>
        ) : null}
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  carte: { gap: Spacing.three },
  ligne: { gap: Spacing.two },
  ligneHaut: { flexDirection: "row", alignItems: "center", gap: Spacing.two },
  flex: { flex: 1 },
  meta: { fontSize: Type.small, lineHeight: 20 },
  texte: { fontSize: Type.body, lineHeight: 22 },
  pile: {
    fontSize: 12,
    fontFamily: "monospace",
    padding: Spacing.two,
    borderRadius: Radius.medium,
  },
  boutons: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.two },
});

export { ErreurEcran as ErrorBoundary } from "@/components/erreur-ecran";
