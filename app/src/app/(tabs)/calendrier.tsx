/**
 * Agenda : vrai calendrier (mois / semaine / jour) des rendez-vous de bons.
 * - Admin / secrétaire : tous les ouvriers (filtre sur une ou plusieurs personnes), un ouvrier : ses rendez-vous.
 * - Toucher un rendez-vous : fiche (adresse, locataire, itinéraire, appel, déplacer, retirer).
 * - « Ajouter un bon » : saisie d'un bon reçu par mail, avec rendez-vous ce jour-là.
 * - « À planifier » : placer un bon déjà saisi dans le calendrier.
 */
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { AvatarTech } from "@/components/avatar-tech";
import { PastillesBon } from "@/components/pastilles-bon";
import { BonPicker } from "@/components/bon-picker";
import {
  AssigneePicker,
  Label,
  RdvPicker,
  rdvSlot,
  type RdvValue,
} from "@/components/rdv-picker";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Glisse } from "@/components/ui/glisse";
import { Icon, Icons } from "@/components/ui/icon";
import { IconButton } from "@/components/ui/icon-button";
import { ListGroup, ListRow } from "@/components/ui/list-row";
import { MultiSelect, Select } from "@/components/ui/select";
import { PressableScale } from "@/components/ui/pressable-scale";
import { Screen } from "@/components/ui/screen";
import { Sheet } from "@/components/ui/sheet";
import { Radius, Spacing, teinteDouce, Type } from "@/constants/theme";
import { useAuth } from "@/hooks/use-auth";
import {
  useAbsences,
  useCommandes,
  useContacts,
  useEvenementsForRange,
  useAllWorkOrders,
  useOpenWorkOrders,
  useReports,
  useUsers,
  useWorkOrdersForRange,
} from "@/hooks/use-collection";
import { DocumentsLies } from "@/components/documents-lies";
import { MaterielRdv } from "@/components/materiel-rdv";
import {
  aRecupererEncore,
  attestationsFaites,
  cleLien,
  commandesParRdv,
  etatMateriel,
  evenementRecuperation,
  resumeCommande,
  libelleBon,
  lienBon,
  referenceBon,
} from "@/lib/commandes";
import { CommandeFlux } from "@/components/commande-flux";
import { documentsDuBon } from "@/lib/liens";
import { CouleurLocale, useDesign } from "@/hooks/use-design";
import { useIsDesktop } from "@/hooks/use-layout-format";
import {
  WEEKDAYS,
  WEEKDAYS_SHORT,
  weekDays,
  monthGrid,
  monthTitle,
  rangeFor,
  shift,
} from "@/lib/calendar";
import { daysLate, isOverdue, toIsoDate, todayIso } from "@/lib/dates";
import {
  formatAdresse,
  formatDateLongFr,
  formatDateShortFr,
  formatJourCourtFr,
  formatPhoneFr,
  formatTime,
  majusculeInitiale,
} from "@/lib/format";
import {
  contactMail,
  contactPhone,
  copyAdresse,
  copyMail,
  copyPhone,
  openItinerary,
} from "@/lib/contact-actions";
import { bonRef, locataireLabel, objetCourt, quiOuOu } from "@/lib/bonLabels";
import { LigneBon } from "@/components/ligne-bon";
import { DayTimeline, type TimelineItem } from "@/components/day-timeline";
import {
  COULEUR_ATTESTATION,
  COULEUR_BASE,
  COULEUR_BROUILLON,
  COULEUR_DEVIS,
  COULEUR_MATERIEL,
  COULEUR_NON_FAISABLE,
  texteSur,
} from "@/lib/technicien";
import { EvenementSheet } from "@/components/evenement-sheet";
import { AbsenceSheet } from "@/components/absence-sheet";
import { jourFerie, jourSemaine } from "@/lib/heures";
import {
  absencesDuJour,
  absentsSur,
  libelleAbsence,
  periodeAbsence,
} from "@/lib/absences";
import { AccesBon } from "@/components/acces-bon";
import { ActionsRdv } from "@/components/actions-rdv";
import { BoutonsDocuments } from "@/components/boutons-documents";
import { contactFromFiche, majAnnuaire } from "@/lib/annuaire-update";
import {
  gestionnaireSuggestions,
  residenceHasGestionnaire,
} from "@/lib/annuaireSync";
import { findGestionnaire, findResidence } from "@/lib/gestionnaire";
import { exportBon } from "@/lib/export-bon";
import { setRdv } from "@/services/workOrders";
import { updateCommande } from "@/services/commandes";
import { showToast } from "@/lib/toast";
import { grouperAPlanifier } from "@/lib/a-planifier";
import { suggererTechnicien } from "@/lib/suggestion-technicien";
import { ChoisirBonSav } from "@/components/choisir-bon-sav";
import { evenementSav } from "@/lib/sav";
import { filtrerBons } from "@/lib/bons-recherche";
import { SearchField } from "@/components/ui/search-field";
import type {
  Absence,
  CalendarSlot,
  Commande,
  ContactSurPlace,
  Evenement,
  WorkOrder,
} from "@/types/models";

function notify(title: string, message: string) {
  if (Platform.OS === "web") window.alert(`${title}\n\n${message}`);
  else Alert.alert(title, message);
}

function confirm(title: string, message: string, ok: string, run: () => void) {
  if (Platform.OS === "web") {
    if (window.confirm(`${title}\n\n${message}`)) run();
    return;
  }
  Alert.alert(title, message, [
    { text: "Annuler", style: "cancel" },
    { text: ok, style: "destructive", onPress: run },
  ]);
}

function bonLabel(wo: WorkOrder): string {
  return `${wo.bailleur} · ${bonRef(wo)}`;
}

/** « Résidence · Ville » (la ville seule si pas de résidence). */
function residenceVille(wo: WorkOrder): string {
  return [wo.residence, wo.adresse.ville].filter(Boolean).join(" · ");
}

/* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ */

/** Valeur du filtre « Non assignés » */
const NONE = "__non_assigne__";
/** Valeur du filtre « Tout le monde » */
const ALL = "__tous__";

export default function AgendaScreen() {
  const { user, role } = useAuth();
  const { colors, isGlass, scheme } = useDesign();
  const desktop = useIsDesktop();
  const isOuvrier = role === "ouvrier";

  const [day, setDay] = useState(todayIso());
  /** Fenêtre « Aller à une date » : mois affiché (null = fermée) */
  const [moisVu, setMoisVu] = useState<string | null>(null);
  /** Filtre : ouvriers choisis et/ou « non assignés » (NONE) ; vide = tout le monde */
  const [filtres, setFiltres] = useState<string[]>([]);
  const [details, setDetails] = useState<WorkOrder | null>(null);
  /** Bon du rendez-vous pour lequel on commande du matériel */
  const [commandeBon, setCommandeBon] = useState<WorkOrder | null>(null);
  const { data: allReports } = useReports();
  const [aPlanifierOpen, setAPlanifierOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  // Retour chez le client (SAV) : choix du bon, puis l'événement pré-rempli
  const [savOuvert, setSavOuvert] = useState(false);
  const [evSav, setEvSav] = useState<ReturnType<typeof evenementSav> | null>(
    null,
  );
  /** Heure touchée sur la grille du jour : heure proposée pour le rendez-vous */
  const [heureChoisie, setHeureChoisie] = useState<string | null>(null);
  /** Choix « avec un bon / sans bon » ouvert par « Ajouter un événement » */
  const [choixOpen, setChoixOpen] = useState(false);
  /** Feuille d'événement sans bon : 'nouveau', un événement, ou fermée */
  const [evOuvert, setEvOuvert] = useState<Evenement | "nouveau" | null>(null);
  /** Congés / maladie : 'nouvelle', une absence, ou fermée */
  const [absOuverte, setAbsOuverte] = useState<Absence | "nouvelle" | null>(
    null,
  );
  /** « Ajouter un événement » ouvert pour une commande prête chez le fournisseur */
  const [recupProposee, setRecupProposee] = useState<Commande | null>(null);
  /** Liste des commandes à récupérer dépliée dans « Ajouter un événement » */
  const [choixRecup, setChoixRecup] = useState(false);
  /** Événement « récupérer le matériel » pré-rempli pour cette commande */
  const [evRecup, setEvRecup] = useState<Commande | null>(null);
  /** Bons à planifier : triés par priorité, ou par ville puis secteur (même gestionnaire) */
  /** Recherche dans les bons à planifier : n°, ville, gestionnaire, locataire, résidence, objet… */
  const [rechAPlanifier, setRechAPlanifier] = useState("");
  const [triAPlanifier, setTriAPlanifier] = useState<"priorite" | "ville">(
    "ville",
  );
  const [planning, setPlanning] = useState<WorkOrder | null>(null);
  /** Gestionnaire choisi pour une résidence qui n'en a pas dans l'annuaire */
  const [gestChoisi, setGestChoisi] = useState<string | null>(null);
  const [rdv, setRdvValue] = useState<RdvValue | null>(null);
  const [saving, setSaving] = useState(false);
  /** Bon dont on change l'assignation (sans toucher à l'heure) */
  const [assigning, setAssigning] = useState<WorkOrder | null>(null);
  const [assignees, setAssignees] = useState<string[]>([]);

  // Tout le mois du jour (bandeau de la semaine), et celui de la fenêtre « Aller à une date »
  const [debutMois, finMois] = rangeFor(day, "mois");
  const [debutVu, finVu] = moisVu
    ? rangeFor(moisVu, "mois")
    : [debutMois, finMois];
  const start = Math.min(debutMois, debutVu);
  const end = Math.max(finMois, finVu);
  /** Ouvriers choisis dans le filtre (sans « non assignés ») */
  const personnes = useMemo(() => filtres.filter((f) => f !== NONE), [filtres]);
  const nonAssignes = filtres.includes(NONE);
  /** Une seule personne : la requête est déjà filtrée ; sinon on filtre ici */
  const who = isOuvrier
    ? (user?.uid ?? null)
    : personnes.length === 1 && !nonAssignes
      ? personnes[0]
      : null;
  const { data: events } = useWorkOrdersForRange(start, end, who);
  const { data: evenementsBruts } = useEvenementsForRange(start, end);
  /** Événements sans bon : ceux des personnes filtrées, ou pour toute l'équipe (liste vide) */
  const evenements = useMemo(() => {
    const tous = evenementsBruts ?? [];
    if (isOuvrier)
      return tous.filter(
        (e) => !who || e.assignedTo.length === 0 || e.assignedTo.includes(who),
      );
    if (filtres.length === 0) return tous;
    if (personnes.length === 0) return [];
    return tous.filter(
      (e) =>
        e.assignedTo.length === 0 ||
        e.assignedTo.some((u) => personnes.includes(u)),
    );
  }, [evenementsBruts, filtres, personnes, isOuvrier, who]);
  const evByDay = useMemo(() => {
    const m = new Map<string, Evenement[]>();
    for (const e of evenements) {
      const k = toIsoDate(e.rdv.start);
      m.set(k, [...(m.get(k) ?? []), e]);
    }
    return m;
  }, [evenements]);
  const { data: open } = useOpenWorkOrders();
  // Matériel commandé par rendez-vous : non faisable tant qu'il n'est pas arrivé
  const { data: commandes } = useCommandes(user?.uid, !isOuvrier);
  const parRdv = useMemo(() => commandesParRdv(commandes ?? []), [commandes]);
  // Attestation faite après la commande : le rendez-vous n'est plus « non faisable »
  const faites = useMemo(
    () => attestationsFaites(allReports ?? []),
    [allReports],
  );
  const materielDe = (type: "bon" | "evenement", id: string) =>
    etatMateriel(
      parRdv.get(cleLien({ type, id })),
      (u) => (u ? nomsDe([u]) : ""),
      faites,
    );
  const { data: userList } = useUsers();
  const { data: contacts } = useContacts();

  /** Gestionnaire de la résidence : celui enregistré avec le rendez-vous, sinon celui de l'annuaire. */
  // Le cache est refait quand l'annuaire change : `contacts` est lu dedans, pour que la
  // dépendance soit vue (sinon le cache de l'annuaire vide pourrait rester).
  const contactOf = useMemo(() => {
    const cache = new Map<string, ContactSurPlace | null>();
    return (wo: WorkOrder): ContactSurPlace | null => {
      if (wo.contactSurPlace) return wo.contactSurPlace;
      if (!cache.has(wo.id))
        cache.set(
          wo.id,
          contacts?.length ? findGestionnaire(wo, contacts) : null,
        );
      return cache.get(wo.id) ?? null;
    };
  }, [contacts]);
  /** Copie gardée sur le bon (pour le calendrier du téléphone) ; undefined = ne rien changer */
  const contactToSave = (wo: WorkOrder) => contactOf(wo) ?? undefined;

  /** Bons proposés par « + Bon » : pas encore faits (ouvrier : les siens et les non assignés) */
  const pickable = useMemo(
    () =>
      (open ?? []).filter(
        (wo) =>
          !isOuvrier ||
          wo.assignedTo.length === 0 ||
          wo.assignedTo.includes(user?.uid ?? ""),
      ),
    [open, isOuvrier, user],
  );

  const users = useMemo(
    () => new Map((userList ?? []).map((u) => [u.uid, u])),
    [userList],
  );
  /** Toute l'équipe de terrain (patron et techniciens) */
  const equipe = useMemo(
    () =>
      (userList ?? [])
        .filter((u) => u.active && u.role !== "secretaire")
        .sort((a, b) => a.displayName.localeCompare(b.displayName)),
    [userList],
  );
  /** Personnes qu'on peut assigner (un technicien ne planifie que lui-même) */
  const ouvriers = useMemo(
    () => (isOuvrier ? [] : equipe),
    [isOuvrier, equipe],
  );

  /** Congés et arrêts maladie, depuis le début de la période affichée (ou aujourd'hui) */
  const debutVue = toIsoDate(start);
  const { data: absencesData } = useAbsences(
    debutVue < todayIso() ? debutVue : todayIso(),
  );
  const absences = useMemo(() => absencesData ?? [], [absencesData]);
  /** Absences montrées : celles des personnes filtrées (toutes sans filtre) */
  const absencesVues = (iso: string) =>
    absencesDuJour(absences, iso).filter(
      (a) => isOuvrier || personnes.length === 0 || personnes.includes(a.uid),
    );
  /** Message si une personne choisie est absente sur le créneau, sinon null */
  const absentsMessage = (uids: string[], slot: CalendarSlot | null) => {
    const l = absentsSur(absences, uids, slot);
    if (!l.length) return null;
    return l
      .map(
        ({ uid, absence: a }) =>
          `${nomsDe([uid])} est absent (${libelleAbsence(a).toLowerCase()} ${periodeAbsence(a)}).`,
      )
      .join("\n");
  };

  const byDay = useMemo(() => {
    const m = new Map<string, WorkOrder[]>();
    for (const wo of events ?? []) {
      if (!wo.rdv) continue;
      if (!isOuvrier && filtres.length > 0) {
        const garde =
          (nonAssignes && wo.assignedTo.length === 0) ||
          wo.assignedTo.some((u) => personnes.includes(u));
        if (!garde) continue;
      }
      const k = toIsoDate(wo.rdv.start);
      m.set(k, [...(m.get(k) ?? []), wo]);
    }
    return m;
  }, [events, filtres, personnes, nonAssignes, isOuvrier]);

  const aPlanifier = useMemo(
    () =>
      (open ?? [])
        .filter(
          (wo) =>
            !wo.rdv && (!isOuvrier || wo.assignedTo.includes(user?.uid ?? "")),
        )
        .sort((a, b) =>
          (a.dateEcheance ?? "9").localeCompare(b.dateEcheance ?? "9"),
        ),
    [open, isOuvrier, user],
  );

  // Ouvert depuis l'Accueil (« Programmer ») ou une commande (« Prête chez le fournisseur »)
  const params = useLocalSearchParams<{
    planifier?: string;
    recuperer?: string;
  }>();
  useEffect(() => {
    if (!params.planifier || !open) return;
    const wo = open.find((w) => w.id === params.planifier);
    router.setParams({ planifier: undefined });
    if (wo) openPlanning(wo);
    else showToast("Ce bon n'est plus à faire.");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.planifier, open]);
  useEffect(() => {
    if (!params.recuperer || !commandes) return;
    const c = commandes.find((x) => x.id === params.recuperer);
    router.setParams({ recuperer: undefined });
    if (!c) return;
    // Ouverture demandée par un lien : un seul passage, pas de rendu en cascade
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRecupProposee(c);
    setChoixRecup(false);
    setHeureChoisie(null);
    setChoixOpen(true);
  }, [params.recuperer, commandes]);
  /** Commandes prêtes chez le fournisseur dont la récupération n'est pas encore dans l'agenda */
  const aRecuperer = useMemo(
    () =>
      (commandes ?? []).filter(
        (c) => aRecupererEncore(c, faites) && !c.evenementId,
      ),
    [commandes, faites],
  );
  const aPlanifierFiltres = useMemo(
    () => filtrerBons(aPlanifier, rechAPlanifier, (wo) => contactOf(wo)?.nom),
    [aPlanifier, rechAPlanifier, contactOf],
  );
  const groupesAPlanifier = useMemo(
    () =>
      triAPlanifier === "ville"
        ? grouperAPlanifier(aPlanifierFiltres, (wo) => contactOf(wo)?.nom)
        : null,
    [aPlanifierFiltres, triAPlanifier, contactOf],
  );

  const colorOf = (wo: WorkOrder) =>
    isOuvrier
      ? (user?.color ?? COULEUR_BASE)
      : wo.assignedTo.length === 0
        ? COULEUR_BASE
        : (users.get(wo.assignedTo[0])?.color ?? COULEUR_BASE);
  /** Attestations et devis de chaque bon : terminés (hors brouillon) ou encore en brouillon */
  const docsDuBon = useMemo(() => {
    type Etat = { faits: Set<string>; brouillons: Set<string> };
    const m = new Map<string, Etat>();
    for (const r of allReports ?? []) {
      if (!r.workOrderId) continue;
      const d = m.get(r.workOrderId) ?? {
        faits: new Set(),
        brouillons: new Set(),
      };
      (r.status === "brouillon" ? d.brouillons : d.faits).add(r.type);
      m.set(r.workOrderId, d);
    }
    return m;
  }, [allReports]);
  /**
   * Couleur d'un bon dans l'agenda : celle de l'ouvrier, avec une moitié rose si
   * l'attestation est faite, verte si le devis est fait, grise s'il est en brouillon, rouge foncé si non faisable, orange si du matériel est à
   * récupérer. Une urgence a en plus un cadre rouge (voir DayTimeline).
   */
  const etatBon = (
    wo: WorkOrder,
  ): {
    couleur: string;
    etiquette?: string;
    icone?: TimelineItem["icone"];
    garderVif?: boolean;
    moitie?: string;
  } => {
    const docs = docsDuBon.get(wo.id);
    if (docs?.faits.has("attestation"))
      return {
        couleur: colorOf(wo),
        etiquette: "Attestation faite",
        icone: "fait",
        garderVif: true,
        moitie: COULEUR_ATTESTATION,
      };
    if (docs?.faits.has("devis"))
      return {
        couleur: colorOf(wo),
        etiquette: "Devis fait",
        icone: "fait",
        garderVif: true,
        moitie: COULEUR_DEVIS,
      };
    if (docs?.brouillons.size)
      return {
        couleur: colorOf(wo),
        moitie: COULEUR_BROUILLON,
        etiquette: docs.brouillons.has("attestation")
          ? "Attestation en brouillon"
          : "Devis en brouillon",
        icone: "brouillon",
        garderVif: true,
      };
    if (materielDe("bon", wo.id)?.nonFaisable)
      return {
        couleur: colorOf(wo),
        moitie: COULEUR_NON_FAISABLE,
        garderVif: true,
      };
    if (materielDe("bon", wo.id)?.ton === "warning")
      return { couleur: colorOf(wo), moitie: COULEUR_MATERIEL };
    return { couleur: colorOf(wo) };
  };
  /** Événement : couleur du premier technicien assigné qui en a une, sinon bleu de base */
  const couleurEv = (e: Evenement) =>
    e.assignedTo
      .map((id) => (id === user?.uid ? user.color : users.get(id)?.color))
      .find(Boolean) ?? COULEUR_BASE;
  /** Couleur d'une fiche de rendez-vous : celle de l'état (attestation, devis…) d'abord, sinon du technicien */
  const couleurFiche = (wo: WorkOrder) => etatBon(wo).moitie ?? colorOf(wo);
  /**
   * État d'un événement, prioritaire sur la couleur du technicien (moitié de la bulle et fiche) :
   * rouge foncé s'il manque du matériel, orange s'il y a du matériel à récupérer
   */
  const moitieEv = (e: Evenement) => {
    const m = materielDe("evenement", e.id);
    if (m?.nonFaisable) return COULEUR_NON_FAISABLE;
    if (m?.ton === "warning") return COULEUR_MATERIEL;
    return undefined;
  };
  const namesOf = (wo: WorkOrder) =>
    isOuvrier
      ? ""
      : wo.assignedTo.length === 0
        ? "Non assigné"
        : wo.assignedTo
            .map((u) => users.get(u)?.displayName.split(" ")[0])
            .filter(Boolean)
            .join(", ");

  // Titre court (« Samedi 19 déc. ») : tient entre les flèches sur téléphone
  const title = desktop
    ? majusculeInitiale(formatDateLongFr(day))
    : formatJourCourtFr(day);
  /** Choix d'une date dans la fenêtre du mois : on y va et la fenêtre se ferme */
  const allerA = (iso: string) => {
    setDay(iso);
    setMoisVu(null);
  };
  const today = todayIso();

  function openPlanning(wo: WorkOrder) {
    suggestionPosee.current = null;
    setDetails(null);
    setAPlanifierOpen(false);
    setGestChoisi(null);
    setPlanning(wo);
    setRdvValue({
      dateText: formatDateShortFr(wo.rdv ? wo.rdv.start : day),
      time: wo.rdv ? formatTime(wo.rdv.start) : (heureChoisie ?? "08:00"),
      duration: wo.rdv
        ? (String(
            Math.round((wo.rdv.end - wo.rdv.start) / 60000),
          ) as RdvValue["duration"])
        : "60",
      assignedTo: wo.assignedTo.length
        ? wo.assignedTo
        : isOuvrier && user
          ? [user.uid]
          : [],
    });
  }

  // Bon sans personne assignée : on propose le technicien passé le plus récemment
  // à la même résidence (ou adresse), sinon dans la même ville. La secrétaire peut changer.
  // Chargés à la première planification, puis gardés (pas de réabonnement à chaque feuille)
  const [besoinTousBons, setBesoinTousBons] = useState(false);
  if (!besoinTousBons && !isOuvrier && (planning !== null || aPlanifierOpen))
    setBesoinTousBons(true);
  const { data: tousBons } = useAllWorkOrders(besoinTousBons);
  const suggestion = useMemo(
    () =>
      planning && !isOuvrier && !planning.assignedTo.length && tousBons
        ? suggererTechnicien(
            planning,
            tousBons,
            ouvriers.map((u) => u.uid),
          )
        : null,
    [planning, isOuvrier, tousBons, ouvriers],
  );
  /** Bon pour lequel la suggestion a déjà été posée (une seule fois, sans écraser un choix) */
  const suggestionPosee = useRef<string | null>(null);
  useEffect(() => {
    if (!planning || !suggestion) return;
    if (suggestionPosee.current === planning.id) return;
    suggestionPosee.current = planning.id;
    setRdvValue((v) =>
      v && v.assignedTo.length === 0
        ? { ...v, assignedTo: [suggestion.uid] }
        : v,
    );
  }, [planning, suggestion]);
  const suggestionAffichee =
    suggestion &&
    rdv?.assignedTo.length === 1 &&
    rdv.assignedTo[0] === suggestion.uid
      ? `Proposé : ${users.get(suggestion.uid)?.displayName ?? "—"} (dernier passage ${
          suggestion.raison === "residence"
            ? "à cette adresse"
            : `à ${planning?.adresse.ville}`
        } le ${formatDateShortFr(suggestion.date)}). Vous pouvez choisir quelqu'un d'autre.`
      : null;

  /** Résidence du bon dans l'annuaire, et faut-il choisir son gestionnaire ? */
  const planResidence = useMemo(
    () => (planning && contacts ? findResidence(planning, contacts) : null),
    [planning, contacts],
  );
  const askGestionnaire =
    !!planning &&
    !!contacts?.length &&
    !planning.contactSurPlace &&
    !residenceHasGestionnaire(planResidence, contacts);
  const gestOptions = useMemo(
    () =>
      askGestionnaire && planning && contacts
        ? gestionnaireSuggestions(planning, contacts).map(
            ({ contact, secteur }) => ({
              value: contact.id,
              label: secteur
                ? `${contact.nom} · ${secteur} résidence${secteur > 1 ? "s" : ""} à ${planning.adresse.ville}`
                : contact.nom,
            }),
          )
        : [],
    [askGestionnaire, planning, contacts],
  );

  async function savePlanning() {
    if (!planning || !rdv) return;
    const slot = rdvSlot(rdv);
    if (!slot) {
      notify("Date invalide", "Saisissez la date au format jj/mm/aaaa.");
      return;
    }
    const absent = absentsMessage(rdv.assignedTo, slot);
    if (absent) {
      notify("Personne absente", absent);
      return;
    }
    setSaving(true);
    try {
      const choisi = gestChoisi
        ? (contacts?.find((c) => c.id === gestChoisi) ?? null)
        : null;
      const fait = await majAnnuaire(
        { ...planning, workOrderId: planning.id },
        contacts,
        choisi,
      );
      await setRdv(
        planning.id,
        slot,
        rdv.assignedTo,
        choisi
          ? contactFromFiche(choisi, planning.residence)
          : contactToSave(planning),
        planning,
      );
      setDay(toIsoDate(slot.start));
      setPlanning(null);
      if (fait) notify("Annuaire mis à jour", fait);
    } catch (e) {
      notify(
        "Erreur",
        e instanceof Error
          ? e.message
          : "Le rendez-vous n'a pas pu être enregistré.",
      );
    } finally {
      setSaving(false);
    }
  }

  function removeRdv(wo: WorkOrder) {
    confirm(
      "Retirer du planning",
      `${wo.urgence ? "L'urgence" : `Le bon ${wo.numeroBon}`} retournera dans « À planifier ».`,
      "Retirer",
      () => {
        setDetails(null);
        setRdv(wo.id, null, wo.assignedTo, undefined, wo).catch((e: unknown) =>
          notify("Erreur", e instanceof Error ? e.message : "Échec."),
        );
      },
    );
  }

  function openAssign(wo: WorkOrder) {
    setDetails(null);
    setAssigning(wo);
    setAssignees(wo.assignedTo);
  }

  async function saveAssign() {
    if (!assigning) return;
    const absent = absentsMessage(assignees, assigning.rdv ?? null);
    if (absent) {
      notify("Personne absente", absent);
      return;
    }
    setSaving(true);
    try {
      await setRdv(
        assigning.id,
        assigning.rdv ?? null,
        assignees,
        undefined,
        assigning,
      );
      setAssigning(null);
    } catch (e) {
      notify(
        "Erreur",
        e instanceof Error
          ? e.message
          : "L'assignation n'a pas pu être enregistrée.",
      );
    } finally {
      setSaving(false);
    }
  }

  const ligneAPlanifier = (wo: WorkOrder) => (
    <LigneBon
      key={wo.id}
      wo={wo}
      marque={
        isOverdue(wo)
          ? { label: `${daysLate(wo)} j de retard`, tone: "danger" }
          : null
      }
      infos={
        wo.dateEcheance
          ? `À faire avant le ${formatDateShortFr(wo.dateEcheance)}`
          : undefined
      }
      onPress={() => openPlanning(wo)}
      testID={`a-planifier-${wo.id}`}
    />
  );

  const addEvenement = (time: string | null = null) => {
    setHeureChoisie(time);
    setChoixOpen(true);
  };
  const newBon = () => {
    setPickerOpen(false);
    // L'heure touchée sur la grille suit jusqu'au nouveau bon
    router.push({
      pathname: "/bon/nouveau",
      params: heureChoisie ? { date: day, time: heureChoisie } : { date: day },
    });
  };

  /* ---------------- vues ---------------- */

  const nomsDe = (uids: string[]) =>
    uids
      .map((u) =>
        u === user?.uid ? user.displayName : users.get(u)?.displayName,
      )
      .filter(Boolean)
      .join(", ");
  const peutModifier = (e: Evenement) =>
    !isOuvrier || e.createdBy === user?.uid;
  // L'équipe lisible + soi-même (un technicien ne lit pas les fiches de ses collègues)
  const avecMoi = new Map(users);
  if (user) avecMoi.set(user.uid, user);
  /** Intervenant du rendez-vous (photo ou 3 lettres), à côté du logo du bailleur */
  const avatarRdv = (id: string, assignedTo: readonly string[]) =>
    assignedTo.length ? (
      <AvatarTech
        assignedTo={assignedTo}
        users={avecMoi}
        size={20}
        testID={`rdv-intervenant-${id}`}
      />
    ) : undefined;
  const itemsDuJour = (iso: string): TimelineItem[] => [
    ...(byDay.get(iso) ?? []).map((wo) => ({
      id: wo.id,
      start: wo.rdv!.start,
      end: wo.rdv!.end,
      ...(({ couleur, ...reste }) => ({ color: couleur, ...reste }))(
        etatBon(wo),
      ),
      // Ce qu'on lit en premier : le locataire (ou le lieu) ; le n° du bon ensuite
      title: wo.urgence ? `Urgence · ${quiOuOu(wo)}` : quiOuOu(wo),
      urgence: !!wo.urgence,
      sub: [
        residenceVille(wo),
        objetCourt(wo.objet, 60),
        wo.urgence ? "" : bonRef(wo),
      ]
        .filter(Boolean)
        .join(" · "),
      who: namesOf(wo),
      bailleur: wo.bailleur,
      intervenant: avatarRdv(wo.id, wo.assignedTo),
      materiel: materielDe("bon", wo.id) ?? undefined,
      onPress: () => setDetails(wo),
    })),
    ...(evByDay.get(iso) ?? []).map((e) => ({
      id: e.id,
      start: e.rdv.start,
      end: e.rdv.end,
      color: couleurEv(e),
      moitie: moitieEv(e),
      title: e.titre,
      sub: [e.lieu, e.notes].filter(Boolean).join(" · "),
      who: e.assignedTo.length ? nomsDe(e.assignedTo) : "Toute l'équipe",
      intervenant: e.assignedTo.length
        ? avatarRdv(e.id, e.assignedTo)
        : undefined,
      libre: true,
      materiel: materielDe("evenement", e.id) ?? undefined,
      onPress: () => setEvOuvert(e),
    })),
  ];

  /** Jour férié ou samedi / dimanche : on ne travaille pas d'habitude */
  const bandeauRepos = (iso: string) => {
    const ferie = jourFerie(iso);
    const js = jourSemaine(iso);
    if (!ferie && js < 6) return null;
    return (
      <View
        style={[
          styles.absence,
          styles.repos,
          {
            backgroundColor: colors.textSecondary + "1F",
            borderLeftColor: colors.textSecondary,
          },
        ]}
        testID="jour-non-travaille"
        accessible
        accessibilityLabel={`${ferie ?? (js === 6 ? "Samedi" : "Dimanche")} : jour non travaillé`}
      >
        <Icon name={Icons.calendar} size={20} color={colors.textSecondary} />
        <View style={styles.absenceTexte}>
          <Text
            style={[styles.absenceTitre, { color: colors.text }]}
            numberOfLines={1}
          >
            {ferie ? `Férié · ${ferie}` : js === 6 ? "Samedi" : "Dimanche"}
          </Text>
          <Text style={[styles.absenceSub, { color: colors.textSecondary }]}>
            Jour non travaillé d&apos;habitude
          </Text>
        </View>
      </View>
    );
  };

  /** Bandeau des absents du jour : touché, il ouvre l'absence */
  const bandeauAbsences = (iso: string) => {
    const l = absencesVues(iso);
    if (!l.length) return null;
    return (
      <View style={styles.absences} testID="absences-du-jour">
        {l.map((a) => {
          const couleur =
            (a.uid === user?.uid ? user?.color : users.get(a.uid)?.color) ??
            colors.primary;
          return (
            <PressableScale
              key={a.id}
              onPress={() => setAbsOuverte(a)}
              accessibilityRole="button"
              accessibilityLabel={`${nomsDe([a.uid])} : ${libelleAbsence(a)} ${periodeAbsence(a)}`}
              style={[
                styles.absence,
                {
                  backgroundColor: colors.warning + "1A",
                  borderLeftColor: couleur,
                },
              ]}
              testID={`absence-${a.id}`}
            >
              <Icon
                name={a.motif === "maladie" ? Icons.maladie : Icons.conges}
                size={20}
                color={colors.warning}
              />
              <View style={styles.absenceTexte}>
                <Text
                  style={[styles.absenceTitre, { color: colors.text }]}
                  numberOfLines={1}
                >
                  {nomsDe([a.uid]) || "—"} · {libelleAbsence(a)}
                </Text>
                <Text
                  style={[styles.absenceSub, { color: colors.textSecondary }]}
                  numberOfLines={2}
                >
                  {periodeAbsence(a)}
                  {a.remplacant
                    ? ` · remplacé par ${nomsDe([a.remplacant])}`
                    : " · pas de remplaçant"}
                  {a.motif === "maladie" && (!isOuvrier || a.uid === user?.uid)
                    ? a.justificatif
                      ? " · arrêt joint"
                      : " · arrêt à joindre"
                    : ""}
                </Text>
              </View>
              <Icon
                name={Icons.chevronRight}
                size={16}
                color={colors.textSecondary}
              />
            </PressableScale>
          );
        })}
      </View>
    );
  };

  /** Bandeau de la semaine (vue Jour) : un appui pour aller à un jour, avec son nombre de rendez-vous */
  const bandeauSemaine = (
    <Card style={styles.semaine} testID="bandeau-semaine">
      {weekDays(day).map((iso, i) => {
        const n =
          (byDay.get(iso)?.length ?? 0) + (evByDay.get(iso)?.length ?? 0);
        const choisi = iso === day;
        const auj = iso === today;
        const couleur = choisi
          ? colors.onPrimary
          : auj
            ? colors.primary
            : colors.text;
        return (
          <PressableScale
            key={iso}
            pressedScale={0.94}
            onPress={() => setDay(iso)}
            accessibilityRole="button"
            accessibilityState={{ selected: choisi }}
            accessibilityLabel={`${formatDateLongFr(iso)}, ${n} rendez-vous`}
            testID={`semaine-${iso}`}
            style={[
              styles.semaineJour,
              !choisi &&
                (jourFerie(iso) || i >= 5) && {
                  backgroundColor: colors.textSecondary + "14",
                },
              choisi && { backgroundColor: colors.primary },
            ]}
          >
            <Text
              style={[
                styles.semaineLettre,
                { color: choisi || auj ? couleur : colors.textSecondary },
              ]}
            >
              {WEEKDAYS_SHORT[i]}
            </Text>
            <Text style={[styles.semaineNum, { color: couleur }]}>
              {Number(iso.slice(8))}
            </Text>
            <Text
              style={[
                styles.semaineCompte,
                { color: choisi ? colors.onPrimary : colors.textSecondary },
              ]}
            >
              {/* Nombre de rendez-vous du jour ; rien s'il n'y en a pas */}
              {n || " "}
            </Text>
          </PressableScale>
        );
      })}
    </Card>
  );

  // Jour suivant / précédent : la journée arrive par le côté
  const grilleJour = (
    <Glisse cle={day}>
      {bandeauRepos(day)}
      {bandeauAbsences(day)}
      <Card style={styles.grilleCard}>
        <DayTimeline
          day={day}
          isToday={day === today}
          items={itemsDuJour(day)}
          onPressHour={(time) => addEvenement(time)}
        />
      </Card>
    </Glisse>
  );

  /** Fenêtre « Aller à une date » : le mois, avec ‹ › pour changer de mois */
  const grilleMois = (
    <>
      <View style={styles.nav}>
        <IconButton
          icon={Icons.chevronLeft}
          accessibilityLabel="Mois précédent"
          onPress={() => setMoisVu(shift(moisVu ?? day, "mois", -1))}
        />
        <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
          {monthTitle(moisVu ?? day)}
        </Text>
        <IconButton
          icon={Icons.chevronRight}
          accessibilityLabel="Mois suivant"
          onPress={() => setMoisVu(shift(moisVu ?? day, "mois", 1))}
        />
      </View>
      <Glisse cle={(moisVu ?? day).slice(0, 7)}>
        <Card style={styles.monthCard}>
          <View style={styles.weekRow}>
            {(desktop ? WEEKDAYS : WEEKDAYS_SHORT).map((d, i) => (
              <Text
                key={i}
                style={[styles.weekday, { color: colors.textSecondary }]}
              >
                {d}
              </Text>
            ))}
          </View>
          {monthGrid(moisVu ?? day).map((week) => (
            <View key={week[0].iso} style={styles.weekRow}>
              {week.map((c) => {
                const list = byDay.get(c.iso) ?? [];
                const evs = evByDay.get(c.iso) ?? [];
                const selected = c.iso === day;
                const isToday = c.iso === today;
                const absJour = absencesVues(c.iso);
                const ferie = jourFerie(c.iso);
                const nonTravaille = !!ferie || jourSemaine(c.iso) >= 6;
                // Pire état du matériel du jour : rouge (non faisable) avant orange (à récupérer)
                const etats = [
                  ...list.map((wo) => materielDe("bon", wo.id)),
                  ...evs.map((e) => materielDe("evenement", e.id)),
                ];
                const alerteJour = etats.some((x) => x?.nonFaisable)
                  ? "danger"
                  : etats.some((x) => x?.ton === "warning")
                    ? "warning"
                    : null;
                return (
                  <PressableScale
                    key={c.iso}
                    pressedScale={0.96}
                    onPress={() => allerA(c.iso)}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={`${formatDateLongFr(c.iso)}${ferie ? ` (férié : ${ferie})` : ""}, ${list.length + evs.length} rendez-vous`}
                    style={({ hovered }) => [
                      styles.cell,
                      desktop && styles.cellDesktop,
                      nonTravaille && {
                        backgroundColor: colors.textSecondary + "14",
                      },
                      (selected || hovered) && {
                        backgroundColor: selected
                          ? colors.primarySoft
                          : colors.backgroundSelected,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.dayNum,
                        isToday &&
                          (isGlass
                            ? teinteDouce(colors.primary, scheme)
                            : { backgroundColor: colors.primary }),
                      ]}
                    >
                      <Text
                        style={[
                          styles.dayText,
                          {
                            color: isToday
                              ? isGlass
                                ? colors.primary
                                : "#fff"
                              : c.inMonth
                                ? colors.text
                                : colors.textSecondary,
                          },
                          !c.inMonth && styles.dim,
                        ]}
                      >
                        {c.day}
                      </Text>
                    </View>
                    {ferie ? (
                      <Text
                        style={[styles.ferie, { color: colors.textSecondary }]}
                        numberOfLines={1}
                        testID={`jour-ferie-${c.iso}`}
                      >
                        {desktop ? ferie : "Férié"}
                      </Text>
                    ) : null}
                    {absJour.length ? (
                      // Simple repère : l'absence s'ouvre depuis le bandeau du jour
                      <View
                        style={styles.absenceJour}
                        testID={`jour-absence-${c.iso}`}
                        accessibilityLabel={`Absent : ${nomsDe(absJour.map((a) => a.uid))}`}
                      >
                        <Icon
                          name={
                            absJour.every((a) => a.motif === "maladie")
                              ? Icons.maladie
                              : Icons.conges
                          }
                          size={11}
                          color={colors.warning}
                        />
                      </View>
                    ) : null}
                    {alerteJour ? (
                      <View
                        style={[
                          styles.alerteJour,
                          { backgroundColor: colors[alerteJour] },
                        ]}
                        testID={`jour-materiel-${c.iso}`}
                        accessibilityLabel={
                          alerteJour === "danger"
                            ? "Intervention non faisable : matériel manquant"
                            : "Matériel à récupérer"
                        }
                      />
                    ) : null}
                    {desktop ? (
                      <View style={styles.cellEvents}>
                        {list.slice(0, 3).map((wo) => (
                          <Text
                            key={wo.id}
                            numberOfLines={1}
                            onPress={() => allerA(c.iso)}
                            style={[
                              styles.cellEvent,
                              {
                                backgroundColor: etatBon(wo).couleur,
                                color: texteSur(etatBon(wo).couleur),
                                borderLeftColor: etatBon(wo).couleur,
                              },
                            ]}
                          >
                            {formatTime(wo.rdv!.start)}{" "}
                            {etatBon(wo).etiquette
                              ? `${etatBon(wo).etiquette} · `
                              : materielDe("bon", wo.id)?.nonFaisable
                                ? "Non faisable · "
                                : materielDe("bon", wo.id)?.ton === "warning"
                                  ? "Matériel à récupérer · "
                                  : ""}
                            {locataireLabel(wo)}
                          </Text>
                        ))}
                        {list.length > 3 ? (
                          <Text
                            style={[
                              styles.more,
                              { color: colors.textSecondary },
                            ]}
                          >
                            +{list.length - 3}
                          </Text>
                        ) : null}
                      </View>
                    ) : (
                      <View style={styles.dots}>
                        {list.slice(0, 4).map((wo) => (
                          <View
                            key={wo.id}
                            style={[
                              styles.dot,
                              { backgroundColor: etatBon(wo).couleur },
                            ]}
                          />
                        ))}
                        {evs.slice(0, Math.max(0, 4 - list.length)).map((e) => (
                          <View
                            key={e.id}
                            style={[
                              styles.dot,
                              styles.dotEv,
                              { borderColor: couleurEv(e) },
                            ]}
                          />
                        ))}
                      </View>
                    )}
                  </PressableScale>
                );
              })}
            </View>
          ))}
        </Card>
      </Glisse>
    </>
  );

  return (
    <Screen testID="agenda">
      {/* Un petit espace entre la barre d'outils, « Planning de », les bons à planifier et la grille */}
      <View style={styles.pile}>
        {/* ---------- barre d'outils ---------- */}
        <View style={[styles.toolbar, desktop && styles.toolbarDesktop]}>
          <View style={styles.nav}>
            <IconButton
              icon={Icons.chevronLeft}
              accessibilityLabel="Précédent"
              onPress={() => setDay(shift(day, "jour", -1))}
            />
            <Glisse cle={day} distance={20} style={styles.titreGlisse}>
              <Text
                style={[styles.title, { color: colors.text }]}
                numberOfLines={1}
              >
                {title}
              </Text>
            </Glisse>
            <IconButton
              icon={Icons.chevronRight}
              accessibilityLabel="Suivant"
              onPress={() => setDay(shift(day, "jour", 1))}
            />
            <IconButton
              icon={Icons.calendar}
              accessibilityLabel="Aller à une date"
              onPress={() => setMoisVu(day)}
              testID="agenda-mois"
            />
          </View>
          {/* Écran large : la semaine prend toute une ligne, sous les flèches et les boutons */}
          {desktop ? null : bandeauSemaine}
          <View style={styles.actions}>
            <Button
              title="Aujourd'hui"
              variant="secondary"
              size="medium"
              onPress={() => setDay(today)}
              style={!desktop && styles.actionBtn}
            />
            <Button
              title="Ajouter un événement"
              icon={Icons.add}
              size="medium"
              onPress={() => addEvenement()}
              testID="agenda-ajouter"
              style={!desktop && styles.actionBtn}
            />
          </View>
        </View>

        {desktop ? bandeauSemaine : null}

        {!isOuvrier && ouvriers.length > 0 ? (
          <MultiSelect
            label="Planning de"
            values={filtres}
            clearValue={ALL}
            options={[
              { value: ALL, label: "Tout le monde" },
              { value: NONE, label: "Non assignés" },
              ...ouvriers.map((u) => ({
                value: u.uid,
                label: u.displayName,
                color: u.color,
              })),
            ]}
            onChange={setFiltres}
            testID="filtre-personne"
          />
        ) : null}

        {/* Le nombre de bons à planifier : patron et secrétaires seulement */}
        {!isOuvrier && aPlanifier.length > 0 ? (
          <Card
            onPress={() => setAPlanifierOpen(true)}
            accent="warning"
            accessibilityLabel={`${aPlanifier.length} bons à planifier`}
          >
            <View style={styles.banner}>
              <Icon name={Icons.calendar} size={22} color={colors.warning} />
              <Text style={[styles.bannerText, { color: colors.text }]}>
                {aPlanifier.length} bon{aPlanifier.length > 1 ? "s" : ""} à
                planifier
              </Text>
              <Icon
                name={Icons.chevronRight}
                size={16}
                color={colors.textSecondary}
              />
            </View>
          </Card>
        ) : null}

        {grilleJour}

        <Sheet
          visible={moisVu !== null}
          onClose={() => setMoisVu(null)}
          title="Aller à une date"
        >
          <View style={styles.sheet} testID="fenetre-mois">
            {grilleMois}
          </View>
        </Sheet>

        <Sheet
          visible={choixOpen}
          onClose={() => {
            setChoixOpen(false);
            setRecupProposee(null);
            setChoixRecup(false);
          }}
          title="Ajouter un événement"
        >
          <View style={styles.sheet} testID="choix-evenement">
            {heureChoisie ? (
              <Text style={[styles.info, { color: colors.textSecondary }]}>
                {formatDateLongFr(day)} à {heureChoisie}
              </Text>
            ) : null}
            <ListGroup>
              <ListRow
                icon={Icons.documents}
                title="Avec un bon de travaux"
                subtitle="Choisir le bon à planifier (ou saisir un nouveau bon)"
                chevron
                onPress={() => {
                  setChoixOpen(false);
                  setPickerOpen(true);
                }}
                testID="choix-avec-bon"
              />
              <ListRow
                icon={Icons.urgent}
                title="Urgence, pas encore de bon"
                subtitle="Appel ou SMS du gestionnaire. Le bon se rattache quand il arrive."
                chevron
                onPress={() => {
                  setChoixOpen(false);
                  router.push({
                    pathname: "/bon/nouveau",
                    params: {
                      urgence: "1",
                      date: day,
                      ...(heureChoisie ? { time: heureChoisie } : {}),
                    },
                  });
                }}
                testID="choix-urgence"
              />
              <ListRow
                icon={Icons.retour}
                title="Retour chez le client (SAV)"
                subtitle="Reste à faire ou SAV sur un bon déjà passé"
                chevron
                onPress={() => {
                  setChoixOpen(false);
                  setSavOuvert(true);
                }}
                testID="choix-sav"
              />
              <ListRow
                icon={Icons.calendar}
                title="Autre événement"
                subtitle="Réunion, livraison, rendez-vous fournisseur…"
                chevron
                onPress={() => {
                  setChoixOpen(false);
                  setEvOuvert("nouveau");
                }}
                testID="choix-sans-bon"
              />
              <ListRow
                icon={Icons.conges}
                title="Congés ou maladie"
                subtitle="Ses rendez-vous passent à un remplaçant pendant l'absence"
                chevron
                onPress={() => {
                  setChoixOpen(false);
                  setAbsOuverte("nouvelle");
                }}
                testID="choix-absence"
              />
              {!isOuvrier ? (
                <ListRow
                  icon={Icons.location}
                  title="Récupérer du matériel chez un fournisseur"
                  subtitle={
                    recupProposee
                      ? `${resumeCommande(recupProposee)}${recupProposee.fournisseur?.nom ? ` · ${recupProposee.fournisseur.nom}` : ""}`
                      : aRecuperer.length
                        ? `${aRecuperer.length} commande${aRecuperer.length > 1 ? "s" : ""} prête${aRecuperer.length > 1 ? "s" : ""} à récupérer`
                        : "Aucune commande prête pour l'instant"
                  }
                  chevron
                  onPress={() => {
                    if (recupProposee) {
                      setChoixOpen(false);
                      setEvRecup(recupProposee);
                      setRecupProposee(null);
                    } else if (aRecuperer.length === 1) {
                      setChoixOpen(false);
                      setEvRecup(aRecuperer[0]);
                    } else if (aRecuperer.length) setChoixRecup(!choixRecup);
                    else
                      showToast("Aucune commande prête chez un fournisseur.");
                  }}
                  testID="choix-recuperer"
                />
              ) : null}
            </ListGroup>
            {choixRecup && !recupProposee && aRecuperer.length > 1 ? (
              <ListGroup>
                {aRecuperer.map((c) => (
                  <ListRow
                    key={c.id}
                    icon={Icons.documents}
                    title={resumeCommande(c)}
                    subtitle={[c.fournisseur?.nom, c.pour]
                      .filter(Boolean)
                      .join(" · ")}
                    chevron
                    onPress={() => {
                      setChoixOpen(false);
                      setChoixRecup(false);
                      setEvRecup(c);
                    }}
                    testID={`choix-recup-${c.id}`}
                  />
                ))}
              </ListGroup>
            ) : null}
          </View>
        </Sheet>

        <EvenementSheet
          visible={evOuvert !== null}
          onClose={() => setEvOuvert(null)}
          evenement={evOuvert === "nouveau" ? null : evOuvert}
          couleurEtat={
            evOuvert && evOuvert !== "nouveau" ? moitieEv(evOuvert) : undefined
          }
          onCommander={(wo) => {
            setEvOuvert(null);
            setCommandeBon(wo);
          }}
          materiel={
            evOuvert && evOuvert !== "nouveau"
              ? materielDe("evenement", evOuvert.id)
              : null
          }
          day={day}
          time={heureChoisie}
          ouvriers={isOuvrier ? [] : ouvriers}
          defaultAssigned={isOuvrier && user ? [user.uid] : personnes}
          canEdit={
            evOuvert === "nouveau" ||
            (evOuvert !== null && peutModifier(evOuvert))
          }
          namesOf={nomsDe}
          absences={absences}
          contacts={contacts}
          onSaved={(ms) => setDay(toIsoDate(ms))}
        />

        <AbsenceSheet
          visible={absOuverte !== null}
          onClose={() => setAbsOuverte(null)}
          absence={absOuverte === "nouvelle" ? null : absOuverte}
          day={day}
          moi={user}
          editeur={!isOuvrier}
          equipe={equipe}
          absences={absences}
          namesOf={nomsDe}
          onSaved={(du) => setDay(du)}
        />

        <ChoisirBonSav
          visible={savOuvert}
          onClose={() => setSavOuvert(false)}
          onPick={(b) => {
            setSavOuvert(false);
            setEvSav(evenementSav(b));
          }}
        />
        {/* Retour chez le client : titre, adresse, reste à faire pré-remplis, relié au bon */}
        <EvenementSheet
          visible={evSav !== null}
          onClose={() => setEvSav(null)}
          evenement={null}
          day={day}
          time={heureChoisie ?? "08:00"}
          ouvriers={isOuvrier ? [] : ouvriers}
          defaultAssigned={isOuvrier && user ? [user.uid] : []}
          canEdit
          namesOf={nomsDe}
          absences={absences}
          preRempli={evSav ?? undefined}
          onSaved={(ms) => setDay(toIsoDate(ms))}
        />

        {/* Récupérer une commande chez le fournisseur : titre, lieu et notes pré-remplis */}
        <EvenementSheet
          visible={evRecup !== null}
          onClose={() => setEvRecup(null)}
          evenement={null}
          day={heureChoisie ? day : toIsoDate(Date.now() + 86_400_000)}
          time={heureChoisie ?? "08:00"}
          ouvriers={ouvriers}
          defaultAssigned={evRecup?.demandePar ? [evRecup.demandePar] : []}
          canEdit
          namesOf={nomsDe}
          absences={absences}
          preRempli={
            evRecup
              ? { ...evenementRecuperation(evRecup), commandeId: evRecup.id }
              : undefined
          }
          onSaved={(ms, info) => {
            setDay(toIsoDate(ms));
            const c = evRecup;
            if (!c || !info) return;
            updateCommande(c.id, {
              evenementId: info.id,
              recuperateur: info.assignedTo[0] ?? null,
            }).catch(() =>
              showToast("La commande n'a pas pu être reliée à l'événement."),
            );
          }}
        />

        <BonPicker
          visible={pickerOpen}
          onClose={() => setPickerOpen(false)}
          bons={pickable}
          onPick={(wo) => {
            setPickerOpen(false);
            openPlanning(wo);
          }}
          onNew={newBon}
        />

        <CommandeFlux
          visible={commandeBon !== null}
          onClose={() => setCommandeBon(null)}
          commande={null}
          contexte={
            commandeBon
              ? {
                  workOrderId: commandeBon.id,
                  planning: commandeBon.rdv ? lienBon(commandeBon) : null,
                  reference: referenceBon(commandeBon),
                  pour: [
                    libelleBon(commandeBon.numeroBon),
                    commandeBon.residence,
                  ]
                    .filter(Boolean)
                    .join(" · "),
                }
              : undefined
          }
        />

        {/* ---------- fiche d'un rendez-vous ---------- */}
        {/* Couleur de l'état (attestation faite, devis fait, brouillon…), sinon du technicien */}
        <CouleurLocale couleur={details ? couleurFiche(details) : undefined}>
          <Sheet
            visible={details !== null}
            onClose={() => setDetails(null)}
            title={details ? bonLabel(details) : ""}
          >
            {details ? (
              <View style={styles.sheet}>
                <PastillesBon
                  bailleur={details.bailleur}
                  assignedTo={details.assignedTo}
                  users={avecMoi}
                  texte={[namesOf(details), details.bailleur]
                    .filter(Boolean)
                    .join(" · ")}
                  testID="details-pastilles"
                />
                <Text style={[styles.objet, { color: colors.text }]}>
                  {objetCourt(details.objet, 80)}
                </Text>
                {objetCourt(details.objet, 80) !== details.objet.trim() ? (
                  <Text
                    style={[styles.objetLong, { color: colors.textSecondary }]}
                  >
                    {details.objet.trim()}
                  </Text>
                ) : null}
                {details.rdv ? (
                  <Badge
                    label={`${formatDateLongFr(details.rdv.start)} · ${formatTime(details.rdv.start)}–${formatTime(details.rdv.end)}`}
                    tone="primary"
                  />
                ) : null}
                {isOverdue(details) ? (
                  <Badge
                    label={`${daysLate(details)} j de retard`}
                    tone="danger"
                  />
                ) : null}
                <MaterielRdv
                  etat={materielDe("bon", details.id)}
                  onOpen={() => setDetails(null)}
                />
                <AccesBon wo={details} contacts={contacts} />
                <ActionsRdv wo={details} />
                <Button
                  title={
                    details.sourceFilePath && details.urgence
                      ? "Voir la pièce jointe"
                      : "PDF du bon"
                  }
                  icon={
                    details.sourceFilePath &&
                    !/\.pdf$/i.test(details.sourceFilePath)
                      ? Icons.image
                      : Icons.pdf
                  }
                  variant="secondary"
                  fullWidth
                  testID="voir-fichier"
                  onPress={() =>
                    exportBon(details, {
                      noms: details.assignedTo
                        .map((u) =>
                          u === user?.uid
                            ? user.displayName
                            : users.get(u)?.displayName,
                        )
                        .filter((n): n is string => !!n),
                    }).catch((e: unknown) =>
                      notify(
                        "Fichier",
                        e instanceof Error && e.message
                          ? e.message
                          : "Le fichier n'a pas pu être ouvert.",
                      ),
                    )
                  }
                />
                {details.urgence ? (
                  <Button
                    title="Le bon est arrivé"
                    icon={Icons.documents}
                    variant="secondary"
                    fullWidth
                    testID="rdv-bon-arrive"
                    onPress={() => {
                      const id = details.id;
                      setDetails(null);
                      router.push({
                        pathname: "/bon/nouveau",
                        params: { urgenceId: id },
                      });
                    }}
                  />
                ) : null}
                <ListGroup>
                  <ListRow
                    icon={Icons.location}
                    title={details.residence || details.adresse.ville}
                    subtitle={formatAdresse(details.adresse)}
                    onPress={() => openItinerary(details.adresse)}
                    onLongPress={() => copyAdresse(details.adresse)}
                    accessibilityHint="Ouvre l'itinéraire"
                  />
                  {details.locataire ? (
                    <ListRow
                      icon={Icons.phone}
                      title={details.locataire.nom}
                      subtitle={[
                        "Locataire",
                        details.locataire.telephone
                          ? formatPhoneFr(details.locataire.telephone)
                          : "pas de téléphone",
                      ].join(" · ")}
                      onPress={
                        details.locataire.telephone
                          ? () =>
                              contactPhone(
                                details.locataire!.telephone,
                                details.locataire!.nom,
                              )
                          : undefined
                      }
                      onLongPress={
                        details.locataire.telephone
                          ? () => copyPhone(details.locataire!.telephone)
                          : undefined
                      }
                    />
                  ) : (
                    <ListRow
                      icon={Icons.person}
                      title={
                        details.lieuType === "parties_communes"
                          ? "Parties communes"
                          : "Logement vide"
                      }
                      subtitle="Pas de locataire"
                    />
                  )}
                  {(() => {
                    const g = contactOf(details);
                    if (!g) return null;
                    return (
                      <>
                        <ListRow
                          icon={Icons.phone}
                          title={g.nom}
                          subtitle={[
                            `${g.role} de la résidence`,
                            g.telephone
                              ? formatPhoneFr(g.telephone)
                              : "Pas de téléphone",
                          ].join(" · ")}
                          onPress={
                            g.telephone
                              ? () => contactPhone(g.telephone, g.nom)
                              : undefined
                          }
                          onLongPress={
                            g.telephone
                              ? () => copyPhone(g.telephone)
                              : undefined
                          }
                          testID="contact-gestionnaire"
                        />
                        {g.mail ? (
                          <ListRow
                            icon={Icons.mail}
                            title={g.mail}
                            subtitle="E-mail · appui long pour copier"
                            onPress={() => contactMail(g.mail, g.nom)}
                            onLongPress={() => copyMail(g.mail)}
                            testID="mail-gestionnaire"
                          />
                        ) : null}
                      </>
                    );
                  })()}
                  {!isOuvrier ? (
                    <ListRow
                      icon={Icons.account}
                      title="Assigné à"
                      subtitle={namesOf(details)}
                      onPress={() => openAssign(details)}
                      accessibilityHint="Changer l'ouvrier assigné"
                    />
                  ) : null}
                </ListGroup>
                {(() => {
                  const docs = documentsDuBon(details, allReports ?? []);
                  return docs.length ? (
                    <View
                      style={{ gap: Spacing.one }}
                      testID="agenda-docs-lies"
                    >
                      <Text
                        style={[styles.info, { color: colors.textSecondary }]}
                      >
                        Attestations et devis associés
                      </Text>
                      <DocumentsLies
                        reports={docs}
                        onOpen={() => setDetails(null)}
                      />
                    </View>
                  ) : null;
                })()}
                {details.dateEcheance ? (
                  <Text style={[styles.info, { color: colors.textSecondary }]}>
                    Échéance : {formatDateLongFr(details.dateEcheance)}
                  </Text>
                ) : null}
                {!isOuvrier ? (
                  <Button
                    title={
                      details.assignedTo.length
                        ? "Changer l'assignation"
                        : "Assigner à un ouvrier"
                    }
                    icon={Icons.account}
                    variant="secondary"
                    fullWidth
                    onPress={() => openAssign(details)}
                  />
                ) : null}
                <BoutonsDocuments
                  woId={details.id}
                  avant={() => setDetails(null)}
                  onCommander={() => {
                    setCommandeBon(details);
                    setDetails(null);
                  }}
                  testID="fiche-docs"
                />
                <Button
                  title="Fiche du bon"
                  icon={Icons.documents}
                  variant="secondary"
                  fullWidth
                  onPress={() => {
                    const woId = details.id;
                    setDetails(null);
                    router.push({
                      pathname: "/bon/[id]",
                      params: { id: woId },
                    });
                  }}
                  testID="ouvrir-fiche-bon"
                />
                <Button
                  title="Déplacer le rendez-vous"
                  icon={Icons.calendar}
                  variant="secondary"
                  fullWidth
                  onPress={() => openPlanning(details)}
                />
                <Button
                  title="Retirer du planning"
                  variant="ghost"
                  fullWidth
                  onPress={() => removeRdv(details)}
                />
              </View>
            ) : null}
          </Sheet>
        </CouleurLocale>

        {/* ---------- assigner / désassigner ---------- */}
        <Sheet
          visible={assigning !== null}
          onClose={() => setAssigning(null)}
          title={assigning ? bonLabel(assigning) : ""}
        >
          {assigning ? (
            <View style={styles.sheet}>
              <Text style={[styles.info, { color: colors.textSecondary }]}>
                {assigning.objet} · {assigning.adresse.ville}
              </Text>
              <AssigneePicker
                value={assignees}
                onChange={setAssignees}
                ouvriers={ouvriers}
                absences={absences}
                slot={assigning.rdv ?? null}
              />
              <Button
                title="Enregistrer"
                icon={Icons.check}
                fullWidth
                loading={saving}
                onPress={saveAssign}
              />
            </View>
          ) : null}
        </Sheet>

        {/* ---------- liste des bons à planifier ---------- */}
        <Sheet
          visible={aPlanifierOpen}
          onClose={() => setAPlanifierOpen(false)}
          title="Bons à planifier"
          plein
        >
          <SearchField
            value={rechAPlanifier}
            onChangeText={setRechAPlanifier}
            onClear={() => setRechAPlanifier("")}
            placeholder="N°, ville, gestionnaire, locataire…"
            testID="recherche-a-planifier"
          />
          <Select
            label="Trier par"
            value={triAPlanifier}
            options={[
              { value: "ville", label: "Ville, puis secteur (gestionnaire)" },
              { value: "priorite", label: "Échéance" },
            ]}
            onChange={(v) => setTriAPlanifier(v as "priorite" | "ville")}
            testID="tri-a-planifier"
          />
          {rechAPlanifier && aPlanifierFiltres.length === 0 ? (
            <Text style={[styles.info, { color: colors.textSecondary }]}>
              Aucun bon ne correspond.
            </Text>
          ) : null}
          {groupesAPlanifier ? (
            groupesAPlanifier.map((g) => (
              <View key={g.ville} style={styles.groupeVille}>
                <Text
                  style={[styles.titreVille, { color: colors.text }]}
                  accessibilityRole="header"
                >
                  {g.ville} ({g.total})
                </Text>
                {g.secteurs.map((sct) => (
                  <View key={sct.gestionnaire} style={styles.groupeSecteur}>
                    <Text
                      style={[
                        styles.titreSecteur,
                        { color: colors.textSecondary },
                      ]}
                    >
                      {sct.gestionnaire
                        ? `Secteur ${sct.gestionnaire}`
                        : "Sans gestionnaire"}{" "}
                      · {sct.bons.length}
                    </Text>
                    <ListGroup>{sct.bons.map(ligneAPlanifier)}</ListGroup>
                  </View>
                ))}
              </View>
            ))
          ) : (
            <ListGroup>{aPlanifierFiltres.map(ligneAPlanifier)}</ListGroup>
          )}
        </Sheet>

        {/* ---------- placer / déplacer un rendez-vous ---------- */}
        <Sheet
          visible={planning !== null}
          onClose={() => setPlanning(null)}
          title={planning ? bonLabel(planning) : ""}
        >
          {planning && rdv ? (
            <ScrollView
              style={styles.sheetScroll}
              contentContainerStyle={styles.sheet}
            >
              <Text style={[styles.info, { color: colors.textSecondary }]}>
                {planning.objet} · {planning.adresse.ville}
              </Text>
              <RdvPicker
                value={rdv}
                onChange={(v) => {
                  // Technicien changé à la main : plus de suggestion posée par-dessus
                  if (planning && v.assignedTo !== rdv.assignedTo)
                    suggestionPosee.current = planning.id;
                  setRdvValue(v);
                }}
                ouvriers={isOuvrier ? [] : ouvriers}
                absences={absences}
              />
              {suggestionAffichee ? (
                <View style={styles.suggestion} testID="suggestion-technicien">
                  <Icon name={Icons.person} size={20} color={colors.primary} />
                  <Text
                    style={[styles.suggestionTexte, { color: colors.text }]}
                  >
                    {suggestionAffichee}
                  </Text>
                </View>
              ) : null}
              {askGestionnaire && gestOptions.length ? (
                <Select
                  label="Gestionnaire de la résidence"
                  value={gestChoisi}
                  options={gestOptions}
                  onChange={setGestChoisi}
                  placeholder="Choisir dans l'annuaire"
                  hint={
                    planResidence
                      ? "Pas de gestionnaire dans la fiche de la résidence : votre choix y sera enregistré."
                      : "Résidence absente de l'annuaire : elle sera ajoutée, avec ce gestionnaire."
                  }
                  testID="choisir-gestionnaire"
                />
              ) : !planResidence &&
                planning.residence.trim() &&
                contacts?.length ? (
                <Text style={[styles.info, { color: colors.textSecondary }]}>
                  {"Résidence absente de l'annuaire : elle sera ajoutée."}
                </Text>
              ) : null}
              <Label> </Label>
              <Button
                title="Enregistrer le rendez-vous"
                icon={Icons.check}
                fullWidth
                loading={saving}
                onPress={savePlanning}
              />
            </ScrollView>
          ) : null}
        </Sheet>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  suggestion: {
    flexDirection: "row",
    gap: Spacing.two,
    alignItems: "flex-start",
  },
  suggestionTexte: { flex: 1, fontSize: Type.body },
  groupeVille: { gap: Spacing.two, marginTop: Spacing.two },
  groupeSecteur: { gap: Spacing.one },
  titreVille: { fontSize: Type.section, fontWeight: "800" },
  titreSecteur: {
    fontSize: Type.caption,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  materiel: {
    borderWidth: 1.5,
    borderRadius: Radius.medium,
    padding: Spacing.two,
    gap: 2,
  },
  materielTitre: { fontSize: Type.small, fontWeight: "800" },
  alerteJour: {
    position: "absolute",
    top: 4,
    right: 4,
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  evLigne: { borderLeftWidth: 4, borderRadius: Radius.medium },
  absences: { gap: Spacing.two, marginBottom: Spacing.two },
  absence: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    // Fond teinté et icône, sans bande de couleur sur le côté
    borderRadius: Radius.medium,
  },
  absenceTexte: { flex: 1, minWidth: 0 },
  absenceTitre: { fontSize: Type.body, fontWeight: "700" },
  absenceSub: { fontSize: Type.small },
  absenceJour: { position: "absolute", top: 3, left: 3 },
  repos: { marginBottom: Spacing.two },
  ferie: { fontSize: 10, fontWeight: "700" },
  dotEv: { backgroundColor: "transparent", borderWidth: 2 },
  grilleCard: { paddingVertical: Spacing.three, paddingLeft: Spacing.two },
  pile: { gap: Spacing.two },
  // Un double appui sur les flèches ne sélectionne pas le texte (fond gris sur le web)
  toolbar: { gap: Spacing.two, userSelect: "none" },
  toolbarDesktop: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: Spacing.three,
  },
  nav: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    flex: 1,
    minWidth: 260,
  },
  titreGlisse: { flex: 1 },
  title: {
    flex: 1,
    textAlign: "center",
    fontSize: Type.section,
    fontWeight: "700",
  },
  actions: {
    flexDirection: "row",
    gap: Spacing.two,
    justifyContent: "flex-end",
  },
  actionBtn: { flex: 1, paddingHorizontal: Spacing.two },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.three,
    padding: Spacing.three,
  },
  bannerText: { flex: 1, fontSize: Type.body, fontWeight: "600" },
  monthCard: { padding: Spacing.two },
  weekRow: { flexDirection: "row" },
  weekday: {
    flex: 1,
    textAlign: "center",
    fontSize: Type.caption,
    fontWeight: "700",
    paddingVertical: Spacing.two,
  },
  cell: {
    flex: 1,
    minHeight: 52,
    alignItems: "center",
    paddingVertical: Spacing.one,
    borderRadius: Radius.medium,
    gap: 3,
  },
  cellDesktop: {
    minHeight: 104,
    alignItems: "stretch",
    paddingHorizontal: Spacing.one,
  },
  dayNum: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
  },
  dayText: { fontSize: Type.small, fontWeight: "600" },
  dim: { opacity: 0.5 },
  dots: { flexDirection: "row", gap: 3 },
  semaine: {
    userSelect: "none",
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.one,
  },
  semaineJour: {
    flex: 1,
    alignItems: "center",
    gap: 3,
    paddingVertical: Spacing.one,
    borderRadius: Radius.medium,
  },
  semaineLettre: { fontSize: Type.caption, fontWeight: "700" },
  semaineNum: { fontSize: Type.body, fontWeight: "700" },
  semaineCompte: { fontSize: Type.caption, fontWeight: "600" },
  dot: { width: 6, height: 6, borderRadius: 3 },
  cellEvents: { gap: 2 },
  cellEvent: {
    fontSize: 12,
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 4,
    borderLeftWidth: 3,
    overflow: "hidden",
  },
  more: { fontSize: 12, textAlign: "center" },
  list: { gap: Spacing.two },
  empty: { fontSize: Type.small, paddingHorizontal: Spacing.one },
  event: {
    borderLeftWidth: 4,
    borderRadius: Radius.medium,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    gap: 2,
  },
  eventTime: { fontSize: Type.caption, fontWeight: "700", flexShrink: 0 },
  eventHead: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: Spacing.two,
  },
  eventHeadCompact: {
    flexDirection: "column",
    alignItems: "flex-start",
    gap: 0,
  },
  eventNum: {
    fontSize: Type.caption,
    fontWeight: "600",
    flexShrink: 1,
    textAlign: "right",
  },
  eventNumCompact: { textAlign: "left" },
  eventUrgent: { fontWeight: "800", textTransform: "uppercase" },
  eventTitleCompact: { fontSize: Type.small },
  eventTitle: { fontSize: Type.body, fontWeight: "700" },
  eventSub: { fontSize: Type.small },
  eventObjet: { fontSize: Type.small, fontWeight: "500" },
  eventWho: { fontSize: Type.caption, fontWeight: "600" },
  sheet: { gap: Spacing.three },
  sheetScroll: { maxHeight: 560 },
  objet: { fontSize: Type.bodyLarge, fontWeight: "600" },
  objetLong: { fontSize: Type.small, lineHeight: 20 },
  info: { fontSize: Type.small },
});

/** Page qui plante : message de l'erreur au lieu d'une page blanche */
export { ErreurEcran as ErrorBoundary } from "@/components/erreur-ecran";
