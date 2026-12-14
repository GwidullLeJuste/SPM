/**
 * Documents : bons de travaux (BT), attestations, devis et factures.
 * Attestations et devis se créent depuis un rendez-vous de l'agenda (ou, pour un devis, une fiche de l'annuaire).
 */
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Icons } from "@/components/ui/icon";
import { ListGroup, ListRow } from "@/components/ui/list-row";
import { Screen } from "@/components/ui/screen";
import { SearchField } from "@/components/ui/search-field";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { CommandesContenu } from "@/components/commandes-liste";
import { useAuth } from "@/hooks/use-auth";
import {
  useAllWorkOrders,
  useExpenses,
  useRelances,
  useReports,
  useUsers,
} from "@/hooks/use-collection";
import { filtrerBons } from "@/lib/bons-recherche";
import { scanAuto } from "@/lib/scan-facture";
import { useDesign } from "@/hooks/use-design";
import { useIsDesktop } from "@/hooks/use-layout-format";
import { normalizeSearch } from "@/lib/annuaire";
import { CATEGORIE_LABELS, dettesParOuvrier, montantDu } from "@/lib/factures";
import { todayIso } from "@/lib/dates";
import { showToast } from "@/lib/toast";
import { updateExpense } from "@/services/expenses";
import { demanderRemboursement, retirerRelance } from "@/services/relances";
import { PastilleRemboursement } from "@/components/pastille-remboursement";
import {
  formatDateCourteFr,
  formatDateShortFr,
  formatEuro,
} from "@/lib/format";
import { canSeePrices, isEditorRole } from "@/lib/permissions";
import { Card } from "@/components/ui/card";
import { BoutonPdf } from "@/components/bouton-pdf";
import { LigneBon } from "@/components/ligne-bon";
import { AvecBailleur } from "@/components/bulle-bailleur";
import { AvatarTech } from "@/components/avatar-tech";
import { StatutIcone } from "@/components/statut-icone";
import { ActionsDocument, LIGNE_DOCUMENT } from "@/components/actions-document";
import { ETATS_BON, statutBon, statutFactureVisuel } from "@/lib/statut-visuel";
import { exportBon } from "@/lib/export-bon";
import { SectionTitle } from "@/components/ui/section-title";
import { SectionRepliable } from "@/components/ui/section-repliable";
import { cleMois, parMois } from "@/lib/par-mois";
import { Select } from "@/components/ui/select";
import type { Report, ReportType, WorkOrder } from "@/types/models";

type Onglet = ReportType | "facture" | "bt" | "commande";

/** Valeur « toutes les périodes » */
const TOUTES = "__toutes__";
const dateEnvoi = (r: Report) => r.envoyeLe ?? r.updatedAt;

export default function Documents() {
  const { colors } = useDesign();
  const desktop = useIsDesktop();
  const { user, role } = useAuth();
  const { data: userList } = useUsers();
  const equipe = useMemo(() => {
    const m = new Map((userList ?? []).map((u) => [u.uid, u]));
    if (user && !m.has(user.uid)) m.set(user.uid, user);
    return m;
  }, [userList, user]);
  const { onglet: ongletDemande } = useLocalSearchParams<{ onglet?: string }>();
  const [onglet, setOnglet] = useState<Onglet>(
    ongletDemande === "facture" ? "facture" : "attestation",
  );
  // Ouvert depuis l'accueil (remboursement demandé) : onglet des factures
  const [ongletVu, setOngletVu] = useState(ongletDemande);
  if (ongletDemande !== ongletVu) {
    setOngletVu(ongletDemande);
    if (ongletDemande === "facture") setOnglet("facture");
  }
  const [q, setQ] = useState("");
  const [periode, setPeriode] = useState(TOUTES);
  const { data: reports } = useReports(
    onglet === "facture" || onglet === "bt" || onglet === "commande"
      ? { type: "attestation" }
      : { type: onglet },
  );

  const list = useMemo(() => {
    const words = normalizeSearch(q).split(/\s+/).filter(Boolean);
    return (reports ?? [])
      .filter((r) => {
        if (!words.length) return true;
        const t = normalizeSearch(
          r.numeroBon,
          r.residence,
          r.adresse?.ville,
          r.adresse?.rue,
          r.locataire?.nom,
          r.bailleur,
          r.intervenant?.nom,
        );
        return words.every((w) => t.includes(w));
      })
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }, [reports, q]);
  /** Envoyés : un seul groupe, le plus récent d'abord, filtré par période */
  const envoyes = useMemo(
    () =>
      list
        .filter((r) => r.status === "envoye")
        .sort((a, b) => dateEnvoi(b) - dateEnvoi(a)),
    [list],
  );
  const moisEnvoyes = useMemo(() => parMois(envoyes, dateEnvoi), [envoyes]);

  return (
    <Screen testID="documents">
      <SegmentedControl
        options={[
          { value: "attestation", label: desktop ? "Attestations" : "Att." },
          { value: "devis", label: "Devis" },
          { value: "bt", label: "BT" },
          { value: "facture", label: desktop ? "Factures" : "Fact." },
          { value: "commande", label: desktop ? "Commandes" : "Cmd." },
        ]}
        value={onglet}
        onChange={(o) => {
          setOnglet(o);
          setPeriode(TOUTES);
        }}
        testID="onglet-documents"
      />
      {onglet === "commande" ? (
        <CommandesContenu />
      ) : onglet === "bt" ? (
        <Bons q={q} setQ={setQ} />
      ) : onglet === "facture" ? (
        <Factures q={q} setQ={setQ} />
      ) : (
        <>
          <Button
            title={
              onglet === "devis" ? "Nouveau devis" : "Nouvelle attestation"
            }
            icon={Icons.add}
            onPress={() =>
              router.push({
                pathname: "/document/nouveau",
                params: { type: onglet },
              })
            }
            testID="nouveau-document-btn"
          />
          <SearchField
            value={q}
            onChangeText={setQ}
            placeholder="Locataire, résidence, n° de bon…"
            onClear={() => setQ("")}
          />
          {!reports ? <ActivityIndicator color={colors.primary} /> : null}
          {reports && !list.length ? (
            <EmptyState
              icon={Icons.documents}
              title={onglet === "devis" ? "Aucun devis" : "Aucune attestation"}
              message={
                q
                  ? "Aucun résultat pour cette recherche."
                  : "Créez-en une depuis un rendez-vous de l’agenda."
              }
            />
          ) : null}
          {[
            {
              titre: "Brouillons",
              items: list.filter((r) => r.status === "brouillon"),
              id: "brouillons",
              tone: "warning" as const,
            },
            {
              titre: "À envoyer",
              items: list.filter((r) => r.status === "finalise"),
              id: "a-envoyer",
              tone: "primary" as const,
            },
            {
              titre: "Envoyés",
              items: envoyes.filter(
                (r) => periode === TOUTES || cleMois(dateEnvoi(r)) === periode,
              ),
              total: envoyes.length,
              id: "envoyes",
              tone: "success" as const,
            },
          ].map(
            ({
              titre,
              items,
              id,
              tone,
              total,
            }: {
              titre: string;
              items: Report[];
              id: string;
              tone: "warning" | "primary" | "success";
              total?: number;
            }) =>
              (total ?? items.length) ? (
                // Repliées au départ ; une recherche ouvre tout
                <SectionRepliable
                  key={`${id}-${q ? "r" : ""}`}
                  title={titre}
                  count={total ?? items.length}
                  tone={tone}
                  initialOpen={!!q.trim()}
                  resume={items
                    .slice(0, 3)
                    .map((r) => r.locataire?.nom || r.residence)
                    .filter(Boolean)
                    .join(" · ")}
                  testID={`groupe-${id}`}
                >
                  {id === "envoyes" ? (
                    <Select
                      label="Période"
                      value={periode}
                      options={[
                        {
                          value: TOUTES,
                          label: `Toutes les périodes (${envoyes.length})`,
                        },
                        ...moisEnvoyes.map((g) => ({
                          value: g.key,
                          label: `${g.label} (${g.items.length})`,
                        })),
                      ]}
                      onChange={setPeriode}
                      testID="periode-envoyes"
                    />
                  ) : null}
                  <ListGroup>
                    {items.map((r, i) => (
                      <ListRow
                        key={r.id}
                        left={
                          <AvecBailleur
                            bailleur={r.bailleur}
                            testID={`bailleur-${r.id}`}
                            left={
                              <AvatarTech
                                assignedTo={
                                  r.intervenant?.uid ? [r.intervenant.uid] : []
                                }
                                users={equipe}
                                testID={`tech-${r.id}`}
                              />
                            }
                          />
                        }
                        title={
                          r.locataire?.nom ||
                          r.residence ||
                          r.adresse?.rue ||
                          "Sans nom"
                        }
                        subtitle={[
                          formatDateShortFr(r.dateIntervention),
                          r.numeroBon ? libelleBon(r.numeroBon) : "",
                          r.residence && r.locataire?.nom ? r.residence : "",
                          r.type === "devis" && r.totalHT && canSeePrices(role)
                            ? `${formatEuro(r.totalHT)} HT`
                            : (r.intervenant?.nom ?? ""),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                        // PDF seulement pour les documents finalisés, jamais les brouillons
                        {...LIGNE_DOCUMENT}
                        right={
                          <ActionsDocument
                            report={r}
                            testID={`statut-${r.id}`}
                          />
                        }
                        separator={i < items.length - 1}
                        onPress={() => router.push(`/document/${r.id}`)}
                        testID={`doc-${r.id}`}
                      />
                    ))}
                  </ListGroup>
                </SectionRepliable>
              ) : null,
          )}
        </>
      )}
    </Screen>
  );
}

function Factures({ q, setQ }: { q: string; setQ: (v: string) => void }) {
  const { colors } = useDesign();
  const { user, role } = useAuth();
  const gestion = isEditorRole(role);
  const [qui, setQui] = useState<string | null>(null);
  // L'ouvrier ne voit que les siennes ; patron et secrétaires voient tout
  const { data: all } = useExpenses(gestion ? null : user?.uid, !!user);
  const dettes = useMemo(() => dettesParOuvrier(all ?? []), [all]);
  const { data: relances } = useRelances(user?.uid, gestion);
  const relanceDe = (uid: string | undefined) =>
    (relances ?? []).find((r) => r.authorId === uid) ?? null;
  const list = useMemo(() => {
    const words = normalizeSearch(q).split(/\s+/).filter(Boolean);
    return (all ?? []).filter((e) => {
      if (qui && (e.authorId !== qui || !montantDu(e))) return false;
      if (!words.length) return true;
      const t = normalizeSearch(
        e.fournisseur,
        e.authorName,
        CATEGORIE_LABELS[e.categorie],
        e.numeroBon,
        e.notes,
      );
      return words.every((w) => t.includes(w));
    });
  }, [all, q, qui]);
  const [periodeF, setPeriodeF] = useState(TOUTES);
  const [limiteF, setLimiteF] = useState(PAGE_LIGNES);
  const visiblesF = useMemo(
    () =>
      periodeF === TOUTES
        ? list
        : list.filter((e) => cleMois(e.date) === periodeF),
    [list, periodeF],
  );
  const moi = dettes.find((d) => d.authorId === user?.uid);

  return (
    <>
      <Button
        title={scanAuto ? "Scanner une facture" : "Ajouter une facture"}
        icon={Icons.camera}
        onPress={() =>
          router.push({
            pathname: "/facture/nouvelle",
            params: scanAuto ? { scan: "1" } : {},
          })
        }
        testID="ajouter-facture"
      />
      {gestion ? (
        dettes.length ? (
          <Card testID="a-rembourser">
            <SectionTitle title="À rembourser aux ouvriers" />
            <ListGroup>
              {dettes.map((d, i) => (
                <ListRow
                  key={d.authorId}
                  icon={Icons.person}
                  title={`${d.nom} · ${formatEuro(d.total)}`}
                  subtitle={`${d.nombre} facture${d.nombre > 1 ? "s" : ""} payée${d.nombre > 1 ? "s" : ""} de sa poche${relanceDe(d.authorId) ? ` · remboursement demandé le ${formatDateShortFr(relanceDe(d.authorId)!.demandeLe)}` : ""}${qui === d.authorId ? " · affichées" : ""}`}
                  right={
                    relanceDe(d.authorId) ? (
                      <Badge label="Demandé" tone="danger" />
                    ) : undefined
                  }
                  chevron
                  separator={i < dettes.length - 1}
                  onPress={() => setQui(qui === d.authorId ? null : d.authorId)}
                  testID={`dette-${d.authorId}`}
                />
              ))}
            </ListGroup>
            {qui && dettes.some((d) => d.authorId === qui) ? (
              <Button
                title={`Tout marquer remboursé (${formatEuro(dettes.find((d) => d.authorId === qui)!.total)})`}
                icon={Icons.check}
                onPress={async () => {
                  const aPayer = (all ?? []).filter(
                    (e) => e.authorId === qui && montantDu(e),
                  );
                  try {
                    await Promise.all(
                      aPayer.map((e) =>
                        updateExpense(e.id, {
                          status: "rembourse",
                          rembourseLe: todayIso(),
                          rembourseParId: user?.uid,
                        }),
                      ),
                    );
                    if (qui && relanceDe(qui))
                      await retirerRelance(qui).catch(() => undefined);
                    showToast("Remboursement enregistré");
                    setQui(null);
                  } catch {
                    showToast("Le remboursement n'a pas pu être enregistré.");
                  }
                }}
                testID="tout-rembourser"
              />
            ) : (
              <Text style={{ color: colors.textSecondary }}>
                Touchez un ouvrier pour voir ses factures et tout marquer
                remboursé.
              </Text>
            )}
          </Card>
        ) : null
      ) : moi ? (
        <Card testID="on-me-doit">
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <View style={{ flex: 1 }}>
              <SectionTitle title={`On vous doit ${formatEuro(moi.total)}`} />
            </View>
            <PastilleRemboursement
              relance={relanceDe(user?.uid)}
              onPress={async () => {
                try {
                  await demanderRemboursement(
                    user?.displayName ?? "Technicien",
                    moi.total,
                    moi.nombre,
                  );
                  showToast("Demande envoyée au patron et aux secrétaires");
                } catch {
                  showToast("La demande n'a pas pu être envoyée.");
                }
              }}
            />
          </View>
        </Card>
      ) : null}
      <SearchField
        value={q}
        onChangeText={setQ}
        placeholder="Fournisseur, ouvrier, type…"
        onClear={() => setQ("")}
      />
      {!all ? <ActivityIndicator /> : null}
      {all && !list.length ? (
        <EmptyState
          icon={Icons.documents}
          title="Aucune facture"
          message="Scannez ou importez une facture fournisseur ou d'essence."
        />
      ) : null}
      {all && list.length ? (
        <MenuPeriode
          items={list}
          date={(e) => e.date}
          value={periodeF}
          onChange={(v) => {
            setPeriodeF(v);
            setLimiteF(PAGE_LIGNES);
          }}
          testID="periode-factures"
        />
      ) : null}
      {visiblesF.length ? (
        <Text style={{ color: colors.textSecondary, fontSize: 13 }}>
          {`${visiblesF.length} facture${visiblesF.length > 1 ? "s" : ""} · ${formatEuro(visiblesF.reduce((t, e) => t + e.montantTTC, 0))} TTC`}
        </Text>
      ) : null}
      <ListGroup>
        {visiblesF.slice(0, limiteF).map((e, i, arr) => {
          const du = montantDu(e);
          return (
            <ListRow
              key={e.id}
              icon={
                e.categorie === "carburant" ? Icons.navigate : Icons.documents
              }
              title={`${e.fournisseur} · ${formatEuro(e.montantTTC)}`}
              subtitle={[
                formatDateShortFr(e.date),
                CATEGORIE_LABELS[e.categorie],
                gestion ? e.authorName : "",
                du ? `À rembourser ${formatEuro(du)}` : "",
              ]
                .filter(Boolean)
                .join(" · ")}
              right={
                <StatutIcone
                  statut={statutFactureVisuel(e.status)}
                  etroit
                  testID={`statut-facture-${e.id}`}
                />
              }
              // Pastille d'état collée au bord droit, comme pour les documents
              chevron={false}
              style={{ gap: 10, paddingRight: 10 }}
              separator={i < arr.length - 1}
              onPress={() => router.push(`/facture/${e.id}`)}
              testID={`facture-${e.id}`}
            />
          );
        })}
      </ListGroup>
      {visiblesF.length > limiteF ? (
        <Button
          title={`Afficher plus (${visiblesF.length - limiteF} restantes)`}
          variant="secondary"
          onPress={() => setLimiteF(limiteF + PAGE_LIGNES)}
        />
      ) : null}
    </>
  );
}

/** Menu « Période » : toutes les périodes, puis chaque mois (du plus récent au plus ancien). */
function MenuPeriode<T>({
  items,
  date,
  value,
  onChange,
  testID,
}: {
  items: readonly T[];
  date: (t: T) => string | number | null | undefined;
  value: string;
  onChange: (v: string) => void;
  testID: string;
}) {
  const mois = parMois(items, date);
  return (
    <Select
      label="Période"
      value={value}
      options={[
        { value: TOUTES, label: `Toutes les périodes (${items.length})` },
        ...mois.map((g) => ({
          value: g.key,
          label: `${g.label} (${g.items.length})`,
        })),
      ]}
      onChange={onChange}
      testID={testID}
    />
  );
}

/** Nombre de lignes affichées avant « Afficher plus » */
const PAGE_LIGNES = 50;

/** « BT 123 », sans doubler le préfixe quand le n° commence déjà par BT. */
const libelleBon = (n: string) =>
  !n.trim() ? "Sans n°" : /^bt\b/i.test(n.trim()) ? n.trim() : `BT ${n.trim()}`;

/** Tous les bons de travaux, du plus récent au plus ancien, avec recherche. */
function Bons({ q, setQ }: { q: string; setQ: (v: string) => void }) {
  const { colors } = useDesign();
  const { data: bons } = useAllWorkOrders();
  const { user, role } = useAuth();
  const { data: users } = useUsers();
  const equipe = useMemo(() => {
    const m = new Map((users ?? []).map((u) => [u.uid, u]));
    if (user && !m.has(user.uid)) m.set(user.uid, user);
    return m;
  }, [users, user]);
  const nomDe = useMemo(
    () => new Map([...equipe.values()].map((u) => [u.uid, u.displayName])),
    [equipe],
  );
  const list = useMemo(() => filtrerBons(bons ?? [], q), [bons, q]);
  const [periode, setPeriode] = useState(TOUTES);
  const [limite, setLimite] = useState(PAGE_LIGNES);
  const [etat, setEtat] = useState<string>(TOUTES);
  const duMois = useMemo(
    () =>
      periode === TOUTES
        ? list
        : list.filter((w) => cleMois(w.dateEmission) === periode),
    [list, periode],
  );
  // Nombre de bons par état (sur la période choisie) : seuls les états présents sont proposés
  const parEtat = useMemo(() => {
    const n = new Map<string, number>();
    for (const w of duMois) n.set(w.status, (n.get(w.status) ?? 0) + 1);
    return ETATS_BON.filter((e) => n.has(e) || e === etat).map((e) => ({
      value: e,
      label: statutBon(e).libelle,
      count: n.get(e) ?? 0,
    }));
  }, [duMois, etat]);
  const visibles = useMemo(
    () => (etat === TOUTES ? duMois : duMois.filter((w) => w.status === etat)),
    [duMois, etat],
  );

  return (
    <>
      <Button
        title="Ajouter un bon"
        icon={Icons.add}
        onPress={() => router.push("/bon/nouveau")}
        testID="ajouter-bon"
      />
      <SearchField
        value={q}
        onChangeText={setQ}
        placeholder="N° de bon, locataire, tél., résidence, adresse, objet…"
        onClear={() => setQ("")}
      />
      {!bons ? <ActivityIndicator color={colors.primary} /> : null}
      {bons ? (
        <Text
          style={{ color: colors.textSecondary, fontSize: 13 }}
          testID="bt-compte"
        >
          {q.trim()
            ? `${list.length} bon${list.length > 1 ? "s" : ""} trouvé${list.length > 1 ? "s" : ""} sur ${bons.length}`
            : `${bons.length} bon${bons.length > 1 ? "s" : ""} de travaux`}
        </Text>
      ) : null}
      {bons && !list.length ? (
        <EmptyState
          icon={Icons.documents}
          title="Aucun bon"
          message={
            q
              ? "Aucun résultat pour cette recherche."
              : "Les bons ajoutés apparaîtront ici."
          }
        />
      ) : null}
      {bons && list.length ? (
        <MenuPeriode
          items={list}
          date={(w) => w.dateEmission}
          value={periode}
          onChange={(v) => {
            setPeriode(v);
            setLimite(PAGE_LIGNES);
          }}
          testID="periode-bt"
        />
      ) : null}
      {bons && list.length ? (
        <Select
          label="État"
          value={etat}
          options={[
            { value: TOUTES, label: `Tous les états (${duMois.length})` },
            ...parEtat.map((e) => ({
              value: e.value,
              label: `${e.label} (${e.count})`,
            })),
          ]}
          onChange={(v) => {
            setEtat(v);
            setLimite(PAGE_LIGNES);
          }}
          testID="etat-bt"
        />
      ) : null}
      <ListGroup>
        {visibles.slice(0, limite).map((w) => (
          <LigneBon
            key={w.id}
            wo={w}
            left={
              <AvatarTech
                assignedTo={w.assignedTo}
                users={equipe}
                testID={`tech-${w.id}`}
              />
            }
            infos={[formatDateCourteFr(w.dateEmission), w.bailleur]
              .filter(Boolean)
              .join(" · ")}
            right={
              // PDF au-dessus de l'état : la colonne de droite reste étroite, le texte garde la place
              <View style={{ alignItems: "center", gap: 6 }}>
                <BoutonPdf
                  label="PDF du bon, afficher et partager"
                  onExport={() =>
                    exportBon(w, {
                      noms: w.assignedTo
                        .map((u) => nomDe.get(u))
                        .filter((n): n is string => !!n),
                    })
                  }
                  size={34}
                  testID={`pdf-bt-${w.id}`}
                />
                <StatutIcone
                  statut={statutBon(w.status)}
                  etroit
                  testID={`statut-bt-${w.id}`}
                />
              </View>
            }
            chevron={false}
            onPress={() =>
              router.push({ pathname: "/bon/[id]", params: { id: w.id } })
            }
            testID={`bt-${w.id}`}
          />
        ))}
      </ListGroup>
      {visibles.length > limite ? (
        <Button
          title={`Afficher plus (${visibles.length - limite} restants)`}
          variant="secondary"
          onPress={() => setLimite(limite + PAGE_LIGNES)}
        />
      ) : null}
    </>
  );
}

/** Page qui plante : message de l'erreur au lieu d'une page blanche */
export { ErreurEcran as ErrorBoundary } from "@/components/erreur-ecran";
