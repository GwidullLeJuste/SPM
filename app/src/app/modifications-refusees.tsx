/**
 * Modifications refusées par le serveur (droits, données refusées), tous documents
 * confondus : gardées sur ce téléphone pour ne rien perdre. On peut les renvoyer (droits
 * corrigés entre-temps) ou les effacer après les avoir lues ou recopiées.
 */
import { Stack, router, type Href } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Screen } from "@/components/ui/screen";
import { Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";
import { libelles } from "@/lib/conflits";
import { formatDateFr } from "@/lib/format";
import { decouper, type OpDoc } from "@/lib/hors-ligne/logique";
import {
  oublierRefusee,
  renvoyerRefusee,
  useRefusees,
} from "@/services/file-envoi";

/** Nom des collections pour l'affichage */
const COLLECTIONS: Record<string, string> = {
  reports: "Document",
  workOrders: "Bon de travaux",
  expenses: "Dépense",
  commandes: "Commande",
  evenements: "Événement",
  contacts: "Fiche de l'annuaire",
  absences: "Absence",
  relances: "Relance",
};

/** Écran où ouvrir le document concerné, s'il y en a un */
function lien(o: OpDoc): Href | null {
  const { collection, id } = decouper(o.chemin);
  if (collection === "reports") return `/document/${id}`;
  if (collection === "workOrders") return `/bon/${id}`;
  if (collection === "contacts") return `/contact/${id}`;
  return null;
}

/** Champs texte de la modification (ce qu'on risquerait de perdre) */
function textes(o: OpDoc): [string, string][] {
  return Object.entries(o.data ?? {}).flatMap(([k, v]) =>
    typeof v === "string" &&
    v.trim() &&
    !["numeroBon", "updatedBy", "createdBy", "authorId"].includes(k)
      ? [[k, v] as [string, string]]
      : [],
  );
}

function Refusee({ o }: { o: OpDoc }) {
  const { colors } = useDesign();
  const { collection } = decouper(o.chemin);
  const t = textes(o);
  const ouvrir = lien(o);
  return (
    <Card style={styles.carte} accent="warning">
      <Text style={[styles.titre, { color: colors.text }]}>
        {COLLECTIONS[collection] ?? collection}
      </Text>
      <Text style={[styles.meta, { color: colors.textSecondary }]}>
        {`Modifié le ${formatDateFr(o.cree)}`}
      </Text>
      {t.length ? (
        t.map(([k, v]) => (
          <View key={k} style={styles.champ}>
            <Text style={[styles.meta, { color: colors.textSecondary }]}>
              {libelles([k])}
            </Text>
            <Text selectable style={[styles.valeur, { color: colors.text }]}>
              {v}
            </Text>
          </View>
        ))
      ) : (
        <Text style={[styles.meta, { color: colors.textSecondary }]}>
          Changement sans texte (lignes, photos, signature…)
        </Text>
      )}
      <Button title="Réessayer l'envoi" onPress={() => renvoyerRefusee(o.id)} fullWidth />
      {ouvrir ? (
        <Button
          title="Ouvrir"
          variant="secondary"
          onPress={() => router.push(ouvrir)}
          fullWidth
        />
      ) : null}
      <Button
        title="Effacer"
        variant="secondary"
        onPress={() => oublierRefusee(o.id)}
        fullWidth
      />
    </Card>
  );
}

export default function ModificationsRefuseesScreen() {
  const { colors } = useDesign();
  const refusees = useRefusees();
  return (
    <Screen testID="modifications-refusees">
      <Stack.Screen options={{ title: "Modifications refusées" }} />
      <Text style={[styles.aide, { color: colors.textSecondary }]}>
        Le serveur a refusé ces modifications (droits ou données). Rien n&apos;est
        perdu : elles restent gardées sur ce téléphone jusqu&apos;à ce que vous
        les renvoyiez ou les effaciez.
      </Text>
      {refusees.length ? (
        [...refusees].reverse().map((o) => <Refusee key={o.id} o={o} />)
      ) : (
        <Card>
          <Text style={{ color: colors.text, fontSize: Type.body }}>
            Aucune modification refusée.
          </Text>
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  carte: { gap: Spacing.two },
  titre: { fontSize: Type.body, fontWeight: "600" },
  meta: { fontSize: Type.small },
  champ: { gap: Spacing.half },
  valeur: { fontSize: Type.body },
  aide: { fontSize: Type.small },
});
