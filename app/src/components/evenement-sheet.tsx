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
import { Button } from "@/components/ui/button";
import { Icons } from "@/components/ui/icon";
import { Sheet } from "@/components/ui/sheet";
import { MaterielRdv } from "@/components/materiel-rdv";
import { ActionsRdv } from "@/components/actions-rdv";
import { BoutonsDocuments } from "@/components/boutons-documents";
import { useWorkOrder } from "@/hooks/use-collection";
import { libelleBon } from "@/lib/commandes";
import { toIsoDate } from "@/lib/dates";
import type { EtatMateriel } from "@/lib/commandes";
import { TextField } from "@/components/ui/text-field";
import { Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";
import { DURATION_OPTIONS } from "@/lib/calendar";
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
  AppUser,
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
};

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
}: Props) {
  // SAV : le bon du retour (adresse, téléphones, documents)
  const { data: bonSav } = useWorkOrder(evenement?.workOrderId);
  const { colors } = useDesign();
  const [titre, setTitre] = useState("");
  const [lieu, setLieu] = useState("");
  const [notes, setNotes] = useState("");
  const [rdv, setRdv] = useState<RdvValue>({
    dateText: "",
    time: "08:00",
    duration: "60",
    assignedTo: [],
  });
  const [saving, setSaving] = useState(false);
  const [essai, setEssai] = useState(false);
  const [photos, setPhotos] = useState<EvenementPhoto[]>([]);
  const photosRef = useRef<EvenementPhoto[]>([]);
  const evId = useRef("");
  const majPhotos = (next: EvenementPhoto[]) => {
    photosRef.current = next;
    setPhotos(next);
  };

  useEffect(() => {
    if (!visible) return;
    setEssai(false);
    majPhotos(evenement?.photos ?? []);
    evId.current = evenement ? evenement.id : newEvenementId();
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, evenement?.id]);

  const enregistrer = async () => {
    setEssai(true);
    const slot = rdvSlot(rdv);
    if (!titre.trim() || !slot) return;
    setSaving(true);
    try {
      const data = {
        titre: titre.trim(),
        lieu: lieu.trim() || undefined,
        notes: notes.trim() || undefined,
        rdv: slot,
        assignedTo: rdv.assignedTo,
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
      showToast(evenement ? "Événement modifié" : "Événement ajouté");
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
              evenement.workOrderId ? toIsoDate(evenement.rdv.start) : undefined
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
              required
              error={
                essai && !titre.trim() ? "Donnez un titre à l’événement." : null
              }
              testID="evenement-titre"
            />
            <TextField
              label="Lieu (facultatif)"
              value={lieu}
              onChangeText={setLieu}
              placeholder="Adresse ou nom du lieu"
              testID="evenement-lieu"
            />
            <RdvPicker value={rdv} onChange={setRdv} ouvriers={ouvriers} />
            {ouvriers.length ? (
              <Text style={[styles.aide, { color: colors.textSecondary }]}>
                Personne de coché : l'événement est pour toute l'équipe.
              </Text>
            ) : null}
            <TextField
              label="Notes (facultatif)"
              value={notes}
              onChangeText={setNotes}
              multiline
              testID="evenement-notes"
            />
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
  );
}

const styles = StyleSheet.create({
  scroll: { maxHeight: 560 },
  body: { gap: Spacing.three, paddingBottom: Spacing.three },
  info: { fontSize: Type.body, lineHeight: 24 },
  aide: { fontSize: Type.small, marginTop: -Spacing.two },
});
