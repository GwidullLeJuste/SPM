/**
 * Annuaire (dans l'onglet « Documents ») : locataires, résidences, gestionnaires, fournisseurs et BPU.
 * Recherche sur le nom, la résidence, l'adresse, les téléphones, les codes d'accès et les n° de bons.
 * Fiche : appeler, itinéraire, mail, codes d'accès, documents rangés, et en direct les bons,
 * attestations, devis et matériel commandé du locataire ; pour une résidence, seulement les
 * parties communes (jamais ce qui concerne un locataire). Tenu à jour par les saisies (voir annuaire-auto).
 */
import { useMemo, useState, type ReactNode } from "react";
import { Platform, ScrollView, StyleSheet, Text, View } from "react-native";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { EmptyState } from "@/components/ui/empty-state";
import { Icons, type IconName } from "@/components/ui/icon";
import { IconeRonde, ListGroup, ListRow } from "@/components/ui/list-row";
import { LoadingView } from "@/components/ui/loading-view";
import { Screen } from "@/components/ui/screen";
import { SearchField } from "@/components/ui/search-field";
import { Sheet } from "@/components/ui/sheet";
import { Radius, Spacing, Type } from "@/constants/theme";
import {
  useAllWorkOrders,
  useCommandes,
  useContacts,
  useReports,
  useUsers,
} from "@/hooks/use-collection";
import { AvatarTech } from "@/components/avatar-tech";
import { AvecBailleur, BulleBailleur } from "@/components/bulle-bailleur";
import { StatutIcone } from "@/components/statut-icone";
import { detailsCommande } from "@/lib/commandes";
import {
  statutBon,
  statutCommande,
  statutDocumentDe,
} from "@/lib/statut-visuel";
import { PdfBon, PdfDocument } from "@/components/bouton-pdf";
import { LigneBon } from "@/components/ligne-bon";
import { useAuth } from "@/hooks/use-auth";
import { FicheEdition } from "@/components/fiche-edition";
import { interventionsDeFiche } from "@/lib/annuaire-auto";
import { router } from "expo-router";
import { useDesign } from "@/hooks/use-design";
import { CATEGORIES, filterContacts } from "@/lib/annuaire";
import { formatDateShortFr, formatPhoneFr } from "@/lib/format";
import {
  contactMail,
  contactPhone,
  copyAdresse,
  copyMail,
  copyPhone,
  openItinerary,
} from "@/lib/contact-actions";
import { openStoredFile } from "@/lib/open-file";
import { canSeePrices } from "@/lib/permissions";
import { NOMS_BAILLEURS } from "@/lib/bailleurs";
import type { Contact, ContactCategory, ContactDoc } from "@/types/models";

/** Nombre de fiches affichées avant « Afficher plus » */
const PAGE = 60;

const notifyWeb = (m: string) =>
  Platform.OS === "web" ? window.alert(m) : undefined;

/** Annuaire, ouvert dans l'onglet « Documents » ; `entete` : le choix Documents / Annuaire. */
export function AnnuaireEcran({ entete }: { entete?: ReactNode }) {
  const { colors } = useDesign();
  const { data, loading } = useContacts();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<ContactCategory | null>(null);
  const [bailleur, setBailleur] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const [openId, setOpenId] = useState<string | null>(null);
  const [edition, setEdition] = useState(false);
  const { user, role } = useAuth();
  /** Patron, secrétaires : toutes les fiches ; technicien : locataires et ses propres fiches */
  const peutModifier = (c: Contact) =>
    role === "admin" ||
    role === "secretaire" ||
    c.cat === "Locataires" ||
    (!!user && c.createdBy === user.uid);
  const { data: bons } = useAllWorkOrders();
  const { data: docs } = useReports();
  // Patron, secrétaires : toutes les commandes ; technicien : les siennes
  const { data: commandes } = useCommandes(
    user?.uid,
    role === "admin" || role === "secretaire",
  );
  const { data: users } = useUsers(role !== "ouvrier");
  const equipe = useMemo(() => {
    const m = new Map((users ?? []).map((u) => [u.uid, u]));
    if (user && !m.has(user.uid)) m.set(user.uid, user);
    return m;
  }, [users, user]);

  // Technicien : ni BPU ni devis (prix), refusés aussi par les règles du stockage
  const voitPrix = canSeePrices(role);
  const all = useMemo(
    () => (data ?? []).filter((c) => voitPrix || c.cat !== "BPU"),
    [data, voitPrix],
  );
  // Fiche ouverte relue en direct : elle suit les mises à jour (saisies, collègues)
  const open = useMemo(
    () => (openId ? (all.find((c) => c.id === openId) ?? null) : null),
    [all, openId],
  );
  const docsVus = (open?.docs ?? []).filter(
    (d) => voitPrix || (d.type !== "Devis" && d.type !== "BPU"),
  );
  const liees = useMemo(
    () =>
      open
        ? interventionsDeFiche(open, bons ?? [], docs ?? [], commandes ?? [])
        : null,
    [open, bons, docs, commandes],
  );
  const setOpen = (c: Contact | null) => setOpenId(c?.id ?? null);
  // Compteurs par catégorie, selon la recherche et le bailleur en cours
  const base = useMemo(
    () => filterContacts(all, { q, bailleur }),
    [all, q, bailleur],
  );
  const results = useMemo(
    () => (cat ? base.filter((c) => c.cat === cat) : base),
    [base, cat],
  );
  // Les BPU n'ont pas de fiche : chacun de leurs documents est une ligne qui ouvre le PDF
  const lignes = useMemo(
    () =>
      results.flatMap(
        (c): { c: Contact; d: ContactDoc | null; key: string }[] =>
          c.cat === "BPU" && c.docs.length
            ? c.docs.map((d, i) => ({ c, d, key: `${c.id}-${i}` }))
            : [{ c, d: null, key: c.id }],
      ),
    [results],
  );
  const counts = useMemo(() => {
    const m = new Map<ContactCategory, number>();
    for (const c of base) m.set(c.cat, (m.get(c.cat) ?? 0) + 1);
    return m;
  }, [base]);

  const reset = (fn: () => void) => {
    fn();
    setLimit(PAGE);
  };

  const call = (numero: string, nom?: string) => contactPhone(numero, nom);
  const go = (adresse: string) => openItinerary(adresse);

  if (loading && !data)
    return (
      <Screen scroll={false}>
        {entete}
        <LoadingView />
      </Screen>
    );

  return (
    <Screen>
      {entete}
      <SearchField
        value={q}
        onChangeText={(t) => reset(() => setQ(t))}
        onClear={() => reset(() => setQ(""))}
        placeholder="Nom, téléphone, code, résidence, rue, n° de bon…"
      />

      <View style={styles.menus}>
        <Select
          label="Bailleur"
          value={bailleur ?? TOUS}
          options={[
            { value: TOUS, label: "Tous" },
            ...NOMS_BAILLEURS.map((b) => ({ value: b, label: b })),
          ]}
          onChange={(v) => reset(() => setBailleur(v === TOUS ? null : v))}
          style={styles.menu}
          testID="filtre-bailleur"
        />
        <Select
          label="Catégorie"
          value={cat ?? TOUS}
          options={[
            { value: TOUS, label: "Tout" },
            ...CATEGORIES.filter((c) => c !== "BPU" && counts.get(c)).map(
              (c) => ({
                value: c as string,
                label: `${c} (${counts.get(c)})`,
              }),
            ),
          ]}
          onChange={(v) =>
            reset(() => setCat(v === TOUS ? null : (v as typeof cat)))
          }
          style={styles.menu}
          testID="filtre-categorie"
        />
      </View>

      {lignes.length === 0 ? (
        <EmptyState
          icon={Icons.search}
          title={all.length ? "Aucune fiche trouvée" : "Annuaire vide"}
          message={
            all.length
              ? "Essayez un autre mot : nom, numéro, code, résidence…"
              : "Aucune fiche pour l'instant."
          }
        />
      ) : (
        <ListGroup>
          {lignes.slice(0, limit).map(({ c, d, key }) =>
            d ? (
              <ListRow
                key={key}
                icon={Icons.pdf}
                iconTone="danger"
                title={d.numero}
                subtitle={d.objet || (d.type === "BPU" ? "BPU" : "Document")}
                onPress={() =>
                  openStoredFile(d.storagePath).catch(() =>
                    notifyWeb("Le document n'a pas pu être ouvert."),
                  )
                }
                testID={`doc-bpu-${key}`}
              />
            ) : (
              <ListRow
                key={key}
                title={c.nom}
                subtitle={[c.sub, c.ville].filter(Boolean).join(" · ") || c.cat}
                // Icône de la catégorie (personne, résidence…) et, dessous, le logo du bailleur
                left={
                  <AvecBailleur
                    left={<IconeRonde icon={ICONE_CATEGORIE[c.cat]} />}
                    bailleur={c.bailleur}
                    testID={`fiche-bailleur-${c.id}`}
                  />
                }
                onPress={() => setOpen(c)}
                // Pas de bouton d'appel dans la liste : on appelle (locataire, gestionnaire,
                // gardien…) depuis la fiche ouverte
                chevron
                right={
                  c.codes.length ? (
                    <Badge label={c.codes[0].code} tone="warning" />
                  ) : undefined
                }
              />
            ),
          )}
        </ListGroup>
      )}
      {lignes.length > limit ? (
        <Button
          title={`Afficher plus (${lignes.length - limit} restantes)`}
          variant="secondary"
          onPress={() => setLimit(limit + PAGE * 2)}
        />
      ) : null}

      <FicheEdition
        visible={edition && open !== null}
        onClose={() => setEdition(false)}
        fiche={open}
        bons={bons ?? []}
        docs={docs ?? []}
      />

      <Sheet
        visible={open !== null && !edition}
        onClose={() => setOpen(null)}
        title={open?.nom ?? ""}
        plein
      >
        {open ? (
          <ScrollView
            style={styles.sheetScroll}
            contentContainerStyle={styles.sheet}
          >
            <View style={styles.badges}>
              <Badge label={open.cat} tone="primary" />
              {open.bailleur ? (
                <View style={styles.bailleur}>
                  <BulleBailleur bailleur={open.bailleur} size={24} />
                  <Text style={[styles.bailleurNom, { color: colors.text }]}>
                    {open.bailleur}
                  </Text>
                </View>
              ) : null}
            </View>
            {open.sub ? (
              <Text style={[styles.sub, { color: colors.textSecondary }]}>
                {open.sub}
              </Text>
            ) : null}
            {open.cat === "Locataires" && (open.batiment || open.logement) ? (
              <Text
                style={[styles.sub, { color: colors.text }]}
                testID="fiche-bat-logt"
              >
                {[open.batiment, open.logement].filter(Boolean).join(" · ")}
              </Text>
            ) : null}
            {peutModifier(open) ? (
              <Button
                title="Modifier la fiche"
                icon={Icons.edit}
                variant="secondary"
                size="medium"
                onPress={() => setEdition(true)}
                testID="modifier-fiche"
              />
            ) : null}

            {open.codes.length ? (
              <View style={styles.codes}>
                {open.codes.map((k, i) => (
                  <View
                    key={i}
                    style={[
                      styles.code,
                      {
                        backgroundColor: colors.warning + "1F",
                        borderColor: colors.warning + "55",
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.codeLabel,
                        { color: colors.textSecondary },
                      ]}
                    >
                      {k.label}
                    </Text>
                    <Text
                      selectable
                      style={[styles.codeValue, { color: colors.text }]}
                    >
                      {k.code}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
            {open.noteAcces ? (
              <Text
                style={[styles.noteAcces, { color: colors.text }]}
                testID="note-acces"
              >
                Accès : {open.noteAcces}
              </Text>
            ) : null}

            <ListGroup>
              {open.adresse ? (
                <ListRow
                  icon={Icons.location}
                  title={open.adresse}
                  subtitle="Itinéraire"
                  onPress={() => go(open.adresse)}
                  onLongPress={() => copyAdresse(open.adresse)}
                />
              ) : null}
              {open.tels.map((t, i) => (
                <ListRow
                  key={i}
                  icon={Icons.phone}
                  iconTone="success"
                  title={formatPhoneFr(t.numero) || t.numero}
                  subtitle={t.label}
                  onPress={() => call(t.numero, open.nom)}
                  onLongPress={() => copyPhone(t.numero)}
                />
              ))}
              {open.mail ? (
                <ListRow
                  icon={Icons.mail}
                  title={open.mail}
                  subtitle="E-mail · appui long pour copier"
                  onPress={() => contactMail(open.mail, open.nom)}
                  onLongPress={() => copyMail(open.mail)}
                />
              ) : null}
            </ListGroup>

            {docsVus.length ? (
              <>
                <Text style={[styles.section, { color: colors.textSecondary }]}>
                  Documents
                </Text>
                <ListGroup>
                  {docsVus.map((d, i) => (
                    <ListRow
                      key={i}
                      icon={Icons.pdf}
                      iconTone="danger"
                      title={`${d.type === "Devis" ? "Devis · " : ""}${d.numero}`}
                      subtitle={[
                        d.date ? formatDateShortFr(d.date) : "",
                        d.objet,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                      onPress={() =>
                        openStoredFile(d.storagePath).catch(() =>
                          notifyWeb("Le document n'a pas pu être ouvert."),
                        )
                      }
                    />
                  ))}
                </ListGroup>
              </>
            ) : null}

            {liees?.bons.length ? (
              <>
                <Text style={[styles.section, { color: colors.textSecondary }]}>
                  {open.cat === "Résidences"
                    ? "Bons des parties communes"
                    : "Bons de travaux"}{" "}
                  ({liees.bons.length})
                </Text>
                <ListGroup>
                  {liees.bons.slice(0, 20).map((w) => (
                    <LigneBon
                      key={w.id}
                      wo={w}
                      left={
                        <AvatarTech assignedTo={w.assignedTo} users={equipe} />
                      }
                      infos={
                        w.dateEmission ? formatDateShortFr(w.dateEmission) : ""
                      }
                      right={
                        <View style={styles.droite}>
                          <PdfBon wo={w} />
                          <StatutIcone statut={statutBon(w.status)} />
                        </View>
                      }
                      onPress={() => {
                        setOpen(null);
                        router.push({
                          pathname: "/bon/[id]",
                          params: { id: w.id },
                        });
                      }}
                      testID={`fiche-bon-${w.id}`}
                    />
                  ))}
                </ListGroup>
              </>
            ) : null}

            {liees?.docs.length ? (
              <>
                <Text style={[styles.section, { color: colors.textSecondary }]}>
                  Attestations et devis ({liees.docs.length})
                </Text>
                <ListGroup>
                  {liees.docs.slice(0, 20).map((r) => (
                    <ListRow
                      key={r.id}
                      icon={Icons.pdf}
                      iconTone={r.type === "devis" ? "primary" : "success"}
                      title={`${r.type === "devis" ? `Devis${r.numeroDevis ? ` ${r.numeroDevis}` : ""}` : "Attestation"}`}
                      subtitle={[
                        formatDateShortFr(r.dateIntervention),
                        r.numeroBon,
                        r.objet,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                      right={
                        <View style={styles.droite}>
                          <PdfDocument report={r} />
                          <StatutIcone statut={statutDocumentDe(r)} />
                        </View>
                      }
                      actionsADroite
                      chevron
                      onPress={() => {
                        setOpen(null);
                        router.push(`/document/${r.id}`);
                      }}
                      testID={`fiche-doc-${r.id}`}
                    />
                  ))}
                </ListGroup>
              </>
            ) : null}

            {liees?.commandes.length ? (
              <>
                <Text style={[styles.section, { color: colors.textSecondary }]}>
                  Matériel commandé ({liees.commandes.length})
                </Text>
                <ListGroup>
                  {liees.commandes.slice(0, 20).map((c) => (
                    <ListRow
                      key={c.id}
                      left={
                        <AvatarTech
                          assignedTo={c.demandePar ? [c.demandePar] : []}
                          users={equipe}
                          prefixe="Demandé par"
                        />
                      }
                      title={`${c.quantite !== 1 ? `${c.quantite} × ` : ""}${c.materiel}`}
                      subtitle={[
                        detailsCommande(c),
                        formatDateShortFr(c.createdAt),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                      right={<StatutIcone statut={statutCommande(c.statut)} />}
                      chevron
                      onPress={() => {
                        setOpen(null);
                        router.push({
                          pathname: "/commandes",
                          params: { id: c.id },
                        });
                      }}
                      testID={`fiche-commande-${c.id}`}
                    />
                  ))}
                </ListGroup>
              </>
            ) : null}

            {open.bons?.length ? (
              <>
                <Text style={[styles.section, { color: colors.textSecondary }]}>
                  Bons (sans PDF)
                </Text>
                <ListGroup>
                  {open.bons.map((b, i) => (
                    <ListRow
                      key={i}
                      icon={Icons.documents}
                      title={b.numero}
                      subtitle={b.objet}
                    />
                  ))}
                </ListGroup>
              </>
            ) : null}
          </ScrollView>
        ) : null}
      </Sheet>
    </Screen>
  );
}

/** Icône d'une fiche, selon sa catégorie (le logo du bailleur va dessous) */
const ICONE_CATEGORIE: Record<ContactCategory, IconName> = {
  Locataires: Icons.person,
  Résidences: Icons.residence,
  Gestionnaires: Icons.casque,
  Fournisseurs: Icons.commander,
  BPU: Icons.documents,
};

/** Valeur « tous » des menus de filtre */
const TOUS = "__tous__";

const styles = StyleSheet.create({
  menus: {
    flexDirection: "row",
    gap: Spacing.two,
    alignItems: "flex-start",
    zIndex: 2,
  },
  menu: { flex: 1 },
  droite: { flexDirection: "row", alignItems: "center", gap: 6 },
  chips: { gap: Spacing.two, paddingHorizontal: Spacing.one },
  sheetScroll: { maxHeight: 620 },
  sheet: { gap: Spacing.three, paddingBottom: Spacing.three },
  badges: {
    flexDirection: "row",
    gap: Spacing.two,
    flexWrap: "wrap",
    alignItems: "center",
  },
  bailleur: { flexDirection: "row", alignItems: "center", gap: 6 },
  bailleurNom: { fontSize: Type.small, fontWeight: "700" },
  sub: { fontSize: Type.body, lineHeight: 22 },
  codes: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.two },
  noteAcces: { fontSize: Type.body, lineHeight: 22 },
  code: {
    borderWidth: 1,
    borderRadius: Radius.medium,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    minWidth: 110,
  },
  codeLabel: { fontSize: Type.small, fontWeight: "600" },
  codeValue: {
    fontSize: Type.section,
    fontWeight: "800",
    letterSpacing: 1,
    fontVariant: ["tabular-nums"],
  },
  section: {
    fontSize: Type.caption,
    fontWeight: "700",
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
});
