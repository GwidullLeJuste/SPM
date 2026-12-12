/**
 * Saisie d'un bon reçu par mail : bailleur, n°, résidence, adresse, locataire, objet, délai,
 * et rendez-vous facultatif (il apparaît alors dans l'Agenda).
 * Paramètres : ?date=yyyy-mm-dd&time=HH:mm (depuis l'Agenda).
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Platform, StyleSheet, Text, View } from 'react-native';

import { Label, RdvPicker, rdvSlot, type RdvValue } from '@/components/rdv-picker';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icons } from '@/components/ui/icon';
import { Chip } from '@/components/ui/chip';
import { Screen } from '@/components/ui/screen';
import { SectionTitle } from '@/components/ui/section-title';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { TextField } from '@/components/ui/text-field';
import { Spacing, Type } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useUsers } from '@/hooks/use-collection';
import { useDesign } from '@/hooks/use-design';
import { TIME_OPTIONS, parseDateFr } from '@/lib/calendar';
import { computeDateEcheance, isIsoDate } from '@/lib/dates';
import { formatDateLongFr, formatDateShortFr } from '@/lib/format';
import { createWorkOrder, findByNumeroBon } from '@/services/workOrders';
import type { LieuType } from '@/types/models';

const BAILLEURS = [
  { nom: 'Erilia', delai: 15 },
  { nom: 'CDC Habitat', delai: 10 },
  { nom: 'Batigère', delai: 15 },
  { nom: "Côte d'Azur Habitat", delai: 8 },
  { nom: 'Métropole Nice', delai: 15 },
] as const;

const LIEUX = [
  { value: 'logement_occupe', label: 'Occupé' },
  { value: 'logement_vide', label: 'Vide' },
  { value: 'parties_communes', label: 'Communs' },
] as const satisfies readonly { value: LieuType; label: string }[];

function notify(title: string, message: string) {
  if (Platform.OS === 'web') window.alert(`${title}\n\n${message}`);
  else Alert.alert(title, message);
}

export default function SaisieBonScreen() {
  const params = useLocalSearchParams<{ date?: string; time?: string }>();
  const { user, role } = useAuth();
  const { colors } = useDesign();
  const { data: users } = useUsers(role !== 'ouvrier');
  const ouvriers = useMemo(
    () => (users ?? []).filter((u) => u.active && u.role !== 'secretaire').sort((a, b) => a.displayName.localeCompare(b.displayName)),
    [users],
  );

  const [bailleur, setBailleur] = useState('');
  const [autreBailleur, setAutreBailleur] = useState(false);
  const [numero, setNumero] = useState('');
  const [residence, setResidence] = useState('');
  const [rue, setRue] = useState('');
  const [codePostal, setCodePostal] = useState('');
  const [ville, setVille] = useState('');
  const [lieu, setLieu] = useState<LieuType>('logement_occupe');
  const [locNom, setLocNom] = useState('');
  const [locTel, setLocTel] = useState('');
  const [objet, setObjet] = useState('');
  const [emission, setEmission] = useState(formatDateShortFr(new Date()));
  const [delai, setDelai] = useState('');
  const [avecRdv, setAvecRdv] = useState<'non' | 'oui'>(params.date ? 'oui' : 'non');
  const [rdv, setRdv] = useState<RdvValue>({
    dateText: params.date && isIsoDate(params.date) ? formatDateShortFr(params.date) : '',
    time: params.time && TIME_OPTIONS.includes(params.time) ? params.time : '08:00',
    duration: '60',
    assignedTo: role === 'ouvrier' && user ? [user.uid] : [],
  });
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);

  const emissionIso = parseDateFr(emission);
  const delaiJours = delai.trim() === '' ? null : Number(delai);
  const echeance = emissionIso && delaiJours != null && delaiJours >= 0 ? computeDateEcheance(emissionIso, delaiJours) : null;

  const errors = {
    bailleur: !bailleur.trim() ? 'Choisissez le bailleur' : null,
    numero: !numero.trim() ? 'Numéro obligatoire' : null,
    ville: !ville.trim() ? 'Ville obligatoire (sert au tri par secteur)' : null,
    objet: !objet.trim() ? "Objet de l'intervention obligatoire" : null,
    emission: !emissionIso ? 'Date invalide (jj/mm/aaaa)' : null,
    delai: delai.trim() !== '' && !(Number.isInteger(delaiJours) && (delaiJours ?? -1) >= 0) ? 'Nombre de jours' : null,
    rdv: avecRdv === 'oui' && !rdvSlot(rdv) ? 'Date de rendez-vous invalide' : null,
  };
  const show = (k: keyof typeof errors) => (tried ? errors[k] : null);

  function pickBailleur(nom: string, d: number) {
    setAutreBailleur(false);
    setBailleur(nom);
    if (!delai) setDelai(String(d));
  }

  async function save() {
    setTried(true);
    const first = Object.values(errors).find(Boolean);
    if (first) {
      notify('Bon incomplet', first);
      return;
    }
    setSaving(true);
    try {
      const existing = await findByNumeroBon(numero);
      if (existing) {
        notify('Bon déjà saisi', `Le bon ${existing.numeroBon} (${existing.bailleur}) existe déjà.`);
        return;
      }
      const slot = avecRdv === 'oui' ? rdvSlot(rdv) : null;
      await createWorkOrder({
        numeroBon: numero.trim(),
        bailleur: bailleur.trim(),
        residence: residence.trim(),
        adresse: { rue: rue.trim(), codePostal: codePostal.trim() || undefined, ville: ville.trim() },
        lieuType: lieu,
        locataire: lieu === 'logement_occupe' && locNom.trim() ? { nom: locNom.trim(), telephone: locTel.trim() || undefined } : null,
        objet: objet.trim(),
        dateEmission: emissionIso!,
        delaiJours,
        dateEcheance: echeance,
        status: slot ? 'planifie' : 'a_planifier',
        assignedTo: slot ? rdv.assignedTo : [],
        rdv: slot,
      });
      if (router.canGoBack()) router.back();
      else router.replace('/calendrier');
    } catch (e) {
      notify('Erreur', e instanceof Error ? e.message : "Le bon n'a pas pu être enregistré.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen keyboardAvoiding testID="saisie-bon">
      <SectionTitle title="Bailleur" />
      <View style={styles.wrapRow}>
        {BAILLEURS.map((b) => (
          <Chip key={b.nom} label={b.nom} selected={!autreBailleur && bailleur === b.nom} onPress={() => pickBailleur(b.nom, b.delai)} />
        ))}
        <Chip
          label="Autre"
          selected={autreBailleur}
          onPress={() => {
            setAutreBailleur(true);
            setBailleur('');
          }}
        />
      </View>
      {autreBailleur ? <TextField label="Nom du bailleur" value={bailleur} onChangeText={setBailleur} required /> : null}
      {show('bailleur') ? <Text style={{ color: colors.danger }}>{errors.bailleur}</Text> : null}

      <SectionTitle title="Bon de travaux" />
      <TextField label="N° du bon" value={numero} onChangeText={setNumero} required error={show('numero')} autoCapitalize="characters" />
      <TextField
        label="Objet de l'intervention"
        value={objet}
        onChangeText={setObjet}
        required
        multiline
        error={show('objet')}
        placeholder="Ex. : volet roulant chambre bloqué"
      />
      <View style={styles.row}>
        <TextField
          label="Émis le"
          value={emission}
          onChangeText={setEmission}
          placeholder="jj/mm/aaaa"
          keyboardType="numbers-and-punctuation"
          error={show('emission')}
          containerStyle={styles.flex}
        />
        <TextField
          label="Délai (jours)"
          value={delai}
          onChangeText={setDelai}
          keyboardType="number-pad"
          error={show('delai')}
          containerStyle={styles.flex}
        />
      </View>
      {echeance ? (
        <Text style={[styles.info, { color: colors.textSecondary }]}>À réaliser avant le {formatDateLongFr(echeance)}</Text>
      ) : null}

      <SectionTitle title="Lieu" />
      <TextField label="Résidence" value={residence} onChangeText={setResidence} placeholder="Ex. : Les Mimosas" />
      <TextField label="Adresse" value={rue} onChangeText={setRue} placeholder="N°, rue, bâtiment, appartement" />
      <View style={styles.row}>
        <TextField label="Code postal" value={codePostal} onChangeText={setCodePostal} keyboardType="number-pad" containerStyle={styles.cp} />
        <TextField label="Ville" value={ville} onChangeText={setVille} required error={show('ville')} containerStyle={styles.flex} />
      </View>
      <Label>Logement</Label>
      <SegmentedControl options={LIEUX} value={lieu} onChange={setLieu} accessibilityLabel="Type de lieu" />
      {lieu === 'logement_occupe' ? (
        <>
          <TextField label="Locataire" value={locNom} onChangeText={setLocNom} placeholder="Nom du locataire" />
          <TextField label="Téléphone du locataire" value={locTel} onChangeText={setLocTel} keyboardType="phone-pad" />
        </>
      ) : (
        <Text style={[styles.info, { color: colors.textSecondary }]}>Pas de locataire à prévenir.</Text>
      )}

      <SectionTitle title="Rendez-vous" />
      <SegmentedControl
        options={[
          { value: 'non', label: 'Plus tard' },
          { value: 'oui', label: 'Fixer maintenant' },
        ]}
        value={avecRdv}
        onChange={setAvecRdv}
        accessibilityLabel="Rendez-vous"
      />
      {avecRdv === 'oui' ? (
        <Card>
          <RdvPicker value={rdv} onChange={setRdv} ouvriers={role === 'ouvrier' ? [] : ouvriers} />
          {show('rdv') ? <Text style={{ color: colors.danger }}>{errors.rdv}</Text> : null}
        </Card>
      ) : (
        <Text style={[styles.info, { color: colors.textSecondary }]}>Le bon ira dans « À planifier ».</Text>
      )}

      <Button title="Enregistrer le bon" icon={Icons.check} onPress={save} loading={saving} fullWidth style={styles.save} testID="enregistrer-bon" />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  cp: { width: 130 },
  row: { flexDirection: 'row', gap: Spacing.two },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  info: { fontSize: Type.small, paddingHorizontal: Spacing.one },
  save: { marginTop: Spacing.three },
});
