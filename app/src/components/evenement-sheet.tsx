/**
 * Événement de l'agenda sans bon (réunion, livraison, rendez-vous…) : création,
 * modification et suppression. Lecture seule pour qui ne peut pas le modifier.
 */
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { type NewPhoto, PhotoSection } from "@/components/photo-section";
import { RdvPicker, rdvSlot, type RdvValue } from "@/components/rdv-picker";
import { Badge } from "@/components/ui/badge";
import { PressableScale } from "@/components/ui/pressable-scale";
import { SearchField } from "@/components/ui/search-field";
import { Button } from "@/components/ui/button";
import { Icon, Icons } from "@/components/ui/icon";
import { Sheet } from "@/components/ui/sheet";
import { MaterielRdv } from "@/components/materiel-rdv";
import { ActionsRdv } from "@/components/actions-rdv";
import { BoutonsDocuments } from "@/components/boutons-documents";
import { useWorkOrder } from "@/hooks/use-collection";
import { libelleBon } from "@/lib/commandes";
import { toIsoDate } from "@/lib/dates";
import type { EtatMateriel } from "@/lib/commandes";
import { TextField } from "@/components/ui/text-field";
import { avecAlpha, Radius, Spacing, Type } from "@/constants/theme";
import { useAuth } from "@/hooks/use-auth";
import { CouleurLocale, useDesign } from "@/hooks/use-design";
import { accentLisible, COULEUR_BASE } from "@/lib/technicien";
import { useQuandChange } from "@/hooks/use-quand-change";
import { DURATION_OPTIONS } from "@/lib/calendar";
import { codesAvecNouveau, fichesPourCode } from "@/lib/acces";
import { absentsSur, libelleAbsence, periodeAbsence } from "@/lib/absences";
import { contactSearchText } from "@/lib/annuaire";
import { updateContact } from "@/services/contacts";
import { formatDateLongFr, formatDateShortFr, formatTime } from "@/lib/format";
import { showToast } from "@/lib/toast";
import {
  createEvenement,
  deleteEvenement,
  MAX_PHOTOS_EVENEMENT,
  newEvenementId,
  updateEvenement,
  uploadEvenementPhoto,
} from "@/services/evenements";
import type {
  Absence,
  AppUser,
  Contact,
  Evenement,
  EvenementPhoto,
  ReportPhoto,
  WorkOrder,
} from "@/types/models";

/** Les miniatures de photos partagent l'affichage des photos d'attestation */
const enMiniature = (p: EvenementPhoto): ReportPhoto => ({
  path: p.path,
  takenAt: p.takenAt,
  kind: "defaut",
});

type Props = {
  visible: boolean;
  onClose: () => void;
  /** Événement à modifier ; null = nouveau */
  evenement: Evenement | null;
  /** Nouveau : jour (aaaa-mm-jj) et heure (« HH:mm ») proposés */
  day: string;
  time?: string | null;
  /** Personnes proposées (vide pour un technicien) */
  ouvriers: AppUser[];
  /** Couleur d'un état (non faisable…) : passe avant celle du technicien */
  couleurEtat?: string;
  /** Nouveau : personnes cochées d'office */
  defaultAssigned: string[];
  canEdit: boolean;
  /** Nom des personnes concernées */
  namesOf: (uids: string[]) => string;
  onSaved?: (
    startMs: number,
    info?: { id: string; assignedTo: string[] },
  ) => void;
  /** Nouveau : texte proposé (ex. récupération d'une commande de matériel) */
  preRempli?: {
    titre: string;
    lieu?: string;
    notes?: string;
    commandeId?: string;
    /** Retour chez le client (SAV) sur ce bon */
    workOrderId?: string;
    sav?: boolean;
  };
  /** SAV : « Commander » à côté d'Attestation et Devis (commande pour le bon) */
  onCommander?: (wo: WorkOrder) => void;
  /** Matériel commandé pour cet événement (non faisable, à récupérer, où il est) */
  materiel?: EtatMateriel | null;
  /** Annuaire : le code d'accès saisi est reporté dans la fiche choisie */
  contacts?: Contact[] | null;
  /** Congés / maladie : on ne peut pas assigner une personne absente */
  absences?: Absence[];
};

/** Reporte le code dans la fiche de l'annuaire ; renvoie la phrase à afficher, ou null. */
async function majCodeFiche(
  fiche: Contact,
  label: string,
  code: string,
): Promise<string | null> {
  const codes = codesAvecNouveau(fiche.codes ?? [], label, code);
  if (!codes) return null;
  const maj = codes.length === (fiche.codes ?? []).length;
  await updateContact(fiche.id, {
    codes,
    searchText: contactSearchText({ ...fiche, codes }),
  });
  return maj ? "code mis à jour dans l’annuaire" : "code ajouté à l’annuaire";
}

const duree = (ms: number): RdvValue["duration"] => {
  const min = Math.round(ms / 60_000);
  return DURATION_OPTIONS.reduce((best, o) =>
    Math.abs(Number(o.value) - min) < Math.abs(Number(best.value) - min)
      ? o
      : best,
  ).value;
};

export function EvenementSheet({
  visible,
  onClose,
  evenement,
  day,
  time,
  ouvriers,
  defaultAssigned,
  canEdit,
  namesOf,
  onSaved,
  preRempli,
  materiel,
  onCommander,
  contacts,
  absences,
  couleurEtat,
}: Props) {
  // SAV : le bon du retour (adresse, téléphones, documents)
  const { data: bonSav } = useWorkOrder(evenement?.workOrderId);
  const { colors: systeme, scheme } = useDesign();
  const { user } = useAuth();
  /** Code d'accès : fiche de l'annuaire, libellé et code */
  const [ficheId, setFicheId] = useState<string | null>(null);
  const [rechFiche, setRechFiche] = useState("");
  const [codeLabel, setCodeLabel] = useState("");
  const [code, setCode] = useState("");
  const fiche = ficheId
    ? (contacts?.find((c) => c.id === ficheId) ?? null)
    : null;
  const propositions = fiche ? [] : fichesPourCode(contacts ?? [], rechFiche);
  const [titre, setTitre] = useState("");
  const [lieu, setLieu] = useState("");
  const [notes, setNotes] = useState("");
  const [rdv, setRdv] = useState<RdvValue>({
    dateText: "",
    time: "08:00",
    duration: "60",
    assignedTo: [],
  });
  // Couleur de la fiche : l'état (non faisable…) d'abord, puis le premier technicien choisi
  // qui a une couleur, sinon le bleu de l'agenda
  const couleurEv =
    couleurEtat ??
    rdv.assignedTo
      .map((id) =>
        id === user?.uid
          ? user.color
          : ouvriers.find((o) => o.uid === id)?.color,
      )
      .find(Boolean) ??
    COULEUR_BASE;
  const colors = {
    ...systeme,
    primary: accentLisible(couleurEv, scheme),
    primarySoft: avecAlpha(couleurEv, scheme === "dark" ? 0.26 : 0.16),
  };
  const [saving, setSaving] = useState(false);
  const [essai, setEssai] = useState(false);
  const [photos, setPhotos] = useState<EvenementPhoto[]>([]);
  const photosRef = useRef<EvenementPhoto[]>([]);
  const evId = useRef("");
  const majPhotos = (next: EvenementPhoto[]) => {
    photosRef.current = next;
    setPhotos(next);
  };

  // À chaque ouverture (ou autre événement) : les champs remis avant le premier affichage…
  const ouverture = visible ? `ev:${evenement?.id ?? ""}` : null;
  useEffect(() => {
    // … et les refs (lues seulement par les actions) juste après
    if (!visible) return;
    photosRef.current = evenement?.photos ?? [];
    evId.current = evenement ? evenement.id : newEvenementId();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ouverture]);
  useQuandChange(ouverture, () => {
    if (!visible) return;
    setEssai(false);
    setPhotos(evenement?.photos ?? []);
    setFicheId(evenement?.codeAcces?.contactId ?? null);
    setCodeLabel(evenement?.codeAcces?.label ?? "");
    setCode(evenement?.codeAcces?.code ?? "");
    setRechFiche("");
    if (evenement) {
      setTitre(evenement.titre);
      setLieu(evenement.lieu ?? "");
      setNotes(evenement.notes ?? "");
      setRdv({
        dateText: formatDateShortFr(evenement.rdv.start),
        time: formatTime(evenement.rdv.start),
        duration: duree(evenement.rdv.end - evenement.rdv.start),
        assignedTo: evenement.assignedTo,
      });
    } else {
      setTitre(preRempli?.titre ?? "");
      setLieu(preRempli?.lieu ?? "");
      setNotes(preRempli?.notes ?? "");
      setRdv({
        dateText: formatDateShortFr(day),
        time: time ?? "08:00",
        duration: "60",
        assignedTo: defaultAssigned,
      });
    }
  });

  const enregistrer = async () => {
    setEssai(true);
    const slot = rdvSlot(rdv);
    if (!titre.trim() || !slot) return;
    if (code.trim() && !fiche) return;
    const absents = absentsSur(absences ?? [], rdv.assignedTo, slot);
    if (absents.length) {
      showToast(
        absents
          .map(
            ({ uid, absence: a }) =>
              `${namesOf([uid])} est absent (${libelleAbsence(a).toLowerCase()} ${periodeAbsence(a)}).`,
          )
          .join(" "),
      );
      return;
    }
    setSaving(true);
    try {
      const data = {
        titre: titre.trim(),
        lieu: lieu.trim() || undefined,
        notes: notes.trim() || undefined,
        rdv: slot,
        assignedTo: rdv.assignedTo,
        codeAcces:
          fiche && code.trim()
            ? {
                contactId: fiche.id,
                label: codeLabel.trim() || "Code",
                code: code.trim(),
              }
            : evenement?.codeAcces
              ? null
              : undefined,
        ...(!evenement && preRempli?.commandeId
          ? { commandeId: preRempli.commandeId }
          : {}),
        ...(!evenement && preRempli?.workOrderId
          ? { workOrderId: preRempli.workOrderId, sav: !!preRempli.sav }
          : {}),
      };
      const jointes = photosRef.current;
      if (evenement)
        await updateEvenement(evenement.id, { ...data, photos: jointes });
      else
        await createEvenement(
          { ...data, photos: jointes.length ? jointes : undefined },
          evId.current,
        );
      let annuaire: string | null = null;
      if (fiche && code.trim()) {
        try {
          annuaire = await majCodeFiche(fiche, codeLabel, code);
        } catch {
          annuaire = "Le code n'a pas pu être enregistré dans l'annuaire.";
        }
      }
      showToast(
        `${evenement ? "Événement modifié" : "Événement ajouté"}${annuaire ? ` · ${annuaire}` : ""}`,
      );
      onSaved?.(slot.start, {
        id: evenement?.id ?? evId.current,
        assignedTo: rdv.assignedTo,
      });
      onClose();
    } catch (e) {
      showToast(
        e instanceof Error
          ? e.message
          : "L'événement n'a pas pu être enregistré.",
      );
    } finally {
      setSaving(false);
    }
  };

  const supprimer = () => {
    if (!evenement) return;
    const go = () =>
      deleteEvenement(evenement.id)
        .then(() => {
          showToast("Événement supprimé");
          onClose();
        })
        .catch(() => showToast("L'événement n'a pas pu être supprimé."));
    if (Platform.OS === "web") {
      if (window.confirm(`Supprimer « ${evenement.titre} » ?`)) go();
    } else {
      Alert.alert(
        "Supprimer l’événement",
        `« ${evenement.titre} » sera retiré de l'agenda.`,
        [
          { text: "Annuler", style: "cancel" },
          { text: "Supprimer", style: "destructive", onPress: go },
        ],
      );
    }
  };

  // Photo envoyée tout de suite ; sur un événement déjà enregistré, la liste est aussi
  // enregistrée tout de suite (sinon avec l'événement)
  const ajouterPhoto = async (np: NewPhoto) => {
    if (photosRef.current.length >= MAX_PHOTOS_EVENEMENT) {
      showToast(`${MAX_PHOTOS_EVENEMENT} photos au plus par événement.`);
      return;
    }
    try {
      const p = await uploadEvenementPhoto(evId.current, np);
      const next = [...photosRef.current, p];
      majPhotos(next);
      if (evenement) await updateEvenement(evenement.id, { photos: next });
      showToast("Photo ajoutée");
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : "La photo n'a pas pu être envoyée.",
      );
    }
  };

  const retirerPhoto = (r: ReportPhoto) => {
    const next = photosRef.current.filter((p) => p.path !== r.path);
    majPhotos(next);
    if (evenement)
      updateEvenement(evenement.id, { photos: next }).catch(() =>
        showToast("La photo n'a pas pu être retirée."),
      );
  };

  const titreSheet = evenement
    ? canEdit
      ? "Modifier l'événement"
      : evenement.titre
    : "Nouvel événement";

  return (
    <CouleurLocale couleur={couleurEv}>
      <Sheet visible={visible} onClose={onClose} title={titreSheet}>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.body}
          testID="evenement-sheet"
        >
          <MaterielRdv etat={materiel} onOpen={onClose} />
          {evenement?.workOrderId && bonSav ? (
            <>
              <Badge
                label={`SAV · ${bonSav.urgence ? "urgence" : libelleBon(bonSav.numeroBon)}`}
                tone="warning"
              />
              <ActionsRdv wo={bonSav} />
            </>
          ) : null}
          {evenement && !evenement.commandeId ? (
            <BoutonsDocuments
              woId={evenement.workOrderId}
              retourLe={
                evenement.workOrderId
                  ? toIsoDate(evenement.rdv.start)
                  : undefined
              }
              avant={onClose}
              onCommander={
                bonSav && onCommander ? () => onCommander(bonSav) : undefined
              }
              testID="evenement-docs"
            />
          ) : null}
          {evenement?.workOrderId ? (
            <Button
              title="Fiche du bon"
              icon={Icons.documents}
              variant="secondary"
              onPress={() => {
                onClose();
                router.push({
                  pathname: "/bon/[id]",
                  params: { id: evenement.workOrderId! },
                });
              }}
              testID="evenement-fiche-bon"
            />
          ) : null}
          {evenement && !canEdit ? (
            <>
              <Badge
                label={`${formatDateLongFr(evenement.rdv.start)} · ${formatTime(evenement.rdv.start)}–${formatTime(evenement.rdv.end)}`}
                tone="primary"
              />
              {evenement.lieu ? (
                <Text style={[styles.info, { color: colors.text }]}>
                  Lieu : {evenement.lieu}
                </Text>
              ) : null}
              <Text style={[styles.info, { color: colors.text }]}>
                {evenement.assignedTo.length
                  ? `Pour : ${namesOf(evenement.assignedTo)}`
                  : "Pour toute l’équipe"}
              </Text>
              {evenement.notes ? (
                <Text style={[styles.info, { color: colors.textSecondary }]}>
                  {evenement.notes}
                </Text>
              ) : null}
              {evenement.codeAcces ? (
                <View
                  style={[
                    styles.codeLu,
                    {
                      backgroundColor: colors.warning + "1F",
                      borderColor: colors.warning + "66",
                    },
                  ]}
                  testID="evenement-code-lu"
                >
                  <Icon name={Icons.key} size={18} color={colors.text} />
                  <Text style={[styles.info, { color: colors.textSecondary }]}>
                    {evenement.codeAcces.label}
                  </Text>
                  <Text
                    style={[styles.codeValeur, { color: colors.text }]}
                    selectable
                  >
                    {evenement.codeAcces.code}
                  </Text>
                </View>
              ) : null}
              {photos.length ? (
                <PhotoSection
                  kind="defaut"
                  title={`Photos (${photos.length})`}
                  photos={photos.map(enMiniature)}
                  onAdd={ajouterPhoto}
                  onRemove={retirerPhoto}
                  readOnly
                />
              ) : null}
            </>
          ) : (
            <>
              <Text style={[styles.info, { color: colors.textSecondary }]}>
                {evenement?.workOrderId || preRempli?.workOrderId
                  ? "Retour chez le client (SAV) : la nouvelle attestation se range sur le même bon."
                  : "Événement sans bon de travaux : réunion, livraison, rendez-vous fournisseur…"}
              </Text>
              <TextField
                label="Titre"
                value={titre}
                onChangeText={setTitre}
                placeholder="Ex. Réunion d'équipe"
                maxLength={200}
                required
                error={
                  essai && !titre.trim()
                    ? "Donnez un titre à l’événement."
                    : null
                }
                testID="evenement-titre"
              />
              <TextField
                label="Lieu (facultatif)"
                value={lieu}
                onChangeText={setLieu}
                placeholder="Adresse ou nom du lieu"
                maxLength={300}
                testID="evenement-lieu"
              />
              <RdvPicker
                value={rdv}
                onChange={setRdv}
                ouvriers={ouvriers}
                absences={absences}
              />
              {ouvriers.length ? (
                <Text style={[styles.aide, { color: colors.textSecondary }]}>
                  Personne de coché : l&apos;événement est pour toute
                  l&apos;équipe.
                </Text>
              ) : null}
              <TextField
                label="Notes (facultatif)"
                value={notes}
                onChangeText={setNotes}
                multiline
                maxLength={5000}
                testID="evenement-notes"
              />
              <View style={styles.codeBloc} testID="evenement-code">
                <View style={styles.codeTete}>
                  <Icon name={Icons.key} size={18} color={colors.text} />
                  <Text style={[styles.codeTitre, { color: colors.text }]}>
                    Code d’accès (facultatif)
                  </Text>
                </View>
                <Text
                  style={[
                    styles.aide,
                    styles.aideCode,
                    { color: colors.textSecondary },
                  ]}
                >
                  Enregistré aussi dans la fiche de l’annuaire : un code du même
                  nom y est mis à jour.
                </Text>
                {fiche ? (
                  <View
                    style={[
                      styles.ficheChoisie,
                      { backgroundColor: colors.primarySoft },
                    ]}
                  >
                    <Icon
                      name={
                        fiche.cat === "Résidences" ? Icons.home : Icons.person
                      }
                      size={18}
                      color={colors.primary}
                    />
                    <View style={styles.ficheTexte}>
                      <Text
                        style={[styles.ficheNom, { color: colors.text }]}
                        numberOfLines={1}
                      >
                        {fiche.nom}
                      </Text>
                      {fiche.codes?.length ? (
                        <Text
                          style={[
                            styles.ficheSub,
                            { color: colors.textSecondary },
                          ]}
                          numberOfLines={1}
                        >
                          Déjà :{" "}
                          {fiche.codes
                            .map((k) => `${k.label} ${k.code}`)
                            .join(" · ")}
                        </Text>
                      ) : null}
                    </View>
                    <PressableScale
                      onPress={() => setFicheId(null)}
                      accessibilityRole="button"
                      accessibilityLabel="Changer de fiche"
                      hitSlop={8}
                      testID="evenement-code-fiche-retirer"
                    >
                      <Icon
                        name={Icons.close}
                        size={18}
                        color={colors.textSecondary}
                      />
                    </PressableScale>
                  </View>
                ) : (
                  <>
                    <SearchField
                      value={rechFiche}
                      onChangeText={setRechFiche}
                      placeholder="Résidence ou locataire de l'annuaire"
                      accessibilityLabel="Fiche de l'annuaire"
                      testID="evenement-code-recherche"
                    />
                    {propositions.map((c) => (
                      <PressableScale
                        key={c.id}
                        onPress={() => {
                          setFicheId(c.id);
                          setRechFiche("");
                        }}
                        accessibilityRole="button"
                        style={[
                          styles.proposition,
                          { borderColor: colors.separator },
                        ]}
                        testID={`evenement-code-fiche-${c.id}`}
                      >
                        <Icon
                          name={
                            c.cat === "Résidences" ? Icons.home : Icons.person
                          }
                          size={18}
                          color={colors.textSecondary}
                        />
                        <View style={styles.ficheTexte}>
                          <Text
                            style={[styles.ficheNom, { color: colors.text }]}
                            numberOfLines={1}
                          >
                            {c.nom}
                          </Text>
                          <Text
                            style={[
                              styles.ficheSub,
                              { color: colors.textSecondary },
                            ]}
                            numberOfLines={1}
                          >
                            {[
                              c.cat === "Résidences"
                                ? "Résidence"
                                : "Locataire",
                              c.ville || c.adresse,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </Text>
                        </View>
                      </PressableScale>
                    ))}
                  </>
                )}
                <View style={styles.codeLigne}>
                  <TextField
                    label="Libellé"
                    value={codeLabel}
                    onChangeText={setCodeLabel}
                    placeholder="Portail, Bât A…"
                    maxLength={200}
                    containerStyle={styles.codeChamp}
                    testID="evenement-code-libelle"
                  />
                  <TextField
                    label="Code"
                    value={code}
                    onChangeText={setCode}
                    placeholder="1234A"
                    maxLength={200}
                    autoCapitalize="characters"
                    containerStyle={styles.codeChamp}
                    error={
                      essai && code.trim() && !fiche
                        ? "Choisissez la fiche."
                        : null
                    }
                    testID="evenement-code-valeur"
                  />
                </View>
              </View>
              <PhotoSection
                kind="defaut"
                title={
                  photos.length
                    ? `Photos (${photos.length})`
                    : "Photos (facultatif)"
                }
                hint="Plan, bon de livraison, pièce à commander… Visibles par l'équipe dans l'application."
                photos={photos.map(enMiniature)}
                onAdd={ajouterPhoto}
                onRemove={retirerPhoto}
              />
              <Button
                title={evenement ? "Enregistrer" : "Ajouter l'événement"}
                icon={Icons.check}
                fullWidth
                loading={saving}
                onPress={enregistrer}
                testID="evenement-enregistrer"
              />
              {evenement ? (
                <Button
                  title="Supprimer l'événement"
                  icon={Icons.close}
                  variant="danger"
                  fullWidth
                  onPress={supprimer}
                  testID="evenement-supprimer"
                />
              ) : null}
            </>
          )}
        </ScrollView>
      </Sheet>
    </CouleurLocale>
  );
}

const styles = StyleSheet.create({
  scroll: { maxHeight: 560 },
  body: { gap: Spacing.three, paddingBottom: Spacing.three },
  info: { fontSize: Type.body, lineHeight: 24 },
  aide: { fontSize: Type.small, marginTop: -Spacing.two },
  aideCode: { marginTop: 0 },
  codeBloc: { gap: Spacing.two },
  codeTete: { flexDirection: "row", alignItems: "center", gap: Spacing.two },
  codeTitre: { fontSize: Type.body, fontWeight: "700" },
  codeLigne: { flexDirection: "row", gap: Spacing.two },
  codeChamp: { flex: 1 },
  ficheChoisie: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: Radius.medium,
  },
  proposition: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.medium,
  },
  ficheTexte: { flex: 1, minWidth: 0 },
  ficheNom: { fontSize: Type.body, fontWeight: "600" },
  ficheSub: { fontSize: Type.small },
  codeLu: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    padding: Spacing.three,
    borderWidth: 1,
    borderRadius: Radius.medium,
  },
  codeValeur: { fontSize: 22, fontWeight: "800", letterSpacing: 1 },
});
