/**
 * Ligne d'un document (attestation, devis) dans la rubrique Documents de l’onglet Documents.
 * Téléphone : locataire et lieu en gros, technicien et date dessous.
 * Ordinateur : colonnes (locataire, lieu, technicien, date, n° de bon), comme un tableau.
 * Mode « sélection » : une case à cocher à gauche ; toucher la ligne coche ou décoche.
 */
import { statutDocumentDe } from "@/lib/statut-visuel";
import { router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

import { ActionsDocument } from "@/components/actions-document";
import { AvatarTech } from "@/components/avatar-tech";
import { AvecBailleur } from "@/components/bulle-bailleur";
import { Icon, Icons } from "@/components/ui/icon";
import { LigneCarte } from "@/components/ligne-bon";
import { PressableScale } from "@/components/ui/pressable-scale";
import { MinTouchSize, Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";
import { objetCourt } from "@/lib/bonLabels";
import { lieuDocument, titreDocument } from "@/lib/documents-envoi";
import {
  formatDateCourteFr,
  formatDateShortFr,
  formatEuro,
} from "@/lib/format";
import type { AppUser, Report } from "@/types/models";

type Personne = Pick<AppUser, "uid" | "displayName" | "color">;

/** « BT 123 », sans doubler le préfixe quand le n° commence déjà par BT. */
const libelleBon = (n: string) =>
  !n.trim() ? "Sans n°" : /^bt\b/i.test(n.trim()) ? n.trim() : `BT ${n.trim()}`;

type SelectionLigne = {
  coche: boolean;
  onBasculer: () => void;
  /** Pendant l'enregistrement : on ne peut plus cocher ni décocher */
  desactive?: boolean;
};

type Props = {
  report: Report;
  equipe: ReadonlyMap<string, Personne>;
  /** Montant HT du devis visible (patron et secrétaires) */
  voirPrix: boolean;
  /** Disposition en colonnes (ordinateur) */
  colonnes: boolean;
  /** Présent en mode sélection */
  selection?: SelectionLigne;
  separator?: boolean;
};

/** Infos secondaires : technicien, date, n° de bon (et montant d'un devis). */
function infosSecondaires(r: Report, voirPrix: boolean): string[] {
  return [
    r.intervenant?.nom ?? "",
    formatDateShortFr(r.dateIntervention),
    r.numeroBon ? libelleBon(r.numeroBon) : "",
    r.revision ? `Modifié · v${r.revision.n}` : "",
    r.type === "devis" && r.totalHT && voirPrix
      ? `${formatEuro(r.totalHT)} HT`
      : "",
  ].filter(Boolean);
}

/**
 * Objet du document en une ligne courte : ce que propose le devis, ce qu'a réglé
 * l'attestation (objet, sinon les travaux proposés ou réalisés).
 */
export function objetDocument(r: Report): string {
  return objetCourt(r.objet?.trim() || r.travauxRealises, 80);
}

/** Infos grises après le n° : date, technicien, n° et montant du devis, révision. */
function infosCarte(r: Report, voirPrix: boolean): string {
  return [
    formatDateCourteFr(r.dateIntervention),
    r.type === "devis" && r.numeroDevis ? `Devis ${r.numeroDevis}` : "",
    r.type === "devis" && r.totalHT && voirPrix
      ? `${formatEuro(r.totalHT)} HT`
      : "",
    r.intervenant?.nom ?? "",
    r.revision ? `v${r.revision.n}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

export function DocumentLigne(props: Props) {
  return props.colonnes ? (
    <LigneColonnes {...props} />
  ) : (
    <LigneMobile {...props} />
  );
}

/** Case à cocher dessinée (26 px visibles ; la ligne entière est la zone tactile). */
function CaseACocher({ coche }: { coche: boolean }) {
  const { colors } = useDesign();
  return (
    <View
      style={[
        styles.case,
        coche
          ? { backgroundColor: colors.primary, borderColor: colors.primary }
          : { borderColor: colors.textSecondary },
      ]}
    >
      {coche ? (
        <Icon name={Icons.check} size={18} color={colors.onPrimary} />
      ) : null}
    </View>
  );
}

function Avatar({ report: r, equipe }: Pick<Props, "report" | "equipe">) {
  return (
    <AvecBailleur
      bailleur={r.bailleur}
      testID={`bailleur-${r.id}`}
      left={
        <AvatarTech
          assignedTo={r.intervenant?.uid ? [r.intervenant.uid] : []}
          users={equipe}
          testID={`tech-${r.id}`}
        />
      }
    />
  );
}

function LigneMobile({
  report: r,
  equipe,
  voirPrix,
  selection,
  separator,
}: Props) {
  const { colors, isGlass } = useDesign();
  const lieu = lieuDocument(r);
  const titre = [titreDocument(r), lieu].filter(Boolean).join(" · ");
  const infos = infosSecondaires(r, voirPrix).join(" · ");
  // Objet du devis ou de l'attestation sous le locataire, en couleur du texte
  const objet = objetDocument(r);
  const sousTitre = [objet, infos].filter(Boolean).join(", ");
  if (selection) {
    // Case à cocher : annoncée comme telle par VoiceOver / TalkBack (cochée ou non)
    return (
      <PressableScale
        onPress={selection.onBasculer}
        disabled={selection.desactive}
        pressedScale={0.985}
        accessibilityRole="checkbox"
        accessibilityState={{
          checked: selection.coche,
          disabled: !!selection.desactive,
        }}
        accessibilityLabel={`${titre}, ${sousTitre}`}
        style={({ pressed, hovered }) => [
          styles.ligneMobile,
          (pressed || hovered) && {
            backgroundColor: isGlass
              ? colors.glassStrong
              : colors.backgroundSelected,
          },
        ]}
        testID={`choix-${r.id}`}
      >
        <CaseACocher coche={selection.coche} />
        <View style={styles.textes}>
          <Text
            style={[styles.titre, { color: colors.text }]}
            numberOfLines={2}
          >
            {titre}
          </Text>
          {objet ? (
            <Text
              style={[styles.secondaire, { color: colors.text }]}
              numberOfLines={2}
            >
              {objet}
            </Text>
          ) : null}
          <Text
            style={[styles.secondaire, { color: colors.textSecondary }]}
            numberOfLines={2}
          >
            {infos}
          </Text>
        </View>
      </PressableScale>
    );
  }
  // Même mise en page que les bons : n° du bon en couleur et infos grises, puis
  // locataire (gras), lieu, objet (gris)
  return (
    <LigneCarte
      numero={r.numeroBon ? libelleBon(r.numeroBon) : "Sans bon"}
      infos={infosCarte(r, voirPrix)}
      qui={titreDocument(r)}
      ou={lieu}
      objet={objet}
      left={<Avatar report={r} equipe={equipe} />}
      statut={statutDocumentDe(r)}
      right={
        r.status === "brouillon" ? undefined : (
          <ActionsDocument report={r} avecStatut={false} />
        )
      }
      chevron={false}
      onPress={() => router.push(`/document/${r.id}`)}
      testID={`doc-${r.id}`}
    />
  );
}

/** Largeurs des colonnes (en-tête et lignes alignés) */
const COL = {
  gauche: 44,
  technicien: 120,
  date: 105,
  bon: 190,
  actions: 52,
} as const;

/** En-tête des colonnes, au-dessus des lignes (ordinateur). */
export function EnteteColonnes({ selection }: { selection?: boolean }) {
  const { colors } = useDesign();
  const t = [styles.entete, { color: colors.textSecondary }];
  return (
    <View
      style={styles.ligneCol}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={[styles.ligneCol, styles.enteteLigne]}>
        <View style={{ width: COL.gauche }} />
        <Text style={[t, styles.flex2]}>
          {selection ? "Document" : "Locataire"}
        </Text>
        <Text style={[t, styles.flex2]}>Lieu</Text>
        <Text style={[t, { width: COL.technicien }]}>Technicien</Text>
        <Text style={[t, { width: COL.date }]}>Date</Text>
        <Text style={[t, { width: COL.bon }]}>N° de bon</Text>
      </View>
      <View style={{ width: COL.actions }} />
    </View>
  );
}

function LigneColonnes({
  report: r,
  equipe,
  voirPrix,
  selection,
  separator,
}: Props) {
  const { colors, isGlass } = useDesign();
  const titre = titreDocument(r);
  const objet = objetDocument(r);
  const lieu = lieuDocument(r);
  const technicien = r.intervenant?.nom ?? "";
  const date = formatDateShortFr(r.dateIntervention);
  const bon = r.numeroBon ? libelleBon(r.numeroBon) : "";
  const prix =
    r.type === "devis" && r.totalHT && voirPrix
      ? `${formatEuro(r.totalHT)} HT`
      : "";
  const secondaire = [styles.secondaire, { color: colors.textSecondary }];
  const contenu = (
    <>
      <View style={[styles.gauche, { width: COL.gauche }]}>
        {selection ? (
          <CaseACocher coche={selection.coche} />
        ) : (
          <Avatar report={r} equipe={equipe} />
        )}
      </View>
      <View style={styles.flex2}>
        <Text style={[styles.titre, { color: colors.text }]} numberOfLines={2}>
          {titre}
        </Text>
        {objet ? (
          <Text
            style={[styles.secondaire, { color: colors.text }]}
            numberOfLines={2}
          >
            {objet}
          </Text>
        ) : null}
      </View>
      <Text
        style={[styles.lieu, styles.flex2, { color: colors.text }]}
        numberOfLines={2}
      >
        {lieu || "—"}
      </Text>
      <Text style={[secondaire, { width: COL.technicien }]} numberOfLines={1}>
        {technicien || "—"}
      </Text>
      <Text
        style={[secondaire, styles.chiffres, { width: COL.date }]}
        numberOfLines={1}
      >
        {date}
      </Text>
      <View style={{ width: COL.bon }}>
        <Text style={[secondaire, styles.chiffres]} numberOfLines={2}>
          {bon || "—"}
        </Text>
        {prix ? (
          <Text style={[secondaire, styles.chiffres]} numberOfLines={1}>
            {prix}
          </Text>
        ) : null}
      </View>
    </>
  );
  const etiquette = [titre, objet, lieu, technicien, date, bon, prix]
    .filter(Boolean)
    .join(", ");
  return (
    <View style={styles.ligneCol}>
      <PressableScale
        onPress={
          selection
            ? selection.onBasculer
            : () => router.push(`/document/${r.id}`)
        }
        disabled={selection?.desactive}
        pressedScale={0.99}
        accessibilityRole={selection ? "checkbox" : "button"}
        accessibilityState={
          selection
            ? { checked: selection.coche, disabled: !!selection.desactive }
            : undefined
        }
        accessibilityLabel={etiquette}
        style={({ pressed, hovered }) => [
          styles.ligneCol,
          styles.presse,
          (pressed || hovered) && {
            backgroundColor: isGlass
              ? colors.glassStrong
              : colors.backgroundSelected,
          },
        ]}
        testID={selection ? `choix-${r.id}` : `doc-${r.id}`}
      >
        {contenu}
      </PressableScale>
      <View style={[styles.actions, { width: COL.actions }]}>
        {selection ? null : (
          <ActionsDocument report={r} testID={`statut-${r.id}`} />
        )}
      </View>
      {separator ? (
        <View style={[styles.trait, { backgroundColor: colors.separator }]} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  case: {
    width: 26,
    height: 26,
    borderRadius: 7,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  ligneMobile: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.three,
    minHeight: MinTouchSize + 4,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
  },
  textes: { flex: 1, gap: 2 },
  ligneCol: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
  },
  presse: {
    minHeight: MinTouchSize + 12,
    gap: Spacing.three,
    paddingLeft: Spacing.three,
    paddingVertical: Spacing.two,
  },
  enteteLigne: {
    gap: Spacing.three,
    paddingLeft: Spacing.three,
    paddingRight: 0,
    paddingBottom: Spacing.one,
  },
  entete: { fontSize: Type.small, fontWeight: "600" },
  gauche: { alignItems: "center" },
  flex2: { flex: 2, minWidth: 0 },
  titre: { fontSize: Type.body, fontWeight: "600" },
  lieu: { fontSize: Type.body },
  secondaire: { fontSize: Type.small },
  chiffres: { fontVariant: ["tabular-nums"] },
  actions: { alignItems: "center", paddingRight: Spacing.two },
  trait: {
    position: "absolute",
    left: Spacing.three,
    right: 0,
    bottom: 0,
    height: StyleSheet.hairlineWidth,
  },
});
