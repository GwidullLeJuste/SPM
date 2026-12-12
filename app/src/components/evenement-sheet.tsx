/**
 * Événement de l'agenda sans bon (réunion, livraison, rendez-vous…) : création,
 * modification et suppression. Lecture seule pour qui ne peut pas le modifier.
 */
import { useEffect, useState } from 'react';
import { Alert, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import { RdvPicker, rdvSlot, type RdvValue } from '@/components/rdv-picker';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Icons } from '@/components/ui/icon';
import { Sheet } from '@/components/ui/sheet';
import { TextField } from '@/components/ui/text-field';
import { Spacing, Type } from '@/constants/theme';
import { useDesign } from '@/hooks/use-design';
import { DURATION_OPTIONS } from '@/lib/calendar';
import { formatDateLongFr, formatDateShortFr, formatTime } from '@/lib/format';
import { showToast } from '@/lib/toast';
import { createEvenement, deleteEvenement, updateEvenement } from '@/services/evenements';
import type { AppUser, Evenement } from '@/types/models';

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
  onSaved?: (startMs: number) => void;
};

const duree = (ms: number): RdvValue['duration'] => {
  const min = Math.round(ms / 60_000);
  return DURATION_OPTIONS.reduce((best, o) => (Math.abs(Number(o.value) - min) < Math.abs(Number(best.value) - min) ? o : best)).value;
};

export function EvenementSheet({ visible, onClose, evenement, day, time, ouvriers, defaultAssigned, canEdit, namesOf, onSaved }: Props) {
  const { colors } = useDesign();
  const [titre, setTitre] = useState('');
  const [lieu, setLieu] = useState('');
  const [notes, setNotes] = useState('');
  const [rdv, setRdv] = useState<RdvValue>({ dateText: '', time: '08:00', duration: '60', assignedTo: [] });
  const [saving, setSaving] = useState(false);
  const [essai, setEssai] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setEssai(false);
    if (evenement) {
      setTitre(evenement.titre);
      setLieu(evenement.lieu ?? '');
      setNotes(evenement.notes ?? '');
      setRdv({
        dateText: formatDateShortFr(evenement.rdv.start),
        time: formatTime(evenement.rdv.start),
        duration: duree(evenement.rdv.end - evenement.rdv.start),
        assignedTo: evenement.assignedTo,
      });
    } else {
      setTitre('');
      setLieu('');
      setNotes('');
      setRdv({ dateText: formatDateShortFr(day), time: time ?? '08:00', duration: '60', assignedTo: defaultAssigned });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, evenement?.id]);

  const enregistrer = async () => {
    setEssai(true);
    const slot = rdvSlot(rdv);
    if (!titre.trim() || !slot) return;
    setSaving(true);
    try {
      const data = { titre: titre.trim(), lieu: lieu.trim() || undefined, notes: notes.trim() || undefined, rdv: slot, assignedTo: rdv.assignedTo };
      if (evenement) await updateEvenement(evenement.id, data);
      else await createEvenement(data);
      showToast(evenement ? 'Événement modifié' : 'Événement ajouté');
      onSaved?.(slot.start);
      onClose();
    } catch (e) {
      showToast(e instanceof Error ? e.message : "L'événement n'a pas pu être enregistré.");
    } finally {
      setSaving(false);
    }
  };

  const supprimer = () => {
    if (!evenement) return;
    const go = () =>
      deleteEvenement(evenement.id)
        .then(() => {
          showToast('Événement supprimé');
          onClose();
        })
        .catch(() => showToast("L'événement n'a pas pu être supprimé."));
    if (Platform.OS === 'web') {
      if (window.confirm(`Supprimer « ${evenement.titre} » ?`)) go();
    } else {
      Alert.alert('Supprimer l’événement', `« ${evenement.titre} » sera retiré de l'agenda.`, [
        { text: 'Annuler', style: 'cancel' },
        { text: 'Supprimer', style: 'destructive', onPress: go },
      ]);
    }
  };

  const titreSheet = evenement ? (canEdit ? "Modifier l'événement" : evenement.titre) : 'Nouvel événement';

  return (
    <Sheet visible={visible} onClose={onClose} title={titreSheet}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.body} testID="evenement-sheet">
        {evenement && !canEdit ? (
          <>
            <Badge label={`${formatDateLongFr(evenement.rdv.start)} · ${formatTime(evenement.rdv.start)}–${formatTime(evenement.rdv.end)}`} tone="primary" />
            {evenement.lieu ? <Text style={[styles.info, { color: colors.text }]}>Lieu : {evenement.lieu}</Text> : null}
            <Text style={[styles.info, { color: colors.text }]}>
              {evenement.assignedTo.length ? `Pour : ${namesOf(evenement.assignedTo)}` : 'Pour toute l’équipe'}
            </Text>
            {evenement.notes ? <Text style={[styles.info, { color: colors.textSecondary }]}>{evenement.notes}</Text> : null}
          </>
        ) : (
          <>
            <Text style={[styles.info, { color: colors.textSecondary }]}>
              Événement sans bon de travaux : réunion, livraison, rendez-vous fournisseur…
            </Text>
            <TextField
              label="Titre"
              value={titre}
              onChangeText={setTitre}
              placeholder="Ex. Réunion d'équipe"
              required
              error={essai && !titre.trim() ? 'Donnez un titre à l’événement.' : null}
              testID="evenement-titre"
            />
            <TextField label="Lieu (facultatif)" value={lieu} onChangeText={setLieu} placeholder="Adresse ou nom du lieu" testID="evenement-lieu" />
            <RdvPicker value={rdv} onChange={setRdv} ouvriers={ouvriers} />
            {ouvriers.length ? (
              <Text style={[styles.aide, { color: colors.textSecondary }]}>Personne de coché : l'événement est pour toute l'équipe.</Text>
            ) : null}
            <TextField label="Notes (facultatif)" value={notes} onChangeText={setNotes} multiline testID="evenement-notes" />
            <Button title={evenement ? 'Enregistrer' : "Ajouter l'événement"} icon={Icons.check} fullWidth loading={saving} onPress={enregistrer} testID="evenement-enregistrer" />
            {evenement ? <Button title="Supprimer l'événement" icon={Icons.close} variant="danger" fullWidth onPress={supprimer} testID="evenement-supprimer" /> : null}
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
