/**
 * Sauvegardes (patron seul) : l'état de chaque copie des données, en vert / orange / rouge.
 * Les sauvegardes elles-mêmes tournent seules (voir docs/SAUVEGARDES.md) : cet écran ne fait
 * que montrer si elles sont à jour. Le serveur refuse tout autre compte.
 */
import { Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Icon, Icons } from "@/components/ui/icon";
import { LoadingView } from "@/components/ui/loading-view";
import { Pastille } from "@/components/ui/pastille";
import { Screen } from "@/components/ui/screen";
import { SectionTitle } from "@/components/ui/section-title";
import { Spacing, Type } from "@/constants/theme";
import { useAuth } from "@/hooks/use-auth";
import { useDesign } from "@/hooks/use-design";
import { getEtatSauvegardes } from "@/services/sauvegardes";
import type {
  CouleurSauvegarde,
  EtatSauvegardes,
  LigneSauvegarde,
} from "@/types/models";

type Variante = "liste" | "resume" | "lieux";

function useCouleur() {
  const { colors } = useDesign();
  return (c: CouleurSauvegarde) =>
    c === "vert"
      ? colors.success
      : c === "orange"
        ? colors.warning
        : c === "rouge"
          ? colors.danger
          : colors.textSecondary;
}

function phraseGlobale(etat: EtatSauvegardes) {
  const aVoir = etat.lignes.filter((l) => l.couleur !== "vert").length;
  if (etat.global === "vert") return "Tout est sauvegardé";
  if (etat.global === "rouge") return "Sauvegarde en panne : à régler vite";
  return `${aVoir} point${aVoir > 1 ? "s" : ""} à vérifier`;
}

function Ligne({ l, sansLieu }: { l: LigneSauvegarde; sansLieu?: boolean }) {
  const { colors } = useDesign();
  const couleur = useCouleur();
  return (
    <View style={styles.ligne} testID={`sauvegarde-${l.cle}`}>
      <Pastille couleur={couleur(l.couleur)} size={26} accessibilityLabel={l.couleur}>
        {(fg) => (
          <Icon
            name={l.couleur === "vert" ? Icons.check : Icons.warning}
            size={15}
            color={fg}
          />
        )}
      </Pastille>
      <View style={styles.texte}>
        <Text style={[styles.titre, { color: colors.text }]}>{l.titre}</Text>
        <Text style={[styles.detail, { color: colors.textSecondary }]}>
          {sansLieu ? l.detail : `${l.lieu} · ${l.detail}`}
        </Text>
      </View>
    </View>
  );
}

function Bandeau({ etat }: { etat: EtatSauvegardes }) {
  const couleur = useCouleur();
  return (
    <Card>
      <View style={styles.bandeau}>
        <Pastille couleur={couleur(etat.global)} size={48}>
          {(fg) => (
            <Icon
              name={etat.global === "vert" ? Icons.check : Icons.warning}
              size={26}
              color={fg}
            />
          )}
        </Pastille>
        <Text style={[styles.global, { color: couleur(etat.global) }]}>
          {phraseGlobale(etat)}
        </Text>
      </View>
    </Card>
  );
}

const LIEUX = [
  { lieu: "Google, Belgique", titre: "En ligne (Belgique)" },
  { lieu: "Google, Pays-Bas", titre: "Copie de secours (Pays-Bas)" },
  { lieu: "Ordinateur du bureau + disque externe", titre: "Au bureau (hors Google)" },
  { lieu: "Fait par le technicien", titre: "Contrôle" },
];

export default function SauvegardesScreen() {
  const { role } = useAuth();
  const { colors } = useDesign();
  const { v } = useLocalSearchParams<{ v?: Variante }>();
  const variante: Variante = v === "liste" || v === "lieux" ? v : "resume";
  const [etat, setEtat] = useState<EtatSauvegardes | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [toutVoir, setToutVoir] = useState(false);

  const charger = useCallback(async () => {
    setBusy(true);
    setErreur(null);
    try {
      setEtat(await getEtatSauvegardes());
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "État illisible");
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (role !== "admin") return;
    getEtatSauvegardes()
      .then(setEtat)
      .catch((e: unknown) =>
        setErreur(e instanceof Error ? e.message : "État illisible"),
      );
  }, [role]);

  if (role !== "admin") {
    return (
      <Screen>
        <Stack.Screen options={{ title: "Sauvegardes" }} />
        <Card accent="danger">
          <Text style={{ color: colors.text, fontSize: Type.body }}>
            Cet écran est réservé au patron.
          </Text>
        </Card>
      </Screen>
    );
  }

  const verifie = etat
    ? new Date(etat.verifieLe).toLocaleString("fr-FR", {
        dateStyle: "short",
        timeStyle: "short",
      })
    : "";

  return (
    <Screen testID="sauvegardes">
      <Stack.Screen options={{ title: "Sauvegardes" }} />
      {!etat && !erreur ? <LoadingView /> : null}
      {erreur ? (
        <Card accent="danger">
          <Text style={{ color: colors.text, fontSize: Type.body }}>{erreur}</Text>
        </Card>
      ) : null}

      {etat && variante === "liste" ? (
        <>
          <Bandeau etat={etat} />
          <Card style={styles.carte}>
            {etat.lignes.map((l) => (
              <Ligne key={l.cle} l={l} />
            ))}
          </Card>
        </>
      ) : null}

      {etat && variante === "resume" ? (
        <>
          <Bandeau etat={etat} />
          {etat.lignes.some((l) => l.couleur !== "vert") ? (
            <Card style={styles.carte}>
              <SectionTitle title="À vérifier" />
              {etat.lignes
                .filter((l) => l.couleur !== "vert")
                .map((l) => (
                  <Ligne key={l.cle} l={l} />
                ))}
            </Card>
          ) : null}
          <Button
            title={toutVoir ? "Masquer le détail" : "Voir toutes les copies"}
            icon={Icons.chevronDown}
            variant="secondary"
            onPress={() => setToutVoir((x) => !x)}
            fullWidth
          />
          {toutVoir ? (
            <Card style={styles.carte}>
              {etat.lignes
                .filter((l) => l.couleur === "vert")
                .map((l) => (
                  <Ligne key={l.cle} l={l} />
                ))}
            </Card>
          ) : null}
        </>
      ) : null}

      {etat && variante === "lieux" ? (
        <>
          <Bandeau etat={etat} />
          {LIEUX.map(({ lieu, titre }) => {
            const lignes = etat.lignes.filter((l) => l.lieu === lieu);
            return lignes.length ? (
              <Card key={lieu} style={styles.carte}>
                <SectionTitle title={titre} />
                {lignes.map((l) => (
                  <Ligne key={l.cle} l={l} sansLieu />
                ))}
              </Card>
            ) : null;
          })}
        </>
      ) : null}

      {etat ? (
        <>
          <Text style={[styles.aide, { color: colors.textSecondary }]}>
            Les sauvegardes se font seules, chaque nuit. Si une ligne reste
            orange ou rouge plus d&apos;un jour, prévenir la personne qui s&apos;occupe de l&apos;appli.
          </Text>
          <Text style={[styles.aide, { color: colors.textSecondary }]}>
            Vérifié le {verifie}
          </Text>
          <Button
            title="Actualiser"
            icon={Icons.retour}
            variant="secondary"
            loading={busy}
            onPress={() => void charger()}
            fullWidth
          />
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  carte: { gap: Spacing.three },
  bandeau: { flexDirection: "row", alignItems: "center", gap: Spacing.three },
  global: { flex: 1, fontSize: Type.section, fontWeight: "700" },
  ligne: { flexDirection: "row", alignItems: "flex-start", gap: Spacing.three },
  texte: { flex: 1, gap: Spacing.half },
  titre: { fontSize: Type.body, fontWeight: "600" },
  detail: { fontSize: Type.small },
  aide: { fontSize: Type.small, textAlign: "center" },
});
