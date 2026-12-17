/**
 * Changements refusés par le serveur (droits, document clôturé ou supprimé), tous documents
 * confondus : gardés sur ce téléphone pour ne rien perdre. Une carte par changement, en mots
 * simples : de quoi il s'agit, ce qui n'a pas été enregistré, quand, pourquoi. On peut les
 * renvoyer (droits corrigés entre-temps), ouvrir le document, ou les effacer après les avoir
 * lus ou recopiés.
 */
import { Stack, router, type Href } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Icon, Icons, type IconName } from "@/components/ui/icon";
import { Screen } from "@/components/ui/screen";
import { Spacing, Type } from "@/constants/theme";
import { useExpense, useReport, useWorkOrder } from "@/hooks/use-collection";
import { useDesign } from "@/hooks/use-design";
import { libelles } from "@/lib/conflits";
import {
  formatDateShortFr,
  formatEuro,
  formatTime,
  STATUS_LABELS,
} from "@/lib/format";
import { decouper, type OpDoc } from "@/lib/hors-ligne/logique";
import {
  oublierRefusee,
  renvoyerRefusee,
  useRefusees,
} from "@/services/file-envoi";
import type { WorkOrderStatus } from "@/types/models";

/** Champs techniques jamais montrés */
const CACHES = new Set([
  "updatedAt",
  "updatedBy",
  "createdAt",
  "createdBy",
  "authorId",
  "numeroBon",
  "totalHT",
  "totalTTC",
]);

/** Pourquoi c'est refusé, en mots simples (le serveur ne donne pas le détail) */
const POURQUOI =
  "Le serveur ne l'a pas accepté : soit votre compte n'a pas le droit de faire ce changement, soit le document a été clôturé ou supprimé entre-temps.";

/** Écran où ouvrir ce qui a été modifié, s'il y en a un */
function lien(o: OpDoc): Href | null {
  const { collection, id } = decouper(o.chemin);
  if (collection === "reports") return `/document/${id}`;
  if (collection === "workOrders") return `/bon/${id}`;
  if (collection === "contacts") return `/contact/${id}`;
  if (collection === "expenses") return `/facture/${id}`;
  return null;
}

const majuscule = (t: string) => `${t.charAt(0).toUpperCase()}${t.slice(1)}`;

/** Ce qui a changé, une phrase par champ (« Statut passé à « Terminé » ») ; textes en entier */
function changements(o: OpDoc): string[] {
  const d = o.data ?? {};
  return Object.entries(d).flatMap(([k, v]): string[] => {
    if (CACHES.has(k) || k === "du" || k === "fournisseur") return [];
    if (k === "status" && typeof v === "string")
      return [`Statut passé à « ${STATUS_LABELS[v as WorkOrderStatus] ?? v} »`];
    if (k === "lignes" && Array.isArray(v))
      return [
        `Lignes / codes BPU modifiés (${v.length} ligne${v.length > 1 ? "s" : ""})`,
      ];
    if (k === "montantTTC" && typeof v === "number")
      return [`Montant : ${formatEuro(v)} TTC`];
    if (k === "au" && typeof v === "string")
      return [
        typeof d.du === "string"
          ? `Dates : du ${formatDateShortFr(d.du)} au ${formatDateShortFr(v)}`
          : `Fin le ${formatDateShortFr(v)}`,
      ];
    if (typeof v === "string" && v.trim())
      return [`${majuscule(libelles([k]))} : « ${v.trim()} »`];
    return [`${majuscule(libelles([k]))} modifié`];
  });
}

/** « aujourd'hui à 14:32 », « hier à 09:10 », « le 12/12/2026 à 16:05 » */
function quand(ms: number): string {
  const jour = (t: number) => new Date(t).setHours(0, 0, 0, 0);
  const ecart = Math.round((jour(Date.now()) - jour(ms)) / 86_400_000);
  const h = formatTime(ms);
  if (ecart === 0) return `aujourd'hui à ${h}`;
  if (ecart === 1) return `hier à ${h}`;
  return `le ${formatDateShortFr(ms)} à ${h}`;
}

type Sujet = { titre: string; detail: string; icone: IconName };

const logement = (nom?: string | null, residence?: string | null) =>
  [nom ? `Logement ${nom}` : "", residence ?? ""].filter(Boolean).join(" · ");

/** De quoi il s'agit : « Bon BT 2026 140053 », « Logement Dupont · Les Pins » */
function useSujet(o: OpDoc): Sujet {
  const { collection, id } = decouper(o.chemin);
  const { data: bon } = useWorkOrder(collection === "workOrders" ? id : null);
  const { data: doc } = useReport(collection === "reports" ? id : null);
  const { data: facture } = useExpense(collection === "expenses" ? id : null);
  if (collection === "workOrders")
    return {
      titre: bon?.numeroBon ? `Bon ${bon.numeroBon.trim()}` : "Bon de travaux",
      detail: logement(bon?.locataire?.nom, bon?.residence),
      icone: Icons.documents,
    };
  if (collection === "reports") {
    const genre = doc?.type === "devis" ? "Devis" : "Attestation";
    return {
      titre: doc?.numeroBon ? `${genre} du bon ${doc.numeroBon.trim()}` : genre,
      detail: logement(doc?.locataire?.nom, doc?.residence),
      icone: Icons.rediger,
    };
  }
  if (collection === "expenses")
    return {
      titre: facture?.fournisseur
        ? `Facture ${facture.fournisseur}`
        : "Facture",
      detail: facture ? `Ticket du ${formatDateShortFr(facture.date)}` : "",
      icone: Icons.euro,
    };
  const noms: Record<string, string> = {
    absences: "Absence",
    commandes: "Commande de matériel",
    evenements: "Rendez-vous de l'agenda",
    contacts: "Fiche de l'annuaire",
    relances: "Demande de remboursement",
  };
  return {
    titre: noms[collection] ?? "Document",
    detail: "",
    icone: collection === "absences" ? Icons.conges : Icons.documents,
  };
}

function Refusee({ o, index }: { o: OpDoc; index: number }) {
  const { colors } = useDesign();
  const sujet = useSujet(o);
  const ch = changements(o);
  const ouvrir = lien(o);
  return (
    <Card style={styles.carte} accent="warning" index={index}>
      <View style={styles.entete}>
        <Icon name={sujet.icone} size={22} color={colors.warning} />
        <View style={styles.flex}>
          <Text style={[styles.titre, { color: colors.text }]}>
            {sujet.titre}
          </Text>
          {sujet.detail ? (
            <Text style={[styles.detail, { color: colors.textSecondary }]}>
              {sujet.detail}
            </Text>
          ) : null}
        </View>
      </View>

      <View style={styles.bloc}>
        <Text style={[styles.etiquette, { color: colors.textSecondary }]}>
          {`Pas enregistré (${quand(o.cree)})`}
        </Text>
        {(ch.length ? ch : ["Changement sans texte (photos, signature…)"]).map(
          (t) => (
            <Text
              key={t}
              selectable
              style={[styles.valeur, { color: colors.text }]}
            >
              {`• ${t}`}
            </Text>
          ),
        )}
      </View>

      <View style={styles.bloc}>
        <Text style={[styles.etiquette, { color: colors.textSecondary }]}>
          Pourquoi
        </Text>
        <Text style={[styles.detail, { color: colors.text }]}>{POURQUOI}</Text>
      </View>

      <Button
        title="Réessayer l'envoi"
        icon={Icons.envoye}
        onPress={() => renvoyerRefusee(o.id)}
        fullWidth
      />
      <View style={styles.ligne}>
        {ouvrir ? (
          <Button
            title="Ouvrir"
            variant="secondary"
            size="medium"
            onPress={() => router.push(ouvrir)}
            style={styles.flex}
          />
        ) : null}
        <Button
          title="Effacer"
          variant="secondary"
          size="medium"
          onPress={() => oublierRefusee(o.id)}
          style={styles.flex}
        />
      </View>
    </Card>
  );
}

export default function ModificationsRefuseesScreen() {
  const { colors } = useDesign();
  const refusees = useRefusees();
  const n = refusees.length;
  const s = n > 1 ? "s" : "";
  return (
    <Screen testID="modifications-refusees">
      <Stack.Screen options={{ title: "Pas enregistré" }} />
      <Card>
        <Text style={[styles.titre, { color: colors.text }]}>
          {n ? `${n} changement${s} pas enregistré${s}` : "Tout est enregistré"}
        </Text>
        <Text style={[styles.detail, { color: colors.textSecondary }]}>
          {n
            ? "Rien n'est perdu : ils restent sur ce téléphone. Ouvrez le document pour vérifier, appelez le bureau si besoin, puis touchez « Réessayer l'envoi ». N'effacez qu'après avoir recopié ce qu'il faut."
            : "Aucun changement en attente sur ce téléphone."}
        </Text>
      </Card>
      {[...refusees].reverse().map((o, i) => (
        <Refusee key={o.id} o={o} index={i} />
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  carte: { gap: Spacing.three },
  entete: { flexDirection: "row", gap: Spacing.two, alignItems: "flex-start" },
  titre: { fontSize: Type.body, fontWeight: "700" },
  detail: { fontSize: Type.small },
  bloc: { gap: Spacing.half },
  etiquette: {
    fontSize: Type.small,
    fontWeight: "600",
    textTransform: "uppercase",
  },
  valeur: { fontSize: Type.body },
  ligne: { flexDirection: "row", gap: Spacing.two },
});

export { ErreurEcran as ErrorBoundary } from "@/components/erreur-ecran";
