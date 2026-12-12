/**
 * Documents : attestations, devis et factures.
 * Attestations et devis se créent depuis un rendez-vous de l'agenda (ou, pour un devis, une fiche de l'annuaire).
 */
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Text } from 'react-native';

import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Icons } from '@/components/ui/icon';
import { ListGroup, ListRow } from '@/components/ui/list-row';
import { Screen } from '@/components/ui/screen';
import { SearchField } from '@/components/ui/search-field';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { useAuth } from '@/hooks/use-auth';
import { useExpenses, useReports } from '@/hooks/use-collection';
import { useDesign } from '@/hooks/use-design';
import { normalizeSearch } from '@/lib/annuaire';
import { CATEGORIE_LABELS, dettesParOuvrier, montantDu, statutFacture } from '@/lib/factures';
import { todayIso } from '@/lib/dates';
import { showToast } from '@/lib/toast';
import { updateExpense } from '@/services/expenses';
import { formatDateShortFr, formatEuro } from '@/lib/format';
import { isEditorRole } from '@/lib/permissions';
import { Card } from '@/components/ui/card';
import { SectionTitle } from '@/components/ui/section-title';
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
          <Factures q={q} setQ={setQ} />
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


function Factures({ q, setQ }: { q: string; setQ: (v: string) => void }) {
  const { colors } = useDesign();
  const { user, role } = useAuth();
  const gestion = isEditorRole(role);
  const [qui, setQui] = useState<string | null>(null);
  // L'ouvrier ne voit que les siennes ; patron et secrétaires voient tout
  const { data: all } = useExpenses(gestion ? null : user?.uid, !!user);
  const dettes = useMemo(() => dettesParOuvrier(all ?? []), [all]);
  const list = useMemo(() => {
    const words = normalizeSearch(q).split(/\s+/).filter(Boolean);
    return (all ?? []).filter((e) => {
      if (qui && (e.authorId !== qui || !montantDu(e))) return false;
      if (!words.length) return true;
      const t = normalizeSearch(e.fournisseur, e.authorName, CATEGORIE_LABELS[e.categorie], e.numeroBon, e.notes);
      return words.every((w) => t.includes(w));
    });
  }, [all, q, qui]);
  const moi = dettes.find((d) => d.authorId === user?.uid);

  return (
    <>
      <Button title="Ajouter une facture" icon={Icons.camera} onPress={() => router.push('/facture/nouvelle')} testID="ajouter-facture" />
      {gestion ? (
        dettes.length ? (
          <Card testID="a-rembourser">
            <SectionTitle title="À rembourser aux ouvriers" />
            <ListGroup>
              {dettes.map((d, i) => (
                <ListRow
                  key={d.authorId}
                  icon={Icons.person}
                  title={`${d.nom} · ${formatEuro(d.total)}`}
                  subtitle={`${d.nombre} facture${d.nombre > 1 ? 's' : ''} payée${d.nombre > 1 ? 's' : ''} de sa poche${qui === d.authorId ? ' · affichées' : ''}`}
                  chevron
                  separator={i < dettes.length - 1}
                  onPress={() => setQui(qui === d.authorId ? null : d.authorId)}
                  testID={`dette-${d.authorId}`}
                />
              ))}
            </ListGroup>
            {qui && dettes.some((d) => d.authorId === qui) ? (
              <Button
                title={`Tout marquer remboursé (${formatEuro(dettes.find((d) => d.authorId === qui)!.total)})`}
                icon={Icons.check}
                onPress={async () => {
                  const aPayer = (all ?? []).filter((e) => e.authorId === qui && montantDu(e));
                  try {
                    await Promise.all(aPayer.map((e) => updateExpense(e.id, { status: 'rembourse', rembourseLe: todayIso(), rembourseParId: user?.uid })));
                    showToast('Remboursement enregistré');
                    setQui(null);
                  } catch {
                    showToast("Le remboursement n'a pas pu être enregistré.");
                  }
                }}
                testID="tout-rembourser"
              />
            ) : (
              <Text style={{ color: colors.textSecondary }}>Touchez un ouvrier pour voir ses factures et tout marquer remboursé.</Text>
            )}
          </Card>
        ) : null
      ) : moi ? (
        <Card testID="on-me-doit">
          <SectionTitle title={`On vous doit ${formatEuro(moi.total)}`} />
        </Card>
      ) : null}
      <SearchField value={q} onChangeText={setQ} placeholder="Fournisseur, ouvrier, type…" onClear={() => setQ('')} />
      {!all ? <ActivityIndicator /> : null}
      {all && !list.length ? <EmptyState icon={Icons.documents} title="Aucune facture" message="Scannez ou importez une facture fournisseur ou d'essence." /> : null}
      {list.length ? (
        <ListGroup>
          {list.map((e, i) => {
            const du = montantDu(e);
            return (
              <ListRow
                key={e.id}
                icon={e.categorie === 'carburant' ? Icons.navigate : Icons.documents}
                title={`${e.fournisseur} · ${formatEuro(e.montantTTC)}`}
                subtitle={[
                  formatDateShortFr(e.date),
                  CATEGORIE_LABELS[e.categorie],
                  gestion ? e.authorName : '',
                  du ? `À rembourser ${formatEuro(du)}` : statutFacture(e),
                ]
                  .filter(Boolean)
                  .join(' · ')}
                chevron
                separator={i < list.length - 1}
                onPress={() => router.push(`/facture/${e.id}`)}
                testID={`facture-${e.id}`}
              />
            );
          })}
        </ListGroup>
      ) : null}
    </>
  );
}
