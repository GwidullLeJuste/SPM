/**
 * Journée sur une grille horaire : une ligne par heure, chaque rendez-vous à son heure,
 * hauteur selon la durée, bulle pleine à la couleur donnée par l'agenda (intervenant, ou
 * état : rouge non faisable, gris brouillon, moitié rose / moitié verte quand l'attestation /
 * le devis est fait, bleu de base).
 * Texte jamais sous 15 px : un bloc court montre moins de choses (heure + locataire) au lieu de les couper ;
 * l'état est une pastille à icône (avec son libellé pour les lecteurs d'écran).
 * Rendez-vous simultanés côte à côte, sans descendre sous une largeur lisible : au-delà, un bloc « +N » les liste.
 * Aujourd'hui : heure en cours surlignée, trait rouge avec l'heure exacte, rendez-vous en cours
 * encadrés, rendez-vous passés estompés ; un appui sur une heure libre propose d'y planifier un bon.
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { Icon, Icons } from "@/components/ui/icon";
import { MoitieBiais } from "@/components/ui/moitie-biais";
import { ListGroup, ListRow } from "@/components/ui/list-row";
import { PressableScale } from "@/components/ui/pressable-scale";
import { Sheet } from "@/components/ui/sheet";
import { MAX_BULLES_FLOUES, verreRdv } from "@/components/ui/verre-rdv";
import { Motion, Radius, Spacing, teinteDouce, Type } from "@/constants/theme";
import { BulleBailleur } from "@/components/bulle-bailleur";
import { useDesign } from "@/hooks/use-design";
import { formatTime } from "@/lib/format";
import { COULEUR_URGENCE, texteSur } from "@/lib/technicien";
import {
  limiterColonnes,
  placer,
  plageHeures,
  type Paquet,
} from "@/lib/timeline";

/** Hauteur d'une heure (px) */
const HEURE_PX = 80;
const GOUTTIERE = 54;
/** Largeur minimale d'un rendez-vous côte à côte (px) : en dessous, on regroupe en « +N » */
const LARGEUR_MIN = 120;
/** Hauteur d'une ligne de texte de 15 px (px) */
const LIGNE = 20;

/** Un rendez-vous de la grille : bon planifié ou événement sans bon. */
export type TimelineItem = {
  id: string;
  start: number;
  end: number;
  color: string;
  /** Ce qu'on lit en premier : locataire (ou lieu), titre d'un événement */
  title: string;
  sub: string;
  who: string;
  /** Événement sans bon */
  libre?: boolean;
  /** Bailleur du bon : son logo à côté de l'heure */
  bailleur?: string;
  /** Intervenant (photo ou initiale), juste à côté du logo du bailleur */
  intervenant?: ReactNode;
  /** Matériel commandé pour ce rendez-vous : non faisable (rouge), à récupérer (surligné), prêt */
  materiel?: {
    ton: "danger" | "warning" | "success";
    court: string;
    nonFaisable?: boolean;
  };
  /** État du rendez-vous (« Attestation faite », « Devis en brouillon »…), sinon celui du matériel */
  etiquette?: string;
  /** Icône de l'état : document fait ou en brouillon */
  icone?: "fait" | "brouillon";
  /** Sa couleur dit déjà son état : ne pas l'estomper une fois passé */
  garderVif?: boolean;
  /** Attestation ou devis fait : couleur de l'état sur la moitié de la bulle (coupée en biais) */
  moitie?: string;
  /** Bon en urgence : cadre rouge et éclair, quelle que soit la couleur de la bulle */
  urgence?: boolean;
  onPress: () => void;
};

type DayTimelineProps = {
  /** Jour affiché (aaaa-mm-jj) */
  day: string;
  isToday: boolean;
  items: TimelineItem[];
  /** Appui sur une heure libre (« 14:00 ») */
  onPressHour?: (time: string) => void;
};

/** Icône de la pastille d'état d'un rendez-vous, et son libellé */
function etatDe(it: TimelineItem) {
  if (it.etiquette)
    return {
      icone: it.icone === "brouillon" ? Icons.brouillon : Icons.check,
      label: it.etiquette,
    };
  if (it.materiel)
    return {
      icone: it.materiel.nonFaisable ? Icons.warning : Icons.commander,
      label: it.materiel.court,
    };
  return null;
}

export function DayTimeline({
  day,
  isToday,
  items,
  onPressHour,
}: DayTimelineProps) {
  const { colors, isGlass, scheme } = useDesign();
  const jour0 = useMemo(() => new Date(`${day}T00:00:00`).getTime(), [day]);
  const creneaux = useMemo(
    () => items.map((it) => ({ id: it.id, start: it.start, end: it.end })),
    [items],
  );
  const { debut, fin } = plageHeures(creneaux, jour0);
  const [largeur, setLargeur] = useState(0);
  // Avant la mesure : deux colonnes, comme sur un téléphone
  const maxColonnes = largeur
    ? Math.max(1, Math.floor(largeur / LARGEUR_MIN))
    : 2;
  const { places, paquets } = useMemo(
    () => limiterColonnes(placer(creneaux, jour0, debut), maxColonnes),
    [creneaux, jour0, debut, maxColonnes],
  );
  const parId = useMemo(() => new Map(items.map((it) => [it.id, it])), [items]);
  const [paquetOuvert, setPaquetOuvert] = useState<Paquet | null>(null);
  /** Rendez-vous choisi dans la liste « +N » : ouvert une fois la liste fermée (deux fenêtres à la fois bloquent iOS) */
  const [aOuvrir, setAOuvrir] = useState<TimelineItem | null>(null);
  useEffect(() => {
    if (paquetOuvert || !aOuvrir) return;
    const t = setTimeout(
      () => {
        setAOuvrir(null);
        aOuvrir.onPress();
      },
      Platform.OS === "web" ? 0 : Motion.duration.normal,
    );
    return () => clearTimeout(t);
  }, [paquetOuvert, aOuvrir]);

  const [maintenant, setMaintenant] = useState(() => Date.now());
  useEffect(() => {
    if (!isToday) return;
    const t = setInterval(() => setMaintenant(Date.now()), 60_000);
    return () => clearInterval(t);
  }, [isToday]);
  const minMaintenant = (maintenant - jour0) / 60_000 - debut * 60;
  const heures = Array.from({ length: fin - debut }, (_, i) => debut + i);
  const heureCourante = isToday ? new Date(maintenant).getHours() : -1;
  const px = (min: number) => (min / 60) * HEURE_PX;

  return (
    <View
      style={[styles.grille, { height: heures.length * HEURE_PX }]}
      testID="grille-jour"
    >
      {heures.map((h, i) => {
        const label = `${String(h).padStart(2, "0")}:00`;
        const courante = h === heureCourante;
        // L'heure exacte (trait rouge) s'affiche à moins de 25 min : on cache « 09:00 » dessous
        const cachee =
          isToday &&
          minMaintenant >= 0 &&
          Math.abs(minMaintenant - i * 60) < 25;
        return (
          <Pressable
            key={h}
            onPress={onPressHour ? () => onPressHour(label) : undefined}
            accessibilityRole={onPressHour ? "button" : undefined}
            accessibilityLabel={
              onPressHour ? `Planifier un bon à ${h} heures` : undefined
            }
            testID={`heure-${h}`}
            style={({ pressed }) => [
              styles.heure,
              {
                top: i * HEURE_PX,
                height: HEURE_PX,
                borderTopColor: colors.separator,
              },
              courante
                ? {
                    backgroundColor: isGlass
                      ? `${colors.danger}2E`
                      : colors.dangerSoft,
                  }
                : null,
              pressed && onPressHour
                ? { backgroundColor: colors.backgroundSelected }
                : null,
            ]}
          >
            <Text
              style={[
                styles.heureTexte,
                { color: colors.textSecondary },
                courante && { color: colors.danger, fontWeight: "800" },
                cachee && styles.invisible,
              ]}
            >
              {label}
            </Text>
            <View
              style={[
                styles.demi,
                {
                  top: HEURE_PX / 2,
                  left: GOUTTIERE,
                  borderTopColor: colors.separator,
                },
              ]}
            />
          </Pressable>
        );
      })}

      <View
        pointerEvents="box-none"
        style={[styles.zone, { left: GOUTTIERE }]}
        onLayout={(e) => setLargeur(e.nativeEvent.layout.width)}
      >
        {places.map((p) => {
          const it = parId.get(p.id)!;
          // Verre : teinte de la couleur, flou derrière (sauf journée trop chargée)
          const verre = isGlass
            ? verreRdv(it.color, {
                scheme,
                colors,
                flou: places.length <= MAX_BULLES_FLOUES,
              })
            : null;
          const fond = verre?.vu ?? it.color;
          const texte = verre?.texte ?? texteSur(fond);
          const hauteur = Math.max(px(p.dureeMin) - 3, 30);
          // Lignes de texte qui tiennent dans le bloc
          const lignes = Math.max(1, Math.floor((hauteur - 10) / LIGNE));
          const enCours =
            isToday && it.start <= maintenant && maintenant < it.end;
          const passe = isToday && it.end <= maintenant;
          const etat = etatDe(it);
          const pastilleEtat = etat ? (
            <View
              style={[styles.pastille, { backgroundColor: texte }]}
              testID={`rdv-etat-${it.id}`}
            >
              <Icon name={etat.icone} size={13} color={fond} />
            </View>
          ) : null;
          const pastille =
            it.urgence ||
            pastilleEtat ||
            it.bailleur?.trim() ||
            it.intervenant ? (
              <View style={styles.pastilles}>
                {it.bailleur?.trim() ? (
                  <BulleBailleur
                    bailleur={it.bailleur}
                    size={20}
                    testID={`rdv-bailleur-${it.id}`}
                  />
                ) : null}
                {it.intervenant}
                {it.urgence ? (
                  <View
                    style={[
                      styles.pastille,
                      { backgroundColor: COULEUR_URGENCE },
                    ]}
                    testID={`rdv-urgence-${it.id}`}
                  >
                    <Icon
                      name={Icons.urgent}
                      size={13}
                      color={texteSur(COULEUR_URGENCE)}
                    />
                  </View>
                ) : null}
                {pastilleEtat}
              </View>
            ) : null;
          const lignesSub = Math.max(0, lignes - 2 - (it.who ? 1 : 0));
          return (
            <PressableScale
              key={p.id}
              onPress={it.onPress}
              testID={enCours ? `rdv-en-cours-${it.id}` : `rdv-${it.id}`}
              accessibilityRole="button"
              accessibilityLabel={`${enCours ? "En ce moment, " : ""}${formatTime(it.start)} à ${formatTime(it.end)}, ${it.libre ? "événement, " : ""}${it.title}${it.sub ? `, ${it.sub}` : ""}${it.who ? `, ${it.who}` : ""}${it.etiquette ? `, ${it.etiquette}` : ""}${it.materiel ? `, ${it.materiel.court}` : ""}`}
              style={({ hovered }) => [
                styles.rdv,
                hovered ? { opacity: 0.85 } : null,
                {
                  top: px(p.debutMin) + 1,
                  height: hauteur,
                  left: `${(p.colonne / p.colonnes) * 100}%`,
                  width: `${100 / p.colonnes}%`,
                },
                verre?.style ?? { backgroundColor: fond },
                // Rendez-vous passé et fait : estompé
                passe && !it.garderVif ? { opacity: 0.55 } : null,
                it.urgence
                  ? [styles.rdvUrgence, { borderColor: COULEUR_URGENCE }]
                  : enCours
                    ? [styles.rdvEnCours, { borderColor: colors.text }]
                    : null,
              ]}
            >
              {verre?.calques}
              {it.moitie ? (
                <MoitieBiais
                  couleur={verre ? verre.moitie(it.moitie) : it.moitie}
                />
              ) : null}
              {lignes <= 1 ? (
                // Bloc court : l'heure et le locataire, rien d'autre
                <View style={styles.ligne}>
                  <Text
                    style={[styles.rdvTexte, styles.flex, { color: texte }]}
                    numberOfLines={1}
                  >
                    <Text style={styles.heureRdv}>{formatTime(it.start)}</Text>{" "}
                    {it.title}
                  </Text>
                  {pastille}
                </View>
              ) : (
                <>
                  <View style={styles.ligne}>
                    <Text
                      style={[
                        styles.rdvTexte,
                        styles.heureRdv,
                        styles.flex,
                        { color: texte },
                      ]}
                      numberOfLines={1}
                    >
                      {formatTime(it.start)}–{formatTime(it.end)}
                    </Text>
                    {pastille}
                  </View>
                  <Text
                    style={[styles.rdvTitre, { color: texte }]}
                    numberOfLines={lignes >= 5 ? 2 : 1}
                  >
                    {it.title}
                  </Text>
                  {lignesSub > 0 && it.sub ? (
                    <Text
                      style={[styles.rdvTexte, { color: texte }]}
                      numberOfLines={lignesSub >= 3 ? 2 : 1}
                    >
                      {it.sub}
                    </Text>
                  ) : null}
                  {lignes >= 4 && it.who ? (
                    <Text
                      style={[styles.rdvTexte, styles.qui, { color: texte }]}
                      numberOfLines={1}
                    >
                      {it.who}
                    </Text>
                  ) : null}
                </>
              )}
            </PressableScale>
          );
        })}

        {paquets.map((pq) => {
          const hauteur = Math.max(px(pq.dureeMin) - 3, 30);
          const liste = pq.ids.map((id) => parId.get(id)!);
          return (
            <PressableScale
              key={pq.ids.join("|")}
              onPress={() => setPaquetOuvert(pq)}
              testID={`rdv-paquet-${pq.ids[0]}`}
              accessibilityRole="button"
              accessibilityLabel={`${pq.ids.length} rendez-vous en même temps : ${liste.map((it) => `${formatTime(it.start)} ${it.title}`).join(", ")}. Voir la liste`}
              style={({ hovered }) => [
                styles.rdv,
                styles.paquet,
                {
                  top: px(pq.debutMin) + 1,
                  height: hauteur,
                  left: `${(pq.colonne / pq.colonnes) * 100}%`,
                  width: `${100 / pq.colonnes}%`,
                  // Pas de gris plein : le gris veut dire « brouillon » dans l'agenda
                  backgroundColor: isGlass
                    ? teinteDouce(colors.textSecondary, scheme, false)
                        .backgroundColor
                    : colors.card,
                  borderColor: colors.textSecondary,
                },
                hovered ? { opacity: 0.85 } : null,
              ]}
            >
              {/* Couleurs des rendez-vous regroupés */}
              <View style={styles.ligne}>
                <Text style={[styles.plus, { color: colors.text }]}>
                  +{pq.ids.length}
                </Text>
                <View style={styles.points}>
                  {liste.slice(0, 4).map((it) => (
                    <View
                      key={it.id}
                      style={[styles.point, { backgroundColor: it.color }]}
                    />
                  ))}
                </View>
              </View>
              {hauteur >= 50 ? (
                <Text
                  style={[styles.rdvTexte, { color: colors.textSecondary }]}
                  numberOfLines={1}
                >
                  rendez-vous
                </Text>
              ) : null}
            </PressableScale>
          );
        })}
      </View>

      {isToday && minMaintenant >= 0 && minMaintenant <= heures.length * 60 ? (
        <View
          pointerEvents="none"
          style={[styles.maintenant, { top: px(minMaintenant), left: 0 }]}
          testID="maintenant"
        >
          <Text
            style={[
              styles.heureMaintenant,
              isGlass
                ? {
                    ...teinteDouce(colors.danger, scheme),
                    color: colors.danger,
                  }
                : { backgroundColor: colors.danger, color: colors.onPrimary },
            ]}
          >
            {formatTime(maintenant)}
          </Text>
          <View
            style={[styles.pointMaintenant, { backgroundColor: colors.danger }]}
          />
          <View
            style={[styles.traitMaintenant, { backgroundColor: colors.danger }]}
          />
        </View>
      ) : null}

      {/* Rendez-vous regroupés en « +N » : la liste, un appui ouvre le rendez-vous */}
      <Sheet
        visible={paquetOuvert !== null}
        onClose={() => setPaquetOuvert(null)}
        title={paquetOuvert ? `${paquetOuvert.ids.length} rendez-vous` : ""}
      >
        <ListGroup>
          {(paquetOuvert?.ids ?? []).map((id) => {
            const it = parId.get(id);
            if (!it) return null;
            const etat = etatDe(it);
            return (
              <ListRow
                key={id}
                title={`${formatTime(it.start)}–${formatTime(it.end)} · ${it.title}`}
                subtitle={[it.sub, it.who, etat?.label]
                  .filter(Boolean)
                  .join(" · ")}
                left={
                  it.bailleur?.trim() ? (
                    <BulleBailleur bailleur={it.bailleur} size={28} />
                  ) : (
                    <View
                      style={[styles.carre, { backgroundColor: it.color }]}
                    />
                  )
                }
                onPress={() => {
                  setAOuvrir(it);
                  setPaquetOuvert(null);
                }}
                testID={`paquet-rdv-${id}`}
              />
            );
          })}
        </ListGroup>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  grille: { position: "relative", width: "100%" },
  heure: {
    position: "absolute",
    left: 0,
    right: 0,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  heureTexte: {
    width: GOUTTIERE - 8,
    fontSize: Type.small,
    fontWeight: "600",
    marginTop: -9,
    textAlign: "right",
    fontVariant: ["tabular-nums"],
  },
  demi: {
    position: "absolute",
    right: 0,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderStyle: "dashed",
    opacity: 0.6,
  },
  zone: { position: "absolute", top: 0, bottom: 0, right: 0 },
  rdv: {
    position: "absolute",
    borderRadius: Radius.small,
    paddingHorizontal: Spacing.two,
    paddingVertical: 3,
    overflow: "hidden",
    marginRight: 2,
  },
  ligne: { flexDirection: "row", alignItems: "center", gap: 4 },
  flex: { flex: 1, minWidth: 0 },
  rdvTexte: { fontSize: Type.small, lineHeight: LIGNE },
  invisible: { opacity: 0 },
  heureRdv: { fontWeight: "800", fontVariant: ["tabular-nums"] },
  rdvTitre: { fontSize: Type.body, lineHeight: 22, fontWeight: "700" },
  qui: { fontWeight: "800" },
  pastille: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  paquet: {
    borderWidth: 1.5,
    borderStyle: "dashed",
    justifyContent: "center",
  },
  plus: {
    fontSize: Type.body,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  points: { flexDirection: "row", gap: 3, flexShrink: 1, overflow: "hidden" },
  point: { width: 10, height: 10, borderRadius: 5 },
  carre: { width: 16, height: 16, borderRadius: 4 },
  maintenant: {
    position: "absolute",
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    marginTop: -10,
    zIndex: 2,
  },
  heureMaintenant: {
    width: GOUTTIERE - 6,
    textAlign: "center",
    fontSize: Type.small,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
    borderRadius: Radius.pill,
    paddingVertical: 2,
    overflow: "hidden",
  },
  pointMaintenant: { width: 12, height: 12, borderRadius: 6 },
  traitMaintenant: { flex: 1, height: 3 },
  rdvEnCours: { borderWidth: 2.5, zIndex: 1 },
  rdvUrgence: { borderWidth: 3, zIndex: 1 },
  pastilles: { flexDirection: "row", gap: 3 },
});
