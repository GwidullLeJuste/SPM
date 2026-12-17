/**
 * « Mon planning sur mon téléphone » : lien d'abonnement personnel à ajouter dans
 * Apple Calendrier ou Google Agenda. Le calendrier ne montre que les rendez-vous
 * de la personne connectée et se met à jour tout seul.
 */
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Icon, Icons } from "@/components/ui/icon";
import { Sheet } from "@/components/ui/sheet";
import { Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";
import { useQuandChange } from "@/hooks/use-quand-change";
import {
  getCalendarLink,
  resetCalendarLink,
  type CalendarLink,
} from "@/services/calendarFeed";

/** https://… → webcal://… (abonnement direct sur iPhone / Mac) */
export function webcalUrl(url: string): string {
  return url.replace(/^https?:\/\//, "webcal://");
}

/** Page Google Agenda qui propose d'ajouter l'abonnement. */
export function googleCalendarUrl(url: string): string {
  return `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcalUrl(url))}`;
}

function notify(title: string, message: string) {
  if (Platform.OS === "web") window.alert(`${title}\n\n${message}`);
  else Alert.alert(title, message);
}

function confirmReset(run: () => void) {
  const msg =
    "L'ancien lien cessera de fonctionner : il faudra ajouter le nouveau sur vos appareils.";
  if (Platform.OS === "web") {
    if (window.confirm(`Nouveau lien\n\n${msg}`)) run();
    return;
  }
  Alert.alert("Nouveau lien", msg, [
    { text: "Annuler", style: "cancel" },
    { text: "Remplacer", style: "destructive", onPress: run },
  ]);
}

export function CalendarLinkSheet({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const { colors } = useDesign();
  const [link, setLink] = useState<CalendarLink | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [essai, setEssai] = useState(0);

  // À chaque ouverture sans lien : l'erreur précédente est effacée, puis le lien demandé
  useQuandChange(visible, () => {
    if (visible && !link) setError(null);
  });
  useEffect(() => {
    if (!visible || link) return;
    getCalendarLink()
      .then((l) => {
        setError(null);
        setLink(l);
      })
      .catch((e: unknown) =>
        setError(e instanceof Error ? e.message : "Lien indisponible."),
      );
  }, [visible, link, essai]);

  const open = (url: string) =>
    Linking.openURL(url).catch(() =>
      notify(
        "Lien",
        "Le lien n'a pas pu être ouvert. Copiez-le et ajoutez-le à la main.",
      ),
    );

  async function copy() {
    if (!link) return;
    if (Platform.OS !== "web") {
      await Share.share({ message: link.url });
      return;
    }
    try {
      await navigator.clipboard.writeText(link.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      notify("Copier", "Sélectionnez le lien ci-dessus et copiez-le.");
    }
  }

  function reset() {
    confirmReset(() => {
      setLink(null);
      resetCalendarLink()
        .then(setLink)
        .catch((e: unknown) =>
          setError(e instanceof Error ? e.message : "Lien indisponible."),
        );
    });
  }

  return (
    <Sheet visible={visible} onClose={onClose} title="Sur mon téléphone">
      <View style={styles.body} testID="calendar-link">
        <Text style={[styles.text, { color: colors.textSecondary }]}>
          Ajoutez votre planning dans le calendrier de votre téléphone. Vous ne
          voyez que vos rendez-vous ; il se met à jour tout seul.
        </Text>

        {error ? (
          <Text style={[styles.text, { color: colors.danger }]}>{error}</Text>
        ) : null}
        {error && !link ? (
          <Button
            title="Réessayer"
            icon={Icons.retour}
            variant="secondary"
            onPress={() => {
              setError(null);
              setEssai((n) => n + 1);
            }}
            fullWidth
          />
        ) : null}
        {!link && !error ? <ActivityIndicator color={colors.primary} /> : null}

        {link ? (
          <>
            {link.demo ? (
              // Avertissement : fond orange doux + pictogramme (plus de liseré de couleur)
              <Card
                style={[
                  styles.avertissement,
                  { backgroundColor: colors.warningSoft },
                ]}
              >
                <Icon name={Icons.warning} size={22} color={colors.warning} />
                <Text
                  style={[
                    styles.small,
                    styles.avertissementTexte,
                    { color: colors.text },
                  ]}
                >
                  Démo : le lien n&apos;est pas encore actif. Il fonctionnera
                  dès que l&apos;application sera en ligne.
                </Text>
              </Card>
            ) : null}

            <Button
              title="Ajouter à Apple Calendrier"
              icon={Icons.calendar}
              onPress={() => open(webcalUrl(link.url))}
              fullWidth
              testID="cal-apple"
            />
            <Button
              title="Ajouter à Google Agenda"
              icon={Icons.calendar}
              variant="secondary"
              onPress={() => open(googleCalendarUrl(link.url))}
              fullWidth
              testID="cal-google"
            />

            <Text style={[styles.label, { color: colors.textSecondary }]}>
              Ou copiez votre lien personnel
            </Text>
            <Text
              selectable
              style={[
                styles.url,
                {
                  color: colors.text,
                  backgroundColor: colors.backgroundElement,
                },
              ]}
              testID="cal-url"
            >
              {link.url}
            </Text>
            <Button
              title={
                copied
                  ? "Lien copié"
                  : Platform.OS === "web"
                    ? "Copier le lien"
                    : "Partager le lien"
              }
              icon={copied ? Icons.check : Icons.copy}
              variant="ghost"
              onPress={copy}
            />

            <Text style={[styles.small, { color: colors.textSecondary }]}>
              iPhone : « Ajouter à Apple Calendrier », puis « S&apos;abonner ».
              Android : « Ajouter à Google Agenda » avec le compte Google du
              téléphone. Les nouveaux rendez-vous arrivent en général dans
              l&apos;heure (Google peut mettre plusieurs heures).
            </Text>
            <Text style={[styles.small, { color: colors.textSecondary }]}>
              Ce lien est personnel : ne le partagez pas. En cas de doute,
              créez-en un nouveau.
            </Text>
            <Button
              title="Créer un nouveau lien"
              variant="ghost"
              onPress={reset}
              testID="cal-reset"
            />
          </>
        ) : null}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: Spacing.three },
  text: { fontSize: Type.body },
  small: { fontSize: Type.small },
  avertissement: { flexDirection: "row", alignItems: "flex-start" },
  avertissementTexte: { flex: 1 },
  label: { fontSize: Type.small, fontWeight: "600" },
  url: { fontSize: Type.small, padding: Spacing.two, borderRadius: 8 },
});
