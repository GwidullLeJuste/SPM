/**
 * Widgets Android (écran d'accueil ; Android Auto affiche les widgets du téléphone sur les
 * voitures compatibles). Chaque mise en page est envoyée telle quelle au widget (directive
 * « widget ») : elle ne peut utiliser que ses props, son environnement et les composants
 * Jetpack Compose d'Expo UI pris en charge par les widgets.
 */
import { Column, Row, Spacer, Text } from "@expo/ui/jetpack-compose";
import {
  background,
  cornerRadius,
  fillMaxSize,
  fillMaxWidth,
  height,
  openURL,
  padding,
  paddingAll,
  width,
} from "@expo/ui/jetpack-compose/modifiers";
import { createWidget, type WidgetEnvironment } from "expo-widgets";

import type {
  CompteursWidget,
  MaterielWidget,
  RdvWidget,
  WidgetsDonnees,
} from "@/lib/widgets";
import { WIDGETS_VIDES } from "@/lib/widgets";

type PropsRdv = { rdvs: RdvWidget[]; pour: string; bureau: boolean };
type PropsMateriel = { materiel: MaterielWidget[]; pour: string };
type PropsCompteurs = { compteurs: CompteursWidget; pour: string };

const Prochaine = createWidget<PropsRdv>(
  "Prochaine",
  (p: PropsRdv, env: WidgetEnvironment) => {
    "widget";
    const sombre = env.colorScheme === "dark";
    const fond = sombre ? "#1F2937" : "#FFFFFF";
    const texte = sombre ? "#F9FAFB" : "#111827";
    const gris = sombre ? "#9CA3AF" : "#6B7280";
    const bleu = sombre ? "#93C5FD" : "#1E3A8A";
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
    const r = (p.rdvs || []).filter((x) => x.fin > t)[0];
    const cadre = [
      fillMaxSize(),
      background(fond),
      cornerRadius(20),
      paddingAll(14),
    ];
    if (!p.pour || !r)
      return (
        <Column modifiers={cadre.concat([openURL("spmbons:///")])}>
          <Text color={texte} style={{ fontSize: 15, fontWeight: "bold" }}>
            {p.pour ? "Rien de prévu" : "SPM Bons"}
          </Text>
          <Text color={gris} style={{ fontSize: 13 }}>
            {p.pour
              ? "Aucune intervention dans les 7 jours."
              : "Ouvrez l'appli pour afficher vos interventions."}
          </Text>
        </Column>
      );
    const quand =
      (r.debut <= t ? "En cours · " : jour(r.debut) + " ") + r.heure;
    return (
      <Column modifiers={cadre.concat([openURL(r.lien)])}>
        <Text color={bleu} style={{ fontSize: 12, fontWeight: "bold" }}>
          {quand.toUpperCase()}
        </Text>
        <Text
          color={texte}
          maxLines={1}
          style={{ fontSize: 16, fontWeight: "bold" }}
        >
          {r.qui || r.titre}
        </Text>
        <Text color={texte} maxLines={1} style={{ fontSize: 13 }}>
          {r.lieu}
        </Text>
        {r.objet ? (
          <Text color={gris} maxLines={1} style={{ fontSize: 12 }}>
            {r.objet}
          </Text>
        ) : null}
        {r.techs ? (
          <Text color={gris} maxLines={1} style={{ fontSize: 12 }}>
            {r.techs}
          </Text>
        ) : null}
        <Spacer modifiers={[height(6)]} />
        <Text
          color={r.materiel ? couleur(r.ton) : gris}
          maxLines={2}
          style={{ fontSize: 12, fontWeight: r.materiel ? "bold" : "normal" }}
        >
          {r.materiel || r.titre}
        </Text>
        {r.gps ? (
          <Row modifiers={[padding(0, 6, 0, 0)]}>
            <Text
              color="#FFFFFF"
              style={{ fontSize: 13, fontWeight: "bold" }}
              modifiers={[
                background("#1E3A8A"),
                cornerRadius(14),
                padding(14, 6, 14, 6),
                openURL("geo:0,0?q=" + encodeURIComponent(r.adresse)),
              ]}
            >
              Y aller
            </Text>
          </Row>
        ) : null}
      </Column>
    );
  },
);

const Journee = createWidget<PropsRdv>(
  "Journee",
  (p: PropsRdv, env: WidgetEnvironment) => {
    "widget";
    const sombre = env.colorScheme === "dark";
    const fond = sombre ? "#1F2937" : "#FFFFFF";
    const texte = sombre ? "#F9FAFB" : "#111827";
    const gris = sombre ? "#9CA3AF" : "#6B7280";
    const bleu = sombre ? "#93C5FD" : "#1E3A8A";
    const t = env.date && env.date.getTime ? env.date.getTime() : Date.now();
    const finJour = new Date(t);
    finJour.setHours(23, 59, 59, 999);
    const couleur = (ton: string) =>
      ton === "danger" ? "#DC2626" : ton === "warning" ? "#D97706" : "#16A34A";
    const duJour = (p.rdvs || []).filter(
      (r) => r.fin > t && r.debut <= finJour.getTime(),
    );
    const liste = duJour.slice(0, 6);
    return (
      <Column
        modifiers={[
          fillMaxSize(),
          background(fond),
          cornerRadius(20),
          paddingAll(14),
          openURL("spmbons:///calendrier"),
        ]}
      >
        <Text color={bleu} style={{ fontSize: 12, fontWeight: "bold" }}>
          {(p.bureau ? "AUJOURD'HUI · ÉQUIPE" : "MA JOURNÉE") +
            (duJour.length ? " · " + duJour.length + " à venir" : "")}
        </Text>
        {!p.pour ? (
          <Text color={gris} style={{ fontSize: 13 }}>
            Ouvrez SPM Bons pour afficher vos interventions.
          </Text>
        ) : liste.length === 0 ? (
          <Text color={gris} style={{ fontSize: 13 }}>
            Plus rien de prévu aujourd'hui.
          </Text>
        ) : null}
        {liste.map((r) => (
          <Row
            key={r.lien + r.debut}
            modifiers={[fillMaxWidth(), padding(0, 6, 0, 0), openURL(r.lien)]}
          >
            <Text
              color={texte}
              style={{ fontSize: 14, fontWeight: "bold" }}
              modifiers={[width(50)]}
            >
              {r.heure}
            </Text>
            <Column>
              <Text color={texte} maxLines={1} style={{ fontSize: 14 }}>
                {(r.qui || r.titre) + (r.techs ? " · " + r.techs : "")}
              </Text>
              <Text color={gris} maxLines={1} style={{ fontSize: 12 }}>
                {r.lieu}
              </Text>
              {r.materiel ? (
                <Text
                  color={couleur(r.ton)}
                  maxLines={1}
                  style={{ fontSize: 11, fontWeight: "bold" }}
                >
                  {r.materiel}
                </Text>
              ) : null}
            </Column>
          </Row>
        ))}
      </Column>
    );
  },
);

const Materiel = createWidget<PropsMateriel>(
  "Materiel",
  (p: PropsMateriel, env: WidgetEnvironment) => {
    "widget";
    const sombre = env.colorScheme === "dark";
    const fond = sombre ? "#1F2937" : "#FFFFFF";
    const texte = sombre ? "#F9FAFB" : "#111827";
    const gris = sombre ? "#9CA3AF" : "#6B7280";
    const l = (p.materiel || []).slice(0, 4);
    const reste = (p.materiel || []).length - l.length;
    return (
      <Column
        modifiers={[
          fillMaxSize(),
          background(fond),
          cornerRadius(20),
          paddingAll(14),
          openURL("spmbons:///commandes"),
        ]}
      >
        <Text color="#D97706" style={{ fontSize: 12, fontWeight: "bold" }}>
          {"À RÉCUPÉRER" +
            ((p.materiel || []).length ? " (" + p.materiel.length + ")" : "")}
        </Text>
        {!p.pour ? (
          <Text color={gris} style={{ fontSize: 13 }}>
            Ouvrez SPM Bons.
          </Text>
        ) : l.length === 0 ? (
          <Text color={gris} style={{ fontSize: 13 }}>
            Rien à aller chercher.
          </Text>
        ) : null}
        {l.map((m, i) => (
          <Column key={String(i)} modifiers={[padding(0, 5, 0, 0)]}>
            <Text
              color={texte}
              maxLines={1}
              style={{ fontSize: 14, fontWeight: "bold" }}
            >
              {m.quoi}
            </Text>
            <Text color={texte} maxLines={1} style={{ fontSize: 12 }}>
              {"Chez " + m.chez}
            </Text>
            {m.pour ? (
              <Text color={gris} maxLines={1} style={{ fontSize: 11 }}>
                {m.pour}
              </Text>
            ) : null}
          </Column>
        ))}
        {reste > 0 ? (
          <Text color={gris} style={{ fontSize: 11 }}>
            {"+ " + reste + " autre" + (reste > 1 ? "s" : "")}
          </Text>
        ) : null}
      </Column>
    );
  },
);

const Compteurs = createWidget<PropsCompteurs>(
  "Compteurs",
  (p: PropsCompteurs, env: WidgetEnvironment) => {
    "widget";
    const sombre = env.colorScheme === "dark";
    const fond = sombre ? "#1F2937" : "#FFFFFF";
    const texte = sombre ? "#F9FAFB" : "#111827";
    const bleu = sombre ? "#93C5FD" : "#1E3A8A";
    const c = p.compteurs;
    const lignes = [
      [c.interventions, c.libelles[0], bleu],
      [c.attestations, c.libelles[1], "#D97706"],
      [c.devis, c.libelles[2], "#D97706"],
      [c.commandes, c.libelles[3], "#DC2626"],
    ];
    return (
      <Column
        modifiers={[
          fillMaxSize(),
          background(fond),
          cornerRadius(20),
          paddingAll(14),
          openURL("spmbons:///"),
        ]}
      >
        <Text color={bleu} style={{ fontSize: 12, fontWeight: "bold" }}>
          {p.pour ? p.pour.toUpperCase() : "SPM BONS"}
        </Text>
        {lignes.map((l) => (
          <Row key={String(l[1])} modifiers={[padding(0, 4, 0, 0)]}>
            <Text
              color={l[0] ? String(l[2]) : "#9CA3AF"}
              style={{ fontSize: 18, fontWeight: "bold" }}
              modifiers={[width(34)]}
            >
              {String(l[0])}
            </Text>
            <Text color={texte} maxLines={1} style={{ fontSize: 13 }}>
              {String(l[1])}
            </Text>
          </Row>
        ))}
      </Column>
    );
  },
);

/** Envoie les données aux widgets (Android : l'appli les remet à jour à chaque changement). */
export function mettreAJourWidgets(d: WidgetsDonnees): void {
  const rdv: PropsRdv = { rdvs: d.rdvs, pour: d.pour, bureau: d.bureau };
  Prochaine.updateSnapshot(rdv);
  Journee.updateSnapshot(rdv);
  Materiel.updateSnapshot({ materiel: d.materiel, pour: d.pour });
  Compteurs.updateSnapshot({ compteurs: d.compteurs, pour: d.pour });
}

/** Déconnexion : plus rien de visible sur l'écran d'accueil ni dans la voiture. */
export function viderWidgets(): void {
  Prochaine.updateSnapshot({ rdvs: [], pour: "", bureau: false });
  Journee.updateSnapshot({ rdvs: [], pour: "", bureau: false });
  Materiel.updateSnapshot({ materiel: [], pour: "" });
  Compteurs.updateSnapshot({ compteurs: WIDGETS_VIDES.compteurs, pour: "" });
}

export const WIDGETS_DISPONIBLES = true;
