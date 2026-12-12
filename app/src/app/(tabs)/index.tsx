/**
 * Accueil : boutons des choses à faire (bons non intervenus, interventions non faites,
 * attestations et devis non traités, notes de frais), puis sections repliées
 * (retards par ville, rendez-vous du jour, échéances, à planifier).
 * Un technicien ne voit que ses bons et ses documents.
 */
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { Icons } from "@/components/ui/icon";
import { ListGroup, ListRow } from "@/components/ui/list-row";
import { LoadingView } from "@/components/ui/loading-view";
import { Screen } from "@/components/ui/screen";
import { Sheet } from "@/components/ui/sheet";
import { Spacing, Type } from "@/constants/theme";
import { useAuth } from "@/hooks/use-auth";
import { useOpenWorkOrders, useUsers } from "@/hooks/use-collection";
import { useDesign } from "@/hooks/use-design";
import { useIsDesktop } from "@/hooks/use-layout-format";
import { bonRef, locataireLabel, objetCourt } from "@/lib/bonLabels";
import { daysLate, daysUntilDue, isOverdue, toIsoDate } from "@/lib/dates";
import { formatDateLongFr, formatTime } from "@/lib/format";
import { dueSoon, groupOverdueByCity } from "@/lib/overdue";
import type { AppUser, WorkOrder } from "@/types/models";
import { AvatarTech } from "@/components/avatar-tech";
import { BoutonPdf } from "@/components/bouton-pdf";
import { SectionRepliable } from "@/components/ui/section-repliable";
import { useExpenses, useReports } from "@/hooks/use-collection";
import {
  bonsNonIntervenus,
  documentsNonTraites,
  fraisATraiter,
  interventionsNonFaites,
} from "@/lib/accueil";
import { exportAttestation } from "@/lib/export-attestation";
import { exportBon } from "@/lib/export-bon";
import { formatDateFr } from "@/lib/format";
import type { Expense, Report } from "@/types/models";

type ListeId =
  | "bons"
  | "interventions"
  | "attestations"
  | "devis"
  | "frais"
  | "retard"
  | "jour"
  | "planifier";

const LISTE_TITRE: Record<ListeId, string> = {
  bons: "Bons non intervenus",
  interventions: "Interventions non faites",
  attestations: "Attestations non traitées",
  devis: "Devis non traités",
  frais: "Factures à traiter",
  retard: "Bons en retard",
  jour: "Rendez-vous du jour",
  planifier: "Bons à planifier",
};

function openBon(id: string) {
  router.push({ pathname: "/bon/[id]", params: { id } });
}

/** « Résidence · Ville » */
function lieu(wo: WorkOrder): string {
  return [wo.residence, wo.adresse?.ville].filter(Boolean).join(" · ");
}

/** « Locataire · BT 2026 130400 » */
function bonTitle(wo: WorkOrder): string {
  // Parties communes : le nom de la résidence est plus parlant
  return `${wo.locataire?.nom ? locataireLabel(wo) : wo.residence || locataireLabel(wo)} · ${bonRef(wo)}`;
}

/** « Objet court » puis « Résidence · Ville » */
function bonSub(wo: WorkOrder, extra = ""): string {
  return `${objetCourt(wo.objet)}\n${lieu(wo)}${extra}`;
}

function names(wo: WorkOrder, users: Map<string, AppUser>): string {
  return wo.assignedTo
    .map((uid) => users.get(uid)?.displayName.split(" ")[0])
    .filter(Boolean)
    .join(", ");
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n > 1 ? "s" : ""}`;
}

/** Badge d'une ligne de bon : à droite sur ordinateur, en tête du sous-titre sur téléphone */
type Marque = { label: string; tone: "danger" | "warning" | "primary" };

const EUROS = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
});

function Bouton({
  label,
  value,
  tone,
  onPress,
  testID,
}: {
  label: string;
  value: number;
  tone: "danger" | "primary" | "warning";
  onPress: () => void;
  testID?: string;
}) {
  const { colors } = useDesign();
  const desktop = useIsDesktop();
  return (
    <Card
      style={[styles.stat, desktop ? styles.statDesktop : styles.statPhone]}
      accent={value > 0 ? tone : undefined}
      onPress={onPress}
      accessibilityLabel={`${label} : ${value}, voir la liste`}
      testID={testID}
    >
      <Text
        style={[
          styles.statValue,
          { color: value > 0 ? colors[tone] : colors.text },
        ]}
      >
        {value}
      </Text>
      <Text
        style={[styles.statLabel, { color: colors.textSecondary }]}
        numberOfLines={2}
      >
        {label}
      </Text>
    </Card>
  );
}

/** Accueil pour tout le monde ; un technicien n'y voit que ses bons et ses documents. */
export default function AccueilScreen() {
  return <AccueilAdmin />;
}

function AccueilAdmin() {
  const { user, role } = useAuth();
  const { colors } = useDesign();
  const desktop = useIsDesktop();
  const { data, loading, error } = useOpenWorkOrders();
  const { data: userList } = useUsers();
  const { data: reports } = useReports();
  const editeur = role === "admin" || role === "secretaire";
  const { data: expenses } = useExpenses(null, editeur);
  const [ville, setVille] = useState<string | null>(null);
  const [liste, setListe] = useState<ListeId | null>(null);

  const today = new Date();
  const todayIso = toIsoDate(today);
  const technicien = role === "ouvrier";

  const users = useMemo(
    () => new Map((userList ?? []).map((u) => [u.uid, u])),
    [userList],
  );
  /** Équipe pour les pastilles de couleur */
  const equipe = useMemo(
    () =>
      user && !users.has(user.uid) ? new Map(users).set(user.uid, user) : users,
    [users, user],
  );
  const pastille = (wo: WorkOrder) => (
    <AvatarTech
      assignedTo={wo.assignedTo}
      users={equipe}
      testID={`tech-${wo.id}`}
    />
  );
  const pdfBon = (wo: WorkOrder) => (
    <BoutonPdf
      label="PDF du bon, afficher et partager"
      onExport={() =>
        exportBon(wo, {
          noms: wo.assignedTo
            .map((u) => equipe.get(u)?.displayName)
            .filter((n): n is string => !!n),
        })
      }
      testID={`pdf-bt-${wo.id}`}
    />
  );

  const mine = useMemo(() => {
    const all = data ?? [];
    if (!technicien || !user) return all;
    return all.filter((wo) => wo.assignedTo.includes(user.uid));
  }, [data, technicien, user]);

  const overdueGroups = useMemo(
    () => groupOverdueByCity(mine, todayIso),
    [mine, todayIso],
  );
  const overdueCount = overdueGroups.reduce((n, g) => n + g.count, 0);
  const shownGroups = ville
    ? overdueGroups.filter((g) => g.key === ville)
    : overdueGroups;

  const todayRdv = useMemo(
    () =>
      mine
        .filter((wo) => wo.rdv && toIsoDate(wo.rdv.start) === todayIso)
        .sort((a, b) => (a.rdv?.start ?? 0) - (b.rdv?.start ?? 0)),
    [mine, todayIso],
  );
  const soon = useMemo(() => dueSoon(mine, todayIso, 3), [mine, todayIso]);
  const toPlan = useMemo(
    () =>
      mine.filter(
        (wo) =>
          wo.status === "a_planifier" && !wo.rdv && !isOverdue(wo, todayIso),
      ),
    [mine, todayIso],
  );
  const enRetard = useMemo(
    () =>
      mine
        .filter((wo) => isOverdue(wo, todayIso))
        .sort((a, b) => daysLate(b, todayIso) - daysLate(a, todayIso)),
    [mine, todayIso],
  );

  const nonIntervenus = useMemo(
    () => bonsNonIntervenus(mine, todayIso),
    [mine, todayIso],
  );
  const nonFaites = useMemo(() => interventionsNonFaites(mine), [mine]);
  const uidFiltre = technicien ? user?.uid : null;
  const attestations = useMemo(
    () => documentsNonTraites(reports ?? [], "attestation", uidFiltre),
    [reports, uidFiltre],
  );
  const devis = useMemo(
    () => documentsNonTraites(reports ?? [], "devis", uidFiltre),
    [reports, uidFiltre],
  );
  const frais = useMemo(
    () => (editeur ? fraisATraiter(expenses ?? []) : []),
    [expenses, editeur],
  );

  if (loading && !data) return <LoadingView message="Chargement des bons…" />;

  const firstName = user?.displayName?.split(" ")[0];

  /** Ligne d'un bon dans une liste (bouton ou section) */
  const ligneBon = (
    wo: WorkOrder,
    i: number,
    n: number,
    opts: { badge?: Marque | null; avant?: string } = {},
  ) => (
    <ListRow
      key={wo.id}
      left={pastille(wo)}
      title={`${opts.avant ?? ""}${bonTitle(wo)}`}
      subtitle={`${!desktop && opts.badge ? `${opts.badge.label} · ` : ""}${bonSub(wo, technicien ? "" : names(wo, users) ? `\n${names(wo, users)}` : "")}`}
      right={
        <View style={styles.droite}>
          {desktop && opts.badge ? (
            <Badge label={opts.badge.label} tone={opts.badge.tone} />
          ) : null}
          {pdfBon(wo)}
        </View>
      }
      separator={i < n - 1}
      onPress={() => {
        setListe(null);
        openBon(wo.id);
      }}
      testID={`liste-${wo.id}`}
    />
  );

  const badgeBon = (wo: WorkOrder): Marque | null => {
    if (wo.urgence) return { label: "Urgence", tone: "danger" };
    const late = daysLate(wo, todayIso);
    if (late > 0) return { label: `${late} j de retard`, tone: "danger" };
    const d = daysUntilDue(wo, todayIso);
    if (d !== null && d <= 3)
      return {
        label: d === 0 ? "Échéance aujourd'hui" : `Échéance J-${d}`,
        tone: "warning",
      };
    return null;
  };

  const ligneDoc = (r: Report, i: number, n: number) => (
    <ListRow
      key={r.id}
      icon={Icons.documents}
      iconTone={r.type === "devis" ? "warning" : "primary"}
      title={`${r.locataire?.nom || r.residence || (r.type === "devis" ? "Devis" : "Attestation")}${r.numeroBon ? ` · ${r.numeroBon}` : ""}`}
      subtitle={`${objetCourt(r.objet || "")}\nFinalisé le ${new Date(r.updatedAt).toLocaleDateString("fr-FR")}`}
      right={
        <BoutonPdf
          label={`PDF ${r.type === "devis" ? "du devis" : "de l'attestation"}, afficher et partager`}
          onExport={() =>
            exportAttestation(r, { etabliPar: user?.displayName })
          }
          testID={`pdf-${r.id}`}
        />
      }
      separator={i < n - 1}
      onPress={() => {
        setListe(null);
        router.push(`/document/${r.id}`);
      }}
      testID={`liste-${r.id}`}
    />
  );

  const ligneFrais = (e: Expense, i: number, n: number) => (
    <ListRow
      key={e.id}
      icon={Icons.documents}
      title={`${e.fournisseur || "Facture"} · ${EUROS.format(e.montantTTC)}`}
      subtitle={`${e.authorName} · ${formatDateFr(e.date)}`}
      chevron
      separator={i < n - 1}
      onPress={() => {
        setListe(null);
        router.push(`/facture/${e.id}`);
      }}
      testID={`liste-${e.id}`}
    />
  );

  const contenuListe = (id: ListeId) => {
    const vide = (
      <Text style={{ color: colors.textSecondary }}>Rien à traiter.</Text>
    );
    if (id === "attestations" || id === "devis") {
      const l = id === "devis" ? devis : attestations;
      return l.length ? (
        <ListGroup>{l.map((r, i) => ligneDoc(r, i, l.length))}</ListGroup>
      ) : (
        vide
      );
    }
    if (id === "frais")
      return frais.length ? (
        <ListGroup>
          {frais.map((e, i) => ligneFrais(e, i, frais.length))}
        </ListGroup>
      ) : (
        vide
      );
    const bons =
      id === "bons"
        ? nonIntervenus
        : id === "interventions"
          ? nonFaites
          : id === "retard"
            ? enRetard
            : id === "jour"
              ? todayRdv
              : toPlan;
    if (!bons.length) return vide;
    return (
      <ListGroup>
        {bons.map((wo, i) =>
          ligneBon(wo, i, bons.length, {
            badge:
              id === "interventions" && wo.rdv && wo.rdv.start < Date.now()
                ? { label: "Date passée", tone: "danger" }
                : id === "bons" || id === "retard"
                  ? badgeBon(wo)
                  : null,
            avant:
              (id === "interventions" || id === "jour") && wo.rdv
                ? `${id === "jour" ? "" : `${formatDateFr(toIsoDate(wo.rdv.start))} `}${formatTime(wo.rdv.start)} · `
                : "",
          }),
        )}
      </ListGroup>
    );
  };

  return (
    <Screen testID="accueil">
      <View style={[styles.hello, desktop && styles.helloDesktop]}>
        <View style={styles.flex}>
          <Text style={[styles.helloTitle, { color: colors.text }]}>
            {firstName ? `Bonjour ${firstName}` : "Bonjour"}
          </Text>
          <Text style={[styles.helloDate, { color: colors.textSecondary }]}>
            {formatDateLongFr(today)}
          </Text>
        </View>
        <Button
          title="Saisir un bon"
          icon={Icons.add}
          onPress={() => router.push("/bon/nouveau")}
          fullWidth={!desktop}
          testID="nouveau-bon"
        />
      </View>

      {error ? (
        <Card accent="danger">
          <Text style={{ color: colors.danger, fontSize: Type.body }}>
            Impossible de charger les bons : {error.message}
          </Text>
        </Card>
      ) : null}

      <View style={styles.stats}>
        <Bouton
          label="Bons non intervenus"
          value={nonIntervenus.length}
          tone="danger"
          onPress={() => setListe("bons")}
          testID="stat-bons"
        />
        <Bouton
          label="Interventions non faites"
          value={nonFaites.length}
          tone="primary"
          onPress={() => setListe("interventions")}
          testID="stat-interventions"
        />
        <Bouton
          label="Attestations non traitées"
          value={attestations.length}
          tone="warning"
          onPress={() => setListe("attestations")}
          testID="stat-attestations"
        />
        <Bouton
          label="Devis non traités"
          value={devis.length}
          tone="warning"
          onPress={() => setListe("devis")}
          testID="stat-devis"
        />
        {editeur ? (
          <Bouton
            label="Factures à traiter"
            value={frais.length}
            tone="primary"
            onPress={() => setListe("frais")}
            testID="stat-frais"
          />
        ) : null}
      </View>

      <Sheet
        visible={liste !== null}
        onClose={() => setListe(null)}
        title={liste ? LISTE_TITRE[liste] : ""}
      >
        {liste ? contenuListe(liste) : null}
      </Sheet>

      {/* ---------- Sections repliées ---------- */}
      <SectionRepliable
        title="En retard"
        count={overdueCount}
        tone="danger"
        resume={
          overdueCount
            ? overdueGroups.map((g) => `${g.ville} (${g.count})`).join(" · ")
            : "Aucun bon en retard"
        }
        testID="section-retard"
      >
        {overdueCount === 0 ? (
          <Card>
            <ListRow
              icon={Icons.success}
              iconTone="success"
              title="Aucun bon en retard"
              subtitle="Tous les délais d'exécution sont tenus."
            />
          </Card>
        ) : (
          <>
            {overdueGroups.length > 1 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chips}
              >
                <Chip
                  label="Toutes"
                  selected={ville === null}
                  onPress={() => setVille(null)}
                  count={overdueCount}
                  tone="danger"
                />
                {overdueGroups.map((g) => (
                  <Chip
                    key={g.key}
                    label={g.ville}
                    count={g.count}
                    tone="danger"
                    selected={ville === g.key}
                    onPress={() => setVille(ville === g.key ? null : g.key)}
                  />
                ))}
              </ScrollView>
            ) : null}
            {shownGroups.map((g) => (
              <View key={g.key} style={styles.group}>
                <Text
                  style={[styles.city, { color: colors.textSecondary }]}
                  accessibilityRole="header"
                >
                  {g.ville.toUpperCase()} · {plural(g.count, "bon")}
                </Text>
                <ListGroup>
                  {g.items.map((wo, i) =>
                    ligneBon(wo, i, g.items.length, {
                      badge: {
                        label: `${daysLate(wo, todayIso)} j de retard`,
                        tone: "danger",
                      },
                    }),
                  )}
                </ListGroup>
              </View>
            ))}
          </>
        )}
      </SectionRepliable>

      <SectionRepliable
        title="Rendez-vous du jour"
        count={todayRdv.length}
        tone="primary"
        resume={
          todayRdv.length
            ? todayRdv
                .slice(0, 3)
                .map(
                  (w) =>
                    `${formatTime(w.rdv!.start)} ${w.residence || locataireLabel(w)}`,
                )
                .join(" · ")
            : "Aucun rendez-vous aujourd'hui"
        }
        testID="section-jour"
      >
        {todayRdv.length === 0 ? (
          <Card>
            <ListRow
              icon={Icons.calendar}
              title="Aucun rendez-vous aujourd'hui"
            />
          </Card>
        ) : (
          <ListGroup>
            {todayRdv.map((wo, i) =>
              ligneBon(wo, i, todayRdv.length, {
                avant: `${formatTime(wo.rdv!.start)} · `,
              }),
            )}
          </ListGroup>
        )}
        <Button
          title="Ouvrir l'agenda"
          icon={Icons.calendar}
          variant="ghost"
          onPress={() => router.push("/calendrier")}
        />
      </SectionRepliable>

      {soon.length > 0 ? (
        <SectionRepliable
          title="Échéance dans 3 jours"
          count={soon.length}
          tone="warning"
          resume={soon
            .slice(0, 3)
            .map((w) => w.residence || locataireLabel(w))
            .join(" · ")}
          testID="section-echeance"
        >
          <ListGroup>
            {soon.map((wo, i) => {
              const d = daysUntilDue(wo, todayIso) ?? 0;
              return ligneBon(wo, i, soon.length, {
                badge: {
                  label:
                    d === 0
                      ? "Aujourd'hui"
                      : d === 1
                        ? "Demain"
                        : `Dans ${d} j`,
                  tone: "warning",
                },
              });
            })}
          </ListGroup>
        </SectionRepliable>
      ) : null}

      {technicien ? null : (
        <SectionRepliable
          title="À planifier"
          count={toPlan.length}
          resume={
            toPlan.length
              ? `${plural(toPlan.length, "bon")} sans rendez-vous`
              : "Tous les bons ont un rendez-vous"
          }
          testID="section-planifier"
        >
          {toPlan.length === 0 ? (
            <Card>
              <ListRow
                icon={Icons.success}
                iconTone="success"
                title="Tous les bons ont un rendez-vous"
              />
            </Card>
          ) : (
            <ListGroup>
              {toPlan.map((wo, i) => ligneBon(wo, i, toPlan.length))}
            </ListGroup>
          )}
        </SectionRepliable>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hello: { gap: Spacing.three },
  helloDesktop: { flexDirection: "row", alignItems: "center" },
  helloTitle: { fontSize: Type.title, fontWeight: "700" },
  helloDate: {
    fontSize: Type.body,
    marginTop: Spacing.one,
    textTransform: "capitalize",
  },
  stats: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.two },
  stat: {
    paddingVertical: Spacing.three,
    paddingHorizontal: Spacing.two,
    alignItems: "center",
    justifyContent: "center",
  },
  statPhone: { flexBasis: "47%", flexGrow: 1 },
  statDesktop: { flexBasis: 0, flexGrow: 1 },
  droite: { flexDirection: "row", alignItems: "center", gap: Spacing.two },
  statValue: { fontSize: Type.title, fontWeight: "700" },
  statLabel: {
    fontSize: Type.caption,
    marginTop: Spacing.one,
    textAlign: "center",
  },
  chips: { gap: Spacing.two, paddingHorizontal: Spacing.one },
  group: { gap: Spacing.two },
  city: {
    fontSize: Type.caption,
    fontWeight: "700",
    letterSpacing: 0.6,
    paddingHorizontal: Spacing.one,
    marginTop: Spacing.one,
  },
});
