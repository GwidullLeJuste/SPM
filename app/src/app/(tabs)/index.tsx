/**
 * Accueil : boutons des choses à faire (bons non intervenus, interventions non faites,
 * attestations et devis non traités, notes de frais), puis sections repliées
 * puis « En ce moment » : l'intervention de chaque technicien d'après le planning.
 * Un technicien ne voit que ses bons et ses documents : son accueil est « Ma journée »
 * (frise du jour, carte « maintenant » avec Je commence / Terminé, puis « À finir »).
 */
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import Animated from "react-native-reanimated";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cascadeEnfants } from "@/components/ui/appear";
import { Card } from "@/components/ui/card";
import { Icons } from "@/components/ui/icon";
import { IconButton } from "@/components/ui/icon-button";
import { ListGroup, ListRow } from "@/components/ui/list-row";
import { LoadingView } from "@/components/ui/loading-view";
import { Screen } from "@/components/ui/screen";
import { Sheet } from "@/components/ui/sheet";
import { Spacing, Type } from "@/constants/theme";
import { useAuth } from "@/hooks/use-auth";
import { canSeePrices } from "@/lib/permissions";
import {
  UrgencesSansBon,
  urgencesSansBon,
} from "@/components/urgences-sans-bon";
import {
  useAllWorkOrders,
  useCommandes,
  useContacts,
  useExpenses,
  useOpenWorkOrders,
  useRelances,
  useReports,
  useAbsences,
  useSemainesHeures,
  useUsers,
} from "@/hooks/use-collection";
import { useDesign } from "@/hooks/use-design";
import { useCompteur } from "@/hooks/use-compteur";
import { usePop } from "@/hooks/use-pop";
import { useIsDesktop } from "@/hooks/use-layout-format";
import { daysLate, daysUntilDue, toIsoDate } from "@/lib/dates";
import {
  formatDateFr,
  formatDateLongFr,
  formatEuro,
  formatTime,
} from "@/lib/format";
import type { AppUser, Expense, Report, WorkOrder } from "@/types/models";
import { AvatarTech } from "@/components/avatar-tech";
import { BoutonPdf } from "@/components/bouton-pdf";
import { LigneBon } from "@/components/ligne-bon";
import { SearchField } from "@/components/ui/search-field";
import { Select } from "@/components/ui/select";
import { SectionRepliable } from "@/components/ui/section-repliable";
import { normalizeSearch } from "@/lib/annuaire";
import { grouper } from "@/lib/grouper";
import { cleMois, libelleMois } from "@/lib/par-mois";
import { enCeMoment } from "@/lib/en-ce-moment";
import { dettesParOuvrier } from "@/lib/factures";
import {
  attestationsFaites,
  commandePosee,
  compterCommandes,
  LIBELLE_STATUT,
  TON_STATUT,
} from "@/lib/commandes";
import {
  avancesNonRemboursees,
  bonsNonIntervenus,
  brouillons,
  documentsNonTraites,
  fraisATraiter,
  interventionsNonFaites,
  interventionsPasseesNonFaites,
  interventionsSansAttestation,
} from "@/lib/accueil";
import { exportAttestation } from "@/lib/export-attestation";
import { exportBon } from "@/lib/export-bon";
import { MaJournee } from "@/components/ma-journee";
import {
  ajouterJours,
  aujourdhuiIso,
  lundiDe,
  joursHeuresARemplir,
  noteSesHeures,
  semainesASigner,
} from "@/lib/heures";
import { AFinir, LigneSecondaire } from "@/components/ma-journee-a-finir";

type ListeId =
  | "bons"
  | "interventions"
  | "attestations"
  | "devis"
  | "frais"
  // technicien
  | "attTech"
  | "devisTech"
  | "avances";

/** Tris proposés pour chaque bouton (le premier est celui par défaut) */
const TRIS: Record<ListeId, { value: string; label: string }[]> = {
  bons: [
    { value: "priorite", label: "Priorité" },
    { value: "technicien", label: "Technicien" },
    { value: "bailleur", label: "Bailleur" },
    { value: "ville", label: "Ville" },
  ],
  interventions: [
    { value: "date", label: "Date du rendez-vous" },
    { value: "technicien", label: "Technicien" },
    { value: "ville", label: "Ville" },
  ],
  attestations: [
    { value: "date", label: "Date de validation" },
    { value: "bailleur", label: "Bailleur" },
    { value: "technicien", label: "Technicien" },
  ],
  devis: [
    { value: "date", label: "Date de validation" },
    { value: "bailleur", label: "Bailleur" },
    { value: "montant", label: "Montant" },
  ],
  frais: [
    { value: "personne", label: "Personne qui l'a envoyée" },
    { value: "date", label: "Date" },
    { value: "fournisseur", label: "Fournisseur" },
  ],
  attTech: [{ value: "etape", label: "À rédiger, puis brouillons" }],
  devisTech: [
    { value: "date", label: "Date de modification" },
    { value: "bailleur", label: "Bailleur" },
  ],
  avances: [
    { value: "date", label: "Date" },
    { value: "fournisseur", label: "Fournisseur" },
  ],
};

const LISTE_TITRE: Record<ListeId, string> = {
  bons: "Bons non intervenus",
  interventions: "Interventions programmées non faites",
  attestations: "Attestations non traitées",
  devis: "Devis non traités",
  frais: "Factures à traiter",
  attTech: "Mes attestations à faire",
  devisTech: "Mes devis à finir",
  avances: "Mes factures à me faire rembourser",
};

function openBon(id: string) {
  router.push({ pathname: "/bon/[id]", params: { id } });
}

function names(wo: WorkOrder, users: Map<string, AppUser>): string {
  return wo.assignedTo
    .map((uid) => users.get(uid)?.displayName.split(" ")[0])
    .filter(Boolean)
    .join(", ");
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
  // Le chiffre change (un bon traité ailleurs) : petit pop
  const pop = usePop(value);
  // Le chiffre défile jusqu'à sa valeur
  const affiche = useCompteur(value);
  return (
    <Card
      style={[styles.stat, desktop ? styles.statDesktop : styles.statPhone]}
      accent={value > 0 ? tone : undefined}
      onPress={onPress}
      accessibilityLabel={`${label} : ${value}, voir la liste`}
      testID={testID}
    >
      <Animated.Text
        style={[
          styles.statValue,
          { color: value > 0 ? colors[tone] : colors.text },
          pop,
        ]}
      >
        {affiche}
      </Animated.Text>
      <Text
        style={[styles.statLabel, { color: colors.textSecondary }]}
        numberOfLines={3}
      >
        {label}
      </Text>
    </Card>
  );
}

/** Premier onglet : « Ma journée » pour un technicien, « Suivi » pour le patron et les secrétaires. */
export default function AccueilScreen() {
  const { role } = useAuth();
  return <AccueilAdmin vue={role === "ouvrier" ? "journee" : "dashboard"} />;
}

/**
 * « journee » : la vue du technicien (ses interventions du jour, ses documents à finir).
 * Aussi affichée au patron dans son onglet « Ma journée », car il part sur les chantiers.
 */
export type VueAccueil = "dashboard" | "journee";

export function AccueilAdmin({ vue }: { vue: VueAccueil }) {
  const { user, role } = useAuth();
  const { colors } = useDesign();
  const desktop = useIsDesktop();
  const { data, loading, error } = useOpenWorkOrders();
  const { data: userList } = useUsers();
  const { data: reports } = useReports();
  const technicien = vue === "journee";
  const editeur = !technicien && (role === "admin" || role === "secretaire");
  // Technicien : ses factures seulement (avances à rembourser) et tous ses bons (interventions faites)
  const { data: expenses } = useExpenses(
    technicien ? (user?.uid ?? null) : null,
    editeur || (technicien && !!user),
  );
  const { data: tousBons } = useAllWorkOrders(technicien || editeur);
  const { data: relances } = useRelances(user?.uid, editeur);
  /** Remboursements demandés et pas encore faits : en haut de l'accueil */
  const demandesRemb = useMemo(() => {
    const dettes = dettesParOuvrier(expenses ?? []);
    return (relances ?? [])
      .map((r) => ({ r, d: dettes.find((d) => d.authorId === r.authorId) }))
      .filter((x): x is { r: typeof x.r; d: NonNullable<typeof x.d> } => !!x.d)
      .sort((a, b) => a.r.demandeLe - b.r.demandeLe);
  }, [relances, expenses]);
  const { data: contacts } = useContacts();
  const { data: commandes } = useCommandes(user?.uid, editeur);
  // Technicien (pas le patron) : semaines d'heures à signer
  const remplitHeures = technicien && noteSesHeures(user);
  const [aujourdhui] = useState(() => aujourdhuiIso());
  const { data: mesSemaines } = useSemainesHeures(
    user?.uid ?? null,
    ajouterJours(lundiDe(aujourdhui), -28),
    lundiDe(aujourdhui),
    remplitHeures && !!user,
  );
  const aSigner = remplitHeures
    ? semainesASigner(mesSemaines ?? [], aujourdhui)
    : [];
  // Heures de la veille (et du jour après 18 h) pas remplies : rappel ici, pas de notification
  const { data: mesAbsences } = useAbsences(
    ajouterJours(aujourdhui, -1),
    remplitHeures && !!user,
  );
  const faitesCmd = useMemo(() => attestationsFaites(reports ?? []), [reports]);
  const nCmd = compterCommandes(commandes ?? [], faitesCmd);
  /** Matériel récupéré pas encore posé (l'attestation du bon lié n'est pas faite) */
  const recupereesNonPosees = useMemo(() => {
    return (commandes ?? []).filter(
      (c) => c.statut === "recuperee" && !commandePosee(c, faitesCmd),
    );
  }, [commandes, faitesCmd]);
  // Nombre de commandes récupérées (pas encore posées) par personne
  const recupereurs = [
    ...recupereesNonPosees
      .reduce((m, c) => {
        if (c.recupereePar)
          m.set(c.recupereePar, (m.get(c.recupereePar) ?? 0) + 1);
        return m;
      }, new Map<string, number>())
      .entries(),
  ];
  // Heure actuelle, mise à jour chaque minute pour « En ce moment »
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  const heuresARemplir = useMemo(
    () =>
      remplitHeures && user
        ? joursHeuresARemplir(
            mesSemaines ?? [],
            user.uid,
            mesAbsences ?? [],
            new Date(now),
          )
        : [],
    [remplitHeures, user, mesSemaines, mesAbsences, now],
  );
  const [liste, setListe] = useState<ListeId | null>(null);
  // Urgences dont le bon n'est pas arrivé (patron, secrétaires)
  const urgences = useMemo(
    () => (editeur ? urgencesSansBon(tousBons ?? []) : []),
    [editeur, tousBons],
  );
  const [urgOuvert, setUrgOuvert] = useState(false);
  const [tri, setTri] = useState("priorite");
  const [rech, setRech] = useState("");
  const [suiviUid, setSuiviUid] = useState<string | null>(null);
  /**
   * Liste ouverte quand on a ouvert un bon, un document ou une facture : au retour sur
   * l'Accueil, elle est rouverte telle quelle (même rubrique, même tri, même recherche).
   */
  const retour = useRef<{
    liste: ListeId | null;
    tri: string;
    rech: string;
    suiviUid: string | null;
  } | null>(null);
  useFocusEffect(
    useCallback(() => {
      const r = retour.current;
      if (!r) return;
      retour.current = null;
      setTri(r.tri);
      setRech(r.rech);
      setListe(r.liste);
      setSuiviUid(r.suiviUid);
    }, []),
  );
  /** Ferme la liste (elle passerait devant l'écran ouvert) en se souvenant de la rouvrir au retour */
  const quitterListe = () => {
    if (liste || suiviUid) retour.current = { liste, tri, rech, suiviUid };
    setListe(null);
    setSuiviUid(null);
  };
  /** Programmer (ou reprogrammer) le bon dans l'agenda */
  const programmer = (wo: WorkOrder) => {
    setListe(null);
    setSuiviUid(null);
    router.navigate({
      pathname: "/calendrier",
      params: { planifier: wo.id },
    });
  };

  const todayIso = toIsoDate(new Date());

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

  const nonIntervenus = useMemo(
    () => bonsNonIntervenus(mine, todayIso),
    [mine, todayIso],
  );
  /**
   * Technicien : tout ce qui est prévu pour lui. Bureau : seulement les interventions
   * d'hier ou d'avant sans attestation (ni aujourd'hui ni à venir).
   */
  const nonFaites = useMemo(
    () =>
      technicien
        ? interventionsNonFaites(mine)
        : interventionsPasseesNonFaites(mine, reports ?? [], now),
    [technicien, mine, reports, now],
  );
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
  const uid = user?.uid ?? "";
  const sansAttestation = useMemo(
    () =>
      technicien && uid
        ? interventionsSansAttestation(tousBons ?? [], reports ?? [], uid)
        : [],
    [technicien, uid, tousBons, reports],
  );
  const brouillonsAtt = useMemo(
    () =>
      technicien && uid ? brouillons(reports ?? [], "attestation", uid) : [],
    [technicien, uid, reports],
  );
  const brouillonsDevis = useMemo(
    () => (technicien && uid ? brouillons(reports ?? [], "devis", uid) : []),
    [technicien, uid, reports],
  );
  const avances = useMemo(
    () => (technicien && uid ? avancesNonRemboursees(expenses ?? [], uid) : []),
    [technicien, uid, expenses],
  );

  /** Patron et secrétaires : par technicien, interventions sans attestation et brouillons restants */
  const suivi = useMemo(() => {
    if (!editeur) return [];
    return (userList ?? [])
      .filter((u) => u.active && (u.role === "ouvrier" || u.technicien))
      .sort((a, b) => a.displayName.localeCompare(b.displayName))
      .map((u) => ({
        u,
        sans: interventionsSansAttestation(
          tousBons ?? [],
          reports ?? [],
          u.uid,
        ),
        bAtt: brouillons(reports ?? [], "attestation", u.uid),
        bDevis: brouillons(reports ?? [], "devis", u.uid),
      }));
  }, [editeur, userList, tousBons, reports]);
  const suiviOuvert = suivi.find((x) => x.u.uid === suiviUid) ?? null;

  /** Patron et secrétaires : toute l'équipe qui intervient ; technicien : lui seul */
  const techsSuivis = useMemo(() => {
    if (technicien) return user ? [user] : [];
    return (userList ?? [])
      .filter((u) => u.active && u.role !== "secretaire")
      .sort((a, b) => a.displayName.localeCompare(b.displayName));
  }, [technicien, user, userList]);

  if (loading && !data) return <LoadingView message="Chargement des bons…" />;

  const firstName = user?.displayName?.split(" ")[0];

  /** Ligne d'un bon dans une liste (bouton ou section) */
  const ligneBon = (
    wo: WorkOrder,
    i: number,
    n: number,
    opts: {
      badge?: Marque | null;
      avant?: string;
      infos?: string;
      /** Bouton « Programmer dans l'agenda » sous le PDF */
      programmer?: boolean;
    } = {},
  ) => (
    <LigneBon
      key={wo.id}
      wo={wo}
      left={pastille(wo)}
      right={
        opts.programmer ? (
          <View style={styles.colonneDroite}>
            {pdfBon(wo)}
            <IconButton
              icon={Icons.calendar}
              variant="tinted"
              size={40}
              accessibilityLabel="Programmer dans l'agenda"
              onPress={() => programmer(wo)}
              testID={`programmer-${wo.id}`}
            />
          </View>
        ) : (
          pdfBon(wo)
        )
      }
      marque={opts.badge}
      avant={opts.avant}
      infos={
        opts.infos ??
        (technicien ? undefined : names(wo, users) || "Non assigné")
      }
      onPress={() => {
        quitterListe();
        openBon(wo.id);
      }}
      testID={`liste-${wo.id}`}
    />
  );

  const badgeBon = (wo: WorkOrder): Marque | null => {
    // « Urgence » est déjà écrit en rouge sur la ligne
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

  /** Ligne d'une attestation / d'un devis, présentée comme un bon : n°, locataire, résidence, objet */
  const ligneDoc = (r: Report, _i?: number, _n?: number) => (
    <LigneBon
      key={r.id}
      wo={{ ...r, urgence: false } as unknown as WorkOrder}
      // Bureau : intervenant (photo ou 3 lettres) avec le logo du bailleur dessous ;
      // technicien : ce sont ses propres documents, le logo du bailleur suffit
      left={
        technicien ? undefined : (
          <AvatarTech
            assignedTo={r.intervenant?.uid ? [r.intervenant.uid] : [r.authorId]}
            users={equipe}
            testID={`tech-${r.id}`}
          />
        )
      }
      marque={
        r.status === "brouillon"
          ? { label: "Brouillon", tone: "warning" }
          : r.aRenvoyer
            ? { label: "À renvoyer", tone: "danger" }
            : { label: "Finalisé", tone: "success" }
      }
      infos={
        r.status === "brouillon"
          ? `Intervention du ${formatDateFr(r.dateIntervention)}`
          : r.aRenvoyer
            ? r.aRenvoyer.motif
            : `Finalisé le ${new Date(r.updatedAt).toLocaleDateString("fr-FR")}`
      }
      right={
        r.status === "brouillon" ? undefined : (
          <BoutonPdf
            label={`PDF ${r.type === "devis" ? "du devis" : "de l'attestation"}, afficher et partager`}
            onExport={() =>
              exportAttestation(r, {
                etabliPar: user?.displayName,
                sansPrix: !canSeePrices(role),
              })
            }
            size={34}
            testID={`pdf-${r.id}`}
          />
        )
      }
      onPress={() => {
        quitterListe();
        router.push(`/document/${r.id}`);
      }}
      testID={`liste-${r.id}`}
    />
  );

  const ligneFrais = (e: Expense, i: number, n: number) => (
    <ListRow
      key={e.id}
      icon={Icons.documents}
      title={
        e.nature === "bon_livraison"
          ? `${e.fournisseur || "Fournisseur"} · Bon de livraison`
          : `${e.fournisseur || "Facture"} · ${EUROS.format(e.montantTTC)}`
      }
      subtitle={
        technicien
          ? `${formatDateFr(e.date)} · ${e.status === "valide" ? "Vue par le bureau, à rembourser" : "Envoyée, pas encore vue"}`
          : `${e.authorName} · ${formatDateFr(e.date)}`
      }
      chevron
      separator={i < n - 1}
      onPress={() => {
        quitterListe();
        router.push(`/facture/${e.id}`);
      }}
      testID={`liste-${e.id}`}
    />
  );

  const nomTech = (uid?: string | null) =>
    uid ? equipe.get(uid)?.displayName : undefined;
  const nomsBon = (wo: WorkOrder) => names(wo, users) || "Non assigné";
  const SANS = "zzzz"; // trie « Non assigné », « Sans … » en dernier

  /** Groupe d'un bon selon le tri choisi */
  const cleBon = (wo: WorkOrder) => {
    switch (tri) {
      case "technicien": {
        const n = nomTech(wo.assignedTo[0]);
        return n
          ? { key: n, label: n }
          : { key: "aucun", label: "Non assigné", ordre: SANS };
      }
      case "bailleur":
        return {
          key: wo.bailleur || "?",
          label: wo.bailleur || "Sans bailleur",
        };
      case "ville":
        return {
          key: wo.adresse?.ville || "?",
          label: wo.adresse?.ville || "Sans ville",
        };
      case "date": {
        const iso = wo.rdv ? toIsoDate(wo.rdv.start) : "";
        const passee = iso && iso < todayIso;
        return {
          key: iso,
          label: iso
            ? `${formatDateLongFr(iso)}${passee ? " (passée)" : ""}`
            : "Sans date",
          ordre: iso || SANS,
        };
      }
      default: {
        const late = daysLate(wo, todayIso);
        const d = daysUntilDue(wo, todayIso);
        if (wo.urgence) return { key: "urg", label: "Urgences", ordre: 0 };
        if (late > 0) return { key: "ret", label: "En retard", ordre: 1 };
        if (d !== null && d <= 3)
          return { key: "ech", label: "Échéance dans 3 jours", ordre: 2 };
        return { key: "autres", label: "Autres bons", ordre: 3 };
      }
    }
  };

  /** Groupe d'une attestation ou d'un devis */
  const cleDoc = (r: Report) => {
    // Déjà envoyés mais à renvoyer (n° du bon arrivé après l'urgence) : toujours en tête
    if (r.aRenvoyer)
      return { key: "a-renvoyer", label: "À renvoyer au bailleur", ordre: "" };
    switch (tri) {
      case "date": {
        const k = cleMois(r.updatedAt);
        return {
          key: k,
          label: `${r.status === "brouillon" ? "Modifiés" : "Validés"} en ${libelleMois(k).toLowerCase()}`,
          ordre: k,
        };
      }
      case "technicien": {
        const n = r.intervenant?.nom || nomTech(r.authorId);
        return n
          ? { key: n, label: n }
          : { key: "aucun", label: "Sans intervenant", ordre: SANS };
      }
      case "montant": {
        const t = r.totalTTC || 0;
        return t >= 2000
          ? { key: "3", label: "Plus de 2 000 € TTC", ordre: 0 }
          : t >= 500
            ? { key: "2", label: "De 500 à 2 000 € TTC", ordre: 1 }
            : { key: "1", label: "Moins de 500 € TTC", ordre: 2 };
      }
      default:
        return { key: r.bailleur || "?", label: r.bailleur || "Sans bailleur" };
    }
  };

  /** Groupe d'une facture */
  const cleFrais = (e: Expense) => {
    switch (tri) {
      case "date": {
        const k = cleMois(e.date);
        return { key: k, label: libelleMois(k), ordre: k };
      }
      case "fournisseur":
        return {
          key: e.fournisseur || "?",
          label: e.fournisseur || "Sans fournisseur",
        };
      default:
        return { key: e.authorId, label: e.authorName || "Inconnu" };
    }
  };

  const mots = normalizeSearch(rech).split(/\s+/).filter(Boolean);
  const trouve = (...parts: (string | undefined | null)[]) => {
    if (!mots.length) return true;
    const t = normalizeSearch(...parts);
    return mots.every((w) => t.includes(w));
  };

  const groupesListe = (
    g: { key: string; label: string; items: unknown[] }[],
    rendu: (items: any[]) => React.ReactNode,
  ) =>
    g.map((x) => (
      <SectionRepliable
        key={`${liste}-${tri}-${x.key}-${mots.length ? "r" : ""}`}
        title={x.label}
        count={x.items.length}
        initialOpen={g.length === 1 || mots.length > 0}
        testID={`groupe-liste-${x.key}`}
      >
        <ListGroup>{rendu(x.items)}</ListGroup>
      </SectionRepliable>
    ));

  /** Technicien : listes simples, toujours ouvertes, sans recherche ni menu de tri */
  const blocTech = (titre: string, n: number, lignes: React.ReactNode) =>
    n ? (
      <View key={titre} style={styles.blocTech}>
        <Text style={[styles.blocTitre, { color: colors.text }]}>
          {titre} ({n})
        </Text>
        <ListGroup>{lignes}</ListGroup>
      </View>
    ) : null;

  const contenuTech = (id: ListeId) => {
    const rien = (msg: string) => (
      <Text style={[styles.rien, { color: colors.textSecondary }]}>{msg}</Text>
    );
    const parDate = (a: Report, b: Report) =>
      a.dateIntervention < b.dateIntervention
        ? -1
        : a.dateIntervention > b.dateIntervention
          ? 1
          : a.createdAt - b.createdAt;
    if (id === "attTech") {
      const d = [...brouillonsAtt].sort(parDate);
      if (!sansAttestation.length && !d.length)
        return rien("Bravo, toutes tes attestations sont faites.");
      return (
        <View style={styles.liste}>
          {blocTech(
            "À rédiger",
            sansAttestation.length,
            sansAttestation.map((wo, i) =>
              ligneBon(wo, i, sansAttestation.length, {
                badge: { label: "Pas commencée", tone: "danger" },
                infos: wo.rdv
                  ? `Intervention du ${formatDateFr(toIsoDate(wo.rdv.start))}`
                  : undefined,
              }),
            ),
          )}
          {blocTech(
            "Commencées, à finir",
            d.length,
            d.map((r) => ligneDoc(r)),
          )}
        </View>
      );
    }
    if (id === "devisTech") {
      const d = [...brouillonsDevis].sort(parDate);
      if (!d.length) return rien("Aucun devis à finir.");
      return (
        <View style={styles.liste}>
          {blocTech(
            "Commencés, à finir",
            d.length,
            d.map((r) => ligneDoc(r)),
          )}
        </View>
      );
    }
    if (id === "avances") {
      if (!avances.length) return rien("Tout t'a été remboursé.");
      return (
        <View style={styles.liste}>
          <Text style={[styles.rien, { color: colors.textSecondary }]}>
            Total à te rembourser :{" "}
            {EUROS.format(
              avances.reduce((t, e) => t + (e.montantDu ?? e.montantTTC), 0),
            )}
          </Text>
          {blocTech(
            "Pas encore remboursées",
            avances.length,
            avances.map((e, i) => ligneFrais(e, i, avances.length)),
          )}
        </View>
      );
    }
    // Interventions : ses interventions seulement, une seule liste triée par date et heure
    if (!nonFaites.length) return rien("Aucune intervention prévue.");
    return (
      <View style={styles.liste}>
        <ListGroup>
          {nonFaites.map((wo, i) => {
            const iso = toIsoDate(wo.rdv!.start);
            return ligneBon(wo, i, nonFaites.length, {
              badge:
                iso < todayIso
                  ? { label: "Date passée", tone: "danger" }
                  : null,
              avant: `${iso === todayIso ? "Aujourd'hui" : formatDateFr(iso)} ${formatTime(wo.rdv!.start)} · `,
              programmer: true,
            });
          })}
        </ListGroup>
      </View>
    );
  };

  const contenuListe = (id: ListeId) => {
    if (technicien) return contenuTech(id);
    const vide = (
      <Text style={{ color: colors.textSecondary }}>
        {mots.length ? "Aucun résultat." : "Rien à traiter."}
      </Text>
    );
    let corps: React.ReactNode;
    if (id === "attestations" || id === "devis") {
      let l = (id === "devis" ? devis : attestations).filter((r) =>
        trouve(
          r.numeroBon,
          r.locataire?.nom,
          r.residence,
          r.adresse?.ville,
          r.bailleur,
          r.objet,
          r.intervenant?.nom,
        ),
      );
      if (tri === "montant")
        l = [...l].sort((x, y) => (y.totalTTC || 0) - (x.totalTTC || 0));
      corps = l.length
        ? groupesListe(grouper(l, cleDoc), (items: Report[]) =>
            items.map((r, i) => ligneDoc(r, i, items.length)),
          )
        : vide;
    } else if (id === "frais") {
      const l = frais.filter((e) =>
        trouve(e.fournisseur, e.authorName, e.numeroBon, e.notes),
      );
      corps = l.length
        ? groupesListe(grouper(l, cleFrais), (items: Expense[]) =>
            items.map((e, i) => ligneFrais(e, i, items.length)),
          )
        : vide;
    } else {
      const l = (id === "bons" ? nonIntervenus : nonFaites).filter((wo) =>
        trouve(
          wo.numeroBon,
          wo.locataire?.nom,
          wo.endroit,
          wo.residence,
          wo.adresse?.ville,
          wo.adresse?.rue,
          wo.bailleur,
          wo.objet,
          nomsBon(wo),
        ),
      );
      corps = l.length
        ? groupesListe(grouper(l, cleBon), (items: WorkOrder[]) =>
            items.map((wo, i) =>
              ligneBon(wo, i, items.length, {
                badge: id === "bons" ? badgeBon(wo) : null,
                avant:
                  id === "interventions" && wo.rdv
                    ? `${tri === "date" ? "" : `${formatDateFr(toIsoDate(wo.rdv.start))} `}${formatTime(wo.rdv.start)} · `
                    : "",
                programmer: true,
              }),
            ),
          )
        : vide;
    }
    const trisVisibles = TRIS[id].filter(
      (t) => t.value !== "montant" || canSeePrices(role),
    );
    return (
      <View style={styles.liste}>
        <SearchField
          value={rech}
          onChangeText={setRech}
          onClear={() => setRech("")}
          placeholder="N°, locataire, résidence, objet…"
        />
        {trisVisibles.length > 1 ? (
          <Select
            label="Trier par"
            value={tri}
            options={trisVisibles}
            onChange={setTri}
            testID="trier-par"
          />
        ) : null}
        {corps}
      </View>
    );
  };

  const ouvrirListe = (id: ListeId) => {
    setTri(TRIS[id][0].value);
    setRech("");
    setListe(id);
  };

  const feuilleListe = (
    <Sheet
      visible={liste !== null}
      onClose={() => setListe(null)}
      title={
        liste === "interventions" && technicien
          ? "Mes interventions à faire"
          : liste
            ? LISTE_TITRE[liste]
            : ""
      }
      plein
    >
      {liste ? contenuListe(liste) : null}
    </Sheet>
  );

  /* ---------- Commandes de matériel ---------- */
  /* Techniciens : leurs commandes sont dans Docs > Commandes ; ils voient le matériel récupéré */
  const blocCommandes =
    editeur || recupereesNonPosees.length ? (
      <View style={styles.moment} testID="bloc-commandes">
        <Text
          style={[styles.momentTitre, { color: colors.text }]}
          accessibilityRole="header"
        >
          Matériel à commander
        </Text>
        <ListGroup>
          {(editeur
            ? (["a_commander", "commandee", "a_recuperer"] as const)
            : []
          ).map((st, i) => (
            <ListRow
              key={st}
              icon={
                st === "a_commander" && nCmd.urgentes
                  ? Icons.urgent
                  : Icons.documents
              }
              iconTone={
                st === "a_commander" && nCmd.urgentes ? "danger" : "primary"
              }
              title={LIBELLE_STATUT[st]}
              subtitle={
                st === "a_commander" && nCmd.urgentes
                  ? `dont ${nCmd.urgentes} urgente${nCmd.urgentes > 1 ? "s" : ""}`
                  : undefined
              }
              right={
                <Badge
                  label={String(nCmd[st])}
                  tone={nCmd[st] ? TON_STATUT[st] : "neutral"}
                />
              }
              chevron
              separator={i < 3}
              onPress={() =>
                router.push({
                  pathname: "/commandes",
                  params: { etape: st },
                })
              }
              testID={`accueil-commandes-${st}`}
            />
          ))}
          <ListRow
            icon={Icons.check}
            iconTone="success"
            title={LIBELLE_STATUT.recuperee}
            subtitle={
              recupereurs.length
                ? recupereurs
                    .map(
                      ([u, n], i) =>
                        `${n}${i ? "" : ` récupérée${n > 1 ? "s" : ""}`} par ${nomTech(u) ?? "?"}`,
                    )
                    .join(", ")
                : "Matériel récupéré, pas encore posé"
            }
            right={
              <Badge
                label={String(recupereesNonPosees.length)}
                tone={recupereesNonPosees.length ? "success" : "neutral"}
              />
            }
            chevron
            onPress={() =>
              router.push({
                pathname: "/commandes",
                params: { etape: "recuperee" },
              })
            }
            testID="accueil-commandes-recuperee"
          />
        </ListGroup>
      </View>
    ) : null;

  /** Remboursements demandés et pas encore faits (« On vous doit… » pour le technicien) */
  const blocRemboursements = demandesRemb.length ? (
    <Card accent="danger" testID="accueil-remboursements">
      <ListGroup>
        {demandesRemb.map(({ r, d }, i) => (
          <ListRow
            key={r.authorId}
            icon={Icons.envoye}
            iconTone="danger"
            title={
              editeur
                ? `${d.nom} · ${formatEuro(d.total)}`
                : `On vous doit ${formatEuro(d.total)}`
            }
            subtitle={`Remboursement demandé le ${formatDateFr(r.demandeLe)} · ${d.nombre} facture${d.nombre > 1 ? "s" : ""}`}
            chevron
            separator={i < demandesRemb.length - 1}
            onPress={() =>
              router.push({
                pathname: "/documents",
                params: { onglet: "facture" },
              })
            }
            testID={`accueil-remboursement-${r.authorId}`}
          />
        ))}
      </ListGroup>
    </Card>
  ) : null;

  // ---------- Technicien : « Ma journée » ----------
  if (technicien && user) {
    const nAtt = sansAttestation.length + brouillonsAtt.length;
    return (
      <Screen testID="accueil">
        {error ? (
          <Card accent="danger">
            <Text style={{ color: colors.danger, fontSize: Type.body }}>
              Impossible de charger les bons : {error.message}
            </Text>
          </Card>
        ) : null}

        <MaJournee
          uid={user.uid}
          bons={tousBons ?? mine}
          reports={reports ?? []}
          contacts={contacts ?? []}
          now={now}
        />

        {blocRemboursements}

        <AFinir
          choses={[
            {
              id: "attestations",
              titre: nAtt > 1 ? "Attestations à finir" : "Attestation à finir",
              detail: sansAttestation.length
                ? `dont ${sansAttestation.length} pas commencée${sansAttestation.length > 1 ? "s" : ""}`
                : undefined,
              nombre: nAtt,
              action: "Faire",
              onPress: () => ouvrirListe("attTech"),
            },
            {
              id: "devis",
              titre: "Devis à finir",
              nombre: brouillonsDevis.length,
              action: "Finir",
              onPress: () => ouvrirListe("devisTech"),
            },
            {
              id: "heures-jour",
              titre: "Heures à remplir",
              detail: heuresARemplir
                .map((iso) =>
                  iso === aujourdhuiIso(new Date(now)) ? "aujourd'hui" : "hier",
                )
                .join(" et ")
                .replace(/^./, (c) => c.toUpperCase()),
              nombre: heuresARemplir.length,
              action: "Remplir",
              onPress: () => router.push("/heures"),
            },
            {
              id: "heures",
              titre:
                aSigner.length > 1
                  ? "Semaines d'heures à signer"
                  : "Semaine d'heures à signer",
              nombre: aSigner.length,
              action: "Signer",
              onPress: () => router.push("/heures"),
            },
            {
              id: "avances",
              titre: "Factures à me faire rembourser",
              detail: EUROS.format(
                avances.reduce((t, e) => t + (e.montantDu ?? e.montantTTC), 0),
              ),
              nombre: avances.length,
              action: "Voir",
              onPress: () => ouvrirListe("avances"),
            },
          ]}
        />

        {blocCommandes}

        <View style={styles.secondaires}>
          <LigneSecondaire
            titre={`Toutes mes interventions (${nonFaites.length})`}
            icon={Icons.calendar}
            onPress={() => ouvrirListe("interventions")}
            testID="stat-interventions"
          />
          {remplitHeures ? (
            <LigneSecondaire
              titre="Mes heures"
              icon={Icons.calendar}
              onPress={() => router.push("/heures")}
              testID="mes-heures"
            />
          ) : null}
          <LigneSecondaire
            titre="Saisir un bon reçu"
            icon={Icons.add}
            onPress={() => router.push("/bon/nouveau")}
            testID="nouveau-bon"
          />
        </View>

        {feuilleListe}
      </Screen>
    );
  }

  return (
    <Screen testID="accueil">
      <View style={[styles.hello, desktop && styles.helloDesktop]}>
        <View style={styles.flex}>
          <Text style={[styles.helloTitle, { color: colors.text }]}>
            {firstName ? `Bonjour ${firstName}` : "Bonjour"}
          </Text>
          <Text style={[styles.helloDate, { color: colors.textSecondary }]}>
            {formatDateLongFr(now)}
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

      {blocRemboursements}

      {error ? (
        <Card accent="danger">
          <Text style={{ color: colors.danger, fontSize: Type.body }}>
            Impossible de charger les bons : {error.message}
          </Text>
        </Card>
      ) : null}

      <View
        style={styles.stats}
        // Web : les tuiles arrivent l'une après l'autre
        {...cascadeEnfants}
      >
        {technicien ? null : (
          <Bouton
            label="Bons non intervenus"
            value={nonIntervenus.length}
            tone="danger"
            onPress={() => ouvrirListe("bons")}
            testID="stat-bons"
          />
        )}
        <Bouton
          label={
            technicien
              ? "Mes interventions à faire"
              : "Interventions programmées non faites"
          }
          value={nonFaites.length}
          tone="primary"
          onPress={() => ouvrirListe("interventions")}
          testID="stat-interventions"
        />
        {technicien ? (
          <>
            <Bouton
              label="Mes attestations à faire"
              value={sansAttestation.length + brouillonsAtt.length}
              tone="warning"
              onPress={() => ouvrirListe("attTech")}
              testID="stat-attestations"
            />
            <Bouton
              label="Mes devis à finir"
              value={brouillonsDevis.length}
              tone="warning"
              onPress={() => ouvrirListe("devisTech")}
              testID="stat-devis"
            />
            {avances.length ? (
              <Bouton
                label="Mes factures à me faire rembourser"
                value={avances.length}
                tone="danger"
                onPress={() => ouvrirListe("avances")}
                testID="stat-avances"
              />
            ) : null}
          </>
        ) : (
          <>
            <Bouton
              label="Attestations non traitées"
              value={attestations.length}
              tone="warning"
              onPress={() => ouvrirListe("attestations")}
              testID="stat-attestations"
            />
            <Bouton
              label="Devis non traités"
              value={devis.length}
              tone="warning"
              onPress={() => ouvrirListe("devis")}
              testID="stat-devis"
            />
          </>
        )}
        {editeur ? (
          <Bouton
            label="Interventions sans bon"
            value={urgences.length}
            tone="danger"
            onPress={() => setUrgOuvert(true)}
            testID="stat-urgences"
          />
        ) : null}
        {editeur ? (
          <Bouton
            label="Factures à traiter"
            value={frais.length}
            tone="primary"
            onPress={() => ouvrirListe("frais")}
            testID="stat-frais"
          />
        ) : null}
      </View>

      {feuilleListe}

      <Sheet
        visible={urgOuvert}
        onClose={() => setUrgOuvert(false)}
        title="Interventions sans bon"
        plein
      >
        <UrgencesSansBon
          urgences={urgences}
          avant={() => setUrgOuvert(false)}
        />
      </Sheet>

      {blocCommandes}

      {/* ---------- Patron, secrétaires : ce qu'il reste à rédiger à chaque technicien ---------- */}
      {editeur && suivi.length ? (
        <View style={styles.moment} testID="suivi-techniciens">
          <Text
            style={[styles.momentTitre, { color: colors.text }]}
            accessibilityRole="header"
          >
            Attestations des techniciens
          </Text>
          <ListGroup>
            {suivi.map(({ u, sans, bAtt, bDevis }, i) => {
              const rien = !sans.length && !bAtt.length && !bDevis.length;
              return (
                <ListRow
                  key={u.uid}
                  left={
                    <View
                      style={[
                        styles.momentPoint,
                        { backgroundColor: u.color ?? colors.primary },
                      ]}
                    />
                  }
                  title={u.displayName}
                  subtitleLines={3}
                  subtitle={
                    rien
                      ? "Tout est à jour"
                      : [
                          `Sans attestation : ${sans.length}`,
                          `Brouillons attestation : ${bAtt.length}`,
                          `Brouillons devis : ${bDevis.length}`,
                        ].join("\n")
                  }
                  right={
                    rien ? undefined : (
                      <Badge
                        label={String(
                          sans.length + bAtt.length + bDevis.length,
                        )}
                        tone={sans.length ? "danger" : "warning"}
                      />
                    )
                  }
                  chevron={!rien}
                  separator={i < suivi.length - 1}
                  onPress={rien ? undefined : () => setSuiviUid(u.uid)}
                  testID={`suivi-${u.uid}`}
                />
              );
            })}
          </ListGroup>
        </View>
      ) : null}

      <Sheet
        visible={suiviOuvert !== null}
        onClose={() => setSuiviUid(null)}
        title={suiviOuvert ? `${suiviOuvert.u.displayName} : à rédiger` : ""}
      >
        {suiviOuvert ? (
          <View style={styles.liste}>
            {blocTech(
              "Interventions sans attestation",
              suiviOuvert.sans.length,
              suiviOuvert.sans.map((wo, i) =>
                ligneBon(wo, i, suiviOuvert.sans.length, {
                  badge: { label: "Pas d'attestation", tone: "danger" },
                  infos: wo.rdv
                    ? `Intervention du ${formatDateFr(toIsoDate(wo.rdv.start))}`
                    : undefined,
                }),
              ),
            )}
            {blocTech(
              "Brouillons d'attestation",
              suiviOuvert.bAtt.length,
              suiviOuvert.bAtt.map((r) => ligneDoc(r)),
            )}
            {blocTech(
              "Brouillons de devis",
              suiviOuvert.bDevis.length,
              suiviOuvert.bDevis.map((r) => ligneDoc(r)),
            )}
          </View>
        ) : null}
      </Sheet>

      {/* ---------- En ce moment : l'intervention de chaque technicien d'après le planning ---------- */}
      <View style={styles.moment} testID="en-ce-moment">
        <Text
          style={[styles.momentTitre, { color: colors.text }]}
          accessibilityRole="header"
        >
          En ce moment
        </Text>
        {techsSuivis.length === 0 ? (
          <Text style={{ color: colors.textSecondary }}>Aucun technicien.</Text>
        ) : (
          techsSuivis.map((t) => {
            const { actuel, prochain } = enCeMoment(mine, t.uid, now);
            const couleur = t.color ?? colors.primary;
            return (
              <Card
                key={t.uid}
                accentColor={couleur}
                style={styles.momentCarte}
                testID={`moment-${t.uid}`}
              >
                <View style={styles.momentTete}>
                  {technicien ? (
                    <View
                      style={[styles.momentPoint, { backgroundColor: couleur }]}
                    />
                  ) : (
                    // Bureau : pastille de la personne (photo ou 3 lettres)
                    <AvatarTech assignedTo={[t.uid]} users={equipe} size={28} />
                  )}
                  <Text style={[styles.momentNom, { color: colors.text }]}>
                    {technicien ? "Mon intervention" : t.displayName}
                  </Text>
                  <Text
                    style={[
                      styles.momentEtat,
                      { color: actuel ? colors.success : colors.textSecondary },
                    ]}
                  >
                    {actuel
                      ? actuel.rdv!.start <= now && now < actuel.rdv!.end
                        ? `En intervention · ${formatTime(actuel.rdv!.start)}–${formatTime(actuel.rdv!.end)}`
                        : `Marqué en cours · prévu ${formatTime(actuel.rdv!.start)}–${formatTime(actuel.rdv!.end)}`
                      : prochain
                        ? "Pas d'intervention en ce moment"
                        : "Plus rien aujourd'hui"}
                  </Text>
                </View>
                {actuel ? (
                  <ListGroup>
                    <LigneBon
                      wo={actuel}
                      right={pdfBon(actuel)}
                      onPress={() => openBon(actuel.id)}
                      testID={`moment-actuel-${actuel.id}`}
                    />
                  </ListGroup>
                ) : null}
                {prochain ? (
                  <>
                    <Text
                      style={[
                        styles.momentSous,
                        { color: colors.textSecondary },
                      ]}
                    >
                      Prochaine à {formatTime(prochain.rdv!.start)}
                    </Text>
                    <ListGroup>
                      <LigneBon
                        wo={prochain}
                        right={pdfBon(prochain)}
                        onPress={() => openBon(prochain.id)}
                        testID={`moment-prochain-${prochain.id}`}
                      />
                    </ListGroup>
                  </>
                ) : null}
              </Card>
            );
          })
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  blocTech: { gap: Spacing.two },
  secondaires: { gap: Spacing.one, marginTop: Spacing.two },
  blocTitre: { fontSize: Type.section, fontWeight: "800" },
  rien: { fontSize: Type.body, lineHeight: 24 },
  liste: { gap: Spacing.two },
  moment: { gap: Spacing.two, marginTop: Spacing.two },
  momentTitre: { fontSize: Type.section, fontWeight: "700" },
  momentCarte: { gap: Spacing.two },
  momentTete: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: Spacing.two,
  },
  momentPoint: { width: 12, height: 12, borderRadius: 6 },
  momentNom: { fontSize: Type.body, fontWeight: "700" },
  momentEtat: { fontSize: Type.small, fontWeight: "600" },
  momentSous: {
    fontSize: Type.caption,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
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
  colonneDroite: { alignItems: "center", gap: 6 },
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

/** Page qui plante : message de l'erreur au lieu d'une page blanche */
export { ErreurEcran as ErrorBoundary } from "@/components/erreur-ecran";
