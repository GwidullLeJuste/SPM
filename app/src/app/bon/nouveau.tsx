/**
 * Saisie d'un bon reçu par mail : bailleur, n°, résidence, adresse, locataire, objet, délai,
 * et rendez-vous facultatif (il apparaît alors dans l'Agenda).
 * Paramètres : ?date=yyyy-mm-dd&time=HH:mm (depuis l'Agenda) ; ?urgence=1 pour une urgence
 * sans bon de travaux (message du gestionnaire joint en photo, formulaire rempli à la main) ;
 * ?urgenceId=… quand le bon d'une urgence arrive après : l'urgence devient ce bon. Un bon saisi
 * normalement qui correspond à une urgence (même adresse ou même locataire) le propose aussi.
 */
import { Stack, router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { Alert, Platform, StyleSheet, Text, View } from "react-native";

import { BonAttachment, type AttachedFile } from "@/components/bon-attachment";
import { urgencesSansBon } from "@/components/urgences-sans-bon";
import {
  Label,
  RdvPicker,
  rdvSlot,
  type RdvValue,
} from "@/components/rdv-picker";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Icons } from "@/components/ui/icon";
import { Select } from "@/components/ui/select";
import { Screen } from "@/components/ui/screen";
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
import { absentsSur, MOTIF_LABELS, periodeAbsence } from "@/lib/absences";
import { numeroUrgence } from "@/lib/bonLabels";
import { enregistrerBonArrive } from "@/lib/bon-arrive";
import { askChoice } from "@/lib/choices";
import {
  libelleUrgence,
  urgencesPourBon,
  type BonRecu,
} from "@/lib/urgence-bon";
import { formatDateLongFr, formatDateShortFr } from "@/lib/format";
import { moveUploadToSource } from "@/services/uploads";
import { majAnnuaire } from "@/lib/annuaire-update";
import { showToast } from "@/lib/toast";
import {
  createWorkOrder,
  findByNumeroBon,
  updateWorkOrder,
} from "@/services/workOrders";
import type { ExtractedFields, LieuType, WorkOrder } from "@/types/models";

const BAILLEURS = [
  { nom: "Erilia", delai: 15 },
  { nom: "CDC Habitat", delai: 10 },
  { nom: "Batigère", delai: 15 },
  { nom: "Côte d'Azur Habitat", delai: 8 },
  { nom: "Métropole Nice", delai: 15 },
] as const;

const LIEUX = [
  { value: "logement_occupe", label: "Occupé" },
  { value: "logement_vide", label: "Vide" },
  { value: "parties_communes", label: "Communs" },
] as const satisfies readonly { value: LieuType; label: string }[];

function notify(title: string, message: string) {
  if (Platform.OS === "web") window.alert(`${title}\n\n${message}`);
  else Alert.alert(title, message);
}

export default function SaisieBonScreen() {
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
  const [saving, setSaving] = useState(false);

  // Bon d'une urgence : le formulaire reprend l'urgence ; le PDF du bon complète le reste
  // Bon saisi normalement : urgence existante à laquelle le rattacher (facultatif)
  const urgencesOuvertes = useMemo(
    () => urgencesSansBon(tousBons ?? []).reverse(),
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
  }

  function removeFile() {
    setFile(null);
    setSummary(null);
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
                  `${uid === user?.uid ? "Vous êtes" : `${users?.find((u) => u.uid === uid)?.displayName ?? "La personne"} est`} absent (${MOTIF_LABELS[a.motif].toLowerCase()} ${periodeAbsence(a)}).`,
              )
              .join(" ") || null
          : null,
  };
  const show = (k: keyof typeof errors) => (tried ? errors[k] : null);

  function pickBailleur(nom: string, d: number) {
    setAutreBailleur(false);
    setBailleur(nom);
    if (!delai && !urgence) setDelai(String(d));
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
        `Bon rattaché à l'urgence${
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
      const existing = urgence ? null : await findByNumeroBon(numero);
      if (existing) {
        notify(
          "Bon déjà saisi",
          `Le bon ${existing.numeroBon} (${existing.bailleur}) existe déjà.`,
        );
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
        title: "C'est le bon d'une urgence ?",
        message:
          "Même adresse ou même locataire qu'une urgence. Si oui, l'urgence devient ce bon et ses attestations passent au n° du bon.",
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
      let sourceFilePath: string | undefined;
      if (file) {
        try {
          sourceFilePath = await moveUploadToSource(
            file.uploadPath,
            id,
            file.name,
            file.uri,
          );
          await updateWorkOrder(id, { sourceFilePath });
        } catch {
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

  return (
    <Screen keyboardAvoiding testID="saisie-bon">
      {urgence ? (
        <Stack.Screen options={{ title: "Nouvelle urgence" }} />
      ) : pourUrgence ? (
        <Stack.Screen options={{ title: "Bon de l'urgence" }} />
      ) : null}
      {pourUrgence ? (
        <Card testID="bon-urgence-info">
          <Text style={[styles.titreUrgence, { color: colors.danger }]}>
            {cible ? libelleUrgence(cible) : "Urgence"}
          </Text>
          <Text style={[styles.info, { color: colors.textSecondary }]}>
            Joignez le bon reçu : l&apos;urgence devient ce bon (n°, échéance,
            PDF) et ses attestations passent au n° du bon.
          </Text>
        </Card>
      ) : null}
      <BonAttachment
        file={file}
        onRead={urgence ? (_f, attached) => setFile(attached) : applyFields}
        onRemove={removeFile}
        summary={summary}
        mode={urgence ? "piece" : "bon"}
      />
      {!urgence && !pourUrgence && urgencesOuvertes.length ? (
        <Select
          label="Urgence liée (facultatif)"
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
          hint="C'est le bon d'une urgence déjà enregistrée ? Choisissez-la : l'urgence devient ce bon et ses attestations passent au n° du bon."
          testID="choix-urgence-liee"
        />
      ) : null}
      <SectionTitle title="Bailleur" />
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
            setAutreBailleur(true);
            setBailleur("");
          } else {
            const b = BAILLEURS.find((x) => x.nom === v);
            if (b) pickBailleur(b.nom, b.delai);
          }
        }}
        testID="choix-bailleur"
      />
      {autreBailleur ? (
        <TextField
          label="Nom du bailleur"
          value={bailleur}
          onChangeText={setBailleur}
          required
        />
      ) : null}
      {show("bailleur") ? (
        <Text style={{ color: colors.danger }}>{errors.bailleur}</Text>
      ) : null}

      <SectionTitle title={urgence ? "Urgence" : "Bon de travaux"} />
      {urgence ? (
        <Text style={[styles.info, { color: colors.textSecondary }]}>
          Pas de bon de travaux : elle apparaîtra comme « Urgence » dans
          l&apos;agenda.
        </Text>
      ) : (
        <TextField
          label="N° du bon"
          value={numero}
          onChangeText={setNumero}
          required
          error={show("numero")}
          autoCapitalize="characters"
        />
      )}
      <TextField
        label="Objet de l'intervention"
        value={objet}
        onChangeText={setObjet}
        required
        multiline
        error={show("objet")}
        placeholder="Ex. : volet roulant chambre bloqué"
      />
      <View style={styles.row}>
        <TextField
          label={urgence ? "Reçue le" : "Émis le"}
          value={emission}
          onChangeText={(t) => {
            setEmission(t);
            setEcheanceLue(null);
          }}
          placeholder="jj/mm/aaaa"
          keyboardType="numbers-and-punctuation"
          error={show("emission")}
          containerStyle={styles.flex}
        />
        <TextField
          label="Délai (jours)"
          value={delai}
          onChangeText={(t) => {
            setDelai(t);
            setEcheanceLue(null);
          }}
          keyboardType="number-pad"
          error={show("delai")}
          containerStyle={styles.flex}
        />
      </View>
      {echeance ? (
        <Text style={[styles.info, { color: colors.textSecondary }]}>
          À réaliser avant le {formatDateLongFr(echeance)}
        </Text>
      ) : null}

      <SectionTitle title="Lieu" />
      <TextField
        label="Résidence"
        value={residence}
        onChangeText={setResidence}
        placeholder="Ex. : Les Mimosas"
      />
      <TextField
        label="Adresse"
        value={rue}
        onChangeText={setRue}
        placeholder="N°, rue, bâtiment, appartement"
      />
      <View style={styles.row}>
        <TextField
          label="Code postal"
          value={codePostal}
          onChangeText={setCodePostal}
          keyboardType="number-pad"
          containerStyle={styles.cp}
        />
        <TextField
          label="Ville"
          value={ville}
          onChangeText={setVille}
          required
          error={show("ville")}
          containerStyle={styles.flex}
        />
      </View>
      <Label>Logement</Label>
      <SegmentedControl
        options={LIEUX}
        value={lieu}
        onChange={setLieu}
        accessibilityLabel="Type de lieu"
      />
      {lieu === "logement_occupe" ? (
        <>
          <TextField
            label="Locataire"
            value={locNom}
            onChangeText={setLocNom}
            placeholder="Nom du locataire"
          />
          <TextField
            label="Téléphone du locataire"
            value={locTel}
            onChangeText={setLocTel}
            keyboardType="phone-pad"
          />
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

      {pourUrgence ? null : (
        <>
          <SectionTitle title="Rendez-vous" />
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

const AUTRE = "__autre__";
const AUCUNE = "__aucune__";

const styles = StyleSheet.create({
  flex: { flex: 1 },
  cp: { width: 130 },
  row: { flexDirection: "row", gap: Spacing.two },
  wrapRow: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.two },
  info: { fontSize: Type.small, paddingHorizontal: Spacing.one },
  save: { marginTop: Spacing.three },
  titreUrgence: { fontSize: Type.body, fontWeight: "600" },
});
