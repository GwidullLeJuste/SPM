/**
 * Nouvelle attestation ou nouveau devis (?type=devis).
 *  - ?wo=<id> (depuis l'agenda) : créé à partir du rendez-vous (ou ouvre celui qui existe déjà, sauf ?nouveau=1) ;
 *  - ?contact=<id> (devis depuis l'annuaire) : créé à partir de la fiche résidence / locataire ;
 *  - sinon : choix dans l'agenda (rendez-vous du jour d'abord) ou, pour un devis, dans l'annuaire.
 * Pré-rempli : bâtiment et logement ; attestation d'un retour (?date=) : constat = ce qu'il restait
 * à faire ; devis accepté ou validé sur le bon : ses lignes (les prix restent cachés à l'ouvrier).
 */
import { ErreurEcran } from "@/components/erreur-ecran";
import { avecVerrou } from "@/components/verrou";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { EmptyState } from "@/components/ui/empty-state";
import { Icons } from "@/components/ui/icon";
import { ListGroup, ListRow } from "@/components/ui/list-row";
import { Screen } from "@/components/ui/screen";
import { SearchField } from "@/components/ui/search-field";
import { SectionTitle } from "@/components/ui/section-title";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Spacing, Type } from "@/constants/theme";
import { useAuth } from "@/hooks/use-auth";
import {
  useBpus,
  useContacts,
  useReports,
  useWorkOrder,
  useWorkOrdersForRange,
} from "@/hooks/use-collection";
import { useDesign } from "@/hooks/use-design";
import { normalizeSearch } from "@/lib/annuaire";
import { askChoice } from "@/lib/choices";
import { planningCandidates } from "@/lib/attestation";
import {
  constatPourRetour,
  lignesPourNouvelleAttestation,
} from "@/lib/attestation-prefill";
import { bonRef, locataireLabel, objetCourt } from "@/lib/bonLabels";
import { devinerTypesLieux } from "@/lib/types-lieux";
import { agenceOf, bpuPourBon } from "@/lib/bpu";
import { batLogtPour } from "@/lib/batiment-logement";
import { isIsoDate, todayIso } from "@/lib/dates";
import { reportFromContact } from "@/lib/devis";
import { formatDateShortFr, formatTime } from "@/lib/format";
import { findGestionnaire, findResidence } from "@/lib/gestionnaire";
import {
  doitSAjouterAuBon,
  MESSAGE_AJOUT_BUREAU,
  peutSAjouterAuBon,
} from "@/lib/permissions";
import { createReport, reportFromWorkOrder } from "@/services/reports";
import { ajouterAuBon } from "@/services/workOrders";
import type { ReportType, WorkOrder } from "@/types/models";

const DAY = 86_400_000;
const LABEL: Record<ReportType, string> = {
  attestation: "l'attestation",
  devis: "le devis",
};

function useCreate(
  type: ReportType,
  woId: string | undefined,
  contactId: string | undefined,
  force = false,
  /** Retour chez le client (SAV) : date de ce passage */
  dateRetour?: string,
) {
  const { user, role } = useAuth();
  const { data: wo } = useWorkOrder(woId);
  const { data: existing } = useReports(
    woId ? { workOrderId: woId, type } : {},
  );
  const { data: contacts } = useContacts();
  const { data: bpus } = useBpus();
  // Documents déjà faits : bâtiment et logement du même locataire
  const { data: tousDocs } = useReports({});
  const started = useRef(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (started.current || !contacts || !bpus || !user || !tousDocs) return;
    let draft;
    if (woId) {
      if (!wo || !existing) return;
      started.current = true;
      if (existing.length && !force) {
        router.replace(`/document/${existing[0].id}`);
        return;
      }
      const residence = findResidence(wo, contacts);
      draft = {
        ...reportFromWorkOrder(wo, type, user.uid),
        constat: wo.objet,
        gestionnaire: wo.contactSurPlace ?? findGestionnaire(wo, contacts),
        bpuId: bpuPourBon(wo.bailleur, agenceOf(residence), bpus)?.id,
      };
    } else if (contactId) {
      const c = contacts.find((x) => x.id === contactId);
      if (!c) return; // message plus bas
      started.current = true;
      const residence =
        c.cat === "Résidences"
          ? c
          : (contacts.find((x) => x.id === c.residenceContactId) ?? null);
      draft = reportFromContact(c, contacts, type, user.uid);
      draft.bpuId = bpuPourBon(draft.bailleur, agenceOf(residence), bpus)?.id;
    } else return;
    // Bâtiment et logement repris de l'annuaire ou du dernier document du locataire
    draft = { ...draft, ...batLogtPour(draft, contacts, tousDocs) };
    if (type === "devis") draft = { ...draft, dateIntervention: todayIso() };
    const retour = !!dateRetour && isIsoDate(dateRetour);
    if (type === "attestation" && dateRetour && retour)
      draft = { ...draft, dateIntervention: dateRetour };
    if (type === "attestation" && woId) {
      // Retour (SAV) : le constat reprend ce qu'il restait à faire au dernier passage
      const constat = retour ? constatPourRetour(woId, tousDocs) : null;
      // Devis accepté ou validé sur ce bon : mêmes lignes (codes et quantités)
      const duDevis = lignesPourNouvelleAttestation(woId, tousDocs);
      // Type (volet, fenêtre…) et lieux (séjour…) devinés dans l'objet du bon, à corriger au besoin
      const { typesElement, lieux } = devinerTypesLieux(wo?.objet, wo?.endroit);
      draft = {
        ...draft,
        typesElement,
        lieux,
        ...(constat ? { constat } : {}),
        ...(duDevis
          ? {
              lignes: duDevis.lignes,
              bpuId: duDevis.bpuId ?? draft.bpuId,
            }
          : {}),
      };
    }
    // L'intervenant est enregistré tout de suite (technicien, ou patron qui intervient) :
    // un collègue qui ouvre le brouillon voit qui l'a commencé
    const intervenant =
      type === "attestation" && (user.role === "ouvrier" || role === "admin")
        ? { uid: user.uid, nom: user.displayName, image: null, signedAt: null }
        : null;
    // Pas prévu sur le bon : s'y ajouter d'abord (le serveur refuse sinon le document, N6).
    // Écritures simples envoyées dans l'ordre, même hors ligne.
    const ajouter = !!woId && !!wo && doitSAjouterAuBon(role, user.uid, wo);
    const ajout: Promise<string | undefined> = !ajouter
      ? Promise.resolve(undefined)
      : peutSAjouterAuBon(wo)
        ? ajouterAuBon(wo, user.uid)
        : Promise.reject(new Error(MESSAGE_AJOUT_BUREAU));
    ajout
      .then((apres) =>
        createReport(
          {
            ...draft,
            ...(type === "attestation"
              ? { etatIntervention: "terminee" as const, signature: null }
              : {}),
            ...(intervenant ? { intervenant } : {}),
            defautsConstates: "",
            photos: [],
            mesures: [],
          },
          apres ?? undefined,
        ),
      )
      .then((id) => router.replace(`/document/${id}`))
      .catch((e: unknown) =>
        setError(
          e instanceof Error
            ? e.message
            : `Impossible de créer ${LABEL[type]}.`,
        ),
      );
  }, [
    type,
    woId,
    contactId,
    wo,
    existing,
    contacts,
    bpus,
    user,
    role,
    tousDocs,
    dateRetour,
    force,
  ]);

  const ficheIntrouvable =
    !woId &&
    !!contactId &&
    !!contacts &&
    !contacts.some((x) => x.id === contactId);
  return (
    error ?? (ficheIntrouvable ? "Fiche introuvable dans l’annuaire." : null)
  );
}

function NouveauDocument() {
  const params = useLocalSearchParams<{
    wo?: string;
    contact?: string;
    type?: string;
    nouveau?: string;
    date?: string;
  }>();
  const type: ReportType = params.type === "devis" ? "devis" : "attestation";
  const { colors } = useDesign();
  const { user, role } = useAuth();
  const error = useCreate(
    type,
    params.wo,
    params.contact,
    params.nouveau === "1",
    params.date,
  );
  const [q, setQ] = useState("");
  const [source, setSource] = useState<"agenda" | "annuaire">("agenda");
  const title = type === "devis" ? "Nouveau devis" : "Nouvelle attestation";

  const [range] = useState(() => {
    const now = Date.now();
    return {
      start: now - 45 * DAY,
      end: now + (type === "devis" ? 60 : 15) * DAY,
    };
  });
  const { data: events } = useWorkOrdersForRange(
    range.start,
    range.end,
    role === "ouvrier" ? user?.uid : null,
  );
  const { data: contacts } = useContacts();
  const { data: docsDuType } = useReports({ type });
  const words = normalizeSearch(q).split(/\s+/).filter(Boolean);
  const list = useMemo(() => {
    const all = planningCandidates(events ?? []);
    if (!words.length) return all;
    return all.filter((wo) => {
      const t = normalizeSearch(
        wo.numeroBon,
        wo.residence,
        wo.adresse.ville,
        wo.adresse.rue,
        wo.locataire?.nom,
        wo.objet,
      );
      return words.every((w) => t.includes(w));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events, q]);
  const fiches = useMemo(() => {
    if (source !== "annuaire") return [];
    const all = (contacts ?? []).filter(
      (c) => c.cat === "Locataires" || c.cat === "Résidences",
    );
    if (!words.length) return [];
    return all
      .filter((c) => words.every((w) => c.searchText.includes(w)))
      .slice(0, 40);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contacts, q, source]);

  if (params.wo || params.contact) {
    return (
      <Screen>
        <Stack.Screen
          options={{ title: type === "devis" ? "Devis" : "Attestation" }}
        />
        <View style={styles.center}>
          {error ? (
            <Text style={{ color: colors.danger }}>{error}</Text>
          ) : (
            <ActivityIndicator color={colors.primary} />
          )}
          {!error ? (
            <Text style={[styles.info, { color: colors.textSecondary }]}>
              Préparation de {LABEL[type]}…
            </Text>
          ) : null}
        </View>
      </Screen>
    );
  }

  const today = new Date();
  const dayStart = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
  ).getTime();
  const groups: { title: string; items: WorkOrder[] }[] = [
    {
      title: "Aujourd'hui",
      items: list.filter(
        (w) => w.rdv!.start >= dayStart && w.rdv!.start < dayStart + DAY,
      ),
    },
    {
      title: "Interventions précédentes",
      items: list.filter((w) => w.rdv!.start < dayStart),
    },
    {
      title: "À venir",
      items: list.filter((w) => w.rdv!.start >= dayStart + DAY),
    },
  ];
  const go = (p: { wo?: string; contact?: string }) => {
    const ouvrir = (nouveau: boolean) =>
      router.replace({
        pathname: "/document/nouveau",
        params: { ...p, type, ...(nouveau ? { nouveau: "1" } : {}) },
      });
    // Ce rendez-vous a déjà un document : le rouvrir, ou bien en créer un autre
    const deja = p.wo
      ? (docsDuType ?? []).filter((r) => r.workOrderId === p.wo)
      : [];
    if (!deja.length) return ouvrir(true);
    askChoice({
      title:
        type === "devis"
          ? "Ce bon a déjà un devis"
          : "Ce bon a déjà une attestation",
      choices: [
        {
          label: type === "devis" ? "Nouveau devis" : "Nouvelle attestation",
          icon: Icons.add,
          run: () => ouvrir(true),
          testID: "choix-nouveau-document",
        },
        {
          label:
            type === "devis"
              ? "Ouvrir le devis existant"
              : "Ouvrir l'attestation existante",
          icon: Icons.documents,
          run: () => router.replace(`/document/${deja[0].id}`),
          testID: "choix-document-existant",
        },
      ],
    });
  };

  return (
    <Screen testID="nouveau-document">
      <Stack.Screen options={{ title }} />
      {type === "devis" ? (
        <SegmentedControl
          options={[
            { value: "agenda", label: "Agenda" },
            { value: "annuaire", label: "Annuaire" },
          ]}
          value={source}
          onChange={setSource}
          testID="source-devis"
        />
      ) : null}
      <Text style={[styles.info, { color: colors.textSecondary }]}>
        {source === "annuaire"
          ? "Cherchez la résidence ou le locataire : adresse, bailleur et gestionnaire sont repris de l’annuaire."
          : "Choisissez le rendez-vous de l'agenda : bon, adresse, locataire et gestionnaire sont repris automatiquement."}
      </Text>
      <SearchField
        value={q}
        onChangeText={setQ}
        placeholder={
          source === "annuaire"
            ? "Résidence, locataire, adresse…"
            : "N° de bon, résidence, locataire…"
        }
        onClear={() => setQ("")}
      />
      {source === "annuaire" ? (
        fiches.length ? (
          <ListGroup>
            {fiches.map((c, i) => (
              <ListRow
                key={c.id}
                icon={c.cat === "Résidences" ? Icons.home : Icons.person}
                title={c.nom}
                subtitle={[
                  c.cat === "Locataires" ? c.residence : c.bailleur,
                  c.adresse,
                ]
                  .filter(Boolean)
                  .join(" · ")}
                chevron
                separator={i < fiches.length - 1}
                onPress={() => go({ contact: c.id })}
                testID={`fiche-${c.id}`}
              />
            ))}
          </ListGroup>
        ) : (
          <Text style={[styles.info, { color: colors.textSecondary }]}>
            {words.length
              ? "Aucune fiche trouvée."
              : "Tapez un nom pour chercher."}
          </Text>
        )
      ) : (
        <>
          {!events ? <ActivityIndicator color={colors.primary} /> : null}
          {events && !list.length ? (
            <EmptyState
              icon={Icons.calendar}
              title="Aucune intervention"
              message="Aucun rendez-vous trouvé sur les dernières semaines."
            />
          ) : null}
          {groups.map((g) =>
            g.items.length ? (
              <View key={g.title} style={styles.group}>
                <SectionTitle title={g.title} />
                <ListGroup>
                  {g.items.map((wo, i) => (
                    <ListRow
                      key={wo.id}
                      icon={wo.urgence ? Icons.urgent : Icons.calendar}
                      title={`${locataireLabel(wo)} · ${bonRef(wo)}`}
                      subtitle={`${formatDateShortFr(wo.rdv!.start)} ${formatTime(wo.rdv!.start)} · ${wo.residence || wo.adresse.ville}\n${objetCourt(wo.objet)}`}
                      chevron
                      separator={i < g.items.length - 1}
                      onPress={() => go({ wo: wo.id })}
                      testID={`intervention-${wo.id}`}
                    />
                  ))}
                </ListGroup>
              </View>
            ) : null,
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: "center", gap: Spacing.two, paddingTop: Spacing.five },
  info: { fontSize: Type.body },
  group: { gap: Spacing.two },
});

export const ErrorBoundary = avecVerrou(ErreurEcran);

// Couverture du verrou dans cette page modale (au-dessus du verrou de l'appli sur iPhone, F15)
export default avecVerrou(NouveauDocument);
