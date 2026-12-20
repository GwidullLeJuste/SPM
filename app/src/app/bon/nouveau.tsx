/**
 * Saisie d'un bon reçu par mail : bailleur, n°, résidence, adresse, locataire, objet, délai,
 * et rendez-vous facultatif (il apparaît alors dans l'Agenda).
 * Paramètres : ?date=yyyy-mm-dd&time=HH:mm (depuis l'Agenda) ; ?urgence=1 pour une urgence
 * sans bon de travaux (message du gestionnaire joint en photo, formulaire rempli à la main) ;
 * ?urgenceId=… quand le bon d'une urgence arrive après : l'urgence devient ce bon. Un bon saisi
 * normalement qui correspond à une urgence (même adresse ou même locataire) le propose aussi.
 */
import { ErreurEcran } from "@/components/erreur-ecran";
import { avecVerrou } from "@/components/verrou";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { useMemo, useRef, useState, type ReactNode } from "react";
import {
  Alert,
  Platform,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { BonAttachment, type AttachedFile } from "@/components/bon-attachment";
import {
  PreremplirUrgence,
  type PreremplirUrgenceHandle,
} from "@/components/preremplir-urgence";
import { deposerBonRenvoye } from "@/components/regularisation-bon";
import { urgencesSansBon } from "@/components/urgences-sans-bon";
import {
  Label,
  RdvPicker,
  rdvSlot,
  type RdvValue,
} from "@/components/rdv-picker";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Icon, Icons } from "@/components/ui/icon";
import { Select } from "@/components/ui/select";
import { Screen } from "@/components/ui/screen";
import { SectionRepliable } from "@/components/ui/section-repliable";
import { SectionTitle } from "@/components/ui/section-title";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { TextField } from "@/components/ui/text-field";
import { Spacing, Type } from "@/constants/theme";
import { useAuth } from "@/hooks/use-auth";
import {
  useAbsences,
  useAllWorkOrders,
  useContacts,
  useUsers,
  useWorkOrder,
} from "@/hooks/use-collection";
import { useDesign } from "@/hooks/use-design";
import { TIME_OPTIONS, parseDateFr } from "@/lib/calendar";
import { computeDateEcheance, isIsoDate, todayIso } from "@/lib/dates";
import { absentsSur, libelleAbsence, periodeAbsence } from "@/lib/absences";
import { numeroUrgence } from "@/lib/bonLabels";
import { enregistrerBonArrive } from "@/lib/bon-arrive";
import { askChoice } from "@/lib/choices";
import {
  libelleUrgence,
  urgencesPourBon,
  type BonRecu,
} from "@/lib/urgence-bon";
import { formatDateLongFr, formatDateShortFr } from "@/lib/format";
import { normalizeSearch } from "@/lib/annuaire";
import {
  CHAMPS_DETAILS,
  champsLus,
  completerDepuisAnnuaire,
  ouvrirDetails,
  reprisPerimes,
  type ChampBon,
  type Origine,
} from "@/lib/saisie-bon";
import { moveUploadToSource } from "@/services/uploads";
import { majAnnuaire } from "@/lib/annuaire-update";
import { montrerCoche } from "@/lib/coche";
import { showToast } from "@/lib/toast";
import type { LectureSms, Remplissage } from "@/lib/urgence-annuaire";
import {
  createWorkOrder,
  findByNumeroBon,
  issueCreationBon,
  joindreSourceSiCree,
} from "@/services/workOrders";
import { BAILLEURS } from "@/lib/bailleurs";
import type { ExtractedFields, LieuType, WorkOrder } from "@/types/models";

const LIEUX = [
  { value: "logement_occupe", label: "Occupé" },
  { value: "logement_vide", label: "Vide" },
  { value: "parties_communes", label: "Communs" },
] as const satisfies readonly { value: LieuType; label: string }[];

function notify(title: string, message: string) {
  if (Platform.OS === "web") window.alert(`${title}\n\n${message}`);
  else Alert.alert(title, message);
}

function SaisieBonScreen() {
  const params = useLocalSearchParams<{
    date?: string;
    time?: string;
    urgence?: string;
    urgenceId?: string;
  }>();
  const urgence = params.urgence === "1";
  /** Urgence dont c'est le bon (arrivé après) */
  const { data: cible } = useWorkOrder(params.urgenceId);
  const pourUrgence = !!params.urgenceId;
  // Urgences qu'un bon saisi normalement pourrait compléter
  const { data: tousBons } = useAllWorkOrders(!urgence && !pourUrgence);
  const { user, role } = useAuth();
  const { data: contacts } = useContacts();
  const { colors } = useDesign();
  const { data: users } = useUsers(role !== "ouvrier");
  /** Congés / maladie : on ne donne pas de rendez-vous à une personne absente */
  const { data: absences } = useAbsences(todayIso());
  const ouvriers = useMemo(
    () =>
      (users ?? [])
        .filter((u) => u.active && u.role !== "secretaire")
        .sort((a, b) => a.displayName.localeCompare(b.displayName)),
    [users],
  );

  const [bailleur, setBailleur] = useState("");
  const [autreBailleur, setAutreBailleur] = useState(false);
  const [numero, setNumero] = useState("");
  const [residence, setResidence] = useState("");
  const [rue, setRue] = useState("");
  const [codePostal, setCodePostal] = useState("");
  const [ville, setVille] = useState("");
  const [lieu, setLieu] = useState<LieuType>("logement_occupe");
  const [endroit, setEndroit] = useState("");
  const [locNom, setLocNom] = useState("");
  const [locTel, setLocTel] = useState("");
  const [objet, setObjet] = useState("");
  const [emission, setEmission] = useState(formatDateShortFr(new Date()));
  const [delai, setDelai] = useState(urgence ? "1" : "");
  const [avecRdv, setAvecRdv] = useState<"non" | "oui">(
    params.date ? "oui" : "non",
  );
  const [rdv, setRdv] = useState<RdvValue>({
    dateText:
      params.date && isIsoDate(params.date)
        ? formatDateShortFr(params.date)
        : "",
    time:
      params.time && TIME_OPTIONS.includes(params.time) ? params.time : "08:00",
    duration: "60",
    assignedTo: role === "ouvrier" && user ? [user.uid] : [],
  });
  const [echeanceLue, setEcheanceLue] = useState<string | null>(null);
  const [file, setFile] = useState<AttachedFile | null>(null);
  const [summary, setSummary] = useState<{
    filled: number;
    warnings: string[];
  } | null>(null);
  const [tried, setTried] = useState(false);
  /** D'où vient chaque champ pré-rempli : lu sur le bon ou repris de l'annuaire */
  const [origine, setOrigine] = useState<Partial<Record<ChampBon, Origine>>>(
    {},
  );
  /** « Plus de détails » ouvert ; la clé force la réouverture quand on pré-remplit */
  const [details, setDetails] = useState({ ouvert: false, cle: 0 });
  const ouvrirLesDetails = () =>
    setDetails((d) => ({ ouvert: true, cle: d.cle + 1 }));
  const [saving, setSaving] = useState(false);
  /** Urgence : encart « annuaire / mail collé », qui lit aussi la capture jointe */
  const preremplir = useRef<PreremplirUrgenceHandle>(null);

  // Bon d'une urgence : le formulaire reprend l'urgence ; le PDF du bon complète le reste
  // Bon saisi normalement : urgence existante à laquelle le rattacher (facultatif)
  const urgencesOuvertes = useMemo(
    () =>
      urgencesSansBon(tousBons ?? []).sort((a, b) => b.createdAt - a.createdAt),
    [tousBons],
  );
  const [urgenceChoisie, setUrgenceChoisie] = useState<string | null>(null);
  const urgenceLiee =
    urgencesOuvertes.find((u) => u.id === urgenceChoisie) ?? null;
  /** Reprend l'urgence choisie dans les champs encore vides */
  function choisirUrgence(id: string | null) {
    setUrgenceChoisie(id);
    const u = urgencesOuvertes.find((x) => x.id === id);
    if (!u) return;
    const vide = (v: string, set: (x: string) => void, val?: string) => {
      if (!v.trim() && val) set(val);
    };
    if (!bailleur.trim() && u.bailleur) {
      const connu = BAILLEURS.find((b) => b.nom === u.bailleur);
      setAutreBailleur(!connu);
      setBailleur(u.bailleur);
      if (connu && !delai) setDelai(String(connu.delai));
    }
    vide(residence, setResidence, u.residence);
    if (!rue.trim()) {
      ouvrirLesDetails();
      setRue(u.adresse.rue);
      setCodePostal(u.adresse.codePostal ?? "");
      setVille(u.adresse.ville);
      setLieu(u.lieuType);
      setEndroit(u.endroit ?? "");
      setLocNom(u.locataire?.nom ?? "");
      setLocTel(u.locataire?.telephone ?? "");
    }
    vide(objet, setObjet, u.objet);
  }

  const [repris, setRepris] = useState(false);
  if (cible && !repris) {
    setRepris(true);
    const connu = BAILLEURS.find((b) => b.nom === cible.bailleur);
    setAutreBailleur(!connu && !!cible.bailleur);
    setBailleur(cible.bailleur);
    setResidence(cible.residence);
    setRue(cible.adresse.rue);
    setCodePostal(cible.adresse.codePostal ?? "");
    setVille(cible.adresse.ville);
    setLieu(cible.lieuType);
    setEndroit(cible.endroit ?? "");
    setLocNom(cible.locataire?.nom ?? "");
    setLocTel(cible.locataire?.telephone ?? "");
    setObjet(cible.objet);
    setDelai(connu ? String(connu.delai) : "");
    ouvrirLesDetails();
  }

  const emissionIso = parseDateFr(emission);
  const delaiJours = delai.trim() === "" ? null : Number(delai);
  const echeance =
    echeanceLue ??
    (emissionIso && delaiJours != null && delaiJours >= 0
      ? computeDateEcheance(emissionIso, delaiJours)
      : null);

  /** Pré-remplit le formulaire avec les champs lus sur le bon. */
  function applyFields(f: ExtractedFields, attached: AttachedFile) {
    setFile(attached);
    let filled = 0;
    const put = (v: string | undefined | null, set: (s: string) => void) => {
      if (v && v.trim()) {
        set(v.trim());
        filled++;
      }
    };
    if (f.bailleur) {
      const known = BAILLEURS.find((b) => b.nom === f.bailleur);
      setAutreBailleur(!known);
      setBailleur(f.bailleur);
      filled++;
    }
    put(f.numeroBon, setNumero);
    put(f.objet, setObjet);
    put(f.residence, setResidence);
    put(f.adresse?.rue, setRue);
    put(f.adresse?.codePostal, setCodePostal);
    put(f.adresse?.ville, setVille);
    if (f.lieuType) setLieu(f.lieuType);
    if (f.locataire) {
      put(f.locataire.nom, setLocNom);
      put(f.locataire.telephone, setLocTel);
    }
    if (f.dateEmission) put(formatDateShortFr(f.dateEmission), setEmission);
    if (f.delaiJours != null) put(String(f.delaiJours), setDelai);
    setEcheanceLue(f.dateEcheance ?? null);
    if (f.dateEcheance) filled++;
    setSummary({ filled, warnings: f.warnings ?? [] });
    const lus = champsLus(f);
    const marques: Partial<Record<ChampBon, Origine>> = {};
    for (const c of lus) marques[c] = "lu";
    // Date d'émission non lue : la date du jour reste, à vérifier
    if (!marques.emission) marques.emission = "jour";
    // Annuaire : téléphone du locataire et code postal encore manquants
    const annuaire = completerDepuisAnnuaire(
      {
        bailleur: f.bailleur?.trim() || bailleur,
        residence: f.residence?.trim() || residence,
        adresse: {
          rue: f.adresse?.rue?.trim() || rue,
          ville: f.adresse?.ville?.trim() || ville,
          codePostal: f.adresse?.codePostal?.trim() || codePostal,
        },
        locataire:
          (f.lieuType ?? lieu) === "logement_occupe"
            ? {
                nom: f.locataire?.nom?.trim() || locNom,
                telephone: f.locataire?.telephone?.trim() || locTel,
              }
            : null,
      },
      contacts,
    );
    if (annuaire.telephone) {
      setLocTel(annuaire.telephone);
      marques.locTel = "annuaire";
    }
    if (annuaire.codePostal) {
      setCodePostal(annuaire.codePostal);
      marques.codePostal = "annuaire";
    }
    setOrigine(marques);
    if (ouvrirDetails(Object.keys(marques) as ChampBon[])) ouvrirLesDetails();
  }

  /** Locataire ou résidence saisis à la main : l'annuaire complète téléphone et code postal */
  function completerAnnuaire() {
    const r = completerDepuisAnnuaire(
      {
        bailleur,
        residence,
        adresse: { rue, ville, codePostal },
        locataire:
          lieu === "logement_occupe"
            ? { nom: locNom, telephone: locTel }
            : null,
      },
      contacts,
    );
    if (r.telephone) setLocTel(r.telephone);
    if (r.codePostal) setCodePostal(r.codePostal);
    if (r.telephone || r.codePostal)
      setOrigine((o) => ({
        ...o,
        ...(r.telephone ? { locTel: "annuaire" as const } : {}),
        ...(r.codePostal ? { codePostal: "annuaire" as const } : {}),
      }));
  }

  /** Champ changé à la main : il n'est plus marqué « lu sur le bon » */
  function oublier(c: ChampBon) {
    setOrigine((o) => {
      if (!o[c]) return o;
      const n = { ...o };
      delete n[c];
      return n;
    });
  }
  const saisir = (c: ChampBon, set: (t: string) => void) => (t: string) => {
    set(t);
    oublier(c);
  };
  /** Locataire ou résidence changés : on efface ce que l'annuaire avait repris pour l'ancien */
  const saisirCle =
    (c: "locNom" | "residence", set: (t: string) => void) => (t: string) => {
      saisir(c, set)(t);
      for (const p of reprisPerimes(c, origine)) {
        if (p === "locTel") setLocTel("");
        if (p === "codePostal") setCodePostal("");
        oublier(p);
      }
    };
  /** Bon lu avec au moins un champ : on marque les champs lus et ceux qui manquent */
  const lecture = !urgence && !!summary && summary.filled > 0;
  const marque = (c: ChampBon, valeur: string, requis = false): Etat =>
    origine[c] ?? (lecture && requis && !valeur.trim() ? "manque" : null);

  function removeFile() {
    setFile(null);
    setSummary(null);
    setOrigine({});
  }

  const errors = {
    bailleur: !bailleur.trim() ? "Choisissez le bailleur" : null,
    numero: !urgence && !numero.trim() ? "Numéro obligatoire" : null,
    ville: !ville.trim() ? "Ville obligatoire (sert au tri par secteur)" : null,
    objet: !objet.trim() ? "Objet de l'intervention obligatoire" : null,
    emission: !emissionIso ? "Date invalide (jj/mm/aaaa)" : null,
    delai:
      delai.trim() !== "" &&
      !(Number.isInteger(delaiJours) && (delaiJours ?? -1) >= 0)
        ? "Nombre de jours"
        : null,
    rdv:
      avecRdv === "oui" && !rdvSlot(rdv)
        ? "Date de rendez-vous invalide"
        : avecRdv === "oui"
          ? absentsSur(absences ?? [], rdv.assignedTo, rdvSlot(rdv))
              .map(
                ({ uid, absence: a }) =>
                  `${uid === user?.uid ? "Vous êtes" : `${users?.find((u) => u.uid === uid)?.displayName ?? "La personne"} est`} absent (${libelleAbsence(a).toLowerCase()} ${periodeAbsence(a)}).`,
              )
              .join(" ") || null
          : null,
  };
  const show = (k: keyof typeof errors) => (tried ? errors[k] : null);

  function pickBailleur(nom: string, d: number) {
    oublier("bailleur");
    setAutreBailleur(false);
    setBailleur(nom);
    if (!delai && !urgence) setDelai(String(d));
  }

  /** Urgence : fiche de l'annuaire choisie (recherche ou SMS) ; elle remplace l'adresse */
  function appliquerRemplissage(r: Remplissage, source: "annuaire" | "sms") {
    const o: Origine = source;
    const m: Partial<Record<ChampBon, Origine>> = {};
    if (r.bailleur) {
      const b = BAILLEURS.find(
        (x) => normalizeSearch(x.nom) === normalizeSearch(r.bailleur),
      );
      if (b) pickBailleur(b.nom, b.delai);
      else {
        setAutreBailleur(true);
        setBailleur(r.bailleur);
      }
      m.bailleur = o;
    }
    const champ = (c: ChampBon, v: string, set: (t: string) => void) => {
      set(v);
      if (v) m[c] = o;
    };
    champ("residence", r.residence, setResidence);
    champ("rue", r.rue, setRue);
    champ("codePostal", r.codePostal, setCodePostal);
    if (r.ville) champ("ville", r.ville, setVille);
    setLieu(r.lieu);
    champ("locNom", r.locNom, setLocNom);
    if (r.locTel || r.cat === "Locataires")
      champ("locTel", r.locTel, setLocTel);
    setOrigine((prev) => {
      const n = { ...prev };
      for (const c of [
        "residence",
        "rue",
        "codePostal",
        "locNom",
        "locTel",
      ] as const)
        if (n[c] === "annuaire" || n[c] === "sms") delete n[c];
      return { ...n, ...m };
    });
    ouvrirLesDetails();
  }

  /** Urgence : mail ou SMS collé. Ce qui n'est pas dans une fiche remplit les champs encore vides. */
  function appliquerSms(l: LectureSms) {
    const m: Partial<Record<ChampBon, Origine>> = {};
    const vide = (
      c: ChampBon,
      actuel: string,
      v: string,
      set: (t: string) => void,
    ) => {
      if (v && !actuel.trim()) {
        set(v);
        m[c] = "sms";
      }
    };
    vide("objet", objet, l.objet, setObjet);
    if (!l.sure) {
      vide("ville", ville, l.ville, setVille);
      vide("codePostal", codePostal, l.codePostal, setCodePostal);
      vide("rue", rue, [l.rue, l.batLogt].filter(Boolean).join(", "), setRue);
      vide("locTel", locTel, l.telInconnu, setLocTel);
      if (l.communs && !l.nomLu) setLieu("parties_communes");
      else {
        vide("locNom", locNom, l.nomLu, setLocNom);
        if (l.nomLu || l.telInconnu) setLieu("logement_occupe");
      }
      if (l.bailleur && !bailleur.trim()) {
        const b = BAILLEURS.find((x) => x.nom === l.bailleur);
        if (b) pickBailleur(b.nom, b.delai);
        m.bailleur = "sms";
      }
    }
    setOrigine((prev) => ({ ...prev, ...m }));
    if (Object.keys(m).some((c) => CHAMPS_DETAILS.includes(c as ChampBon)))
      ouvrirLesDetails();
  }

  /** Le bon tel que saisi */
  const bonRecu = (): BonRecu => ({
    numeroBon: numero.trim(),
    bailleur: bailleur.trim(),
    residence: residence.trim(),
    adresse: {
      rue: rue.trim(),
      codePostal: codePostal.trim() || undefined,
      ville: ville.trim(),
    },
    lieuType: lieu,
    ...(lieu === "parties_communes" && endroit.trim()
      ? { endroit: endroit.trim() }
      : {}),
    locataire:
      lieu === "logement_occupe" && locNom.trim()
        ? { nom: locNom.trim(), telephone: locTel.trim() || undefined }
        : null,
    objet: objet.trim(),
    dateEmission: emissionIso!,
    delaiJours,
    dateEcheance: echeance,
  });

  function fermer() {
    if (router.canGoBack()) router.back();
    else router.replace("/calendrier");
  }

  /** L'urgence devient ce bon ; ses attestations passent au n° du bon */
  async function rattacher(u: WorkOrder) {
    if (!user) return;
    setSaving(true);
    try {
      const r = await enregistrerBonArrive(
        u,
        bonRecu(),
        file ? { ...file, uri: file.uri } : null,
        { uid: user.uid, nom: user.displayName },
      );
      showToast(
        `Bon rattaché à l'intervention${
          r.documents
            ? ` · ${r.documents} document${r.documents > 1 ? "s" : ""} au n° du bon`
            : ""
        }${r.aRenvoyer ? ` · ${r.aRenvoyer} à renvoyer au bailleur` : ""}${
          file && !r.fichierJoint ? " · PDF non joint" : ""
        }`,
      );
      fermer();
      if (!pourUrgence) router.push(`/bon/${u.id}`);
    } catch (e) {
      notify(
        "Erreur",
        e instanceof Error ? e.message : "Le bon n'a pas pu être rattaché.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function save() {
    setTried(true);
    const first = Object.values(errors).find(Boolean);
    if (first) {
      notify(urgence ? "Urgence incomplète" : "Bon incomplet", first);
      return;
    }
    setSaving(true);
    try {
      const existing = urgence
        ? null
        : await findByNumeroBon(bailleur.trim(), numero);
      if (existing) {
        askChoice({
          title: "Bon déjà saisi",
          message: `Le bon ${existing.numeroBon} (${existing.bailleur}) existe déjà. Si c'est le bon régularisé renvoyé par le bailleur (autres codes BPU), ajoutez-le au bon existant.`,
          choices: [
            {
              label: "Ajouter comme bon régularisé",
              icon: Icons.check,
              run: () => {
                deposerBonRenvoye(
                  existing.id,
                  file
                    ? {
                        uri: file.uri,
                        name: file.name,
                        mimeType: file.mimeType,
                      }
                    : null,
                );
                router.replace({
                  pathname: "/bon/[id]",
                  params: { id: existing.id, regul: "1" },
                });
              },
              testID: "ajouter-bon-regularise",
            },
            {
              label: "Voir le bon existant",
              icon: Icons.eye,
              run: () => {
                router.replace({
                  pathname: "/bon/[id]",
                  params: { id: existing.id },
                });
              },
              testID: "voir-bon-existant",
            },
          ],
        });
        return;
      }
    } catch {
      // sans réseau : on enregistre quand même
    } finally {
      setSaving(false);
    }
    if (pourUrgence) {
      if (cible) void rattacher(cible);
      return;
    }
    if (urgenceLiee) {
      void rattacher(urgenceLiee);
      return;
    }
    const urgences = urgence ? [] : urgencesPourBon(tousBons ?? [], bonRecu());
    if (urgences.length) {
      askChoice({
        title: "C'est le bon d'une intervention sans bon ?",
        message:
          "Même adresse ou même locataire qu'une intervention sans bon. Si oui, elle devient ce bon et ses attestations passent au n° du bon.",
        choices: [
          ...urgences.slice(0, 3).map((u, k) => ({
            label: `Oui : ${libelleUrgence(u)}`,
            icon: Icons.urgent,
            run: () => void rattacher(u),
            testID: `rattacher-urgence-${k}`,
          })),
          {
            label: "Non, c'est un autre bon",
            icon: Icons.add,
            run: () => void creer(),
            testID: "bon-sans-urgence",
          },
        ],
      });
      return;
    }
    void creer();
  }

  async function creer() {
    setSaving(true);
    try {
      const slot = avecRdv === "oui" ? rdvSlot(rdv) : null;
      const id = await createWorkOrder({
        numeroBon: urgence ? numeroUrgence() : numero.trim(),
        ...(urgence ? { urgence: true } : {}),
        bailleur: bailleur.trim(),
        residence: residence.trim(),
        adresse: {
          rue: rue.trim(),
          codePostal: codePostal.trim() || undefined,
          ville: ville.trim(),
        },
        lieuType: lieu,
        ...(lieu === "parties_communes" && endroit.trim()
          ? { endroit: endroit.trim() }
          : {}),
        locataire:
          lieu === "logement_occupe" && locNom.trim()
            ? { nom: locNom.trim(), telephone: locTel.trim() || undefined }
            : null,
        objet: objet.trim(),
        dateEmission: emissionIso!,
        delaiJours,
        dateEcheance: echeance,
        status: slot ? "planifie" : "a_planifier",
        assignedTo: slot ? rdv.assignedTo : [],
        rdv: slot,
      });
      // Bon avec n° : quelqu'un a pu le saisir entre-temps (création sans écrasement). Si
      // c'est le cas, on n'y touche pas (ni fichier, ni annuaire) et on l'ouvre.
      // Sans réseau, la réponse vient à l'envoi : le fichier n'est joint que si ce
      // téléphone a bien créé le bon (vérifié au serveur).
      const issue = urgence ? null : await issueCreationBon(id);
      if (issue?.etat === "existait") {
        fermer();
        router.push(`/bon/${issue.chemin}`);
        notify(
          "Bon déjà saisi",
          `Le bon ${numero.trim()} (${bailleur.trim()}) existait déjà : rien n'a été modifié, le voici.`,
        );
        return;
      }
      let sourceFilePath: string | undefined;
      let fichierRate = false;
      if (file) {
        try {
          sourceFilePath = await moveUploadToSource(
            file.uploadPath,
            id,
            file.name,
            file.uri,
          );
          await joindreSourceSiCree(id, sourceFilePath);
        } catch {
          fichierRate = true;
          notify(
            urgence ? "Urgence enregistrée" : "Bon enregistré",
            `${urgence ? "L'urgence est enregistrée" : "Le bon est enregistré"}, mais le fichier n'a pas pu être joint.`,
          );
        }
      }
      // Annuaire mis à jour (résidence, fiche du locataire, n° de bon), sans attendre
      void majAnnuaire(
        {
          numeroBon: urgence ? "" : numero.trim(),
          urgence,
          bailleur: bailleur.trim(),
          residence: residence.trim(),
          adresse: {
            rue: rue.trim(),
            codePostal: codePostal.trim() || undefined,
            ville: ville.trim(),
          },
          lieuType: lieu,
          locataire:
            lieu === "logement_occupe" && locNom.trim()
              ? { nom: locNom.trim(), telephone: locTel.trim() || undefined }
              : null,
          objet: objet.trim(),
          workOrderId: id,
          sourceFilePath,
          dateEmission: emissionIso ?? undefined,
        },
        contacts,
      ).then((m) => m && showToast(m));
      if (!fichierRate)
        montrerCoche(urgence ? "Urgence enregistrée" : "Bon enregistré");
      fermer();
    } catch (e) {
      notify(
        "Erreur",
        e instanceof Error ? e.message : "Le bon n'a pas pu être enregistré.",
      );
    } finally {
      setSaving(false);
    }
  }

  const resumeDetails =
    [
      residence.trim(),
      [rue.trim(), codePostal.trim()].filter(Boolean).join(" "),
      lieu === "logement_occupe" ? locNom.trim() : "",
    ]
      .filter(Boolean)
      .join(" · ") || "Résidence, adresse, logement, locataire";

  return (
    <Screen keyboardAvoiding testID="saisie-bon">
      {urgence ? (
        <Stack.Screen options={{ title: "Nouvelle urgence" }} />
      ) : pourUrgence ? (
        <Stack.Screen options={{ title: "Bon reçu" }} />
      ) : null}
      {pourUrgence ? (
        <Card testID="bon-urgence-info">
          <Text style={[styles.titreUrgence, { color: colors.danger }]}>
            {cible ? libelleUrgence(cible) : "Intervention sans bon"}
          </Text>
          <Text style={[styles.info, { color: colors.textSecondary }]}>
            Joignez le bon reçu : l&apos;intervention devient ce bon (n°,
            échéance, PDF) et ses attestations passent au n° du bon.
          </Text>
        </Card>
      ) : null}

      {/* Urgence : retrouver le locataire ou la résidence (annuaire ou SMS collé) */}
      {urgence ? (
        <PreremplirUrgence
          ref={preremplir}
          contacts={contacts}
          bailleurs={BAILLEURS.map((b) => b.nom)}
          onChoisir={appliquerRemplissage}
          onSms={appliquerSms}
          piece={
            <BonAttachment
              file={file}
              onRead={(_f, attached) => setFile(attached)}
              onRemove={removeFile}
              mode="piece"
              onTexte={(t) => preremplir.current?.lireCapture(t)}
              boutonsSeuls
            />
          }
        />
      ) : null}

      {/* 1. Scanner d'abord : la lecture remplit le reste */}
      {!urgence && !file ? (
        <View style={styles.entete}>
          <Text
            style={[styles.grandTitre, { color: colors.text }]}
            accessibilityRole="header"
          >
            Scanner ou importer le bon
          </Text>
        </View>
      ) : null}
      {urgence ? null : (
        <BonAttachment
          file={file}
          onRead={applyFields}
          onRemove={removeFile}
          summary={summary}
        />
      )}

      {/* 2. L'essentiel (obligatoire) */}
      <SectionTitle
        title={lecture ? "Vérifiez" : urgence ? "L'urgence" : "Le bon"}
        style={styles.section}
      />
      {lecture ? (
        <Text style={[styles.info, { color: colors.textSecondary }]}>
          Vérifiez les champs marqués « Lu sur le bon » et complétez ceux
          marqués « À compléter ».
        </Text>
      ) : null}
      <View>
        <Select
          label="Bailleur"
          value={autreBailleur ? AUTRE : bailleur || null}
          placeholder="Choisir le bailleur"
          options={[
            ...BAILLEURS.map((b) => ({ value: b.nom, label: b.nom })),
            { value: AUTRE, label: "Autre" },
          ]}
          onChange={(v) => {
            if (v === AUTRE) {
              oublier("bailleur");
              setAutreBailleur(true);
              setBailleur("");
            } else {
              const b = BAILLEURS.find((x) => x.nom === v);
              if (b) pickBailleur(b.nom, b.delai);
            }
          }}
          testID="choix-bailleur"
        />
        {autreBailleur ? null : (
          <Marque etat={marque("bailleur", bailleur, true)} />
        )}
      </View>
      {autreBailleur ? (
        <Champ etat={marque("bailleur", bailleur, true)}>
          <TextField
            label="Nom du bailleur"
            value={bailleur}
            onChangeText={saisir("bailleur", setBailleur)}
            required
          />
        </Champ>
      ) : null}
      {show("bailleur") ? (
        <Text style={{ color: colors.danger }}>{errors.bailleur}</Text>
      ) : null}

      {urgence ? (
        <Text style={[styles.info, { color: colors.textSecondary }]}>
          Pas de bon de travaux : elle apparaîtra comme « Sans bon » dans
          l&apos;agenda.
        </Text>
      ) : (
        <Champ etat={show("numero") ? null : marque("numero", numero, true)}>
          <TextField
            label="N° du bon"
            value={numero}
            onChangeText={saisir("numero", setNumero)}
            required
            error={show("numero")}
            autoCapitalize="characters"
          />
        </Champ>
      )}
      <Champ etat={show("objet") ? null : marque("objet", objet, true)}>
        <TextField
          label="Objet de l'intervention"
          value={objet}
          onChangeText={saisir("objet", setObjet)}
          required
          multiline
          error={show("objet")}
          placeholder="Ex. : volet roulant chambre bloqué"
        />
      </Champ>
      <Champ etat={show("ville") ? null : marque("ville", ville, true)}>
        <TextField
          label="Ville"
          value={ville}
          onChangeText={saisir("ville", setVille)}
          required
          error={show("ville")}
          hint={lecture ? undefined : "Sert au tri par secteur"}
        />
      </Champ>
      <View style={styles.row}>
        <Champ
          etat={show("emission") ? null : marque("emission", emission, true)}
          style={styles.flex}
        >
          <TextField
            label={urgence ? "Reçue le" : "Émis le"}
            value={emission}
            onChangeText={(t) => {
              saisir("emission", setEmission)(t);
              setEcheanceLue(null);
            }}
            placeholder="jj/mm/aaaa"
            keyboardType="numbers-and-punctuation"
            required
            error={show("emission")}
          />
        </Champ>
        <Champ
          etat={show("delai") ? null : marque("delai", delai)}
          style={styles.flex}
        >
          <TextField
            label="Délai (jours)"
            value={delai}
            onChangeText={(t) => {
              saisir("delai", setDelai)(t);
              setEcheanceLue(null);
            }}
            keyboardType="number-pad"
            error={show("delai")}
          />
        </Champ>
      </View>
      {echeance ? (
        <Text style={[styles.info, { color: colors.textSecondary }]}>
          À réaliser avant le {formatDateLongFr(echeance)}
        </Text>
      ) : null}

      {/* 3. Le reste, replié (ouvert tout seul si la lecture ou l'annuaire y ont mis quelque chose) */}
      <SectionRepliable
        key={`details-${details.cle}`}
        title="Plus de détails"
        resume={resumeDetails}
        initialOpen={details.ouvert}
        testID="plus-de-details"
      >
        <Champ etat={marque("residence", residence)}>
          <TextField
            label="Résidence"
            value={residence}
            onChangeText={saisirCle("residence", setResidence)}
            onBlur={completerAnnuaire}
            placeholder="Ex. : Les Mimosas"
          />
        </Champ>
        <Champ etat={marque("rue", rue)}>
          <TextField
            label="Adresse"
            value={rue}
            onChangeText={saisir("rue", setRue)}
            placeholder="N°, rue, bâtiment, appartement"
          />
        </Champ>
        <Champ etat={marque("codePostal", codePostal)} style={styles.cp}>
          <TextField
            label="Code postal"
            value={codePostal}
            onChangeText={saisir("codePostal", setCodePostal)}
            keyboardType="number-pad"
          />
        </Champ>
        <Label>Logement</Label>
        <SegmentedControl
          options={LIEUX}
          value={lieu}
          onChange={setLieu}
          accessibilityLabel="Type de lieu"
        />
        {lieu === "logement_occupe" ? (
          <>
            <Champ etat={marque("locNom", locNom)}>
              <TextField
                label="Locataire"
                value={locNom}
                onChangeText={saisirCle("locNom", setLocNom)}
                onBlur={completerAnnuaire}
                placeholder="Nom du locataire"
              />
            </Champ>
            <Champ etat={marque("locTel", locTel)}>
              <TextField
                label="Téléphone du locataire"
                value={locTel}
                onChangeText={saisir("locTel", setLocTel)}
                keyboardType="phone-pad"
              />
            </Champ>
          </>
        ) : lieu === "parties_communes" ? (
          <TextField
            label="Endroit"
            value={endroit}
            onChangeText={setEndroit}
            placeholder="Ex. : hall bât A, local poubelles, parking, portail"
            testID="champ-endroit"
          />
        ) : (
          <Text style={[styles.info, { color: colors.textSecondary }]}>
            Pas de locataire à prévenir.
          </Text>
        )}
      </SectionRepliable>

      {pourUrgence ? null : (
        <>
          <SectionTitle title="Rendez-vous" style={styles.section} />
          <SegmentedControl
            options={[
              { value: "non", label: "Plus tard" },
              { value: "oui", label: "Fixer maintenant" },
            ]}
            value={avecRdv}
            onChange={setAvecRdv}
            accessibilityLabel="Rendez-vous"
          />
          {avecRdv === "oui" ? (
            <Card>
              <RdvPicker
                value={rdv}
                onChange={setRdv}
                ouvriers={role === "ouvrier" ? [] : ouvriers}
                absences={absences}
              />
              {show("rdv") ? (
                <Text style={{ color: colors.danger }}>{errors.rdv}</Text>
              ) : null}
            </Card>
          ) : (
            <Text style={[styles.info, { color: colors.textSecondary }]}>
              {urgence ? "L'urgence" : "Le bon"} ira dans « À planifier ».
            </Text>
          )}
        </>
      )}

      {/* 4. Options : bon d'une urgence déjà enregistrée */}
      {!urgence && !pourUrgence && urgencesOuvertes.length ? (
        <SectionRepliable
          title="Options"
          resume={
            urgenceLiee
              ? `Intervention liée : ${libelleUrgence(urgenceLiee)}`
              : "Bon d'une intervention sans bon déjà enregistrée"
          }
          initialOpen={!!urgenceChoisie}
          testID="options-bon"
        >
          <Select
            label="Intervention sans bon liée (facultatif)"
            value={urgenceChoisie ?? AUCUNE}
            options={[
              { value: AUCUNE, label: "Aucune : bon normal" },
              ...urgencesOuvertes.map((u) => ({
                value: u.id,
                label: [libelleUrgence(u), u.residence]
                  .filter(Boolean)
                  .join(" · "),
              })),
            ]}
            onChange={(v) => choisirUrgence(v === AUCUNE ? null : v)}
            hint="L'urgence devient ce bon et ses attestations passent au n° du bon."
            testID="choix-urgence-liee"
          />
        </SectionRepliable>
      ) : null}

      <Button
        title={
          urgence
            ? "Enregistrer l'urgence"
            : pourUrgence || urgenceLiee
              ? "Rattacher le bon"
              : "Enregistrer le bon"
        }
        icon={Icons.check}
        onPress={save}
        loading={saving}
        fullWidth
        style={styles.save}
        testID="enregistrer-bon"
      />
    </Screen>
  );
}

/** Origine d'un champ : lu sur le bon, repris de l'annuaire, ou obligatoire encore vide */
type Etat = Origine | "manque" | null;

/** Petite ligne sous un champ : « Lu sur le bon », « Repris de l'annuaire » ou « À compléter » */
function Marque({ etat }: { etat: Etat }) {
  const { colors } = useDesign();
  if (!etat) return null;
  const { couleur, icone, texte } =
    etat === "lu"
      ? {
          couleur: colors.success,
          icone: Icons.success,
          texte: "Lu sur le bon",
        }
      : etat === "sms"
        ? {
            couleur: colors.primary,
            icone: Icons.message,
            texte: "Repris du message, à vérifier",
          }
        : etat === "annuaire"
          ? {
              couleur: colors.primary,
              icone: Icons.directory,
              texte: "Repris de l'annuaire",
            }
          : etat === "jour"
            ? {
                couleur: colors.warning,
                icone: Icons.warning,
                texte: "À vérifier : date du jour",
              }
            : {
                couleur: colors.warning,
                icone: Icons.warning,
                texte: "À compléter",
              };
  return (
    <View style={styles.marque}>
      <Icon name={icone} size={16} color={couleur} />
      <Text style={[styles.marqueTexte, { color: couleur }]}>{texte}</Text>
    </View>
  );
}

function Champ({
  etat,
  style,
  children,
}: {
  etat: Etat;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  return (
    <View style={style}>
      {children}
      <Marque etat={etat} />
    </View>
  );
}

const AUTRE = "__autre__";
const AUCUNE = "__aucune__";

const styles = StyleSheet.create({
  flex: { flex: 1 },
  cp: { width: 130 },
  row: { flexDirection: "row", gap: Spacing.two },
  wrapRow: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.two },
  info: { fontSize: Type.small, paddingHorizontal: Spacing.one },
  save: { marginTop: Spacing.three },
  entete: { gap: Spacing.one, paddingHorizontal: Spacing.one },
  grandTitre: { fontSize: Type.header, fontWeight: "700" },
  section: { marginTop: Spacing.two },
  marque: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.one,
    marginTop: Spacing.one,
    paddingHorizontal: Spacing.one,
  },
  marqueTexte: { fontSize: Type.small, fontWeight: "600" },
  titreUrgence: { fontSize: Type.body, fontWeight: "600" },
});

export const ErrorBoundary = avecVerrou(ErreurEcran);

// Couverture du verrou dans cette page modale (au-dessus du verrou de l'appli sur iPhone, F15)
export default avecVerrou(SaisieBonScreen);
