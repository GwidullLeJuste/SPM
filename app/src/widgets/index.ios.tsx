/**
 * Widgets iPhone (écran d'accueil, écran verrouillé, CarPlay avec iOS 26 : le petit format).
 * Chaque mise en page est envoyée telle quelle au widget (directive « widget ») : elle ne
 * peut utiliser que ses props, son environnement et les composants SwiftUI d'Expo UI.
 */
import { HStack, Link, Spacer, Text, VStack } from "@expo/ui/swift-ui";
import {
  font,
  foregroundStyle,
  frame,
  lineLimit,
  padding,
} from "@expo/ui/swift-ui/modifiers";
import { createWidget, type WidgetEnvironment } from "expo-widgets";

import type {
  CompteursWidget,
  MaterielWidget,
  RdvWidget,
  WidgetsDonnees,
} from "@/lib/widgets";
import { momentsTimeline, WIDGETS_VIDES } from "@/lib/widgets";

type PropsRdv = { rdvs: RdvWidget[]; pour: string; bureau: boolean };
type PropsMateriel = { materiel: MaterielWidget[]; pour: string };
type PropsCompteurs = { compteurs: CompteursWidget; pour: string };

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
    const couleur = (ton: string) =>
      ton === "danger" ? "#DC2626" : ton === "warning" ? "#D97706" : "#16A34A";
    const rdvs = (p.rdvs || []).filter((r) => r.fin > t);
    const r = rdvs[0];
    const f = env.widgetFamily;
    if (!p.pour)
      return (
        <Text modifiers={[font({ textStyle: "footnote" })]}>
          Ouvrez SPM Bons pour afficher vos interventions.
        </Text>
      );
    if (!r) {
      if (f === "accessoryInline")
        return <Text>Aucune intervention prévue</Text>;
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
            foregroundStyle("#1E3A8A"),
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
                foregroundStyle("#1E3A8A"),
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
    const couleur = (ton: string) =>
      ton === "danger" ? "#DC2626" : ton === "warning" ? "#D97706" : "#16A34A";
    const max = env.widgetFamily === "systemLarge" ? 7 : 3;
    const duJour = (p.rdvs || []).filter(
      (r) => r.fin > t && r.debut <= finJour.getTime(),
    );
    const liste = duJour.slice(0, max);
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
              foregroundStyle("#1E3A8A"),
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
            Ouvrez SPM Bons pour afficher vos interventions.
          </Text>
        ) : liste.length === 0 ? (
          <Text modifiers={[font({ textStyle: "footnote" })]}>
            Plus rien de prévu aujourd'hui.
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
            foregroundStyle("#D97706"),
          ]}
        >
          {"À RÉCUPÉRER" +
            ((p.materiel || []).length ? " (" + p.materiel.length + ")" : "")}
        </Text>
        {!p.pour ? (
          <Text modifiers={[font({ textStyle: "footnote" })]}>
            Ouvrez SPM Bons.
          </Text>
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
      [c.interventions, c.libelles[0], "#1E3A8A"],
      [c.attestations, c.libelles[1], "#D97706"],
      [c.devis, c.libelles[2], "#D97706"],
      [c.commandes, c.libelles[3], "#DC2626"],
    ] as [number, string, string][];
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
            foregroundStyle("#1E3A8A"),
          ]}
        >
          {p.pour ? p.pour.toUpperCase() : "SPM BONS"}
        </Text>
        {lignes.map((l) => (
          <HStack key={l[1]} spacing={6}>
            <Text
              modifiers={[
                font({ size: 20, weight: "bold", design: "rounded" }),
                foregroundStyle(l[0] ? l[2] : "#9CA3AF"),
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
}

/** Déconnexion : plus rien de visible sur l'écran verrouillé ni dans la voiture. */
export function viderWidgets(): void {
  const d = WIDGETS_VIDES;
  Prochaine.updateSnapshot({ rdvs: [], pour: "", bureau: false });
  Journee.updateSnapshot({ rdvs: [], pour: "", bureau: false });
  Materiel.updateSnapshot({ materiel: [], pour: "" });
  Compteurs.updateSnapshot({ compteurs: d.compteurs, pour: "" });
}

export const WIDGETS_DISPONIBLES = true;
