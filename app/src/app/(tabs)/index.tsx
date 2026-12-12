/**
 * Accueil : résumé du jour, bons en retard regroupés par ville (secteur),
 * échéances proches, rendez-vous du jour et bons à planifier.
 * Un ouvrier ne voit que les bons qui lui sont attribués.
 */
import { Redirect, router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { EmptyState } from '@/components/ui/empty-state';
import { Icons } from '@/components/ui/icon';
import { ListGroup, ListRow } from '@/components/ui/list-row';
import { LoadingView } from '@/components/ui/loading-view';
import { Screen } from '@/components/ui/screen';
import { SectionTitle } from '@/components/ui/section-title';
import { Sheet } from '@/components/ui/sheet';
import { Spacing, Type } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useOpenWorkOrders, useUsers } from '@/hooks/use-collection';
import { useDesign } from '@/hooks/use-design';
import { useIsDesktop } from '@/hooks/use-layout-format';
import { bonRef, locataireLabel, objetCourt } from '@/lib/bonLabels';
import { daysLate, daysUntilDue, isOverdue, toIsoDate } from '@/lib/dates';
import { formatDateLongFr, formatTime } from '@/lib/format';
import { dueSoon, groupOverdueByCity } from '@/lib/overdue';
import type { AppUser, WorkOrder } from '@/types/models';
import { AvatarTech } from '@/components/avatar-tech';

const LISTE_TITRE = { retard: 'Bons en retard', jour: 'Rendez-vous du jour', planifier: 'Bons à planifier' } as const;

function openBon(id: string) {
  router.push({ pathname: '/bon/[id]', params: { id } });
}

/** « Résidence · rue » ou l'adresse seule. */
/** « Résidence · Ville » */
function lieu(wo: WorkOrder): string {
  return [wo.residence, wo.adresse?.ville].filter(Boolean).join(' · ');
}

/** « Locataire · BT 2026 130400 » */
function bonTitle(wo: WorkOrder): string {
  return `${locataireLabel(wo)} · ${bonRef(wo)}`;
}

/** « Objet court » puis « Résidence · Ville » */
function bonSub(wo: WorkOrder, extra = ''): string {
  return `${objetCourt(wo.objet)}\n${lieu(wo)}${extra}`;
}

function names(wo: WorkOrder, users: Map<string, AppUser>): string {
  return wo.assignedTo
    .map((uid) => users.get(uid)?.displayName.split(' ')[0])
    .filter(Boolean)
    .join(', ');
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n > 1 ? 's' : ''}`;
}

function Stat({ label, value, tone, onPress, testID }: { label: string; value: number; tone: 'danger' | 'primary' | 'warning'; onPress: () => void; testID?: string }) {
  const { colors } = useDesign();
  return (
    <Card style={styles.stat} accent={value > 0 ? tone : undefined} onPress={onPress} accessibilityLabel={`${label} : ${value} bon${value > 1 ? 's' : ''}, voir la liste`} testID={testID}>
      <Text style={[styles.statValue, { color: value > 0 ? colors[tone] : colors.text }]}>{value}</Text>
      <Text style={[styles.statLabel, { color: colors.textSecondary }]} numberOfLines={1}>
        {label}
      </Text>
    </Card>
  );
}

/** Accueil réservé aux admins : ouvriers et secrétaires arrivent sur l'Agenda. */
export default function AccueilScreen() {
  const { isAdmin, role } = useAuth();
  // Page Accueil : patron et secrétaires ; les ouvriers arrivent sur l'agenda
  return isAdmin || role === 'secretaire' ? <AccueilAdmin /> : <Redirect href="/calendrier" />;
}

function AccueilAdmin() {
  const { user, role } = useAuth();
  const { colors } = useDesign();
  const desktop = useIsDesktop();
  const { data, loading, error } = useOpenWorkOrders();
  const { data: userList } = useUsers(role !== 'ouvrier');
  const [ville, setVille] = useState<string | null>(null);
  const [liste, setListe] = useState<'retard' | 'jour' | 'planifier' | null>(null);

  const today = new Date();
  const todayIso = toIsoDate(today);

  const users = useMemo(() => new Map((userList ?? []).map((u) => [u.uid, u])), [userList]);
  /** Équipe pour les pastilles de couleur (l'ouvrier ne lit que son propre profil) */
  const equipe = useMemo(() => (user && !users.has(user.uid) ? new Map(users).set(user.uid, user) : users), [users, user]);
  const pastille = (wo: WorkOrder) => <AvatarTech assignedTo={wo.assignedTo} users={equipe} testID={`tech-${wo.id}`} />;

  const mine = useMemo(() => {
    const all = data ?? [];
    if (role !== 'ouvrier' || !user) return all;
    return all.filter((wo) => wo.assignedTo.includes(user.uid));
  }, [data, role, user]);

  const overdueGroups = useMemo(() => groupOverdueByCity(mine, todayIso), [mine, todayIso]);
  const overdueCount = overdueGroups.reduce((n, g) => n + g.count, 0);
  const shownGroups = ville ? overdueGroups.filter((g) => g.key === ville) : overdueGroups;

  const todayRdv = useMemo(
    () =>
      mine
        .filter((wo) => wo.rdv && toIsoDate(wo.rdv.start) === todayIso)
        .sort((a, b) => (a.rdv?.start ?? 0) - (b.rdv?.start ?? 0)),
    [mine, todayIso],
  );
  const soon = useMemo(() => dueSoon(mine, todayIso, 3), [mine, todayIso]);
  const toPlan = useMemo(
    () => mine.filter((wo) => wo.status === 'a_planifier' && !wo.rdv && !isOverdue(wo, todayIso)),
    [mine, todayIso],
  );

  const enRetard = mine.filter((wo) => isOverdue(wo, todayIso)).sort((a, b) => daysLate(b, todayIso) - daysLate(a, todayIso));
  const aPlanifier = mine.filter((w) => w.status === 'a_planifier');

  if (loading && !data) return <LoadingView message="Chargement des bons…" />;

  const firstName = user?.displayName?.split(' ')[0];
  const canCreate = role === 'admin' || role === 'secretaire' || role === 'ouvrier';

  return (
    <Screen testID="accueil">
      <View style={[styles.hello, desktop && styles.helloDesktop]}>
        <View style={styles.flex}>
          <Text style={[styles.helloTitle, { color: colors.text }]}>{firstName ? `Bonjour ${firstName}` : 'Bonjour'}</Text>
          <Text style={[styles.helloDate, { color: colors.textSecondary }]}>{formatDateLongFr(today)}</Text>
        </View>
        {canCreate ? (
          <Button
            title="Saisir un bon"
            icon={Icons.add}
            onPress={() => router.push('/bon/nouveau')}
            fullWidth={!desktop}
            testID="nouveau-bon"
          />
        ) : null}
      </View>

      {error ? (
        <Card accent="danger">
          <Text style={{ color: colors.danger, fontSize: Type.body }}>Impossible de charger les bons : {error.message}</Text>
        </Card>
      ) : null}

      <View style={styles.stats}>
        <Stat label="En retard" value={overdueCount} tone="danger" onPress={() => setListe('retard')} testID="stat-retard" />
        <Stat label="Du jour" value={todayRdv.length} tone="primary" onPress={() => setListe('jour')} testID="stat-jour" />
        <Stat label="À planifier" value={aPlanifier.length} tone="warning" onPress={() => setListe('planifier')} testID="stat-planifier" />
      </View>

      <Sheet visible={liste !== null} onClose={() => setListe(null)} title={liste ? LISTE_TITRE[liste] : ''}>
        {liste ? (
          (() => {
            const bons = liste === 'retard' ? enRetard : liste === 'jour' ? todayRdv : aPlanifier;
            if (!bons.length) return <Text style={{ color: colors.textSecondary }}>Aucun bon.</Text>;
            return (
              <ListGroup>
                {bons.map((wo, i) => (
                  <ListRow
                    key={wo.id}
                    left={pastille(wo)}
                    icon={Icons.documents}
                    iconTone={liste === 'retard' ? 'danger' : liste === 'jour' ? 'primary' : 'warning'}
                    title={bonTitle(wo)}
                    subtitle={`${[
                      liste === 'retard' ? `${daysLate(wo, todayIso)} j de retard` : '',
                      liste === 'jour' && wo.rdv ? formatTime(wo.rdv.start) : '',
                      objetCourt(wo.objet),
                    ]
                      .filter(Boolean)
                      .join(' · ')}\n${[lieu(wo), names(wo, users)].filter(Boolean).join(' · ')}`}
                    chevron
                    separator={i < bons.length - 1}
                    onPress={() => {
                      setListe(null);
                      openBon(wo.id);
                    }}
                    testID={`liste-${wo.id}`}
                  />
                ))}
              </ListGroup>
            );
          })()
        ) : null}
      </Sheet>

      {/* ---------- En retard, par ville ---------- */}
      <SectionTitle title="En retard" count={overdueCount} tone={overdueCount ? 'danger' : 'neutral'} />
      {overdueCount === 0 ? (
        <Card>
          <ListRow icon={Icons.success} iconTone="success" title="Aucun bon en retard" subtitle="Tous les délais d'exécution sont tenus." />
        </Card>
      ) : (
        <>
          {overdueGroups.length > 1 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              <Chip label="Toutes" selected={ville === null} onPress={() => setVille(null)} count={overdueCount} tone="danger" />
              {overdueGroups.map((g) => (
                <Chip
                  key={g.key}
                  label={g.ville}
                  count={g.count}
                  tone="danger"
                  selected={ville === g.key}
                  onPress={() => setVille(ville === g.key ? null : g.key)}
                />
              ))}
            </ScrollView>
          ) : null}
          {shownGroups.map((g) => (
            <View key={g.key} style={styles.group}>
              <Text style={[styles.city, { color: colors.textSecondary }]} accessibilityRole="header">
                {g.ville.toUpperCase()} · {plural(g.count, 'bon')}
              </Text>
              <ListGroup>
                {g.items.map((wo) => (
                  <ListRow
                    key={wo.id}
                    left={pastille(wo)}
                    title={bonTitle(wo)}
                    subtitle={bonSub(wo)}
                    right={<Badge label={desktop ? `${daysLate(wo, todayIso)} j de retard` : `+${daysLate(wo, todayIso)} j`} tone="danger" />}
                    accessibilityLabel={`${bonTitle(wo)}, ${objetCourt(wo.objet)}, ${daysLate(wo, todayIso)} jours de retard`}
                    onPress={() => openBon(wo.id)}
                    testID={`retard-${wo.id}`}
                  />
                ))}
              </ListGroup>
            </View>
          ))}
        </>
      )}

      {/* ---------- Aujourd'hui ---------- */}
      <SectionTitle
        title="Rendez-vous du jour"
        count={todayRdv.length}
        tone="primary"
        actionLabel="Agenda"
        onAction={() => router.push('/calendrier')}
      />
      {todayRdv.length === 0 ? (
        <Card>
          <ListRow icon={Icons.calendar} title="Aucun rendez-vous aujourd'hui" />
        </Card>
      ) : (
        <ListGroup>
          {todayRdv.map((wo) => {
            const who = role === 'ouvrier' ? '' : names(wo, users);
            return (
              <ListRow
                key={wo.id}
                left={pastille(wo)}
                icon={Icons.calendar}
                title={`${formatTime(wo.rdv!.start)} · ${bonTitle(wo)}`}
                subtitle={bonSub(wo, who ? `\n${who}` : '')}
                onPress={() => openBon(wo.id)}
              />
            );
          })}
        </ListGroup>
      )}

      {/* ---------- Échéance proche ---------- */}
      {soon.length > 0 ? (
        <>
          <SectionTitle title="Échéance dans 3 jours" count={soon.length} tone="warning" />
          <ListGroup>
            {soon.map((wo) => {
              const d = daysUntilDue(wo, todayIso) ?? 0;
              return (
                <ListRow
                  key={wo.id}
                  left={pastille(wo)}
                  icon={Icons.warning}
                  iconTone="warning"
                  title={bonTitle(wo)}
                  subtitle={bonSub(wo, wo.rdv ? ' · RDV pris' : ' · pas de RDV')}
                  right={<Badge label={d === 0 ? "Aujourd'hui" : d === 1 ? 'Demain' : `Dans ${d} j`} tone="warning" />}
                  onPress={() => openBon(wo.id)}
                />
              );
            })}
          </ListGroup>
        </>
      ) : null}

      {/* ---------- À planifier ---------- */}
      <SectionTitle title="À planifier" count={toPlan.length} />
      {toPlan.length === 0 ? (
        mine.length === 0 ? (
          <EmptyState title="Aucun bon en cours" message="Ajoutez un bon de travaux reçu d'un bailleur pour commencer." />
        ) : (
          <Card>
            <ListRow icon={Icons.success} iconTone="success" title="Tous les bons ont un rendez-vous" />
          </Card>
        )
      ) : (
        <ListGroup>
          {toPlan.map((wo) => (
            <ListRow
              key={wo.id}
              left={pastille(wo)}
              title={bonTitle(wo)}
              subtitle={bonSub(wo)}
              onPress={() => openBon(wo.id)}
            />
          ))}
        </ListGroup>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hello: { gap: Spacing.three },
  helloDesktop: { flexDirection: 'row', alignItems: 'center' },
  helloTitle: { fontSize: Type.title, fontWeight: '700' },
  helloDate: { fontSize: Type.body, marginTop: Spacing.one, textTransform: 'capitalize' },
  stats: { flexDirection: 'row', gap: Spacing.two },
  stat: { flex: 1, paddingVertical: Spacing.three, alignItems: 'center' },
  statValue: { fontSize: Type.title, fontWeight: '700' },
  statLabel: { fontSize: Type.caption, marginTop: Spacing.one },
  chips: { gap: Spacing.two, paddingHorizontal: Spacing.one },
  group: { gap: Spacing.two },
  city: { fontSize: Type.caption, fontWeight: '700', letterSpacing: 0.6, paddingHorizontal: Spacing.one, marginTop: Spacing.one },
});
