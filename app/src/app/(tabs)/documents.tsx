/**
 * Documents : bons de travaux (BT), attestations, devis et factures.
 * Attestations et devis se créent depuis un rendez-vous de l'agenda (ou, pour un devis, une fiche de l'annuaire).
 */
import { router, useLocalSearchParams } from "expo-router";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  use,
} from "react";

import { BonChoisiContext } from "@/components/bon-choisi";
import { photosSurLaGopro } from "@/components/gopro-attente";
import { AnnuaireEcran } from "@/components/annuaire-ecran";
import {
  ChoixClasseurGrille,
  type ChoixClasseur,
} from "@/components/choix-classeur";
import {
  ActivityIndicator,
  Alert,
  Platform,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Icons } from "@/components/ui/icon";
import { ListGroup, ListRow } from "@/components/ui/list-row";
import { Screen } from "@/components/ui/screen";
import { SearchField } from "@/components/ui/search-field";
import { CommandesContenu } from "@/components/commandes-liste";
import { useAuth } from "@/hooks/use-auth";
import {
  useAllWorkOrders,
  useExpenses,
  useRelances,
  useReports,
  useUsers,
} from "@/hooks/use-collection";
import { reunir, trouveDansArchives } from "@/lib/archives";
import { filtrerBons } from "@/lib/bons-recherche";
import { BoutonArchives } from "@/components/bouton-archives";
import { useArchives } from "@/hooks/use-archives";
import { getArchivesReports, updateReport } from "@/services/reports";
import { getArchivesWorkOrders } from "@/services/workOrders";
import { scanAuto } from "@/lib/scan-facture";
import { useDesign } from "@/hooks/use-design";
import { useLayoutFormat } from "@/hooks/use-layout-format";
import { normalizeSearch } from "@/lib/annuaire";
import {
  CATEGORIE_LABELS,
  dettesParOuvrier,
  estBonLivraison,
  montantDu,
} from "@/lib/factures";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { todayIso } from "@/lib/dates";
import { showToast } from "@/lib/toast";
import { updateExpense } from "@/services/expenses";
import {
  demanderRemboursement,
  RELANCE_DELAI_MS,
  retirerRelance,
} from "@/services/relances";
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
import { AvatarTech } from "@/components/avatar-tech";
import { StatutIcone } from "@/components/statut-icone";
import {
  BarreEnvoi,
  HAUTEUR_BARRE_ENVOI,
} from "@/components/documents-barre-envoi";
import { DocumentLigne, EnteteColonnes } from "@/components/documents-ligne";
import {
  basculer,
  groupesDocuments,
  nbDocuments,
  patchEnvoi,
  type IdGroupe,
} from "@/lib/documents-envoi";
import { OmbreSurFond, Spacing, Type } from "@/constants/theme";
import { ETATS_BON, statutBon, statutFactureVisuel } from "@/lib/statut-visuel";
import { exportBon } from "@/lib/export-bon";
import { SectionTitle } from "@/components/ui/section-title";
import { SectionRepliable } from "@/components/ui/section-repliable";
import { cleMois, parMois } from "@/lib/par-mois";
import { Select } from "@/components/ui/select";
import type { Expense, Report, ReportType } from "@/types/models";

type Onglet = ReportType | "facture" | "bt" | "commande";

/** Valeur « toutes les périodes » */
const TOUTES = "__toutes__";
const dateEnvoi = (r: Report) => r.envoyeLe ?? r.updatedAt;

const CHOIX_VALIDES: readonly string[] = [
  "attestation",
  "devis",
  "facture",
  "commande",
  "annuaire",
];

/**
 * Onglet « Documents » : 5 gros boutons en haut (Attestations, Devis, Factures,
 * Commandes, Annuaire), puis la liste choisie. Les bons ont leur onglet (bons.tsx).
 */
export default function Documents() {
  // Ouvert par un lien (ex. factures depuis l'accueil) : ?onglet=facture, ?onglet=annuaire…
  const { onglet: demande } = useLocalSearchParams<{ onglet?: string }>();
  const voulu = demande && CHOIX_VALIDES.includes(demande) ? demande : null;
  const [choix, setChoix] = useState<ChoixClasseur>(
    (voulu as ChoixClasseur | null) ?? "attestation",
  );
  const [vouluVu, setVouluVu] = useState(voulu);
  if (voulu !== vouluVu) {
    setVouluVu(voulu);
    if (voulu) setChoix(voulu as ChoixClasseur);
  }
  const { colors, fondImage } = useDesign();
  const entete = (
    <>
      <Text
        style={[
          styles.titre,
          { color: colors.surFond },
          fondImage && OmbreSurFond,
        ]}
        accessibilityRole="header"
      >
        Documents
      </Text>
      <ChoixClasseurGrille value={choix} onChange={setChoix} />
    </>
  );
  return choix === "annuaire" ? (
    <AnnuaireEcran entete={entete} />
  ) : (
    <DocumentsEcran entete={entete} onglet={choix} />
  );
}

export function DocumentsEcran({
  entete,
  onglet,
}: {
  entete: ReactNode;
  onglet: Onglet;
}) {
  const { colors } = useDesign();
  const { user, role } = useAuth();
  const { data: userList } = useUsers();
  const equipe = useMemo(() => {
    const m = new Map((userList ?? []).map((u) => [u.uid, u]));
    if (user && !m.has(user.uid)) m.set(user.uid, user);
    return m;
  }, [userList, user]);
  const [q, setQ] = useState("");
  const [periode, setPeriode] = useState(TOUTES);
  // Autre rubrique choisie en haut : toutes les périodes
  const [ongletPeriode, setOngletPeriode] = useState(onglet);
  if (onglet !== ongletPeriode) {
    setOngletPeriode(onglet);
    setPeriode(TOUTES);
  }
  const typeDocs =
    onglet === "facture" || onglet === "bt" || onglet === "commande"
      ? "attestation"
      : onglet;
  const { data: reportsDirect } = useReports({ type: typeDocs });
  // Plus d'un an : seulement si la personne cherche dans les archives
  const archivesDocs = useArchives(
    () => getArchivesReports(typeDocs),
    typeDocs,
  );
  const reports = useMemo(
    () =>
      reportsDirect && archivesDocs.data
        ? reunir(
            reportsDirect,
            archivesDocs.data.filter((r) => trouveDansArchives(r, q)),
          )
        : reportsDirect,
    [reportsDirect, archivesDocs.data, q],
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

  // Patron et secrétaires : « À envoyer » en premier (leur travail) ; technicien : ses brouillons
  const editeur = isEditorRole(role);
  // Tableau seulement s'il a la place (pas sur l'iPhone Duo ouvert en hauteur)
  const { width } = useWindowDimensions();
  const colonnes = useLayoutFormat() !== "mobile" && width >= 900;
  const groupes = groupesDocuments(editeur);
  const brouillons = list.filter((r) => r.status === "brouillon");
  const finalises = list.filter((r) => r.status === "finalise");
  const contenuGroupe: Record<
    IdGroupe,
    { items: Report[]; total: number; tone: "warning" | "primary" | "success" }
  > = {
    brouillons: {
      items: brouillons,
      total: brouillons.length,
      tone: "warning",
    },
    "a-envoyer": { items: finalises, total: finalises.length, tone: "primary" },
    envoyes: {
      items: envoyes.filter(
        (r) => periode === TOUTES || cleMois(dateEnvoi(r)) === periode,
      ),
      total: envoyes.length,
      tone: "success",
    },
  };

  // Sélection de documents « À envoyer » (null = pas en mode sélection)
  const [selection, setSelection] = useState<Set<string> | null>(null);
  const [envoiEnCours, setEnvoiEnCours] = useState(false);
  const aEnvoyer = contenuGroupe["a-envoyer"].items;
  // Seuls les documents encore visibles et à envoyer comptent (recherche, envoi par quelqu'un d'autre)
  const cochees = aEnvoyer.filter((r) => selection?.has(r.id)).map((r) => r.id);
  const toutCoche = aEnvoyer.length > 0 && cochees.length === aEnvoyer.length;
  // Dernière sélection connue : la confirmation (asynchrone) relit la liste à jour
  const cocheesRef = useRef(cochees);
  useEffect(() => {
    cocheesRef.current = cochees;
  });
  // Changement d'onglet (attestations / devis) : on sort du mode sélection
  const [ongletSelection, setOngletSelection] = useState(onglet);
  if (onglet !== ongletSelection) {
    setOngletSelection(onglet);
    setSelection(null);
  }

  const marquerEnvoyes = async () => {
    const ids = cocheesRef.current;
    if (!ids.length || !editeur || envoiEnCours) return;
    setEnvoiEnCours(true);
    const patch = patchEnvoi(true);
    const res = await Promise.allSettled(
      ids.map((id) => updateReport(id, patch)),
    );
    setEnvoiEnCours(false);
    const ratees = res.filter((x) => x.status === "rejected").length;
    if (ratees) {
      showToast(
        `${nbDocuments(ratees)} n'${ratees > 1 ? "ont" : "a"} pas pu être enregistré${ratees > 1 ? "s" : ""}.`,
      );
      // On garde cochés ceux qui ont échoué pour réessayer
      setSelection(new Set(ids.filter((_, i) => res[i].status === "rejected")));
      return;
    }
    showToast(
      ids.length > 1
        ? `${nbDocuments(ids.length)} marqués comme envoyés`
        : "Marqué comme envoyé au bailleur",
    );
    setSelection(null);
  };
  const confirmerEnvoi = async () => {
    const n = cochees.length;
    if (!n || envoiEnCours) return;
    // Photos prises depuis la montre et pas encore copiées : absentes des PDF
    const surGopro = (
      await Promise.all(
        aEnvoyer
          .filter((r) => cochees.includes(r.id))
          .map((r) => photosSurLaGopro(r.photos ?? [])),
      )
    ).filter(Boolean).length;
    confirmer(
      `Marquer ${nbDocuments(n)} comme envoyé${n > 1 ? "s" : ""} ?`,
      (surGopro
        ? `Attention, des photos sont encore sur la GoPro (${nbDocuments(surGopro)}). `
        : "") +
        (n > 1
          ? "Ils passeront dans « Envoyés », avec la date d'aujourd'hui."
          : "Il passera dans « Envoyés », avec la date d'aujourd'hui."),
      () => void marquerEnvoyes(),
    );
  };

  return (
    <View style={styles.flex}>
      <Screen testID="documents">
        {entete}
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
                title={
                  onglet === "devis" ? "Aucun devis" : "Aucune attestation"
                }
                message={
                  q
                    ? "Aucun résultat pour cette recherche."
                    : "Créez-en une depuis un rendez-vous de l’agenda."
                }
              />
            ) : null}
            {groupes.map(({ id, titre, ouvert }) => {
              const { items, total, tone } = contenuGroupe[id];
              if (!total) return null;
              const choix = id === "a-envoyer" && selection !== null;
              return (
                // Ouverte au départ selon le rôle ; une recherche ouvre tout
                <SectionRepliable
                  key={`${id}-${q ? "r" : ""}-${editeur ? "e" : ""}`}
                  title={titre}
                  count={total}
                  tone={tone}
                  initialOpen={ouvert || !!q.trim()}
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
                  {id === "a-envoyer" && editeur && items.length ? (
                    <View style={styles.outils}>
                      {choix ? (
                        <Button
                          title={
                            toutCoche
                              ? "Tout décocher"
                              : `Tout cocher (${items.length})`
                          }
                          icon={Icons.check}
                          variant="secondary"
                          size="medium"
                          onPress={() =>
                            setSelection(
                              toutCoche
                                ? new Set()
                                : new Set(items.map((r) => r.id)),
                            )
                          }
                          disabled={envoiEnCours}
                          testID="tout-cocher"
                        />
                      ) : (
                        <Button
                          title="Sélectionner"
                          icon={Icons.check}
                          variant="secondary"
                          size="medium"
                          onPress={() => setSelection(new Set())}
                          accessibilityHint="Pour marquer plusieurs documents comme envoyés"
                          testID="selectionner"
                        />
                      )}
                    </View>
                  ) : null}
                  {colonnes ? <EnteteColonnes selection={choix} /> : null}
                  <ListGroup>
                    {items.map((r) => (
                      <DocumentLigne
                        key={r.id}
                        // « Modifié · v2 » : pour le bureau seulement (le technicien
                        // revoit son attestation telle qu'il l'a validée)
                        report={
                          role === "ouvrier" ? { ...r, revision: null } : r
                        }
                        equipe={equipe}
                        voirPrix={canSeePrices(role)}
                        colonnes={colonnes}
                        selection={
                          choix
                            ? {
                                coche: cochees.includes(r.id),
                                onBasculer: () =>
                                  setSelection((s) =>
                                    basculer(s ?? new Set(), r.id),
                                  ),
                                desactive: envoiEnCours,
                              }
                            : undefined
                        }
                      />
                    ))}
                  </ListGroup>
                </SectionRepliable>
              );
            })}
            {reports && q.trim() ? (
              <BoutonArchives
                q={q}
                archives={archivesDocs}
                testID="archives-documents"
              />
            ) : null}
            {selection !== null ? (
              <View style={{ height: HAUTEUR_BARRE_ENVOI }} />
            ) : null}
          </>
        )}
      </Screen>
      {selection !== null &&
      editeur &&
      onglet !== "facture" &&
      onglet !== "bt" &&
      onglet !== "commande" ? (
        <BarreEnvoi
          nombre={cochees.length}
          occupe={envoiEnCours}
          onMarquer={confirmerEnvoi}
          onAnnuler={() => setSelection(null)}
        />
      ) : null}
    </View>
  );
}

/** Demande de confirmation : fenêtre du navigateur sur le web, alerte du système sinon. */
function confirmer(titre: string, message: string, ok: () => void) {
  if (Platform.OS === "web") {
    if (window.confirm(`${titre}\n\n${message}`)) ok();
    return;
  }
  Alert.alert(titre, message, [
    { text: "Annuler", style: "cancel" },
    { text: "Confirmer", onPress: ok },
  ]);
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  titre: { fontSize: Type.largeTitle, fontWeight: "800" },
  outils: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.two },
  filtres: { flexDirection: "row", gap: Spacing.two },
});

function Factures({ q, setQ }: { q: string; setQ: (v: string) => void }) {
  const { colors } = useDesign();
  const { user, role } = useAuth();
  const gestion = isEditorRole(role);
  const [qui, setQui] = useState<string | null>(null);
  /** Tout, factures seules ou bons de livraison seuls */
  const [genre, setGenre] = useState<"tout" | "factures" | "bl">("tout");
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
      if (genre === "factures" && estBonLivraison(e)) return false;
      if (genre === "bl" && !estBonLivraison(e)) return false;
      if (!words.length) return true;
      const t = normalizeSearch(
        e.fournisseur,
        e.authorName,
        estBonLivraison(e)
          ? "bon de livraison BL"
          : CATEGORIE_LABELS[e.categorie],
        e.numeroBon,
        e.notes,
      );
      return words.every((w) => t.includes(w));
    });
  }, [all, q, qui, genre]);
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
      {/* Bon de livraison (matériel reçu ou récupéré, sans prix) : rangé avec les factures */}
      <Button
        title={
          scanAuto
            ? "Scanner un bon de livraison"
            : "Ajouter un bon de livraison"
        }
        icon={Icons.commander}
        variant="secondary"
        onPress={() =>
          router.push({
            pathname: "/facture/nouvelle",
            params: scanAuto ? { scan: "1", nature: "bl" } : { nature: "bl" },
          })
        }
        testID="ajouter-bon-livraison"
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
                const deja = relanceDe(user?.uid);
                if (deja && Date.now() - deja.demandeLe < RELANCE_DELAI_MS) {
                  showToast("Déjà demandé il y a moins d'une heure.");
                  return;
                }
                try {
                  await demanderRemboursement(
                    user?.displayName ?? "",
                    moi.total,
                    moi.nombre,
                    !!deja,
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
      <SegmentedControl
        options={[
          { value: "tout", label: "Tout" },
          { value: "factures", label: "Factures" },
          { value: "bl", label: "Livraisons" },
        ]}
        value={genre}
        onChange={(v) => {
          setGenre(v);
          setLimiteF(PAGE_LIGNES);
        }}
        testID="genre-factures"
      />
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
          title={genre === "bl" ? "Aucun bon de livraison" : "Aucune facture"}
          message={
            genre === "bl"
              ? "Scannez le bon remis avec le matériel reçu ou récupéré."
              : "Scannez ou importez une facture fournisseur ou d'essence."
          }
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
          {resumeListe(visiblesF)}
        </Text>
      ) : null}
      <ListGroup>
        {visiblesF.slice(0, limiteF).map((e, i, arr) => {
          const du = montantDu(e);
          const bl = estBonLivraison(e);
          return (
            <ListRow
              key={e.id}
              icon={
                bl
                  ? Icons.commander
                  : e.categorie === "carburant"
                    ? Icons.navigate
                    : Icons.documents
              }
              iconTone={bl ? "success" : "primary"}
              // Bon de livraison : pas de prix
              title={
                bl
                  ? `${e.fournisseur} · Bon de livraison`
                  : `${e.fournisseur} · ${formatEuro(e.montantTTC)}`
              }
              subtitle={[
                formatDateShortFr(e.date),
                bl ? (e.notes ?? "") : CATEGORIE_LABELS[e.categorie],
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

/** « 3 factures · 120,00 € TTC · 2 bons de livraison » (les bons n'ont pas de prix) */
function resumeListe(list: readonly Expense[]): string {
  const factures = list.filter((e) => !estBonLivraison(e));
  const bons = list.length - factures.length;
  return [
    factures.length
      ? `${factures.length} facture${factures.length > 1 ? "s" : ""} · ${formatEuro(factures.reduce((t, e) => t + e.montantTTC, 0))} TTC`
      : "",
    bons ? `${bons} bon${bons > 1 ? "s" : ""} de livraison` : "",
  ]
    .filter(Boolean)
    .join(" · ");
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
        { value: TOUTES, label: `Toutes (${items.length})` },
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

type VueBons = "ouverts" | "planifier" | "faits";

/** Faits : travaux terminés, facturés, payés ou annulés ; ouverts : tout le reste */
const FAITS: readonly string[] = ["termine", "facture", "paye", "annule"];

function dansLaVue(statut: string, vue: VueBons): boolean {
  if (vue === "planifier") return statut === "a_planifier";
  return FAITS.includes(statut) === (vue === "faits");
}

/** Tous les bons de travaux, du plus récent au plus ancien, avec recherche. */
function Bons({ q, setQ }: { q: string; setQ: (v: string) => void }) {
  const { colors } = useDesign();
  const { data: bonsDirect } = useAllWorkOrders();
  // Plus d'un an : seulement si la personne cherche dans les archives
  const archives = useArchives(getArchivesWorkOrders);
  const bons = useMemo(
    () =>
      bonsDirect && archives.data
        ? reunir(
            bonsDirect,
            archives.data.filter((w) => trouveDansArchives(w, q)),
          )
        : bonsDirect,
    [bonsDirect, archives.data, q],
  );
  const { user } = useAuth();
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
  const [vue, setVue] = useState<VueBons>("ouverts");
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
  // Une recherche ou un état précis montre tout, sans la bascule Ouverts / Faits
  const visibles = useMemo(
    () =>
      etat !== TOUTES
        ? duMois.filter((w) => w.status === etat)
        : q.trim()
          ? duMois
          : duMois.filter((w) => dansLaVue(w.status, vue)),
    [duMois, etat, vue, q],
  );
  // À côté de la liste : le premier bon est montré tant qu'aucun n'est choisi
  const volet = use(BonChoisiContext);
  const premier = visibles[0]?.id;
  useEffect(() => {
    if (volet && !volet.id && premier) volet.choisir(premier);
  }, [volet, premier]);

  return (
    <>
      <SearchField
        value={q}
        onChangeText={setQ}
        placeholder="N°, locataire, tél., résidence…"
        onClear={() => setQ("")}
      />
      {!bons ? <ActivityIndicator color={colors.primary} /> : null}
      {etat === TOUTES && !q.trim() ? (
        <SegmentedControl
          options={[
            { value: "ouverts", label: "Ouverts" },
            { value: "planifier", label: "À planifier" },
            { value: "faits", label: "Faits" },
          ]}
          value={vue}
          onChange={(v) => {
            setVue(v);
            setLimite(PAGE_LIGNES);
          }}
          testID="vue-bons"
        />
      ) : null}
      {bons ? (
        <Text
          style={{ color: colors.textSecondary, fontSize: Type.small }}
          testID="bt-compte"
        >
          {q.trim()
            ? `${list.length} bon${list.length > 1 ? "s" : ""} trouvé${list.length > 1 ? "s" : ""} sur ${bons.length}`
            : `${bons.length} bon${bons.length > 1 ? "s" : ""} de travaux`}
        </Text>
      ) : null}
      {bons && !visibles.length ? (
        <EmptyState
          icon={Icons.documents}
          title="Aucun bon"
          message={
            q
              ? "Aucun résultat pour cette recherche."
              : "Rien dans cette liste pour le moment."
          }
        />
      ) : null}
      {bons && list.length ? (
        // Période et état côte à côte : la liste commence plus haut
        <View style={styles.filtres}>
          <View style={styles.flex}>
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
          </View>
          <View style={styles.flex}>
            <Select
              label="État"
              value={etat}
              options={[
                { value: TOUTES, label: "Tous les états" },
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
          </View>
        </View>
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
            infos={formatDateCourteFr(w.dateEmission)}
            statut={statutBon(w.status)}
            right={
              // À côté de la fiche, le PDF est déjà à droite : la ligne garde sa place
              volet ? undefined : (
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
              )
            }
            chevron={false}
            onPress={() =>
              volet
                ? volet.choisir(w.id)
                : router.push({ pathname: "/bon/[id]", params: { id: w.id } })
            }
            testID={`bt-${w.id}`}
            choisie={volet?.id === w.id}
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
      {bons && q.trim() ? (
        <BoutonArchives q={q} archives={archives} testID="archives-bt" />
      ) : null}
    </>
  );
}

/** Page qui plante : message de l'erreur au lieu d'une page blanche */
export { ErreurEcran as ErrorBoundary } from "@/components/erreur-ecran";
