/**
 * Urgence sans bon : retrouver le locataire ou la résidence dans l'annuaire, ou coller le
 * mail ou le SMS reçu. Ce qui est reconnu remplit la saisie (voir lib/urgence-annuaire, sans IA).
 */
import * as Clipboard from "expo-clipboard";
import { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Icons } from "@/components/ui/icon";
import { ListGroup, ListRow } from "@/components/ui/list-row";
import { SearchField } from "@/components/ui/search-field";
import { TextField } from "@/components/ui/text-field";
import { Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";
import {
  chercherDansAnnuaire,
  lireSms,
  type LectureSms,
  type Remplissage,
} from "@/lib/urgence-annuaire";
import type { Contact } from "@/types/models";

/** Présentations proposées à Ludwig (une seule sera gardée) */
export type VariantePreremplir = "encart" | "boutons" | "compact";

type Props = {
  contacts: Contact[] | undefined;
  bailleurs: readonly string[];
  /** Fiche choisie (recherche, ou proposition tirée du SMS) */
  onChoisir: (r: Remplissage, source: "annuaire" | "sms") => void;
  /** SMS lu : remplit ce qui n'est pas dans une fiche (objet, ville, téléphone…) */
  onSms: (l: LectureSms) => void;
  variante?: VariantePreremplir;
};

export function PreremplirUrgence({
  contacts,
  bailleurs,
  onChoisir,
  onSms,
  variante = "encart",
}: Props) {
  const { colors } = useDesign();
  const [q, setQ] = useState("");
  const [chercher, setChercher] = useState(variante !== "boutons");
  const [zoneSms, setZoneSms] = useState(false);
  const [sms, setSms] = useState("");
  const [lecture, setLecture] = useState<LectureSms | null>(null);
  const [choisi, setChoisi] = useState<Remplissage | null>(null);

  const resultats = useMemo(
    () => chercherDansAnnuaire(q, contacts),
    [q, contacts],
  );

  function choisir(r: Remplissage, source: "annuaire" | "sms") {
    setChoisi(r);
    setQ("");
    setLecture(null);
    onChoisir(r, source);
  }

  function lire(texte: string) {
    const t = texte.trim();
    if (!t) return;
    const l = lireSms(t, contacts, bailleurs);
    setZoneSms(false);
    setSms("");
    onSms(l);
    if (l.sure) choisir(l.propositions[0], "sms");
    else {
      setChoisi(null);
      setLecture(l);
    }
  }

  async function coller() {
    let texte = "";
    try {
      texte = await Clipboard.getStringAsync();
    } catch {
      texte = "";
    }
    if (texte.trim()) lire(texte);
    else setZoneSms(true);
  }

  const recherche = chercher ? (
    <SearchField
      value={q}
      onChangeText={setQ}
      placeholder="Locataire, résidence ou téléphone"
      autoFocus={variante === "boutons"}
      testID="urgence-recherche"
    />
  ) : null;

  const boutonSms = (
    <Button
      title={variante === "boutons" ? "Coller" : "Coller le mail ou le SMS"}
      icon={Icons.message}
      variant="secondary"
      size="medium"
      onPress={coller}
      style={variante === "boutons" ? styles.flex : undefined}
      testID="urgence-coller-sms"
    />
  );

  return (
    <View style={styles.bloc} testID="preremplir-urgence">
      {variante === "encart" ? (
        <Card style={styles.carte}>
          <Text style={[styles.titre, { color: colors.text }]}>
            Retrouver dans l&apos;annuaire
          </Text>
          {recherche}
          <Text style={[styles.ou, { color: colors.textSecondary }]}>ou</Text>
          {boutonSms}
        </Card>
      ) : variante === "boutons" ? (
        <>
          <View style={styles.ligne}>
            <Button
              title="Annuaire"
              icon={Icons.search}
              variant="secondary"
              size="medium"
              onPress={() => setChercher((v) => !v)}
              style={styles.flex}
              testID="urgence-ouvrir-recherche"
            />
            {boutonSms}
          </View>
          {recherche}
        </>
      ) : (
        <>
          {recherche}
          <Button
            title="Coller le mail ou le SMS reçu"
            icon={Icons.message}
            variant="ghost"
            size="medium"
            onPress={coller}
            testID="urgence-coller-sms"
          />
        </>
      )}

      {q.trim() && resultats.length ? (
        <ListGroup>
          {resultats.map((r) => (
            <ListRow
              key={r.contactId}
              title={r.titre}
              subtitle={r.detail}
              subtitleSmall
              icon={r.cat === "Résidences" ? Icons.residence : Icons.person}
              onPress={() => choisir(r, "annuaire")}
              testID={`urgence-fiche-${r.contactId}`}
            />
          ))}
        </ListGroup>
      ) : q.trim().length >= 2 ? (
        <Text style={[styles.info, { color: colors.textSecondary }]}>
          Pas dans l&apos;annuaire : remplissez à la main, la fiche sera créée.
        </Text>
      ) : null}

      {zoneSms ? (
        <View style={styles.zone}>
          <TextField
            label="Message reçu"
            value={sms}
            onChangeText={setSms}
            multiline
            placeholder="Collez ici le mail ou le SMS (appui long, Coller)"
            testID="urgence-sms"
          />
          <Button
            title="Lire le message"
            icon={Icons.check}
            size="medium"
            onPress={() => lire(sms)}
            disabled={!sms.trim()}
          />
        </View>
      ) : null}

      {lecture ? (
        lecture.propositions.length ? (
          <View style={styles.zone}>
            <Text style={[styles.info, { color: colors.text }]}>
              Le message peut concerner :
            </Text>
            <ListGroup>
              {lecture.propositions.slice(0, 4).map((r) => (
                <ListRow
                  key={r.contactId}
                  title={r.titre}
                  subtitle={r.detail}
                  subtitleSmall
                  icon={r.cat === "Résidences" ? Icons.residence : Icons.person}
                  onPress={() => choisir(r, "sms")}
                />
              ))}
            </ListGroup>
          </View>
        ) : (
          <Text style={[styles.info, { color: colors.textSecondary }]}>
            Personne de connu dans le message : ce qui a pu être lu est rempli
            ci-dessous, à vérifier.
          </Text>
        )
      ) : null}

      {choisi ? (
        <Text
          style={[styles.info, { color: colors.primary }]}
          testID="urgence-choisi"
        >
          Rempli avec : {choisi.titre}
          {choisi.cat === "Locataires" && choisi.residence
            ? ` (${choisi.residence})`
            : ""}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bloc: { gap: Spacing.two },
  carte: { gap: Spacing.two },
  titre: { fontSize: Type.body, fontWeight: "600" },
  ou: { fontSize: Type.small, textAlign: "center" },
  ligne: { flexDirection: "row", gap: Spacing.two },
  flex: { flex: 1 },
  zone: { gap: Spacing.two },
  info: { fontSize: Type.small, paddingHorizontal: Spacing.one },
});
