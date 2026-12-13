/**
 * Attestation d'intervention : constat, défauts déjà présents, photos avant / après,
 * compte-rendu, état (terminée / à reprendre), pièces du BPU, mesures, signatures
 * (intervenant + personne présente), export PDF avec le cachet.
 * Enregistrement automatique ; chaque modification garde la version précédente
 * (historique visible par le patron et les secrétaires).
 */
import { libelleBon, lienBon, referenceBon } from "@/lib/commandes";
import { CommandeFlux } from "@/components/commande-flux";
import type { ContexteCommande } from "@/components/commande-sheet";
import { StatutIcone } from "@/components/statut-icone";
import {
  useCommandes,
  useAllWorkOrders,
  useBpus,
  useContacts,
  useReport,
  useReportVersions,
  useReports,
  useUsers,
  useWorkOrder,
} from "@/hooks/use-collection";
import { detailsCommande } from "@/lib/commandes";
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
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ScrollViewInstance,
} from "react-native";

import { BpuPicker } from "@/components/bpu-picker";
import { ControlesCodes } from "@/components/controles-codes";
import { compteRenduAuto } from "@/lib/compte-rendu-auto";
import { PhotoSection, type NewPhoto } from "@/components/photo-section";
import { SignatureField } from "@/components/signature-field";
import { Etoiles } from "@/components/etoiles";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon, Icons } from "@/components/ui/icon";
import { IconButton } from "@/components/ui/icon-button";
import { Screen } from "@/components/ui/screen";
import { SectionTitle } from "@/components/ui/section-title";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select } from "@/components/ui/select";
import { Sheet } from "@/components/ui/sheet";
import { TextField } from "@/components/ui/text-field";
import { Radius, Spacing, Type } from "@/constants/theme";
import { useAuth } from "@/hooks/use-auth";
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
import {
  formatAdresse,
  formatDateFr,
  formatEuro,
  formatPhoneFr,
  lineTotalHT,
} from "@/lib/format";
import { canEditReport, canSeePrices, canSeeVersions } from "@/lib/permissions";
import { showToast } from "@/lib/toast";
import { findLocataire } from "@/lib/annuaire-auto";
import { updateContact } from "@/services/contacts";
import { ChoisirBonDocument } from "@/components/choisir-bon-document";
import { enLigne } from "@/lib/hors-ligne/reseau";
import { attribuerNumeroDevis, CompteurNonRegle } from "@/services/compteurs";
import { majAnnuaire } from "@/lib/annuaire-update";
import {
  addReportVersion,
  updateReport,
  type ReportPatch,
} from "@/services/reports";
import { envoyerFichierPlusTard } from "@/services/uploads";
import { updateWorkOrder } from "@/services/workOrders";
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
  if (!report) {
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
  return <Editor key={report.id} report={report} />;
}

function Editor({ report }: { report: Report }) {
  const { colors } = useDesign();
  const { user, role } = useAuth();
  const uid = user?.uid ?? null;
  const editable = canEditReport(role, uid, report);
  // Un document validé est verrouillé ; on le déverrouille à la main pour le modifier
  const verrouille = report.status !== "brouillon";
  const showVersions = canSeeVersions(role);
  const voitPrix = canSeePrices(role);
  const devis = report.type === "devis";
  const { data: bpus } = useBpus();
  const { data: users } = useUsers(role !== "ouvrier");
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
  const associes = useMemo(
    () => (tousDocs ? documentsAssocies(report, bon, tousDocs) : []),
    [tousDocs, report, bon],
  );

  const [f, setF] = useState<Form>(() => {
    const init = formFrom(report);
    // L'ouvrier qui ouvre l'attestation est l'intervenant proposé par défaut
    if (
      !init.intervenant &&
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
    "pdf" | "valider" | "brouillon" | "deverrouiller" | "envoye" | null
  >(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const firstChange = useRef(true);
  const dirty = useRef(false);
  const latest = useRef(report);
  latest.current = report;
  const [dateText, setDateText] = useState(isoToFr(report.dateIntervention));

  // N° de devis : donné par le compteur dès que le devis est sur le serveur, jamais tapé
  const [numeroAttente, setNumeroAttente] = useState<string | null>(null);
  const numeroEnCours = useRef(false);
  useEffect(() => {
    if (!devis || report.numeroDevis?.trim() || !editable || !uid) return;
    if (numeroEnCours.current) return;
    if (!enLigne()) {
      setNumeroAttente("Le numéro sera donné dès le retour du réseau.");
      return;
    }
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

  const set = (p: Partial<Form>) => {
    if (!editable || verrouille) return;
    dirty.current = true;
    setF((cur) => ({ ...cur, ...p }));
  };

  const by = { uid: uid ?? "", nom: user?.displayName ?? "" };

  // Enregistrement automatique sur le serveur (file d'envoi si pas de réseau) ;
  // la version d'avant est gardée à la première modification
  const fRef = useRef(f);
  fRef.current = f;
  /** Une modification pas encore partie vers le serveur */
  const nonEnvoye = useRef(false);
  const sauver = async () => {
    if (!nonEnvoye.current) return;
    nonEnvoye.current = false;
    try {
      if (firstChange.current) {
        firstChange.current = false;
        const cur = latest.current;
        if (cur.updatedAt > cur.createdAt || cur.status !== "brouillon")
          await addReportVersion(cur, "avant_modification", by);
      }
      await updateReport(report.id, patchFrom(fRef.current));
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
  // à jour en direct, sauf si une modification d'ici n'est pas encore partie
  const majDistante = useRef(report.updatedAt);
  useEffect(() => {
    if (report.updatedAt === majDistante.current) return;
    majDistante.current = report.updatedAt;
    if (!report.updatedBy || report.updatedBy === uid || nonEnvoye.current)
      return;
    dirty.current = false;
    setF(formFrom(report));
    setDateText(isoToFr(report.dateIntervention));
    const qui = (users ?? []).find(
      (u) => u.uid === report.updatedBy,
    )?.displayName;
    showToast(
      qui ? `Mis à jour par ${qui}` : "Mis à jour depuis un autre appareil",
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [report.updatedAt]);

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
  // Variante d'écran du compte-rendu automatique (à choisir par Ludwig)
  const { cr } = useLocalSearchParams<{ cr?: string }>();
  const variante = cr === "A" || cr === "C" ? cr : "B";
  const crAuto = useMemo(
    () =>
      compteRenduAuto({
        lignes: f.lignes,
        objet: f.objet,
        etatIntervention: f.etatIntervention,
        resteAFaire: f.resteAFaire,
      }),
    [f.lignes, f.objet, f.etatIntervention, f.resteAFaire],
  );
  // Variante B : le texte suit les codes tant qu'il n'a pas été modifié à la main
  const crAutoPrec = useRef(crAuto);
  useEffect(() => {
    const prec = crAutoPrec.current;
    crAutoPrec.current = crAuto;
    if (variante !== "B" || devis || !editable || verrouille) return;
    if (!f.lignes.length || crAuto === f.travauxRealises) return;
    if (!f.travauxRealises.trim() || f.travauxRealises === prec)
      set({ travauxRealises: crAuto });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [crAuto]);
  const intervenants = useMemo(
    () =>
      (users ?? [])
        .filter((u) => u.active && u.role !== "secretaire")
        .sort((a, b) => a.displayName.localeCompare(b.displayName))
        .map((u) => ({ value: u.uid, label: u.displayName, color: u.color })),
    [users],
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

  const addPhoto = async (kind: ReportPhoto["kind"], p: NewPhoto) => {
    const ext = p.mimeType.includes("png") ? "png" : "jpg";
    const path = `reports/${report.id}/photos/${kind}-${Date.now()}.${ext}`;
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
    try {
      await updateReport(
        report.id,
        wo
          ? {
              workOrderId: wo.id,
              numeroBon: wo.numeroBon,
              ...(f.objet.trim() ? {} : { objet: wo.objet }),
            }
          : { workOrderId: null, numeroBon: "" },
      );
      if (wo && !f.objet.trim()) setF((cur) => ({ ...cur, objet: wo.objet }));
      showToast(wo ? `Associé au ${libelleBon(wo.numeroBon)}` : "Bon retiré");
    } catch {
      showToast("Le bon n'a pas pu être associé.");
    }
  };

  const valider = async () => {
    setBusy("valider");
    try {
      await updateReport(report.id, { ...patchFrom(f), status: "finalise" });
      const fresh = {
        ...latest.current,
        ...patchFrom(f),
        status: "finalise" as const,
      };
      await addReportVersion(fresh as Report, "validation", by);
      versAnnuaire(fresh as Report);
      if (devis) majBatLogt();
      if (report.workOrderId && !devis) {
        await updateWorkOrder(report.workOrderId, {
          status: f.etatIntervention === "terminee" ? "termine" : "en_cours",
        }).catch(() => undefined);
      }
      showToast(devis ? "Devis validé" : "Attestation validée");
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
      await updateReport(report.id, patchFrom(f));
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
  const marquerEnvoye = async (envoye: boolean) => {
    setBusy("envoye");
    try {
      await updateReport(
        report.id,
        envoye
          ? { status: "envoye", envoyeLe: Date.now() }
          : { status: "finalise", envoyeLe: null },
      );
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
    planning: bon?.rdv ? lienBon(bon) : null,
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

  const aideCR =
    variante === "A" ? (
      f.lignes.length ? (
        <Button
          title="Écrire à partir des codes BPU"
          icon={Icons.rediger}
          variant="secondary"
          onPress={() => set({ travauxRealises: crAuto })}
          testID="cr-auto"
        />
      ) : (
        <Text style={[styles.meta, { color: colors.textSecondary }]}>
          {"Ajoutez les codes BPU : le compte-rendu pourra s'écrire tout seul."}
        </Text>
      )
    ) : variante === "B" ? (
      <View style={styles.crAide}>
        <Text style={[styles.meta, { color: colors.textSecondary }]}>
          {f.lignes.length
            ? f.travauxRealises === crAuto
              ? "Écrit tout seul à partir des codes BPU. Complétez les ……… si besoin."
              : "Modifié à la main."
            : "S'écrit tout seul dès qu'un code BPU est ajouté."}
        </Text>
        {f.lignes.length && f.travauxRealises !== crAuto ? (
          <Button
            title="Réécrire à partir des codes"
            icon={Icons.rediger}
            variant="ghost"
            size="medium"
            onPress={() => set({ travauxRealises: crAuto })}
            testID="cr-auto"
          />
        ) : null}
      </View>
    ) : f.lignes.length && f.travauxRealises !== crAuto ? (
      <View
        style={[styles.crApercu, { backgroundColor: colors.backgroundElement }]}
        testID="cr-apercu"
      >
        <Text style={[styles.lineTitle, { color: colors.text }]}>
          Proposé à partir des codes BPU
        </Text>
        <Text style={[styles.meta, { color: colors.textSecondary }]}>
          {crAuto}
        </Text>
        <Button
          title={
            f.travauxRealises.trim()
              ? "Remplacer par ce texte"
              : "Utiliser ce texte"
          }
          icon={Icons.rediger}
          variant="secondary"
          size="medium"
          onPress={() => set({ travauxRealises: crAuto })}
          testID="cr-auto"
        />
      </View>
    ) : null;

  const carteCR = (
    <Card>
      <SectionTitle title={devis ? "Travaux proposés" : "Compte-rendu"} />
      <TextField
        label={devis ? "Description des travaux" : "Ce qui a été fait"}
        value={f.travauxRealises}
        editable={!ro}
        multiline
        onChangeText={(t) => set({ travauxRealises: t })}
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

  return (
    <Screen
      keyboardAvoiding
      scrollEnabled={!scrollLock}
      scrollRef={scrollRef}
      testID="attestation"
    >
      <Stack.Screen options={{ title: devis ? "Devis" : "Attestation" }} />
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
              versions?.find((v) => v.motif === "validation")?.savedAt ??
                report.updatedAt,
            ).toLocaleDateString("fr-FR")}
            . Les champs sont bloqués ; déverrouillez pour modifier.
          </Text>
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
                    void changerSuite(v === ATTENTE ? null : (v as SuiteDevis))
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

      <Card>
        <View style={styles.headRow}>
          <Text style={[styles.h1, { color: colors.text }]} numberOfLines={2}>
            {report.locataire?.nom || report.residence || "Attestation"}
          </Text>
          <Text
            style={[
              styles.saved,
              {
                color: saved === "error" ? colors.danger : colors.textSecondary,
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
        <TextField
          label={devis ? "Date du devis" : "Date d'intervention"}
          value={dateText}
          editable={!ro}
          placeholder="jj/mm/aaaa"
          keyboardType="numbers-and-punctuation"
          onChangeText={(t) => {
            setDateText(t);
            const iso = frToIso(t);
            if (iso) set({ dateIntervention: iso });
          }}
        />
        {devis ? (
          <>
            <TextField
              label="N° de devis"
              value={report.numeroDevis?.trim() || "En attente"}
              editable={false}
              hint={
                report.numeroDevis?.trim()
                  ? "Donné automatiquement, non modifiable."
                  : (numeroAttente ?? "Attribution du numéro…")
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
          <Select
            label="Intervenant"
            value={f.intervenant?.uid ?? null}
            options={intervenants}
            placeholder="Qui a fait l'intervention ?"
            onChange={(v) => {
              const u = (users ?? []).find((x) => x.uid === v);
              if (u)
                set({
                  intervenant: {
                    uid: u.uid,
                    nom: u.displayName,
                    image:
                      f.intervenant?.uid === u.uid ? f.intervenant.image : null,
                    signedAt: null,
                  },
                });
            }}
            testID="choisir-intervenant"
          />
        ) : f.intervenant && !devis ? (
          <Text style={[styles.meta, { color: colors.text }]}>
            Intervenant : {f.intervenant.nom}
          </Text>
        ) : null}
      </Card>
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
                    ? "Urgence"
                    : /^bt\b/i.test(bon.numeroBon.trim())
                      ? bon.numeroBon.trim()
                      : `BT ${bon.numeroBon.trim()}`
                }
                subtitle={["Bon de travaux", bon.bailleur, bon.objet]
                  .filter(Boolean)
                  .join(" · ")}
                chevron
                onPress={() =>
                  router.push({ pathname: "/bon/[id]", params: { id: bon.id } })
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

      {devis ? null : (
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
        </Card>
      )}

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
      </Card>

      {devis ? null : (
        <Card>
          <SectionTitle title={PHOTO_KINDS[0].title} />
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
      )}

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
      </Card>

      {variante === "B" ? (
        <>
          {cartePieces}
          {carteCR}
        </>
      ) : (
        <>
          {carteCR}
          {cartePieces}
        </>
      )}

      <Card>
        <SectionTitle title="Mesures" />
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

      {devis ? null : (
        <>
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

          <Card>
            <SectionTitle title="Signature de l'intervenant" />
            <SignatureField
              title="Signature de l'intervenant"
              who={f.intervenant?.nom ?? ""}
              image={f.intervenant?.image}
              readOnly={ro || !f.intervenant}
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
              <Text style={[styles.meta, { color: colors.textSecondary }]}>
                Choisissez d&apos;abord l&apos;intervenant.
              </Text>
            ) : null}
          </Card>

          <Card>
            <SectionTitle title="Signature sur place" />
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
                      onChange: (avisNote, avisTexte) =>
                        set({ avisNote, avisTexte }),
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
          </Card>
        </>
      )}

      {!verrouille && manques.length ? (
        <Text
          style={[styles.manques, { color: colors.warning }]}
          testID="manques"
        >
          Il manque : {manques.join(", ")}.
        </Text>
      ) : null}
      {ro ? null : (
        <Button
          title={
            versions?.some((v) => v.motif === "validation")
              ? "Valider à nouveau"
              : `Valider ${devis ? "le devis" : "l'attestation"}`
          }
          icon={Icons.check}
          disabled={!!manques.length}
          loading={busy === "valider"}
          onPress={valider}
          testID="valider-attestation"
        />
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
                    <Text style={[styles.proposeTitre, { color: colors.text }]}>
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
                      D'après : {p.source}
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
      {showVersions ? (
        <History
          visible={historyOpen}
          onClose={() => setHistoryOpen(false)}
          versions={versions ?? []}
        />
      ) : null}
    </Screen>
  );
}

function History({
  visible,
  onClose,
  versions,
}: {
  visible: boolean;
  onClose: () => void;
  versions: ReportVersion[];
}) {
  const { colors } = useDesign();
  const [open, setOpen] = useState<string | null>(null);
  return (
    <Sheet visible={visible} onClose={onClose} title="Historique des versions">
      {!versions.length ? (
        <Text style={[styles.meta, { color: colors.textSecondary }]}>
          Aucune modification pour l&apos;instant.
        </Text>
      ) : null}
      {versions.map((v) => {
        const d = new Date(v.savedAt);
        const shown = open === v.id;
        return (
          <View
            key={v.id}
            style={[styles.version, { borderColor: colors.separator }]}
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
                {formatDateFr(v.savedAt)}{" "}
                {String(d.getHours()).padStart(2, "0")}:
                {String(d.getMinutes()).padStart(2, "0")} ·{" "}
                {v.motif === "validation" ? "Validée" : "Avant modification"}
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
  crApercu: {
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: Radius.medium,
  },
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
  manques: { fontSize: Type.body, fontWeight: "600" },
  version: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: Spacing.two,
  },
  versionHead: { flexDirection: "row", alignItems: "center", gap: Spacing.two },
  versionBody: { gap: 2, paddingLeft: Spacing.four, paddingTop: Spacing.one },
});
