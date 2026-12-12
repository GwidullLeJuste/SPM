/**
 * Documents : attestations, devis et factures.
 * Attestations et devis se créent depuis un rendez-vous de l'agenda (ou, pour un devis, une fiche de l'annuaire).
 */
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator } from 'react-native';

import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Icons } from '@/components/ui/icon';
import { ListGroup, ListRow } from '@/components/ui/list-row';
import { Screen } from '@/components/ui/screen';
import { SearchField } from '@/components/ui/search-field';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { useReports } from '@/hooks/use-collection';
import { useDesign } from '@/hooks/use-design';
import { normalizeSearch } from '@/lib/annuaire';
import { formatDateShortFr, formatEuro } from '@/lib/format';
import type { Report, ReportType } from '@/types/models';

type Onglet = ReportType | 'facture';

const STATUT: Record<Report['status'], string> = { brouillon: 'Brouillon', finalise: 'Validé', envoye: 'Envoyé' };

export default function Documents() {
  const { colors } = useDesign();
  const [onglet, setOnglet] = useState<Onglet>('attestation');
  const [q, setQ] = useState('');
  const { data: reports } = useReports(onglet === 'facture' ? { type: 'attestation' } : { type: onglet });

  const list = useMemo(() => {
    const words = normalizeSearch(q).split(/\s+/).filter(Boolean);
    return (reports ?? []).filter((r) => {
      if (!words.length) return true;
      const t = normalizeSearch(r.numeroBon, r.residence, r.adresse?.ville, r.adresse?.rue, r.locataire?.nom, r.bailleur, r.intervenant?.nom);
      return words.every((w) => t.includes(w));
    });
  }, [reports, q]);

  return (
      <Screen testID="documents">
        <SegmentedControl
          options={[
            { value: 'attestation', label: 'Attestations' },
            { value: 'devis', label: 'Devis' },
            { value: 'facture', label: 'Factures' },
          ]}
          value={onglet}
          onChange={setOnglet}
          testID="onglet-documents"
        />
        {onglet === 'facture' ? (
          <EmptyState icon={Icons.camera} title="Factures" message="Scanner une facture fournisseur ou d'essence : prochaine étape." />
        ) : (
          <>
            <Button
              title={onglet === 'devis' ? 'Nouveau devis' : 'Nouvelle attestation'}
              icon={Icons.add}
              onPress={() => router.push({ pathname: '/document/nouveau', params: { type: onglet } })}
              testID="nouveau-document-btn"
            />
            <SearchField value={q} onChangeText={setQ} placeholder="Locataire, résidence, n° de bon…" onClear={() => setQ('')} />
            {!reports ? <ActivityIndicator color={colors.primary} /> : null}
            {reports && !list.length ? (
              <EmptyState
                icon={Icons.documents}
                title={onglet === 'devis' ? 'Aucun devis' : 'Aucune attestation'}
                message={q ? 'Aucun résultat pour cette recherche.' : 'Créez-en une depuis un rendez-vous de l’agenda.'}
              />
            ) : null}
            {list.length ? (
              <ListGroup>
                {list.map((r, i) => (
                  <ListRow
                    key={r.id}
                    icon={r.type === 'devis' ? Icons.pdf : Icons.documents}
                    title={r.locataire?.nom || r.residence || r.adresse?.rue || 'Sans nom'}
                    subtitle={[
                      formatDateShortFr(r.dateIntervention),
                      r.numeroBon ? `BT ${r.numeroBon}` : '',
                      r.residence && r.locataire?.nom ? r.residence : '',
                      r.type === 'devis' && r.totalHT ? `${formatEuro(r.totalHT)} HT` : r.intervenant?.nom ?? '',
                      STATUT[r.status],
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                    chevron
                    separator={i < list.length - 1}
                    onPress={() => router.push(`/document/${r.id}`)}
                    testID={`doc-${r.id}`}
                  />
                ))}
              </ListGroup>
            ) : null}
          </>
        )}
      </Screen>
  );
}

