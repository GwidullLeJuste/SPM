/**
 * Widgets iPhone (écran d'accueil, écran verrouillé, CarPlay avec iOS 26 : le petit format).
 * Chaque mise en page est envoyée telle quelle au widget (directive « widget ») : elle ne
 * peut utiliser que ses props, son environnement et les composants SwiftUI d'Expo UI.
 */
import {
  AccessoryWidgetBackground,
  HStack,
  Image,
  Link,
  ProgressView,
  Spacer,
  Text,
  VStack,
  ZStack,
} from "@expo/ui/swift-ui";
import {
  activityBackgroundTint,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  minimumScaleFactor,
  monospacedDigit,
  padding,
  tint,
  widgetURL,
} from "@expo/ui/swift-ui/modifiers";
import {
  createLiveActivity,
  createWidget,
  type LiveActivity,
  type LiveActivityEnvironment,
  type WidgetEnvironment,
} from "expo-widgets";

import type {
  CompteursWidget,
  EnCoursWidget,
  MaterielWidget,
  RdvWidget,
  WidgetsDonnees,
} from "@/lib/widgets";
import { momentsTimeline, WIDGETS_VIDES } from "@/lib/widgets";

type PropsRdv = { rdvs: RdvWidget[]; pour: string; bureau: boolean };
type PropsMateriel = { materiel: MaterielWidget[]; pour: string };
type PropsCompteurs = { compteurs: CompteursWidget; pour: string };
type PropsEnCours = { e: EnCoursWidget };

const Prochaine = createWidget<PropsRdv>(
  "Prochaine",
  (p: PropsRdv, env: WidgetEnvironment) => {
    "widget";
    const t = env.date && env.date.getTime ? env.date.getTime() : Date.now();
    const deux = (n: number) => (n < 10 ? "0" : "") + n;
    const jour = (ms: number) => {
      const a = new Date(ms);
      const b = new Date(t);
      a.setHours(0, 0, 0, 0);
      b.setHours(0, 0, 0, 0);
      const e = Math.round((a.getTime() - b.getTime()) / 86400000);
      if (e === 0) return "Aujourd'hui";
      if (e === 1) return "Demain";
      const d = new Date(ms);
      return (
        ["Dim.", "Lun.", "Mar.", "Mer.", "Jeu.", "Ven.", "Sam."][d.getDay()] +
        " " +
        deux(d.getDate()) +
        "/" +
        deux(d.getMonth() + 1)
      );
    };
    const couleur = (ton: string) => (ton === "danger" ? "#DC2626" : "#8E8E93");
    const rdvs = (p.rdvs || []).filter((r) => r.fin > t);
    const r = rdvs[0];
    const f = env.widgetFamily;
    if (!p.pour)
      return (
        <Text modifiers={[font({ textStyle: "footnote" })]}>
          Ouvrez SPM pour afficher vos interventions.
        </Text>
      );
    if (!r) {
      if (f === "accessoryInline")
        return <Text>Aucune intervention prévue</Text>;
      if (f === "accessoryCircular")
        return (
          <ZStack>
            <AccessoryWidgetBackground />
            <Image systemName="checkmark" size={20} />
          </ZStack>
        );
      return (
        <VStack alignment="leading" spacing={4}>
          <Text modifiers={[font({ textStyle: "headline" })]}>
            Rien de prévu
          </Text>
          <Text
            modifiers={[
              font({ textStyle: "footnote" }),
              foregroundStyle({ type: "hierarchical", style: "secondary" }),
            ]}
          >
            Aucune intervention dans les 7 jours.
          </Text>
        </VStack>
      );
    }
    const quand =
      (r.debut <= t ? "En cours · " : jour(r.debut) + " ") + r.heure;
    if (f === "accessoryInline")
      return <Text>{r.heure + " · " + (r.qui || r.titre)}</Text>;
    if (f === "accessoryCircular")
      return (
        <ZStack modifiers={[widgetURL(r.lien)]}>
          <AccessoryWidgetBackground />
          <VStack spacing={0}>
            <Image
              systemName={r.debut <= t ? "hammer.fill" : "clock"}
              size={11}
            />
            <Text
              modifiers={[
                font({ size: 15, weight: "bold", design: "rounded" }),
                monospacedDigit(),
                minimumScaleFactor(0.6),
              ]}
            >
              {r.heure}
            </Text>
          </VStack>
        </ZStack>
      );
    if (f === "accessoryRectangular")
      return (
        <VStack alignment="leading" spacing={0}>
          <Text modifiers={[font({ textStyle: "headline" }), lineLimit(1)]}>
            {quand}
          </Text>
          <Text modifiers={[lineLimit(1)]}>{r.qui || r.titre}</Text>
          <Text modifiers={[lineLimit(1)]}>{r.materiel || r.lieu}</Text>
        </VStack>
      );
    const petit = f === "systemSmall";
    return (
      <VStack
        alignment="leading"
        spacing={3}
        modifiers={[
          frame({ maxWidth: 10000, maxHeight: 10000, alignment: "topLeading" }),
        ]}
      >
        <Text
          modifiers={[
            font({ textStyle: "caption", weight: "bold" }),
            foregroundStyle({ type: "hierarchical", style: "primary" }),
          ]}
        >
          {quand.toUpperCase()}
        </Text>
        <Text modifiers={[font({ textStyle: "headline" }), lineLimit(1)]}>
          {r.qui || r.titre}
        </Text>
        <Text
          modifiers={[
            font({ textStyle: "footnote" }),
            lineLimit(petit ? 2 : 1),
          ]}
        >
          {r.lieu}
        </Text>
        {!petit && r.objet ? (
          <Text
            modifiers={[
              font({ textStyle: "footnote" }),
              foregroundStyle({ type: "hierarchical", style: "secondary" }),
              lineLimit(1),
            ]}
          >
            {r.objet}
          </Text>
        ) : null}
        {r.techs ? (
          <Text
            modifiers={[
              font({ textStyle: "caption" }),
              foregroundStyle({ type: "hierarchical", style: "secondary" }),
              lineLimit(1),
            ]}
          >
            {r.techs}
          </Text>
        ) : null}
        <Spacer />
        <HStack spacing={6}>
          {r.materiel ? (
            <Text
              modifiers={[
                font({ textStyle: "caption", weight: "semibold" }),
                foregroundStyle(couleur(r.ton)),
                lineLimit(2),
              ]}
            >
              {r.materiel}
            </Text>
          ) : (
            <Text
              modifiers={[
                font({ textStyle: "caption" }),
                foregroundStyle({ type: "hierarchical", style: "secondary" }),
                lineLimit(1),
              ]}
            >
              {r.titre}
            </Text>
          )}
          {!petit && r.gps ? <Spacer /> : null}
          {!petit && r.gps ? (
            <Link
              label="Y aller"
              destination={r.gps}
              modifiers={[
                font({ textStyle: "footnote", weight: "bold" }),
                foregroundStyle({ type: "hierarchical", style: "primary" }),
              ]}
            />
          ) : null}
        </HStack>
      </VStack>
    );
  },
);

const Journee = createWidget<PropsRdv>(
  "Journee",
  (p: PropsRdv, env: WidgetEnvironment) => {
    "widget";
    const t = env.date && env.date.getTime ? env.date.getTime() : Date.now();
    const finJour = new Date(t);
    finJour.setHours(23, 59, 59, 999);
    const couleur = (ton: string) => (ton === "danger" ? "#DC2626" : "#8E8E93");
    const max = env.widgetFamily === "systemLarge" ? 7 : 3;
    const duJour = (p.rdvs || []).filter(
      (r) => r.fin > t && r.debut <= finJour.getTime(),
    );
    const liste = duJour.slice(0, max);
    const f = env.widgetFamily;
    if (f === "accessoryInline")
      return (
        <Text>
          {!p.pour
            ? "SPM"
            : duJour.length
              ? duJour.length + " à faire · prochaine " + duJour[0].heure
              : "Journée terminée"}
        </Text>
      );
    if (f === "accessoryCircular")
      return (
        <ZStack modifiers={[widgetURL("spmbons:///")]}>
          <AccessoryWidgetBackground />
          <VStack spacing={-2}>
            <Text
              modifiers={[
                font({ size: 22, weight: "bold", design: "rounded" }),
              ]}
            >
              {p.pour ? String(duJour.length) : "–"}
            </Text>
            <Text modifiers={[font({ size: 9, weight: "semibold" })]}>
              {duJour.length > 1 ? "RESTENT" : "RESTE"}
            </Text>
          </VStack>
        </ZStack>
      );
    if (f === "accessoryRectangular")
      return (
        <VStack
          alignment="leading"
          spacing={0}
          modifiers={[widgetURL("spmbons:///")]}
        >
          <Text modifiers={[font({ textStyle: "headline" }), lineLimit(1)]}>
            {!p.pour
              ? "SPM"
              : duJour.length
                ? duJour.length + " à faire aujourd'hui"
                : "Journée terminée"}
          </Text>
          {duJour.slice(0, 2).map((r) => (
            <Text key={r.lien + r.debut} modifiers={[lineLimit(1)]}>
              {r.heure + " " + (r.qui || r.titre)}
            </Text>
          ))}
        </VStack>
      );
    return (
      <VStack
        alignment="leading"
        spacing={5}
        modifiers={[
          frame({ maxWidth: 10000, maxHeight: 10000, alignment: "topLeading" }),
        ]}
      >
        <HStack>
          <Text
            modifiers={[
              font({ textStyle: "caption", weight: "bold" }),
              foregroundStyle({ type: "hierarchical", style: "primary" }),
            ]}
          >
            {p.bureau ? "AUJOURD'HUI · ÉQUIPE" : "MA JOURNÉE"}
          </Text>
          <Spacer />
          <Text
            modifiers={[
              font({ textStyle: "caption" }),
              foregroundStyle({ type: "hierarchical", style: "secondary" }),
            ]}
          >
            {duJour.length ? duJour.length + " à venir" : ""}
          </Text>
        </HStack>
        {!p.pour ? (
          <Text modifiers={[font({ textStyle: "footnote" })]}>
            Ouvrez SPM pour afficher vos interventions.
          </Text>
        ) : liste.length === 0 ? (
          <Text modifiers={[font({ textStyle: "footnote" })]}>
            Plus rien de prévu aujourd&apos;hui.
          </Text>
        ) : null}
        {liste.map((r) => (
          <HStack key={r.lien + r.debut} spacing={8} alignment="top">
            <Text
              modifiers={[
                font({ textStyle: "subheadline", weight: "semibold" }),
                frame({ width: 46, alignment: "leading" }),
              ]}
            >
              {r.heure}
            </Text>
            <VStack alignment="leading" spacing={0}>
              <Text
                modifiers={[font({ textStyle: "subheadline" }), lineLimit(1)]}
              >
                {(r.qui || r.titre) + (r.techs ? " · " + r.techs : "")}
              </Text>
              <Text
                modifiers={[
                  font({ textStyle: "caption" }),
                  foregroundStyle({ type: "hierarchical", style: "secondary" }),
                  lineLimit(1),
                ]}
              >
                {r.lieu}
              </Text>
              {r.materiel ? (
                <Text
                  modifiers={[
                    font({ textStyle: "caption2", weight: "semibold" }),
                    foregroundStyle(couleur(r.ton)),
                    lineLimit(1),
                  ]}
                >
                  {r.materiel}
                </Text>
              ) : null}
            </VStack>
          </HStack>
        ))}
        <Spacer />
      </VStack>
    );
  },
);

const Materiel = createWidget<PropsMateriel>(
  "Materiel",
  (p: PropsMateriel, env: WidgetEnvironment) => {
    "widget";
    const f = env.widgetFamily;
    const max = f === "systemLarge" ? 6 : f === "systemMedium" ? 3 : 2;
    const l = (p.materiel || []).slice(0, max);
    const reste = (p.materiel || []).length - l.length;
    const n = (p.materiel || []).length;
    if (f === "accessoryInline")
      return (
        <Text>
          {n ? n + " à récupérer · " + p.materiel[0].chez : "Rien à récupérer"}
        </Text>
      );
    if (f === "accessoryCircular")
      return (
        <ZStack modifiers={[widgetURL("spmbons:///commandes")]}>
          <AccessoryWidgetBackground />
          <VStack spacing={0}>
            <Image systemName="shippingbox.fill" size={12} />
            <Text
              modifiers={[
                font({ size: 18, weight: "bold", design: "rounded" }),
              ]}
            >
              {String(n)}
            </Text>
          </VStack>
        </ZStack>
      );
    if (f === "accessoryRectangular")
      return (
        <VStack
          alignment="leading"
          spacing={0}
          modifiers={[widgetURL("spmbons:///commandes")]}
        >
          <Text modifiers={[font({ textStyle: "headline" }), lineLimit(1)]}>
            {n ? "À récupérer (" + n + ")" : "Rien à récupérer"}
          </Text>
          {(p.materiel || []).slice(0, 2).map((m, i) => (
            <Text key={String(i)} modifiers={[lineLimit(1)]}>
              {m.quoi + " · " + m.chez}
            </Text>
          ))}
        </VStack>
      );
    return (
      <VStack
        alignment="leading"
        spacing={4}
        modifiers={[
          frame({ maxWidth: 10000, maxHeight: 10000, alignment: "topLeading" }),
        ]}
      >
        <Text
          modifiers={[
            font({ textStyle: "caption", weight: "bold" }),
            foregroundStyle({ type: "hierarchical", style: "secondary" }),
          ]}
        >
          {"À RÉCUPÉRER" +
            ((p.materiel || []).length ? " (" + p.materiel.length + ")" : "")}
        </Text>
        {!p.pour ? (
          <Text modifiers={[font({ textStyle: "footnote" })]}>Ouvrez SPM.</Text>
        ) : l.length === 0 ? (
          <Text modifiers={[font({ textStyle: "footnote" })]}>
            Rien à aller chercher.
          </Text>
        ) : null}
        {l.map((m, i) => (
          <VStack key={String(i)} alignment="leading" spacing={0}>
            <Text
              modifiers={[
                font({ textStyle: "subheadline", weight: "semibold" }),
                lineLimit(1),
              ]}
            >
              {m.quoi}
            </Text>
            <Text modifiers={[font({ textStyle: "caption" }), lineLimit(1)]}>
              {"Chez " + m.chez}
            </Text>
            {f !== "systemSmall" && m.pour ? (
              <Text
                modifiers={[
                  font({ textStyle: "caption2" }),
                  foregroundStyle({ type: "hierarchical", style: "secondary" }),
                  lineLimit(1),
                ]}
              >
                {m.pour}
              </Text>
            ) : null}
          </VStack>
        ))}
        {reste > 0 ? (
          <Text
            modifiers={[
              font({ textStyle: "caption2" }),
              foregroundStyle({ type: "hierarchical", style: "secondary" }),
            ]}
          >
            {"+ " + reste + " autre" + (reste > 1 ? "s" : "")}
          </Text>
        ) : null}
        <Spacer />
      </VStack>
    );
  },
);

const Compteurs = createWidget<PropsCompteurs>(
  "Compteurs",
  (p: PropsCompteurs, env: WidgetEnvironment) => {
    "widget";
    const c = p.compteurs;
    const lignes = [
      [c.interventions, c.libelles[0], ""],
      [c.attestations, c.libelles[1], ""],
      [c.devis, c.libelles[2], ""],
      [c.commandes, c.libelles[3], ""],
    ] as [number, string, string][];
    if (env.widgetFamily === "accessoryInline")
      return (
        <Text>
          {c.interventions +
            " interv. · " +
            c.attestations +
            " attest. · " +
            c.devis +
            " devis"}
        </Text>
      );
    if (env.widgetFamily === "accessoryCircular")
      return (
        <ZStack>
          <AccessoryWidgetBackground />
          <VStack spacing={-2}>
            <Text
              modifiers={[
                font({ size: 20, weight: "bold", design: "rounded" }),
              ]}
            >
              {String(c.attestations)}
            </Text>
            <Text modifiers={[font({ size: 9, weight: "semibold" })]}>
              ATTEST.
            </Text>
          </VStack>
        </ZStack>
      );
    if (env.widgetFamily === "accessoryRectangular")
      return (
        <VStack alignment="leading" spacing={0}>
          {lignes.slice(0, 3).map((l) => (
            <Text key={l[1]} modifiers={[lineLimit(1)]}>
              {l[0] + " " + l[1].toLowerCase()}
            </Text>
          ))}
        </VStack>
      );
    return (
      <VStack
        alignment="leading"
        spacing={env.widgetFamily === "systemSmall" ? 2 : 6}
        modifiers={[
          frame({ maxWidth: 10000, maxHeight: 10000, alignment: "topLeading" }),
        ]}
      >
        <Text
          modifiers={[
            font({ textStyle: "caption", weight: "bold" }),
            foregroundStyle({ type: "hierarchical", style: "primary" }),
          ]}
        >
          {p.pour ? p.pour.toUpperCase() : "SPM BONS"}
        </Text>
        {lignes.map((l) => (
          <HStack key={l[1]} spacing={6}>
            <Text
              modifiers={[
                font({ size: 20, weight: "bold", design: "rounded" }),
                foregroundStyle(
                  l[0]
                    ? { type: "hierarchical", style: "primary" }
                    : { type: "hierarchical", style: "secondary" },
                ),
                frame({ width: 30, alignment: "trailing" }),
              ]}
            >
              {String(l[0])}
            </Text>
            <Text modifiers={[font({ textStyle: "caption" }), lineLimit(2)]}>
              {l[1]}
            </Text>
          </HStack>
        ))}
        <Spacer />
      </VStack>
    );
  },
);

/**
 * Intervention en cours (après « Je commence ») : écran verrouillé et Dynamic Island.
 * Le chrono avance seul ; la barre se remplit jusqu'à la fin prévue du rendez-vous.
 */
const EnCours = createLiveActivity<PropsEnCours>(
  "EnCours",
  (p: PropsEnCours, env: LiveActivityEnvironment) => {
    "widget";
    const e = p.e;
    const blanc = "#FFFFFF";
    const couleur = e.ton === "danger" ? "#FF5A52" : blanc;
    const depuis = new Date(e.depuis);
    const fin = new Date(Math.max(e.finPrevue, e.depuis + 60000));
    const chrono = (taille: number) => (
      <Text
        timerInterval={{ lower: depuis, upper: new Date(e.depuis + 86400000) }}
        countsDown={false}
        modifiers={[
          font({ size: taille, weight: "bold", design: "rounded" }),
          monospacedDigit(),
        ]}
      />
    );
    return {
      banner: (
        <VStack
          alignment="leading"
          spacing={4}
          modifiers={[
            padding({ all: 14 }),
            activityBackgroundTint("#000000B3"),
            foregroundStyle(blanc),
            widgetURL(e.lien),
          ]}
        >
          <HStack spacing={6}>
            <Image systemName="hammer.fill" size={13} color={blanc} />
            <Text
              modifiers={[
                font({ textStyle: "caption", weight: "bold" }),
                foregroundStyle(blanc),
              ]}
            >
              {"EN COURS · DEPUIS " + e.heureDebut}
            </Text>
            <Spacer />
            {chrono(17)}
          </HStack>
          <Text modifiers={[font({ textStyle: "headline" }), lineLimit(1)]}>
            {e.qui}
          </Text>
          <Text modifiers={[font({ textStyle: "footnote" }), lineLimit(1)]}>
            {e.lieu + (e.objet ? " · " + e.objet : "")}
          </Text>
          <ProgressView
            timerInterval={{ lower: depuis, upper: fin }}
            countsDown={false}
            modifiers={[tint(blanc)]}
          />
          <HStack>
            <Text
              modifiers={[
                font({ textStyle: "caption", weight: "semibold" }),
                foregroundStyle(e.materiel ? couleur : "#D1D1D6"),
                lineLimit(1),
              ]}
            >
              {e.materiel || e.titre}
            </Text>
            <Spacer />
            <Text
              modifiers={[
                font({ textStyle: "caption" }),
                foregroundStyle("#D1D1D6"),
                lineLimit(1),
              ]}
            >
              {e.ensuite ? "Ensuite " + e.ensuite : "Fin prévue " + e.heureFin}
            </Text>
          </HStack>
        </VStack>
      ),
      compactLeading: (
        <Image systemName="hammer.fill" size={14} color={blanc} />
      ),
      compactTrailing: chrono(14),
      minimal: <Image systemName="hammer.fill" size={13} color={blanc} />,
      expandedLeading: (
        <VStack alignment="leading" spacing={0}>
          <Image systemName="hammer.fill" size={16} color={blanc} />
          <Text modifiers={[font({ textStyle: "caption2" })]}>
            {"Depuis " + e.heureDebut}
          </Text>
        </VStack>
      ),
      expandedTrailing: chrono(20),
      expandedCenter: (
        <Text modifiers={[font({ textStyle: "headline" }), lineLimit(1)]}>
          {e.qui}
        </Text>
      ),
      expandedBottom: (
        <VStack alignment="leading" spacing={2}>
          <Text modifiers={[font({ textStyle: "footnote" }), lineLimit(1)]}>
            {e.lieu}
          </Text>
          <Text
            modifiers={[
              font({ textStyle: "caption", weight: "semibold" }),
              foregroundStyle(e.materiel ? couleur : "#D1D1D6"),
              lineLimit(1),
            ]}
          >
            {e.materiel || (e.ensuite ? "Ensuite " + e.ensuite : e.titre)}
          </Text>
        </VStack>
      ),
    };
  },
);

/** Démarre, met à jour ou termine la Live Activity selon l'intervention en cours (une seule à la fois) */
function suivreEnCours(e: EnCoursWidget | null): void {
  let actives: LiveActivity<PropsEnCours>[] = [];
  try {
    actives = EnCours.getInstances();
  } catch {
    return; // Live Activities désactivées ou iOS trop ancien
  }
  const garder = e ? actives[0] : undefined;
  actives
    .filter((a) => a !== garder)
    .forEach((a) => void a.end("immediate").catch(() => undefined));
  if (!e) {
    dernier = "";
    return;
  }
  const props: PropsEnCours = { e };
  const cle = JSON.stringify(props);
  // Le chrono et la barre avancent seuls : rien à envoyer si rien n'a changé
  if (garder && cle === dernier) return;
  const perime = new Date(Math.max(e.finPrevue, Date.now()) + 2 * 3600_000);
  if (garder) void garder.update(props, perime).catch(() => undefined);
  else EnCours.start(props, e.lien, perime);
  dernier = cle;
}
let dernier = "";

/** Envoie les données aux widgets ; « Prochaine » et « Journée » avancent seuls à la fin de chaque rendez-vous. */
export function mettreAJourWidgets(d: WidgetsDonnees): void {
  const rdv: PropsRdv = { rdvs: d.rdvs, pour: d.pour, bureau: d.bureau };
  const entrees = momentsTimeline(d, Date.now()).map((t) => ({
    date: new Date(t),
    props: rdv,
  }));
  Prochaine.updateTimeline(entrees);
  Journee.updateTimeline(entrees);
  Materiel.updateSnapshot({ materiel: d.materiel, pour: d.pour });
  Compteurs.updateSnapshot({ compteurs: d.compteurs, pour: d.pour });
  try {
    suivreEnCours(d.enCours);
  } catch {
    // Live Activity refusée (réglages, économie d'énergie) : les widgets restent à jour
  }
}

/** Déconnexion : plus rien de visible sur l'écran verrouillé ni dans la voiture. */
export function viderWidgets(): void {
  const d = WIDGETS_VIDES;
  Prochaine.updateSnapshot({ rdvs: [], pour: "", bureau: false });
  Journee.updateSnapshot({ rdvs: [], pour: "", bureau: false });
  Materiel.updateSnapshot({ materiel: [], pour: "" });
  Compteurs.updateSnapshot({ compteurs: d.compteurs, pour: "" });
  try {
    suivreEnCours(null);
  } catch {
    // rien
  }
}

export const WIDGETS_DISPONIBLES = true;
