/**
 * Attestation d'intervention : constat, défauts déjà présents, photos avant / après,
 * compte-rendu, état (terminée / à reprendre), pièces du BPU, mesures, signatures
 * (intervenant + personne présente), export PDF avec le cachet.
 * Enregistrement automatique ; chaque modification garde la version précédente
 * (historique visible par le patron et les secrétaires ; le technicien revoit l'attestation
 * telle qu'il l'a validée, sans les modifications faites ensuite).
 */
import {
  detailsCommande,
  libelleBon,
  lienBon,
  referenceBon,
} from "@/lib/commandes";
import { patchEnvoi } from "@/lib/documents-envoi";
import { CommandeFlux } from "@/components/commande-flux";
import type { ContexteCommande } from "@/components/commande-sheet";
import { StatutIcone } from "@/components/statut-icone";
import {
  useCommandes,
  useAllWorkOrders,
  useBpus,
  useContacts,
  useModelesCompteRendu,
  useMesValidations,
  useReport,
  useReportVersions,
  useReports,
  useUsers,
  useWorkOrder,
} from "@/hooks/use-collection";
import { statutCommande, statutSuiteDevis } from "@/lib/statut-visuel";
import {
  patchSuite,
  peutPoserSuite,
  suiteDe,
  SUITES_DEVIS,
} from "@/lib/suite-devis";
import {
  dejaCommande,
  documentACommander,
  materielDuDocument,
  type MaterielPropose,
} from "@/lib/materiel-document";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  AccessibilityInfo,
  Alert,
  AppState,
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ScrollViewInstance,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BpuPicker } from "@/components/bpu-picker";
import { ControlesCodes } from "@/components/controles-codes";
import {
  cleModeleCR,
  compteRenduAuto,
  modelePour,
  versModeleCR,
} from "@/lib/compte-rendu-auto";
import { enregistrerModeleCompteRendu } from "@/services/modelesCompteRendu";
import { PhotoSection, type NewPhoto } from "@/components/photo-section";
import { SignatureField } from "@/components/signature-field";
import { Etoiles } from "@/components/etoiles";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { GlassSurface, useSurface } from "@/components/ui/glass-surface";
import { SectionRepliable } from "@/components/ui/section-repliable";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon, Icons } from "@/components/ui/icon";
import { IconButton } from "@/components/ui/icon-button";
import { Screen } from "@/components/ui/screen";
import { SectionTitle } from "@/components/ui/section-title";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select } from "@/components/ui/select";
import { Sheet } from "@/components/ui/sheet";
import { TextField } from "@/components/ui/text-field";
import { ChoixMultiples } from "@/components/choix-multiples";
import {
  LIEUX,
  listeSure,
  texteChoix,
  TYPES_ELEMENT,
} from "@/lib/types-lieux";
import {
  Layout,
  MaxContentWidth,
  MinTouchSize,
  Radius,
  Spacing,
  Type,
} from "@/constants/theme";
import { useChromeInsets } from "@/hooks/use-chrome-insets";
import { useIsDesktop } from "@/hooks/use-layout-format";
import { useAuth } from "@/hooks/use-auth";
import {
  ancienneAGarder,
  devientAuteur,
  suiteValidation,
} from "@/lib/historique-attestation";
import { GoproAttente, photosSurLaGopro } from "@/components/gopro-attente";
import { DocumentsLies } from "@/components/documents-lies";
import { ListGroup, ListRow } from "@/components/ui/list-row";
import { bonDuDocument, documentsAssocies } from "@/lib/liens";
import { useDesign } from "@/hooks/use-design";
import {
  PHOTO_KINDS,
  SIGNATAIRE_LABELS,
  attestationManques,
  defaultSignataire,
  photoPathsOf,
  signataireOptions,
  signatairePrefill,
} from "@/lib/attestation";
import { bpuPourBon } from "@/lib/bpu";
import { exportAttestation } from "@/lib/export-attestation";
import { versionDuTechnicien } from "@/lib/version-technicien";
import {
  formatAdresse,
  formatDateFr,
  formatEuro,
  formatPhoneFr,
  lineTotalHT,
} from "@/lib/format";
import {
  canEditReport,
  canSeePrices,
  canSeeVersions,
  doitSAjouterAuBon,
  isEditorRole,
  MESSAGE_AJOUT_BUREAU,
  peutSAjouterAuBon,
} from "@/lib/permissions";
import { avecPrix, prixDesLignes } from "@/lib/prix";
import { montrerCoche } from "@/lib/coche";
import { showToast } from "@/lib/toast";
import { champsChanges, choisir, rebaser } from "@/lib/conflits";
import {
  ConflitSheet,
  RefusSheet,
  type Conflit,
} from "@/components/conflit-sheet";
import {
  oublierRefusee,
  renvoyerRefusee,
  useRefusees,
} from "@/services/file-envoi";
import { findLocataire } from "@/lib/annuaire-auto";
import { updateContact } from "@/services/contacts";
import { ChoisirBonDocument } from "@/components/choisir-bon-document";
import { enLigne } from "@/lib/hors-ligne/reseau";
import { attribuerNumeroDevis, CompteurNonRegle } from "@/services/compteurs";
import { majAnnuaire } from "@/lib/annuaire-update";
import {
  addReportVersion,
  ecriteIci,
  nouvelleVersionId,
  deleteReport,
  updateReport,
  type ReportPatch,
} from "@/services/reports";
import { envoyerFichierPlusTard } from "@/services/uploads";
import { ajouterAuBon, updateWorkOrder } from "@/services/workOrders";
import type {
  WorkOrder,
  DevisPoste,
  IntervenantSignature,
  Mesure,
  Report,
  ReportLine,
  ReportPhoto,
  ReportSignature,
  ReportVersion,
  Signataire,
  SuiteDevis,
} from "@/types/models";

type Form = Pick<
  Report,
  "dateIntervention" | "constat" | "travauxRealises" | "lignes"
> &
  Required<
    Pick<
      Report,
      | "defautsConstates"
      | "photos"
      | "etatIntervention"
      | "resteAFaire"
      | "mesures"
      | "typesElement"
      | "lieux"
    >
  > & {
    bpuId: string | null;
    signature: ReportSignature | null;
    intervenant: IntervenantSignature | null;
    signataire: Signataire;
    sigNom: string;
    sigQualite: string;
    sigTel: string;
    sigMail: string;
    avisNote: number;
    avisTexte: string;
    postes: DevisPoste[];
    batiment: string;
    logement: string;
    objet: string;
  };

/** Valeur du menu pour « en attente de réponse » (pas de suite) */
const ATTENTE = "attente";

const isoToFr = (iso: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split("-").reverse().join("/") : iso;
const frToIso = (fr: string) => {
  const m = fr.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : "";
};

/** Date du jour (décalée de n jours en arrière) au format aaaa-mm-jj, heure locale */
const isoDuJour = (joursAvant = 0) => {
  const d = new Date();
  d.setDate(d.getDate() - joursAvant);
  const deux = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;
};

/** Champs vers lesquels le bouton du bas peut amener, dans l'ordre de la page */
type Cible =
  | "entete"
  | "reste"
  | "constat"
  | "lignes"
  | "compteRendu"
  | "photos"
  | "sigIntervenant"
  | "sigPlace";
const ORDRE_CIBLES: Cible[] = [
  "entete",
  "reste",
  "constat",
  "lignes",
  "compteRendu",
  "photos",
  "sigIntervenant",
  "sigPlace",
];
/** Devis : la description des travaux vient avant le détail des prestations */
const ORDRE_CIBLES_DEVIS: Cible[] = [
  "entete",
  "constat",
  "photos",
  "compteRendu",
  "lignes",
  "sigIntervenant",
  "sigPlace",
];

/** Retrouve le champ à compléter à partir du libellé « il manque … » */
function cibleDuManque(manque: string): Cible {
  if (/photo/i.test(manque)) return "photos";
  if (/intervenant/i.test(manque)) return "sigIntervenant";
  if (/signat/i.test(manque)) return "sigPlace";
  if (/reste/i.test(manque)) return "reste";
  if (/constat/i.test(manque)) return "constat";
  if (/compte-rendu|travaux/i.test(manque)) return "compteRendu";
  if (/ligne|prix|code/i.test(manque)) return "lignes";
  return "entete";
}

function formFrom(r: Report): Form {
  const kind = r.signature?.signataire ?? defaultSignataire(r);
  const pre = r.signature ?? signatairePrefill(kind, r);
  return {
    dateIntervention: r.dateIntervention,
    constat: r.constat ?? "",
    travauxRealises: r.travauxRealises ?? "",
    lignes: r.lignes ?? [],
    defautsConstates: r.defautsConstates ?? "",
    photos: r.photos ?? [],
    etatIntervention: r.etatIntervention ?? "terminee",
    resteAFaire: r.resteAFaire ?? "",
    mesures: r.mesures ?? [],
    typesElement: listeSure(r.typesElement),
    lieux: listeSure(r.lieux),
    bpuId: r.bpuId ?? null,
    signature: r.signature ?? null,
    intervenant: r.intervenant ?? null,
    signataire: kind,
    sigNom: pre.nom ?? "",
    sigQualite: pre.qualite ?? "",
    sigTel: pre.telephone ?? "",
    sigMail: pre.mail ?? "",
    avisNote: r.avisLocataire?.note ?? 0,
    avisTexte: r.avisLocataire?.texte ?? "",
    postes: r.postes ?? [],
    batiment: r.batiment ?? "",
    logement: r.logement ?? "",
    objet: r.objet ?? "",
  };
}

function patchFrom(f: Form): ReportPatch {
  const signature: ReportSignature | null = f.signature?.image
    ? {
        signataire: f.signataire,
        nom: f.sigNom.trim(),
        qualite: f.sigQualite.trim(),
        telephone: f.sigTel.trim(),
        mail: f.sigMail.trim(),
        image: f.signature.image,
        signedAt: f.signature.signedAt,
      }
    : null;
  return {
    dateIntervention: f.dateIntervention,
    constat: f.constat,
    travauxRealises: f.travauxRealises,
    lignes: f.lignes,
    defautsConstates: f.defautsConstates,
    photos: f.photos,
    photoPaths: photoPathsOf(f.photos),
    etatIntervention: f.etatIntervention,
    resteAFaire: f.etatIntervention === "a_reprendre" ? f.resteAFaire : "",
    mesures: f.mesures,
    typesElement: f.typesElement,
    lieux: f.lieux,
    ...(f.bpuId ? { bpuId: f.bpuId } : {}),
    signature,
    avisLocataire:
      f.signataire === "locataire" && (f.avisNote || f.avisTexte.trim())
        ? {
            note: f.avisNote,
            ...(f.avisTexte.trim() ? { texte: f.avisTexte.trim() } : {}),
          }
        : null,
    intervenant: f.intervenant,
    postes: f.postes,
    batiment: f.batiment,
    logement: f.logement,
    objet: f.objet,
  };
}

export default function AttestationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: report, loading } = useReport(id);
  const { user, role } = useAuth();
  const uid = user?.uid ?? null;
  // Technicien : une fois son attestation validée, il la revoit telle qu'il l'a faite,
  // jamais les modifications faites ensuite par le bureau (lib/version-technicien)
  const technicien = role === "ouvrier" && report?.type === "attestation";
  const { data: mesValidations, loading: chargeValidations } =
    useMesValidations(report?.id, uid, technicien);
  const vue = report ? versionDuTechnicien(report, uid, mesValidations) : null;
  // Même objet tant que la version montrée ne change pas (pas de remise à zéro de la fiche)
  const cleVue = vue
    ? `${mesValidations?.[0]?.id}|${vue.status}|${vue.envoyeLe ?? ""}`
    : null;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const vueStable = useMemo(() => vue, [cleVue]);
  if (!report || (technicien && chargeValidations)) {
    return (
      <Screen>
        <Stack.Screen options={{ title: "Attestation" }} />
        {loading ? (
          <ActivityIndicator />
        ) : (
          <EmptyState
            icon={Icons.documents}
            title="Attestation introuvable"
            message="Elle a peut-être été supprimée."
          />
        )}
      </Screen>
    );
  }
  return vueStable ? (
    <Editor key={`${report.id}|technicien`} report={vueStable} lectureSeule />
  ) : (
    <Editor key={report.id} report={report} />
  );
}

function Editor({
  report,
  lectureSeule = false,
}: {
  report: Report;
  /** Version validée du technicien (modifiée ensuite par le bureau) : lecture seule */
  lectureSeule?: boolean;
}) {
  const { colors } = useDesign();
  const { user, role } = useAuth();
  const uid = user?.uid ?? null;
  // Un document validé est verrouillé ; on le déverrouille à la main pour le modifier
  const verrouille = report.status !== "brouillon";
  // Historique (anciennes versions) : bureau seulement ; ailleurs seule la dernière version
  // se voit (le technicien, lui, revoit la version qu'il a validée)
  const showVersions = !lectureSeule && canSeeVersions(role);
  const voitPrix = canSeePrices(role);
  const devis = report.type === "devis";
  const { data: bpus } = useBpus();
  // Toute l'équipe (le technicien choisit l'intervenant parmi ceux prévus sur le bon)
  const { data: users } = useUsers();
  const { data: commandes } = useCommandes(user?.uid, role !== "ouvrier");
  const { data: contacts } = useContacts();
  const { data: versions } = useReportVersions(report.id, showVersions);
  // Bon et autres documents associés (par le bon, sinon par le n° de bon)
  const { data: bonDirect } = useWorkOrder(report.workOrderId);
  const { data: tousBons } = useAllWorkOrders(
    !report.workOrderId && !!report.numeroBon?.trim(),
  );
  const { data: tousDocs } = useReports();
  const bon = bonDirect ?? (tousBons ? bonDuDocument(report, tousBons) : null);
  // Le bon lu par `workOrderId` seulement (comme les règles du serveur)
  const editable = !lectureSeule && canEditReport(role, uid, report, bonDirect);
  const associes = useMemo(
    () => (tousDocs ? documentsAssocies(report, bon, tousDocs) : []),
    [tousDocs, report, bon],
  );

  const [f, setF] = useState<Form>(() => {
    const init = formFrom(report);
    // L'ouvrier qui ouvre l'attestation est l'intervenant proposé par défaut
    if (
      !init.intervenant &&
      editable &&
      user &&
      (user.role === "ouvrier" || role === "admin")
    )
      init.intervenant = {
        uid: user.uid,
        nom: user.displayName,
        image: null,
        signedAt: null,
      };
    return init;
  });
  const [saved, setSaved] = useState<"ok" | "saving" | "error">("ok");
  const [scrollLock] = useState(false);
  const [bpuOpen, setBpuOpen] = useState(false);
  const [posteCible, setPosteCible] = useState<number | null>(null);
  const [prixText, setPrixText] = useState<Record<number, string>>({});
  const [historyOpen, setHistoryOpen] = useState(false);
  const [commandeOuverte, setCommandeOuverte] = useState(false);
  const [propose, setPropose] = useState<MaterielPropose | null>(null);
  const [choixBon, setChoixBon] = useState(false);
  const [busy, setBusy] = useState<
    | "pdf"
    | "valider"
    | "brouillon"
    | "supprimer"
    | "deverrouiller"
    | "envoye"
    | null
  >(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const firstChange = useRef(true);
  const dirty = useRef(false);
  const latest = useRef(report);
  useEffect(() => {
    latest.current = report;
  }, [report]);
  /** La fiche telle qu'elle est sur le serveur (point de départ des modifications d'ici) */
  const baseRef = useRef<Form>(formFrom(report));
  const [conflit, setConflit] = useState<Conflit<Form> | null>(null);
  // Modification refusée par le serveur et gardée sur le téléphone
  const refusees = useRefusees(`reports/${report.id}`);
  const [refusVu, setRefusVu] = useState<string | null>(null);
  const refus = refusees.find((o) => o.id !== refusVu) ?? null;
  const textesRefus: [string, string][] | null = refus
    ? Object.entries(refus.data ?? {}).flatMap(([k, v]) =>
        typeof v === "string" &&
        v.trim() &&
        !["numeroBon", "updatedBy"].includes(k)
          ? [[k, v] as [string, string]]
          : [],
      )
    : null;
  const [dateText, setDateText] = useState(isoToFr(report.dateIntervention));

  // N° de devis : donné par le compteur dès que le devis est sur le serveur, jamais tapé
  const [numeroAttente, setNumeroAttente] = useState<string | null>(null);
  const numeroEnCours = useRef(false);
  useEffect(() => {
    if (!devis || report.numeroDevis?.trim() || !editable || !uid) return;
    // Hors ligne : rien n'est demandé (le message vient de messageNumero)
    if (numeroEnCours.current || !enLigne()) return;
    numeroEnCours.current = true;
    attribuerNumeroDevis(report.id, uid)
      .then(() => setNumeroAttente(null))
      .catch((e: unknown) =>
        setNumeroAttente(
          e instanceof CompteurNonRegle
            ? e.message
            : "Le numéro sera donné dès que le devis sera arrivé au serveur.",
        ),
      )
      .finally(() => {
        numeroEnCours.current = false;
      });
  }, [devis, report.id, report.numeroDevis, report.updatedAt, editable, uid]);
  const messageNumero = !enLigne()
    ? "Le numéro sera donné dès le retour du réseau."
    : (numeroAttente ?? "Attribution du numéro…");

  const set = (p: Partial<Form>) => {
    if (!editable || verrouille) return;
    dirty.current = true;
    setF((cur) => ({ ...cur, ...p }));
  };

  const by = { uid: uid ?? "", nom: user?.displayName ?? "" };

  /**
   * Seulement les champs changés ici, avec leur valeur d'avant : sur le serveur, un champ
   * modifié ailleurs entre-temps n'est pas écrasé (téléphone hors ligne qui revient).
   */
  const modifsIci = (form: Form) => {
    const avant = patchFrom(baseRef.current) as Record<string, unknown>;
    const apres = patchFrom(form) as Record<string, unknown>;
    const champs = champsChanges(avant, apres);
    return {
      patch: choisir(apres, champs) as ReportPatch,
      verif: { garde: choisir(avant, champs), by },
    };
  };

  // Enregistrement automatique sur le serveur (file d'envoi si pas de réseau) ;
  // la version d'avant est gardée à la première modification
  const fRef = useRef(f);
  useEffect(() => {
    fRef.current = f;
  }, [f]);
  /** Une modification pas encore partie vers le serveur */
  const nonEnvoye = useRef(false);
  /** Brouillon supprimé : plus rien n'est envoyé */
  const supprime = useRef(false);
  /** Première modification d'ici : l'état d'avant reste dans l'historique s'il est d'un autre */
  const garderAncienne = async () => {
    const cur = latest.current;
    if (!firstChange.current) return;
    firstChange.current = false;
    if (cur.updatedAt <= cur.createdAt && cur.status === "brouillon") return;
    if (!ancienneAGarder(cur, by.uid)) return;
    try {
      await addReportVersion(cur, "avant_modification", by);
    } catch (e) {
      firstChange.current = true;
      throw e;
    }
  };
  const sauver = async () => {
    // Lecture seule (version validée du technicien) : rien ne part jamais au serveur
    if (!editable || !nonEnvoye.current || supprime.current) return;
    nonEnvoye.current = false;
    try {
      await garderAncienne();
      const envoye = fRef.current;
      const { patch, verif } = modifsIci(envoye);
      if (Object.keys(patch).length) {
        await updateReport(
          report.id,
          { ...patch, ...devientAuteur(latest.current, by.uid) },
          verif,
        );
        baseRef.current = envoye;
      }
      if (!nonEnvoye.current) setSaved("ok");
    } catch {
      nonEnvoye.current = true;
      setSaved("error");
    }
  };
  useEffect(() => {
    if (!dirty.current) return;
    nonEnvoye.current = true;
    setSaved("saving");
    const t = setTimeout(() => void sauver(), 500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f]);
  // En quittant l'écran ou en passant l'appli en arrière-plan : envoi immédiat, rien n'est perdu
  useEffect(() => {
    const sub = AppState.addEventListener("change", (etat) => {
      if (etat !== "active") void sauver();
    });
    return () => {
      sub.remove();
      void sauver();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Modifié sur un autre appareil (secrétaire au bureau, autre technicien) : la fiche se met
  // à jour en direct. Ce qui a été changé ici et pas encore envoyé est gardé ; si le même
  // champ a changé des deux côtés, la personne choisit la version à garder.
  const majDistante = useRef(report.updatedAt);
  // Prix rangés à part : ils peuvent arriver après la ligne (ajoutée par un technicien), sans
  // que updatedAt change ; repris sans message
  const prixServeur = report.lignes.map((l) => l.prixUnitaireHT).join("|");
  const prixVus = useRef(prixServeur);
  useEffect(() => {
    const prixSeuls = report.updatedAt === majDistante.current;
    if (prixSeuls && prixServeur === prixVus.current) return;
    majDistante.current = report.updatedAt;
    prixVus.current = prixServeur;
    if (
      !report.updatedBy ||
      (prixSeuls
        ? report.updatedBy === uid && nonEnvoye.current
        : report.updatedBy === uid && ecriteIci(report.updatedAt))
    )
      return;
    // Sa version entre dans l'historique si elle est modifiée ici à son tour
    if (report.updatedBy !== uid) firstChange.current = true;
    const serveur = formFrom(report);
    const ici = fRef.current;
    const { fiche, conflits } = rebaser(baseRef.current, ici, serveur);
    baseRef.current = serveur;
    // Reste-t-il des modifications d'ici à envoyer ?
    dirty.current = champsChanges(serveur, fiche).length > 0;
    setF(fiche);
    setDateText(isoToFr(fiche.dateIntervention));
    const qui = (users ?? []).find(
      (u) => u.uid === report.updatedBy,
    )?.displayName;
    if (conflits.length) {
      setConflit({ qui: qui ?? null, champs: conflits, ici, serveur });
      return;
    }
    if (prixSeuls) return;
    showToast(
      qui && report.updatedBy !== uid
        ? `Mis à jour par ${qui}`
        : "Mis à jour depuis un autre appareil",
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [report.updatedAt, prixServeur]);

  const bailleurBpus = useMemo(
    () =>
      (bpus ?? []).filter(
        (b) => b.bailleur.toLowerCase() === report.bailleur.toLowerCase(),
      ),
    [bpus, report.bailleur],
  );
  const bpuId =
    f.bpuId ??
    bpuPourBon(report.bailleur, null, bpus ?? [])?.id ??
    bailleurBpus[0]?.id ??
    null;
  const bpuCourant = (bpus ?? []).find((b) => b.id === bpuId) ?? null;
  // Compte-rendu corrigé par le bureau pour ces codes BPU : il remplace le texte automatique
  const bureau = isEditorRole(role);
  const { data: modelesCR } = useModelesCompteRendu();
  const modeleCR = devis
    ? null
    : modelePour(report.bailleur, f.lignes, modelesCR);
  const entreeCR = {
    lignes: f.lignes,
    objet: f.objet,
    etatIntervention: f.etatIntervention,
    resteAFaire: f.resteAFaire,
  };
  const crAuto = useMemo(
    () =>
      compteRenduAuto(
        {
          lignes: f.lignes,
          objet: f.objet,
          etatIntervention: f.etatIntervention,
          resteAFaire: f.resteAFaire,
        },
        modeleCR,
      ),
    [f.lignes, f.objet, f.etatIntervention, f.resteAFaire, modeleCR],
  );
  /** Le patron ou une secrétaire a retouché le compte-rendu sur cet écran */
  const crCorrigeParBureau = useRef(false);
  // Attestation : le compte-rendu suit les codes BPU tant qu'il n'a pas été modifié à la main
  const crAutoPrec = useRef(crAuto);
  useEffect(() => {
    const prec = crAutoPrec.current;
    crAutoPrec.current = crAuto;
    if (devis || !editable || verrouille) return;
    if (!f.lignes.length || crAuto === f.travauxRealises) return;
    if (!f.travauxRealises.trim() || f.travauxRealises === prec)
      set({ travauxRealises: crAuto });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [crAuto]);
  // Patron et secrétaires : toute l'équipe ; technicien : lui-même et les techniciens prévus
  // sur le bon (deux techniciens sur la même intervention), plus l'intervenant déjà choisi
  const intervenantActuel = f.intervenant?.uid ?? null;
  const intervenants = useMemo(() => {
    const permis =
      role === "ouvrier"
        ? new Set<string>(
            [uid, intervenantActuel, ...(bonDirect?.assignedTo ?? [])].filter(
              (x): x is string => !!x,
            ),
          )
        : null;
    return (users ?? [])
      .filter((u) => u.active && u.role !== "secretaire")
      .filter((u) => !permis || permis.has(u.uid))
      .sort((a, b) => a.displayName.localeCompare(b.displayName))
      .map((u) => ({ value: u.uid, label: u.displayName }));
  }, [users, role, uid, intervenantActuel, bonDirect]);
  const choisirIntervenant = (v: string) => {
    const u = (users ?? []).find((x) => x.uid === v);
    if (!u) return;
    set({
      intervenant: {
        uid: u.uid,
        nom: u.displayName,
        image: f.intervenant?.uid === u.uid ? f.intervenant.image : null,
        signedAt: null,
      },
    });
  };
  /** Liste « Intervenant » (en-tête, et carte de signature tant qu'il n'est pas choisi) */
  const selectIntervenant = (testID: string) => (
    <Select
      label="Intervenant"
      value={f.intervenant?.uid ?? null}
      options={intervenants}
      placeholder="Qui a fait l'intervention ?"
      onChange={choisirIntervenant}
      testID={testID}
    />
  );

  const sigForm = {
    ...report,
    signature: f.signature ? { ...f.signature, nom: f.sigNom } : null,
  };
  const manques = devis
    ? [
        ...(f.constat.trim() ? [] : ["le constat"]),
        ...(f.travauxRealises.trim() ? [] : ["les travaux proposés"]),
        ...(f.lignes.length ? [] : ["au moins une ligne de prix"]),
        ...(f.photos.length ? [] : ["au moins une photo"]),
        ...(report.numeroDevis?.trim() ? [] : ["le numéro du devis"]),
      ]
    : [
        ...attestationManques({
          ...sigForm,
          ...patchFrom(f),
          signature: f.signature ? { ...f.signature, nom: f.sigNom } : null,
        } as Report),
        ...(f.intervenant?.image ? [] : ["la signature de l'intervenant"]),
      ];
  // Signature sur place : on dit qui doit signer (« la signature du locataire »)
  const quiSigne = SIGNATAIRE_LABELS[f.signataire].replace(
    /^(Le|La|Une|Un) /,
    (m) =>
      m === "Le "
        ? "du "
        : m === "La "
          ? "de la "
          : m === "Une "
            ? "d'une "
            : "d'un ",
  );
  // Dans l'ordre de la page
  const ordre = devis ? ORDRE_CIBLES_DEVIS : ORDRE_CIBLES;
  const libellesManques = [...manques]
    .sort(
      (a, b) =>
        ordre.indexOf(cibleDuManque(a)) - ordre.indexOf(cibleDuManque(b)),
    )
    .map((m) => (m === "la signature" ? `la signature ${quiSigne}` : m));
  /** Texte court du bouton du bas : ce qu'il faut faire, avec un verbe */
  const actionDuManque = (m: string) => {
    switch (cibleDuManque(m)) {
      case "sigIntervenant":
        if (!f.intervenant) return "Choisir l'intervenant";
        return f.intervenant.uid === uid
          ? "Signer comme intervenant"
          : `Faire signer ${f.intervenant.nom}`;
      case "sigPlace":
        return /nom/i.test(m)
          ? "Écrire le nom du signataire"
          : `Faire signer ${SIGNATAIRE_LABELS[f.signataire].toLowerCase()}`;
      case "constat":
        return "Écrire le constat";
      case "compteRendu":
        return devis ? "Décrire les travaux" : "Écrire le compte-rendu";
      case "reste":
        return "Dire ce qui reste à faire";
      case "lignes":
        return "Ajouter une ligne de prix";
      case "photos":
        return "Ajouter une photo";
      default:
        return /date/i.test(m) ? "Mettre la date" : `Compléter : ${m}`;
    }
  };
  // Premier champ à compléter, dans l'ordre de la page
  // (le n° de devis ne se tape pas : on n'y envoie pas, on dit seulement qu'on l'attend)
  const numeroManquant = manques.some((m) => /num[ée]ro/i.test(m));
  const premierManque =
    manques
      .filter((m) => !/num[ée]ro/i.test(m))
      .map((m) => ({
        cible: cibleDuManque(m),
        action: actionDuManque(m),
        libelle: m === "la signature" ? `la signature ${quiSigne}` : m,
      }))
      .sort((a, b) => ordre.indexOf(a.cible) - ordre.indexOf(b.cible))[0] ??
    null;

  // Position de chaque carte dans la page, pour y amener le technicien
  const chrome = useChromeInsets();
  const safe = useSafeAreaInsets();
  const desktop = useIsDesktop();
  const rayonCarte = useSurface({ variant: "card" }).radius;
  const positions = useRef<Partial<Record<Cible, number>>>({});
  const [surligne, setSurligne] = useState<Cible | null>(null);
  const minuteurSurligne = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (minuteurSurligne.current) clearTimeout(minuteurSurligne.current);
    },
    [],
  );
  const allerA = (cible: Cible, libelle: string) => {
    Keyboard.dismiss();
    AccessibilityInfo.announceForAccessibility(`À remplir : ${libelle}`);
    const y = positions.current[cible] ?? 0;
    scrollRef.current?.scrollTo({
      y: Math.max(0, y - chrome.top - Spacing.three),
      animated: true,
    });
    setSurligne(cible);
    if (minuteurSurligne.current) clearTimeout(minuteurSurligne.current);
    minuteurSurligne.current = setTimeout(() => setSurligne(null), 2200);
  };
  /** Carte repérable : le bouton du bas peut y amener et l'entourer un instant */
  const cible = (c: Cible, contenu: ReactNode) => (
    <View
      key={`cible-${c}`}
      onLayout={(e) => {
        positions.current[c] = e.nativeEvent.layout.y;
      }}
      testID={`cible-${c}`}
    >
      {contenu}
      {surligne === c ? (
        <View
          pointerEvents="none"
          style={[
            styles.surligne,
            { borderColor: colors.danger, borderRadius: rayonCarte + 3 },
          ]}
          testID="surligne"
        />
      ) : null}
    </View>
  );

  // Barre du bas : masquée pendant la saisie au clavier (elle cacherait le champ)
  const [clavier, setClavier] = useState(false);
  useEffect(() => {
    const a = Keyboard.addListener("keyboardDidShow", () => setClavier(true));
    const b = Keyboard.addListener("keyboardDidHide", () => setClavier(false));
    return () => {
      a.remove();
      b.remove();
    };
  }, []);
  const [hauteurBarre, setHauteurBarre] = useState(120);

  const addPhoto = async (kind: ReportPhoto["kind"], p: NewPhoto) => {
    // 100 photos au plus par document (règle Firestore)
    if (f.photos.length >= 100) {
      showToast("100 photos au plus par document.");
      return;
    }
    const ext = p.mimeType.includes("png") ? "png" : "jpg";
    const path = `reports/${report.id}/photos/${kind}-${uid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    await envoyerFichierPlusTard(p.uri, path, p.mimeType);
    setF((cur) => {
      dirty.current = true;
      return {
        ...cur,
        photos: [...cur.photos, { path, kind, takenAt: Date.now() }],
      };
    });
  };

  const setLine = (i: number, patch: Partial<ReportLine> | null) =>
    set({
      lignes: patch
        ? f.lignes.map((l, j) => (j === i ? { ...l, ...patch } : l))
        : f.lignes.filter((_, j) => j !== i),
    });
  const setMesure = (i: number, patch: Partial<Mesure> | null) =>
    set({
      mesures: patch
        ? f.mesures.map((m, j) => (j === i ? { ...m, ...patch } : m))
        : f.mesures.filter((_, j) => j !== i),
    });

  const chooseSignataire = (k: Signataire) => {
    const pre = signatairePrefill(k, report);
    set({
      signataire: k,
      sigNom: pre.nom ?? "",
      sigQualite: pre.qualite ?? "",
      sigTel: pre.telephone ?? "",
      sigMail: pre.mail ?? "",
    });
  };

  /** Annuaire tenu à jour avec le locataire et le bon du document (sans attendre) */
  const versAnnuaire = (r: Report) => {
    void majAnnuaire(
      {
        numeroBon: r.numeroBon,
        bailleur: r.bailleur,
        residence: r.residence,
        adresse: r.adresse,
        lieuType: r.lieuType,
        locataire: r.locataire,
        objet: r.objet,
        workOrderId: r.workOrderId ?? undefined,
      },
      contacts,
    );
  };

  /** Devis validé : bâtiment et logement gardés sur la fiche du locataire (repris au prochain devis) */
  const majBatLogt = () => {
    const batiment = f.batiment.trim();
    const logement = f.logement.trim();
    if (!contacts || (!batiment && !logement)) return;
    const fiche =
      contacts.find(
        (c) => c.id === report.contactId && c.cat === "Locataires",
      ) ?? (report.locataire?.nom ? findLocataire(report, contacts) : null);
    if (!fiche) return;
    const patch = {
      ...(batiment && batiment !== fiche.batiment ? { batiment } : {}),
      ...(logement && logement !== fiche.logement ? { logement } : {}),
    };
    if (Object.keys(patch).length)
      void updateContact(fiche.id, patch).catch(() => undefined);
  };

  /** Associe un autre bon de travaux (ou aucun) : chaque intervention a son bon */
  const associerBon = async (wo: WorkOrder | null) => {
    setChoixBon(false);
    if (wo?.id === report.workOrderId) return;
    // Pas prévu sur ce bon : s'y ajouter d'abord (le serveur refuse sinon, N6)
    const ajouter = !!wo && doitSAjouterAuBon(role, user?.uid, wo);
    if (wo && ajouter && !peutSAjouterAuBon(wo)) {
      showToast(MESSAGE_AJOUT_BUREAU);
      return;
    }
    try {
      const apres =
        wo && ajouter && user ? await ajouterAuBon(wo, user.uid) : undefined;
      await garderAncienne();
      const auteur = devientAuteur(latest.current, by.uid);
      await updateReport(
        report.id,
        wo
          ? {
              ...auteur,
              workOrderId: wo.id,
              numeroBon: wo.numeroBon,
              ...(f.objet.trim() ? {} : { objet: wo.objet }),
            }
          : { ...auteur, workOrderId: null, numeroBon: "" },
        undefined,
        apres,
      );
      if (wo && !f.objet.trim()) setF((cur) => ({ ...cur, objet: wo.objet }));
      showToast(wo ? `Associé au ${libelleBon(wo.numeroBon)}` : "Bon retiré");
    } catch {
      showToast("Le bon n'a pas pu être associé.");
    }
  };

  /**
   * Compte-rendu retouché par le patron ou une secrétaire : il devient le texte
   * pré-rempli pour les mêmes codes BPU chez ce bailleur. Renvoie les codes, ou null.
   */
  const garderModeleCR = async (): Promise<string | null> => {
    if (devis || !bureau || !crCorrigeParBureau.current) return null;
    const texte = f.travauxRealises.trim();
    const cle = cleModeleCR(report.bailleur, f.lignes);
    if (!cle || !texte || texte === crAuto.trim()) return null;
    try {
      await enregistrerModeleCompteRendu({
        id: cle.id,
        bailleur: report.bailleur,
        codes: cle.codes,
        texte: versModeleCR(texte, entreeCR),
        majLe: Date.now(),
        majPar: by.uid,
        majParNom: by.nom,
      });
      crCorrigeParBureau.current = false;
      return cle.codes.join(", ");
    } catch {
      return null;
    }
  };

  const valider = async () => {
    setBusy("valider");
    try {
      const valideLe = Date.now();
      const avant = latest.current;
      const validation = {
        ...by,
        le: valideLe,
        nouvelle: nouvelleVersionId(report.id),
      };
      // Redécidé au serveur pour une attestation : elle a pu changer entre-temps
      const suite = suiteValidation(avant, validation);
      const m = modifsIci(f);
      if (!devis && Object.keys(m.patch).length) await garderAncienne();
      const fresh = {
        ...latest.current,
        ...patchFrom(f),
        ...suite,
        status: "finalise" as const,
        valideLe,
      };
      // Devis : version gardée avant, les règles l'acceptent encore tant que c'est un brouillon.
      // Attestation : version écrite avec le document.
      if (devis) await addReportVersion(fresh as Report, "validation", by);
      await updateReport(
        report.id,
        { ...m.patch, ...suite, status: "finalise", valideLe },
        m.verif,
        undefined,
        devis ? undefined : validation,
      );
      baseRef.current = f;
      versAnnuaire(fresh as Report);
      if (devis) majBatLogt();
      if (report.workOrderId && !devis) {
        await updateWorkOrder(report.workOrderId, {
          status: f.etatIntervention === "terminee" ? "termine" : "en_cours",
        }).catch(() => undefined);
      }
      const modele = await garderModeleCR();
      montrerCoche(
        modele
          ? `Attestation validée. Compte-rendu repris pour ${modele}.`
          : devis
            ? "Devis validé"
            : "Attestation validée",
      );
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    } catch {
      showToast("L'attestation n'a pas pu être validée.");
    } finally {
      setBusy(null);
    }
  };

  const enregistrerBrouillon = async () => {
    setBusy("brouillon");
    try {
      const m = modifsIci(f);
      if (Object.keys(m.patch).length) {
        await garderAncienne();
        await updateReport(
          report.id,
          { ...m.patch, ...devientAuteur(latest.current, by.uid) },
          m.verif,
        );
        baseRef.current = f;
      }
      versAnnuaire({ ...latest.current, ...patchFrom(f) } as Report);
      dirty.current = false;
      setSaved("ok");
      showToast("Brouillon enregistré");
      if (router.canGoBack()) router.back();
    } catch {
      showToast("Le brouillon n'a pas pu être enregistré.");
    } finally {
      setBusy(null);
    }
  };

  // Brouillon (attestation ou devis) supprimé pour de bon, après confirmation
  const supprimerBrouillon = () => {
    const go = async () => {
      setBusy("supprimer");
      supprime.current = true;
      nonEnvoye.current = false;
      dirty.current = false;
      try {
        await deleteReport(report.id);
        showToast("Brouillon supprimé");
        if (router.canGoBack()) router.back();
        else router.replace("/");
      } catch {
        supprime.current = false;
        showToast("Le brouillon n'a pas pu être supprimé.");
        setBusy(null);
      }
    };
    const texte = devis
      ? `Le devis${report.numeroDevis ? ` ${report.numeroDevis}` : ""} et tout ce qui y a été saisi seront effacés. Son n° ne sera pas réutilisé. Impossible de revenir en arrière.`
      : "L'attestation et tout ce qui y a été saisi seront effacés. Impossible de revenir en arrière.";
    if (Platform.OS === "web") {
      if (window.confirm(`Supprimer le brouillon ?\n\n${texte}`)) void go();
    } else {
      Alert.alert("Supprimer le brouillon", texte, [
        { text: "Annuler", style: "cancel" },
        {
          text: "Supprimer",
          style: "destructive",
          onPress: () => void go(),
        },
      ]);
    }
  };
  const peutSupprimer = report.status === "brouillon" && editable && !!uid;

  const deverrouiller = async () => {
    setBusy("deverrouiller");
    try {
      await updateReport(report.id, { status: "brouillon" });
      showToast("Déverrouillé : validez à nouveau quand c’est fini");
    } catch {
      showToast("Impossible de déverrouiller.");
    } finally {
      setBusy(null);
    }
  };

  const peutMarquer = role === "admin" || role === "secretaire";
  /** Photos prises depuis la montre et pas encore copiées : le bailleur recevrait un PDF sans elles */
  const photosPretes = async (): Promise<boolean> => {
    const n = await photosSurLaGopro(report.photos ?? []);
    if (!n) return true;
    const titre = `${n} photo${n > 1 ? "s" : ""} encore sur la GoPro`;
    const texte = "Le PDF ne les contient pas. Continuer quand même ?";
    if (Platform.OS === "web") return window.confirm(`${titre}\n\n${texte}`);
    return new Promise((ok) =>
      Alert.alert(
        titre,
        texte,
        [
          { text: "Annuler", style: "cancel", onPress: () => ok(false) },
          { text: "Continuer sans elles", onPress: () => ok(true) },
        ],
        { cancelable: true, onDismiss: () => ok(false) },
      ),
    );
  };
  const marquerEnvoye = async (envoye: boolean) => {
    setBusy("envoye");
    try {
      if (envoye && !(await photosPretes())) return;
      await updateReport(report.id, patchEnvoi(envoye));
      showToast(
        envoye
          ? "Marqué comme envoyé au bailleur"
          : "Remis dans les documents non traités",
      );
    } catch {
      showToast("Impossible d'enregistrer.");
    } finally {
      setBusy(null);
    }
  };

  const suite = suiteDe(report);
  const optionsSuite = [
    { value: ATTENTE, label: "En attente de réponse" },
    ...SUITES_DEVIS.map((x) => ({ value: x.id as string, label: x.libelle })),
  ].filter((o) =>
    peutPoserSuite(
      peutMarquer,
      suite,
      o.value === ATTENTE ? null : (o.value as SuiteDevis),
    ),
  );
  const changerSuite = async (nouvelle: SuiteDevis | null) => {
    if (nouvelle === suite) return;
    if (!peutPoserSuite(peutMarquer, suite, nouvelle)) {
      showToast("Facturé et payé : Phillipe ou le secrétariat.");
      return;
    }
    try {
      await updateReport(report.id, patchSuite(report, nouvelle));
      showToast(
        nouvelle === "accepte"
          ? "Devis accepté : vérifiez le matériel à commander"
          : nouvelle
            ? `Devis : ${statutSuiteDevis(nouvelle).libelle.toLowerCase()}`
            : "Devis remis en attente de réponse",
      );
    } catch {
      showToast("Impossible d'enregistrer.");
    }
  };

  const exporter = async () => {
    setBusy("pdf");
    try {
      if (!(await photosPretes())) return;
      await exportAttestation(
        { ...latest.current, ...patchFrom(f) } as Report,
        { etabliPar: user?.displayName, sansPrix: !voitPrix },
      );
    } catch {
      showToast("Le PDF n'a pas pu être créé.");
    } finally {
      setBusy(null);
    }
  };

  const aCommander = documentACommander(report);
  const materiel = useMemo(
    () => (aCommander ? materielDuDocument(report) : []),
    [aCommander, report],
  );
  const commandesDuDoc = (commandes ?? []).filter(
    (c) => c.reportId === report.id,
  );
  const contexteCommande: ContexteCommande = {
    workOrderId: report.workOrderId ?? bon?.id,
    reportId: report.id,
    // Le bon du document, même pas encore planifié : rien à chercher
    planning: bon ? lienBon(bon) : null,
    residence: bon?.residence ?? report.residence,
    reference: referenceBon(
      bon ?? { residence: report.residence, locataire: report.locataire },
    ),
    pour: [
      devis
        ? `Devis${report.numeroDevis ? ` ${report.numeroDevis}` : ""}`
        : "Attestation",
      libelleBon(report.numeroBon),
      report.residence,
    ]
      .filter(Boolean)
      .join(" · "),
    ...(propose
      ? {
          propose: {
            modele: propose.modele,
            ...(propose.materiel ? { materiel: propose.materiel } : {}),
            details: propose.details,
            quantite: propose.quantite,
            notes: `D'après le document : ${propose.source}`,
          },
        }
      : {}),
  };

  const total = f.lignes.reduce((s, l) => s + lineTotalHT(l), 0);
  const options = signataireOptions(report);
  const ro = !editable || verrouille;

  const lineRow = (l: ReportLine, i: number) => (
    <View
      key={`ligne-${i}`}
      style={[styles.line, { borderColor: colors.separator }]}
      testID={`ligne-${i}`}
    >
      <View style={styles.flex}>
        <Text style={[styles.lineTitle, { color: colors.text }]}>
          {l.code ? `${l.code} · ` : ""}
          {l.designation}
        </Text>
        {!voitPrix ? (
          l.unite ? (
            <Text style={[styles.meta, { color: colors.textSecondary }]}>
              {l.unite}
            </Text>
          ) : null
        ) : devis && !ro ? (
          <View style={styles.prixRow}>
            <Text style={[styles.meta, { color: colors.textSecondary }]}>
              PU HT
            </Text>
            <TextInput
              value={prixText[i] ?? String(l.prixUnitaireHT || "")}
              keyboardType="decimal-pad"
              placeholder="0"
              onChangeText={(t) => {
                setPrixText((cur) => ({ ...cur, [i]: t }));
                const n = Number(t.replace(",", "."));
                if (Number.isFinite(n)) setLine(i, { prixUnitaireHT: n });
              }}
              style={[
                styles.prix,
                { color: colors.text, borderColor: colors.separator },
              ]}
              accessibilityLabel="Prix unitaire HT"
            />
            <Text style={[styles.meta, { color: colors.textSecondary }]}>
              {l.unite ?? ""} · {formatEuro(lineTotalHT(l))}
            </Text>
          </View>
        ) : (
          <Text style={[styles.meta, { color: colors.textSecondary }]}>
            {l.unite ? `${l.unite} · ` : ""}
            {l.prixUnitaireHT
              ? `${formatEuro(l.prixUnitaireHT)} HT`
              : "Prix à définir"}
          </Text>
        )}
      </View>
      {ro ? (
        <Text style={[styles.qty, { color: colors.text }]}>x{l.quantite}</Text>
      ) : (
        <View style={styles.qtyRow}>
          <IconButton
            icon={Icons.close}
            accessibilityLabel="Retirer la ligne"
            onPress={() => setLine(i, null)}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Moins"
            onPress={() =>
              setLine(i, { quantite: Math.max(1, l.quantite - 1) })
            }
            style={[styles.qtyBtn, { borderColor: colors.separator }]}
          >
            <Text style={[styles.qtyTxt, { color: colors.text }]}>−</Text>
          </Pressable>
          <Text style={[styles.qty, { color: colors.text }]}>{l.quantite}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Plus"
            onPress={() => setLine(i, { quantite: l.quantite + 1 })}
            style={[styles.qtyBtn, { borderColor: colors.separator }]}
          >
            <Text style={[styles.qtyTxt, { color: colors.text }]}>+</Text>
          </Pressable>
        </View>
      )}
    </View>
  );

  const aideCR = (
    <View style={styles.crAide}>
      <Text style={[styles.meta, { color: colors.textSecondary }]}>
        {f.lignes.length
          ? f.travauxRealises === crAuto
            ? modeleCR
              ? `Texte corrigé par ${modeleCR.majParNom || "le bureau"} pour ces codes BPU, repris tout seul.`
              : "Écrit tout seul à partir des codes BPU. Complétez les ……… si besoin."
            : "Modifié à la main."
          : "S'écrit tout seul dès qu'un code BPU est ajouté."}
      </Text>
      {bureau && cleModeleCR(report.bailleur, f.lignes) ? (
        <Text
          style={[styles.meta, { color: colors.textSecondary }]}
          testID="cr-modele-info"
        >
          Vos corrections du compte-rendu seront reprises la prochaine fois que
          ces codes BPU seront choisis chez {report.bailleur || "ce bailleur"}.
        </Text>
      ) : null}
      {f.lignes.length && f.travauxRealises !== crAuto ? (
        <Button
          title="Réécrire à partir des codes"
          icon={Icons.rediger}
          variant="ghost"
          size="medium"
          onPress={() => {
            crCorrigeParBureau.current = false;
            set({ travauxRealises: crAuto });
          }}
          testID="cr-auto"
        />
      ) : null}
    </View>
  );

  const carteCR = (
    <Card>
      <SectionTitle title={devis ? "Travaux proposés" : "Compte-rendu"} />
      <TextField
        label={devis ? "Description des travaux" : "Ce qui a été fait"}
        value={f.travauxRealises}
        editable={!ro}
        multiline
        onChangeText={(t) => {
          if (bureau) crCorrigeParBureau.current = true;
          set({ travauxRealises: t });
        }}
        testID="compte-rendu"
      />
      {devis || ro ? null : aideCR}
    </Card>
  );

  const cartePieces = (
    <Card>
      <SectionTitle
        title={
          devis ? "Détail des prestations" : "Pièces remplacées et prestations"
        }
        count={f.lignes.length || undefined}
      />
      {devis
        ? [
            ...f.postes.map((po, pi) => (
              <View
                key={`poste-${pi}`}
                style={[styles.poste, { borderColor: colors.separator }]}
                testID={`poste-${pi}`}
              >
                <View style={styles.mesureRow}>
                  <TextField
                    label={`Poste ${pi + 1}`}
                    placeholder="Volet roulant de la cuisine – remplacement du tablier"
                    value={po.titre}
                    editable={!ro}
                    onChangeText={(t) =>
                      set({
                        postes: f.postes.map((x, j) =>
                          j === pi ? { ...x, titre: t } : x,
                        ),
                      })
                    }
                    containerStyle={styles.flex}
                    testID={`poste-${pi}-titre`}
                  />
                  {ro ? null : (
                    <IconButton
                      icon={Icons.close}
                      accessibilityLabel="Retirer le poste"
                      onPress={() =>
                        set({
                          postes: f.postes.filter((_, j) => j !== pi),
                          lignes: f.lignes
                            .filter((l) => l.poste !== pi)
                            .map((l) =>
                              l.poste !== undefined && l.poste > pi
                                ? { ...l, poste: l.poste - 1 }
                                : l,
                            ),
                        })
                      }
                    />
                  )}
                </View>
                <TextField
                  label="Description"
                  placeholder="Dépose et évacuation…, fourniture et pose…, essais."
                  value={po.description}
                  editable={!ro}
                  multiline
                  onChangeText={(t) =>
                    set({
                      postes: f.postes.map((x, j) =>
                        j === pi ? { ...x, description: t } : x,
                      ),
                    })
                  }
                />
                {f.lignes.map((l, i) =>
                  l.poste === pi ? lineRow(l, i) : null,
                )}
                {ro ? null : (
                  <Button
                    title="Ajouter un code BPU"
                    icon={Icons.add}
                    variant="secondary"
                    size="medium"
                    onPress={() => {
                      setPosteCible(pi);
                      setBpuOpen(true);
                    }}
                    testID={`poste-${pi}-bpu`}
                  />
                )}
              </View>
            )),
            ...f.lignes.map((l, i) =>
              l.poste === undefined || l.poste >= f.postes.length
                ? lineRow(l, i)
                : null,
            ),
          ]
        : f.lignes.map((l, i) => lineRow(l, i))}
      {f.lignes.length && voitPrix ? (
        <Text
          style={[
            devis ? styles.lineTitle : styles.meta,
            { color: devis ? colors.text : colors.textSecondary },
          ]}
          testID="total-devis"
        >
          {devis
            ? `Total HT : ${formatEuro(total)}`
            : `Total indicatif : ${formatEuro(total)} HT`}
        </Text>
      ) : null}
      {ro ? null : devis ? (
        <Button
          title="Ajouter un poste"
          icon={Icons.add}
          variant="secondary"
          onPress={() =>
            set({ postes: [...f.postes, { titre: "", description: "" }] })
          }
          testID="ajouter-poste"
        />
      ) : (
        <Button
          title="Ajouter depuis le BPU"
          icon={Icons.add}
          variant="secondary"
          onPress={() => {
            setPosteCible(null);
            setBpuOpen(true);
          }}
          testID="ajouter-bpu"
        />
      )}
      {devis ? null : (
        <ControlesCodes
          lignes={f.lignes}
          bailleur={report.bailleur}
          bpu={bpuCourant}
          readOnly={ro}
          onChange={(lignes) => set({ lignes })}
        />
      )}
    </Card>
  );

  // Blocs de la page (attestation : regroupés en « Ce qui a été fait », « Photos », « Signatures »)
  const blocEtat = cible(
    "reste",
    <Card>
      <SectionTitle title="État de l'intervention" />
      <SegmentedControl
        options={[
          { value: "terminee", label: "Terminée" },
          { value: "a_reprendre", label: "Il reste à faire" },
        ]}
        value={f.etatIntervention}
        onChange={(v) => set({ etatIntervention: v })}
        testID="etat-intervention"
      />
      {f.etatIntervention === "a_reprendre" ? (
        <TextField
          label="Ce qui reste à faire"
          value={f.resteAFaire}
          editable={!ro}
          multiline
          onChangeText={(t) => set({ resteAFaire: t })}
          testID="reste-a-faire"
        />
      ) : null}
    </Card>,
  );
  // Type et lieux : repliés une fois remplis, le résumé les montre (choix A, 30/12)
  const resumeTypesLieux = [texteChoix(f.typesElement), texteChoix(f.lieux)]
    .filter(Boolean)
    .join(" · ");
  const blocTypesLieux = (
    <SectionRepliable
      title="Type et lieu"
      count={f.typesElement.length + f.lieux.length || undefined}
      resume={resumeTypesLieux || "Non précisé. Touchez pour choisir."}
      initialOpen={!resumeTypesLieux && !ro}
      testID="section-types-lieux"
    >
      <Card>
        <ChoixMultiples
          titre="Type"
          proposes={TYPES_ELEMENT}
          choisis={f.typesElement}
          lectureSeule={ro}
          placeholder="Autre type (ex. vasistas)"
          onChange={(typesElement) => set({ typesElement })}
          testID="types-element"
        />
        <ChoixMultiples
          titre="Lieu de l'intervention"
          aide="Plusieurs lieux possibles."
          proposes={LIEUX}
          choisis={f.lieux}
          lectureSeule={ro}
          placeholder="Autre lieu (ex. chambre 2)"
          onChange={(lieux) => set({ lieux })}
          testID="lieux"
        />
      </Card>
    </SectionRepliable>
  );
  const blocConstat = cible(
    "constat",
    <Card>
      <SectionTitle title="Constat" />
      <TextField
        label="Le problème de départ"
        value={f.constat}
        editable={!ro}
        multiline
        onChangeText={(t) => set({ constat: t })}
        testID="constat"
      />
    </Card>,
  );
  const nbDefauts = f.photos.filter((p) => p.kind === "defaut").length;
  const blocDefauts = (
    <SectionRepliable
      title={PHOTO_KINDS[0].title}
      count={nbDefauts || undefined}
      resume={
        f.defautsConstates.trim() || nbDefauts
          ? f.defautsConstates.trim() ||
            `${nbDefauts} photo${nbDefauts > 1 ? "s" : ""}`
          : "Rien de signalé. Touchez pour en ajouter."
      }
      initialOpen={!!(f.defautsConstates.trim() || nbDefauts)}
      testID="section-defauts"
    >
      <Card>
        <TextField
          label="Description"
          hint={PHOTO_KINDS[0].hint}
          value={f.defautsConstates}
          editable={!ro}
          multiline
          onChangeText={(t) => set({ defautsConstates: t })}
          testID="defauts"
        />
        <PhotoSection
          kind="defaut"
          title="Photos des défauts"
          photos={f.photos.filter((p) => p.kind === "defaut")}
          onAdd={(p) => addPhoto("defaut", p)}
          onRemove={(p) =>
            set({ photos: f.photos.filter((x) => x.path !== p.path) })
          }
          readOnly={ro}
        />
      </Card>
    </SectionRepliable>
  );
  const blocAvant = cible(
    "photos",
    <Card>
      <PhotoSection
        kind="avant"
        title={devis ? "Photos" : PHOTO_KINDS[1].title}
        hint={devis ? "Ce qui est à refaire." : PHOTO_KINDS[1].hint}
        photos={f.photos.filter((p) => p.kind === "avant")}
        onAdd={(p) => addPhoto("avant", p)}
        onRemove={(p) =>
          set({ photos: f.photos.filter((x) => x.path !== p.path) })
        }
        readOnly={ro}
      />
      {devis
        ? f.photos
            .filter((p) => p.kind === "avant")
            .map((p, n) => (
              <TextField
                key={p.path}
                label={`Légende de la photo ${n + 1}`}
                placeholder="état actuel du volet roulant de la cuisine"
                value={p.legende ?? ""}
                editable={!ro}
                onChangeText={(t) =>
                  set({
                    photos: f.photos.map((x) =>
                      x.path === p.path ? { ...x, legende: t } : x,
                    ),
                  })
                }
              />
            ))
        : null}
    </Card>,
  );
  const blocMesures = (
    <SectionRepliable
      title="Mesures"
      count={f.mesures.length || undefined}
      resume={
        f.mesures.length
          ? f.mesures
              .map((m) => m.element)
              .filter(Boolean)
              .join(", ")
          : "Aucune mesure. Touchez pour en ajouter."
      }
      initialOpen={f.mesures.length > 0}
      testID="section-mesures"
    >
      <Card>
        {f.mesures.map((m, i) => (
          <View
            key={i}
            style={[styles.mesure, { borderColor: colors.separator }]}
          >
            <View style={styles.mesureRow}>
              <TextField
                label="Élément"
                value={m.element}
                editable={!ro}
                placeholder="Fenêtre, volet…"
                onChangeText={(t) => setMesure(i, { element: t })}
                containerStyle={styles.flex}
              />
              {ro ? null : (
                <IconButton
                  icon={Icons.close}
                  accessibilityLabel="Retirer la mesure"
                  onPress={() => setMesure(i, null)}
                />
              )}
            </View>
            <View style={styles.mesureRow}>
              <TextField
                label="Largeur (cm)"
                value={m.largeur ?? ""}
                editable={!ro}
                keyboardType="decimal-pad"
                onChangeText={(t) => setMesure(i, { largeur: t })}
                containerStyle={styles.flex}
              />
              <TextField
                label="Hauteur (cm)"
                value={m.hauteur ?? ""}
                editable={!ro}
                keyboardType="decimal-pad"
                onChangeText={(t) => setMesure(i, { hauteur: t })}
                containerStyle={styles.flex}
              />
            </View>
            <TextField
              label="Note"
              value={m.note ?? ""}
              editable={!ro}
              onChangeText={(t) => setMesure(i, { note: t })}
            />
          </View>
        ))}
        {ro ? null : (
          <Button
            title="Ajouter une mesure"
            icon={Icons.add}
            variant="secondary"
            onPress={() => set({ mesures: [...f.mesures, { element: "" }] })}
            testID="ajouter-mesure"
          />
        )}
      </Card>
    </SectionRepliable>
  );
  const blocApres = (
    <Card>
      <PhotoSection
        kind="apres"
        title={PHOTO_KINDS[2].title}
        hint={PHOTO_KINDS[2].hint}
        photos={f.photos.filter((p) => p.kind === "apres")}
        onAdd={(p) => addPhoto("apres", p)}
        onRemove={(p) =>
          set({ photos: f.photos.filter((x) => x.path !== p.path) })
        }
        readOnly={ro}
      />
    </Card>
  );
  const blocSigIntervenant = cible(
    "sigIntervenant",
    <Card>
      <SectionTitle title="Intervenant" />
      <SignatureField
        title="Signature de l'intervenant"
        who={f.intervenant?.nom ?? ""}
        image={f.intervenant?.image}
        readOnly={ro || !f.intervenant}
        // L'intervenant qui signe pour lui-même retrouve sa signature d'un geste
        memoriserPour={f.intervenant && f.intervenant.uid === uid ? uid : null}
        onChange={(image) =>
          f.intervenant &&
          set({
            intervenant: {
              ...f.intervenant,
              image,
              signedAt: image ? Date.now() : null,
            },
          })
        }
        testID="signer-intervenant"
      />
      {!f.intervenant ? (
        !ro && intervenants.length ? (
          // Le bouton « Choisir l'intervenant » du bas amène ici : on choisit sur place
          selectIntervenant("choisir-intervenant-signature")
        ) : (
          <Text style={[styles.meta, { color: colors.textSecondary }]}>
            Choisissez d&apos;abord l&apos;intervenant.
          </Text>
        )
      ) : null}
    </Card>,
  );
  const blocSigPlace = cible(
    "sigPlace",
    <Card>
      <SectionTitle title="Sur place" />
      <Select
        label="Qui signe ?"
        value={f.signataire}
        options={options.map((k) => ({
          value: k,
          label: SIGNATAIRE_LABELS[k],
        }))}
        onChange={chooseSignataire}
        testID="choisir-signataire"
      />
      <TextField
        label="Nom"
        value={f.sigNom}
        editable={!ro}
        onChangeText={(t) => set({ sigNom: t })}
        testID="signataire-nom"
      />
      {f.signataire === "autre" ? (
        <>
          <TextField
            label="Qualité"
            placeholder="Gardien, voisin, famille…"
            value={f.sigQualite}
            editable={!ro}
            onChangeText={(t) => set({ sigQualite: t })}
          />
          <TextField
            label="Téléphone"
            value={f.sigTel}
            editable={!ro}
            keyboardType="phone-pad"
            onChangeText={(t) => set({ sigTel: t })}
          />
          <TextField
            label="Mail"
            value={f.sigMail}
            editable={!ro}
            keyboardType="email-address"
            autoCapitalize="none"
            onChangeText={(t) => set({ sigMail: t })}
          />
        </>
      ) : null}
      {f.signataire === "locataire" && (f.avisNote || f.avisTexte) ? (
        <View style={styles.avis} testID="avis-locataire">
          <Text style={[styles.avisTitre, { color: colors.text }]}>
            Avis du locataire
          </Text>
          {f.avisNote ? (
            <Etoiles note={f.avisNote} testID="avis-note-lecture" />
          ) : null}
          {f.avisTexte ? (
            <Text style={[styles.meta, { color: colors.text }]}>
              {f.avisTexte}
            </Text>
          ) : null}
        </View>
      ) : null}
      <SignatureField
        title={`Signature ${SIGNATAIRE_LABELS[f.signataire].replace(/^(Le|Une) /, (m) => (m === "Le " ? "du " : "d'une "))}`}
        who={f.sigNom}
        image={f.signature?.image}
        readOnly={ro}
        // Locataire : d'abord la note et l'avis en plein écran, puis la signature
        avis={
          f.signataire === "locataire"
            ? {
                note: f.avisNote,
                texte: f.avisTexte,
                onChange: (avisNote, avisTexte) => set({ avisNote, avisTexte }),
              }
            : undefined
        }
        onChange={(image) =>
          set({
            signature: image
              ? {
                  signataire: f.signataire,
                  nom: f.sigNom,
                  image,
                  signedAt: Date.now(),
                }
              : null,
          })
        }
        testID="signer-sur-place"
      />
    </Card>,
  );
  const titreGroupe = (titre: string) => (
    <Text
      key={`groupe-${titre}`}
      style={[styles.groupe, { color: colors.text }]}
      accessibilityRole="header"
    >
      {titre}
    </Text>
  );

  // Barre du bas : un seul bouton, « Compléter : … » tant qu'il manque quelque chose,
  // puis « Valider l'attestation »
  const avecBarre = !ro;
  const basBarre = chrome.bottom + Math.max(safe.bottom, Spacing.three);
  const titreValider = versions?.some((v) => v.motif === "validation")
    ? "Valider à nouveau"
    : `Valider ${devis ? "le devis" : "l'attestation"}`;
  const barre =
    avecBarre && !clavier ? (
      <View
        pointerEvents="box-none"
        style={[styles.barreZone, { bottom: basBarre }]}
        onLayout={(e) => setHauteurBarre(e.nativeEvent.layout.height)}
      >
        <GlassSurface
          variant="bar"
          radius={Radius.tabBar}
          style={[
            styles.barre,
            { maxWidth: desktop ? Layout.desktopMaxWidth : MaxContentWidth },
          ]}
          testID="barre-valider"
        >
          {!premierManque && numeroManquant ? (
            <Text
              style={[styles.manques, { color: colors.textSecondary }]}
              numberOfLines={2}
              testID="numero-attente"
            >
              {messageNumero}
            </Text>
          ) : manques.length > 1 ? (
            <Text
              style={[styles.manques, { color: colors.textSecondary }]}
              numberOfLines={2}
              testID="manques"
            >
              Il manque {manques.length} choses : {libellesManques.join(", ")}.
            </Text>
          ) : null}
          <Button
            title={
              premierManque
                ? premierManque.action
                : numeroManquant
                  ? "En attente du numéro de devis"
                  : titreValider
            }
            icon={
              premierManque
                ? Icons.edit
                : numeroManquant
                  ? Icons.aTraiter
                  : Icons.check
            }
            disabled={!premierManque && numeroManquant}
            fullWidth
            loading={busy === "valider"}
            onPress={() =>
              premierManque
                ? allerA(premierManque.cible, premierManque.libelle)
                : void valider()
            }
            accessibilityHint={
              premierManque
                ? "Amène au champ à remplir"
                : "Valide et verrouille le document"
            }
            testID="valider-attestation"
          />
        </GlassSurface>
      </View>
    ) : null;

  return (
    <View style={styles.flex}>
      <Screen
        keyboardAvoiding
        scrollEnabled={!scrollLock}
        scrollRef={scrollRef}
        contentStyle={
          avecBarre
            ? { paddingBottom: hauteurBarre + basBarre + Spacing.four }
            : undefined
        }
        testID="attestation"
      >
        <Stack.Screen options={{ title: devis ? "Devis" : "Attestation" }} />
        <GoproAttente photos={report.photos ?? []} />
        {verrouille ? (
          <Card testID="bloc-valide">
            <View style={styles.headRow}>
              <Icon name={Icons.check} color={colors.success} size={20} />
              <Text style={[styles.valideTitre, { color: colors.success }]}>
                {devis ? "Devis terminé" : "Attestation terminée"} — verrouillé
              </Text>
            </View>
            <Text style={[styles.meta, { color: colors.textSecondary }]}>
              Validé le{" "}
              {new Date(
                report.valideLe ??
                  versions?.find((v) => v.motif === "validation")?.savedAt ??
                  report.updatedAt,
              ).toLocaleDateString("fr-FR")}
              . Les champs sont bloqués ; déverrouillez pour modifier.
            </Text>
            {report.revision ? (
              <View
                style={[
                  styles.revision,
                  { backgroundColor: colors.primarySoft },
                ]}
                testID="version-actuelle"
              >
                <Icon name={Icons.edit} color={colors.primary} size={18} />
                <Text style={[styles.revisionTxt, { color: colors.text }]}>
                  Version {report.revision.n}, modifiée le{" "}
                  {new Date(report.revision.le).toLocaleDateString("fr-FR")}
                  {report.revision.parNom
                    ? ` par ${report.revision.parNom}`
                    : ""}
                  . C’est elle qui sert partout (liste, PDF, envoi) ; les
                  anciennes restent dans l’historique.
                </Text>
              </View>
            ) : null}
            {report.aRenvoyer && report.status !== "envoye" ? (
              <Text
                style={[styles.meta, { color: colors.danger }]}
                testID="a-renvoyer"
              >
                À renvoyer au bailleur. {report.aRenvoyer.motif}
              </Text>
            ) : null}
            {report.status === "envoye" ? (
              <Text
                style={[styles.meta, { color: colors.textSecondary }]}
                testID="envoye-le"
              >
                Envoyé au bailleur
                {report.envoyeLe
                  ? ` le ${new Date(report.envoyeLe).toLocaleDateString("fr-FR")}`
                  : ""}
                .
              </Text>
            ) : null}
            <Button
              title="Exporter en PDF"
              icon={Icons.pdf}
              variant="secondary"
              loading={busy === "pdf"}
              onPress={exporter}
              testID="exporter-pdf"
            />
            {peutMarquer ? (
              report.status === "envoye" ? (
                <Button
                  title="Annuler l'envoi"
                  icon={Icons.close}
                  variant="ghost"
                  loading={busy === "envoye"}
                  onPress={() => marquerEnvoye(false)}
                  testID="annuler-envoi"
                />
              ) : (
                <Button
                  title="Marquer comme envoyé"
                  icon={Icons.mail}
                  loading={busy === "envoye"}
                  onPress={() => marquerEnvoye(true)}
                  testID="marquer-envoye"
                />
              )
            ) : null}
            {devis ? (
              <View style={{ gap: Spacing.one }} testID="suite-devis">
                {editable || peutMarquer ? (
                  <Select
                    label="Suite du devis"
                    value={suite ?? ATTENTE}
                    options={optionsSuite}
                    onChange={(v) =>
                      void changerSuite(
                        v === ATTENTE ? null : (v as SuiteDevis),
                      )
                    }
                    hint={
                      peutMarquer
                        ? undefined
                        : "Facturé et payé : Phillipe ou le secrétariat."
                    }
                    testID="choix-suite-devis"
                  />
                ) : (
                  <Text style={[styles.meta, { color: colors.textSecondary }]}>
                    Suite :{" "}
                    {suite
                      ? statutSuiteDevis(suite).libelle
                      : "en attente de réponse"}
                  </Text>
                )}
                {report.suiteDevisLe && suite ? (
                  <Text
                    style={[styles.meta, { color: colors.textSecondary }]}
                    testID="suite-le"
                  >
                    {statutSuiteDevis(suite).libelle} le{" "}
                    {new Date(report.suiteDevisLe).toLocaleDateString("fr-FR")}.
                  </Text>
                ) : null}
              </View>
            ) : null}
            {editable ? (
              <Button
                title="Déverrouiller pour modifier"
                icon={Icons.lock}
                variant="ghost"
                loading={busy === "deverrouiller"}
                onPress={deverrouiller}
                testID="deverrouiller"
              />
            ) : null}
            {showVersions ? (
              <Button
                title={`Historique des versions${versions?.length ? ` (${versions.length})` : ""}`}
                icon={Icons.documents}
                variant="ghost"
                onPress={() => setHistoryOpen(true)}
                testID="historique"
              />
            ) : null}
          </Card>
        ) : null}

        {cible(
          "entete",
          <Card>
            <View style={styles.headRow}>
              <Text
                style={[styles.h1, { color: colors.text }]}
                numberOfLines={2}
              >
                {report.locataire?.nom || report.residence || "Attestation"}
              </Text>
              <Text
                style={[
                  styles.saved,
                  {
                    color:
                      saved === "error" ? colors.danger : colors.textSecondary,
                  },
                ]}
                testID="etat-enregistrement"
              >
                {verrouille
                  ? "Verrouillé"
                  : ro
                    ? "Lecture seule"
                    : saved === "saving"
                      ? "Enregistrement…"
                      : saved === "error"
                        ? "Non enregistré"
                        : "Enregistré"}
              </Text>
            </View>
            <Text style={[styles.meta, { color: colors.textSecondary }]}>
              {[report.bailleur, libelleBon(report.numeroBon), report.residence]
                .filter(Boolean)
                .join(" · ")}
            </Text>
            <Text style={[styles.meta, { color: colors.textSecondary }]}>
              {formatAdresse(report.adresse)}
            </Text>
            {report.locataire?.nom ? (
              <Text style={[styles.meta, { color: colors.textSecondary }]}>
                Locataire :{" "}
                {[
                  report.locataire.nom,
                  report.locataire.telephone
                    ? formatPhoneFr(report.locataire.telephone)
                    : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
            ) : null}
            {report.gestionnaire?.nom ? (
              <Text style={[styles.meta, { color: colors.textSecondary }]}>
                Gestionnaire :{" "}
                {[
                  report.gestionnaire.nom,
                  report.gestionnaire.telephone
                    ? formatPhoneFr(report.gestionnaire.telephone)
                    : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
            ) : null}
            {ro ? (
              <TextField
                label={devis ? "Date du devis" : "Date d'intervention"}
                value={dateText}
                editable={false}
              />
            ) : (
              <View style={styles.dateBloc} testID="date-intervention">
                <Text style={[styles.dateLabel, { color: colors.text }]}>
                  {devis ? "Date du devis" : "Date d'intervention"}
                </Text>
                {/* En un geste : aujourd'hui ou hier ; le champ reste pour une autre date */}
                <View style={styles.dateRangee}>
                  {[
                    {
                      label: "Aujourd'hui",
                      iso: isoDuJour(0),
                      id: "aujourdhui",
                    },
                    { label: "Hier", iso: isoDuJour(1), id: "hier" },
                  ].map((d) => (
                    <Chip
                      key={d.id}
                      label={d.label}
                      icon={
                        f.dateIntervention === d.iso ? Icons.check : undefined
                      }
                      selected={f.dateIntervention === d.iso}
                      onPress={() => {
                        setDateText(isoToFr(d.iso));
                        set({ dateIntervention: d.iso });
                      }}
                      style={styles.dateChip}
                      testID={`date-${d.id}`}
                    />
                  ))}
                </View>
                <TextField
                  label="Autre date"
                  value={dateText}
                  placeholder="jj/mm/aaaa"
                  keyboardType="numbers-and-punctuation"
                  onChangeText={(t) => {
                    setDateText(t);
                    const iso = frToIso(t);
                    if (iso) set({ dateIntervention: iso });
                  }}
                  testID="date-autre"
                />
              </View>
            )}
            {devis ? (
              <>
                <TextField
                  label="N° de devis"
                  value={report.numeroDevis?.trim() || "En attente"}
                  editable={false}
                  hint={
                    report.numeroDevis?.trim()
                      ? "Donné automatiquement, non modifiable."
                      : messageNumero
                  }
                  testID="devis-numero"
                />
                <TextField
                  label="Objet"
                  value={f.objet}
                  editable={!ro}
                  placeholder="Révision 2 volets roulants : cuisine et séjour"
                  onChangeText={(t) => set({ objet: t })}
                  testID="devis-objet"
                />
                <TextField
                  label="Bâtiment / Escalier / Étage"
                  value={f.batiment}
                  editable={!ro}
                  placeholder="Bâtiment B / – / Rez-de-chaussée"
                  onChangeText={(t) => set({ batiment: t })}
                  testID="devis-batiment"
                />
                <TextField
                  label="Logement"
                  value={f.logement}
                  editable={!ro}
                  placeholder="Appartement n°…, porte n°…, Type 3"
                  onChangeText={(t) => set({ logement: t })}
                  testID="devis-logement"
                />
              </>
            ) : null}
            {!devis && intervenants.length && !ro ? (
              selectIntervenant("choisir-intervenant")
            ) : !devis && (f.intervenant || !ro) ? (
              <>
                {f.intervenant ? (
                  <Text style={[styles.meta, { color: colors.text }]}>
                    Intervenant : {f.intervenant.nom}
                  </Text>
                ) : null}
                {/* Liste de l'équipe pas encore chargée (hors ligne) : se mettre soi-même */}
                {!ro && user && f.intervenant?.uid !== user.uid ? (
                  <Button
                    title="C'est moi qui interviens"
                    icon={Icons.person}
                    variant="secondary"
                    onPress={() =>
                      set({
                        intervenant: {
                          uid: user.uid,
                          nom: user.displayName,
                          image: null,
                          signedAt: null,
                        },
                      })
                    }
                    testID="intervenant-moi"
                  />
                ) : null}
              </>
            ) : null}
          </Card>,
        )}
        {bon || associes.length || !ro ? (
          <Card testID="associes">
            <SectionTitle
              title={bon || associes.length ? "Associés" : "Bon de travaux"}
              count={(bon ? 1 : 0) + associes.length || undefined}
            />
            {bon ? (
              <ListGroup>
                <ListRow
                  icon={Icons.documents}
                  title={
                    bon.urgence
                      ? "Intervention sans bon"
                      : /^bt\b/i.test(bon.numeroBon.trim())
                        ? bon.numeroBon.trim()
                        : `BT ${bon.numeroBon.trim()}`
                  }
                  subtitle={["Bon de travaux", bon.bailleur, bon.objet]
                    .filter(Boolean)
                    .join(" · ")}
                  chevron
                  onPress={() =>
                    router.push({
                      pathname: "/bon/[id]",
                      params: { id: bon.id },
                    })
                  }
                  testID="associe-bon"
                />
              </ListGroup>
            ) : null}
            <DocumentsLies reports={associes} />
            {ro ? null : (
              <Button
                title={bon ? "Changer de bon" : "Associer un bon de travaux"}
                icon={bon ? Icons.edit : Icons.add}
                variant="secondary"
                size="medium"
                onPress={() => setChoixBon(true)}
                testID="associer-bon"
              />
            )}
          </Card>
        ) : null}

        {devis ? (
          <>
            {blocConstat}
            {blocAvant}
            {cible("compteRendu", carteCR)}
            {cible("lignes", cartePieces)}
            {blocMesures}
          </>
        ) : (
          <>
            {titreGroupe("Ce qui a été fait")}
            {blocTypesLieux}
            {blocEtat}
            {blocConstat}
            {/* Les codes d'abord : le compte-rendu s'écrit à partir d'eux */}
            {cible("lignes", cartePieces)}
            {cible("compteRendu", carteCR)}
            {blocMesures}
            {titreGroupe("Photos")}
            {blocAvant}
            {blocApres}
            {blocDefauts}
            {titreGroupe("Signatures")}
            {blocSigIntervenant}
            {blocSigPlace}
          </>
        )}

        {ro ? null : (
          <Button
            title="Enregistrer le brouillon"
            icon={Icons.documents}
            variant="secondary"
            loading={busy === "brouillon"}
            onPress={enregistrerBrouillon}
            testID="enregistrer-brouillon"
          />
        )}
        {peutSupprimer ? (
          <Button
            title="Supprimer le brouillon"
            icon={Icons.delete}
            variant="ghost"
            loading={busy === "supprimer"}
            onPress={supprimerBrouillon}
            testID="supprimer-brouillon"
          />
        ) : null}
        {verrouille ? null : (
          <>
            {/* Pas de PDF pour un brouillon : il faut d'abord valider le document */}
            {showVersions ? (
              <Button
                title={`Historique des versions${versions?.length ? ` (${versions.length})` : ""}`}
                icon={Icons.documents}
                variant="ghost"
                onPress={() => setHistoryOpen(true)}
                testID="historique"
              />
            ) : null}
          </>
        )}

        {aCommander ? (
          <Card testID="materiel-a-commander">
            <SectionTitle title="Matériel à commander" />
            <Text style={[styles.meta, { color: colors.textSecondary }]}>
              {materiel.length
                ? `Lu dans ${devis ? "le devis accepté" : "ce qui reste à faire"}. Vérifiez puis confirmez chaque commande.`
                : `Rien de reconnu dans ${devis ? "le devis" : "ce qui reste à faire"} : commandez à la main si besoin.`}
            </Text>
            {materiel.map((p) => {
              const deja = commandesDuDoc.find((c) =>
                dejaCommande(p, report.id, [c]),
              );
              const resume = detailsCommande(p);
              return (
                <View
                  key={p.cle}
                  style={[styles.propose, { borderTopColor: colors.separator }]}
                  testID={`propose-${p.cle}`}
                >
                  <View style={styles.proposeHaut}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text
                        style={[styles.proposeTitre, { color: colors.text }]}
                      >
                        {p.quantite !== 1 ? `${p.quantite} × ` : ""}
                        {p.titre}
                      </Text>
                      {resume ? (
                        <Text
                          style={[styles.meta, { color: colors.textSecondary }]}
                        >
                          {resume}
                        </Text>
                      ) : null}
                      <Text
                        style={[styles.meta, { color: colors.textSecondary }]}
                        numberOfLines={2}
                      >
                        D&apos;après : {p.source}
                      </Text>
                    </View>
                    {deja ? (
                      <StatutIcone statut={statutCommande(deja.statut)} />
                    ) : null}
                  </View>
                  {deja ? null : (
                    <Button
                      title="Vérifier et commander"
                      icon={Icons.add}
                      fullWidth
                      onPress={() => {
                        setPropose(p);
                        setCommandeOuverte(true);
                      }}
                      testID={`commander-${p.cle}`}
                    />
                  )}
                </View>
              );
            })}
          </Card>
        ) : null}

        <Button
          title="Commander du matériel"
          icon={Icons.add}
          variant="secondary"
          onPress={() => {
            setPropose(null);
            setCommandeOuverte(true);
          }}
          testID="document-commander"
        />
        <ChoisirBonDocument
          visible={choixBon}
          onClose={() => setChoixBon(false)}
          report={report}
          actuel={bon?.id ?? null}
          onPick={(wo) => void associerBon(wo)}
        />
        <CommandeFlux
          visible={commandeOuverte}
          onClose={() => {
            setCommandeOuverte(false);
            setPropose(null);
          }}
          commande={null}
          contexte={contexteCommande}
        />

        <BpuPicker
          visible={bpuOpen}
          onClose={() => setBpuOpen(false)}
          bpus={bailleurBpus.length ? bailleurBpus : (bpus ?? [])}
          bpuId={bpuId}
          voitPrix={voitPrix}
          onChangeBpu={(v) => set({ bpuId: v })}
          onPick={(line) => {
            setF((cur) => {
              dirty.current = true;
              const i = cur.lignes.findIndex(
                (l) =>
                  l.code &&
                  l.code === line.code &&
                  (l.poste ?? null) === (devis ? posteCible : null),
              );
              if (i >= 0)
                return {
                  ...cur,
                  lignes: cur.lignes.map((l, j) =>
                    j === i ? { ...l, quantite: l.quantite + 1 } : l,
                  ),
                };
              const withPoste =
                devis && posteCible !== null
                  ? { ...line, poste: posteCible }
                  : line;
              return {
                ...cur,
                lignes: [...cur.lignes, withPoste],
                bpuId: cur.bpuId ?? bpuId,
              };
            });
            showToast("Ajouté");
          }}
        />
        <RefusSheet
          textes={
            refus
              ? textesRefus?.length
                ? textesRefus
                : [
                    [
                      "modification",
                      "(changement sans texte : lignes, photos ou signature)",
                    ],
                  ]
              : null
          }
          onRenvoyer={() => refus && renvoyerRefusee(refus.id)}
          onEffacer={() => refus && oublierRefusee(refus.id)}
          onFermer={() => refus && setRefusVu(refus.id)}
        />
        <ConflitSheet
          conflit={conflit}
          onGarderMienne={() => {
            if (!conflit) return;
            // La version de l'autre reste dans l'historique ; la mienne part au serveur
            void addReportVersion(
              { ...latest.current, ...patchFrom(conflit.serveur) } as Report,
              "conflit",
              { uid: report.updatedBy ?? "", nom: conflit.qui ?? "" },
            ).catch(() => undefined);
            setConflit(null);
            dirty.current = true;
            setF((cur) => ({ ...cur }));
          }}
          onPrendreSienne={() => {
            if (!conflit) return;
            void addReportVersion(
              { ...latest.current, ...patchFrom(conflit.ici) } as Report,
              "conflit",
              by,
            ).catch(() => undefined);
            const pris = choisir(
              conflit.serveur,
              conflit.champs,
            ) as Partial<Form>;
            setConflit(null);
            setF((cur) => {
              const next = { ...cur, ...pris };
              dirty.current = champsChanges(baseRef.current, next).length > 0;
              return next;
            });
            if (pris.dateIntervention !== undefined)
              setDateText(isoToFr(pris.dateIntervention));
          }}
        />
        {showVersions ? (
          <History
            visible={historyOpen}
            onClose={() => setHistoryOpen(false)}
            versions={versions ?? []}
            actuelle={verrouille ? (report.revision?.n ?? 1) : null}
            onPdf={(v) => {
              // Version gardée par un technicien : sans prix, ceux d'aujourd'hui sont repris
              const data = v.data.lignes?.some((l) => l.prixUnitaireHT)
                ? v.data
                : avecPrix(v.data, prixDesLignes(report.lignes));
              void exportAttestation({ ...data, id: report.id } as Report, {
                etabliPar: user?.displayName,
                sansPrix: !voitPrix,
              }).catch(() => showToast("Le PDF n'a pas pu être créé."));
            }}
          />
        ) : null}
      </Screen>
      {barre}
    </View>
  );
}

function History({
  visible,
  onClose,
  versions,
  actuelle,
  onPdf,
}: {
  visible: boolean;
  onClose: () => void;
  versions: ReportVersion[];
  /** N° de la version en cours si le document est validé (la plus récente validation) */
  actuelle: number | null;
  onPdf: (v: ReportVersion) => void;
}) {
  const { colors } = useDesign();
  const [open, setOpen] = useState<string | null>(null);
  // La validation la plus récente est la version en cours : en tête, mise en avant
  const idActuelle =
    actuelle !== null && versions[0]?.motif === "validation"
      ? versions[0].id
      : null;
  const validations = versions
    .filter((v) => v.motif === "validation")
    .map((v) => v.id)
    .reverse();
  return (
    <Sheet visible={visible} onClose={onClose} title="Historique des versions">
      {!versions.length ? (
        <Text style={[styles.meta, { color: colors.textSecondary }]}>
          Aucune modification pour l&apos;instant.
        </Text>
      ) : null}
      {versions.map((v) => {
        const d = new Date(v.savedAt);
        const enCours = v.id === idActuelle;
        const shown = open === v.id || (open === null && enCours);
        const n = validations.indexOf(v.id) + 1;
        const libelle = enCours
          ? `Version actuelle${actuelle && actuelle > 1 ? ` (n° ${actuelle})` : ""}`
          : v.motif === "validation"
            ? `Ancienne version${n ? ` n° ${n}` : ""}, validée`
            : v.motif === "conflit"
              ? `Version de ${v.savedByNom || "quelqu'un"} non retenue (modifiée en même temps)`
              : "Ancienne version, avant modification";
        return (
          <View
            key={v.id}
            style={[
              styles.version,
              { borderColor: colors.separator },
              enCours && [
                styles.versionActuelle,
                {
                  backgroundColor: colors.primarySoft,
                  borderColor: colors.primary,
                },
              ],
            ]}
            testID={enCours ? "historique-actuelle" : "historique-ancienne"}
          >
            <Pressable
              onPress={() => setOpen(shown ? null : v.id)}
              accessibilityRole="button"
              style={styles.versionHead}
            >
              <Icon
                name={shown ? Icons.chevronDown : Icons.chevronRight}
                size={16}
                color={colors.textSecondary}
              />
              <Text
                style={[styles.lineTitle, styles.flex, { color: colors.text }]}
              >
                {libelle}
                {"\n"}
                <Text style={[styles.meta, { color: colors.textSecondary }]}>
                  {formatDateFr(v.savedAt)}{" "}
                  {String(d.getHours()).padStart(2, "0")}:
                  {String(d.getMinutes()).padStart(2, "0")}
                </Text>
              </Text>
              <Text style={[styles.meta, { color: colors.textSecondary }]}>
                {v.savedByNom}
              </Text>
            </Pressable>
            {shown ? (
              <View style={styles.versionBody}>
                <Text style={[styles.meta, { color: colors.text }]}>
                  Constat : {v.data.constat || "—"}
                </Text>
                <Text style={[styles.meta, { color: colors.text }]}>
                  Compte-rendu : {v.data.travauxRealises || "—"}
                </Text>
                <Text style={[styles.meta, { color: colors.text }]}>
                  État :{" "}
                  {v.data.etatIntervention === "a_reprendre"
                    ? `à reprendre (${v.data.resteAFaire ?? ""})`
                    : "terminée"}
                </Text>
                <Text style={[styles.meta, { color: colors.text }]}>
                  Pièces :{" "}
                  {(v.data.lignes ?? [])
                    .map((l) =>
                      `${l.code ?? ""} ${l.designation} x${l.quantite}`.trim(),
                    )
                    .join(" ; ") || "—"}
                </Text>
                <Text style={[styles.meta, { color: colors.text }]}>
                  Photos : {(v.data.photos ?? []).length} · Signature :{" "}
                  {v.data.signature?.nom || "aucune"}
                </Text>
                <Button
                  title={
                    enCours
                      ? "PDF de cette version"
                      : "PDF de l’ancienne version"
                  }
                  icon={Icons.pdf}
                  variant="ghost"
                  size="medium"
                  onPress={() => onPdf(v)}
                  testID="historique-pdf"
                />
              </View>
            ) : null}
          </View>
        );
      })}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  avis: { gap: Spacing.two },
  avisTitre: { fontSize: Type.body, fontWeight: "600" },
  propose: {
    gap: Spacing.two,
    paddingTop: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  proposeHaut: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.three,
  },
  proposeTitre: { fontSize: Type.body, fontWeight: "600" },
  flex: { flex: 1 },
  crAide: { gap: Spacing.one },
  headRow: { flexDirection: "row", alignItems: "flex-start", gap: Spacing.two },
  h1: { flex: 1, fontSize: Type.section, fontWeight: "700" },
  saved: { fontSize: Type.caption },
  meta: { fontSize: Type.small },
  valideTitre: { fontSize: Type.body, fontWeight: "700", flex: 1 },
  line: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: Spacing.two,
  },
  lineTitle: { fontSize: Type.body, fontWeight: "600" },
  qtyRow: { flexDirection: "row", alignItems: "center", gap: Spacing.one },
  qtyBtn: {
    width: 36,
    height: 36,
    borderRadius: Radius.medium,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  qtyTxt: { fontSize: Type.bodyLarge, fontWeight: "700" },
  qty: {
    minWidth: 28,
    textAlign: "center",
    fontSize: Type.body,
    fontWeight: "700",
  },
  poste: {
    gap: Spacing.two,
    borderWidth: 1,
    borderRadius: Radius.medium,
    padding: Spacing.two,
    marginBottom: Spacing.two,
  },
  prixRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.one,
    marginTop: 2,
  },
  prix: {
    borderWidth: 1,
    borderRadius: Radius.small,
    paddingHorizontal: 6,
    paddingVertical: 2,
    minWidth: 64,
    fontSize: Type.small,
  },
  mesure: {
    gap: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingBottom: Spacing.two,
  },
  mesureRow: { flexDirection: "row", gap: Spacing.two, alignItems: "flex-end" },
  manques: { fontSize: Type.body, textAlign: "center" },
  barreZone: {
    position: "absolute",
    left: 0,
    right: 0,
    alignItems: "center",
    paddingHorizontal: Layout.chromeMargin,
  },
  barre: { width: "100%", padding: Spacing.two, gap: Spacing.two },
  surligne: {
    position: "absolute",
    top: -3,
    left: -3,
    right: -3,
    bottom: -3,
    borderWidth: 2.5,
  },
  groupe: {
    fontSize: Type.header,
    fontWeight: "800",
    marginTop: Spacing.three,
    paddingHorizontal: Spacing.one,
  },
  dateBloc: { gap: Spacing.two },
  dateLabel: { fontSize: Type.body, fontWeight: "600" },
  dateRangee: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.two },
  dateChip: { minHeight: MinTouchSize },
  version: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: Spacing.two,
  },
  versionHead: { flexDirection: "row", alignItems: "center", gap: Spacing.two },
  versionActuelle: {
    borderWidth: 1.5,
    borderRadius: Radius.medium,
    paddingHorizontal: Spacing.two,
    marginBottom: Spacing.two,
  },
  revision: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Spacing.two,
    borderRadius: Radius.medium,
    padding: Spacing.two,
  },
  revisionTxt: { flex: 1, fontSize: Type.small, fontWeight: "600" },
  versionBody: { gap: 2, paddingLeft: Spacing.four, paddingTop: Spacing.one },
});

export { ErreurEcran as ErrorBoundary } from "@/components/erreur-ecran";
