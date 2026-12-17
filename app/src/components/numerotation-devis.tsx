/**
 * Paramètres (patron) : prochain numéro de devis. Les devis reçoivent ensuite leur numéro
 * tout seuls, +1 à chaque fois ; personne ne peut le taper ni le changer sur un devis.
 */
import { useEffect, useState } from "react";
import { Alert, Platform, StyleSheet, Text } from "react-native";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Icons } from "@/components/ui/icon";
import { SectionTitle } from "@/components/ui/section-title";
import { TextField } from "@/components/ui/text-field";
import { Spacing, Type } from "@/constants/theme";
import { useReports } from "@/hooks/use-collection";
import { useDesign } from "@/hooks/use-design";
import {
  formatNumeroDevis,
  lireProchainNumero,
  prochainApres,
} from "@/lib/numero-devis";
import { showToast } from "@/lib/toast";
import { getProchainDevis, setProchainDevis } from "@/services/compteurs";
import { noterJournal } from "@/services/entreprise";

export function NumerotationDevis({
  par,
  onJournal,
}: {
  par: { uid: string; nom: string };
  onJournal: () => void;
}) {
  const { colors } = useDesign();
  const { data: devis } = useReports({ type: "devis" });
  const [actuel, setActuel] = useState<number | null | undefined>(undefined);
  const [texte, setTexte] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getProchainDevis()
      .then((n) => {
        setActuel(n);
        if (n) setTexte(String(n));
      })
      .catch(() => setActuel(null));
  }, []);

  const n = lireProchainNumero(texte);
  // Numéros déjà donnés : jusqu'à « prochain − 1 » du compteur (tous les devis, archives
  // comprises) ; la liste en direct (12 mois) ne sert qu'en plus, si elle va plus loin.
  const minimum = plusGrand(
    actuel ?? null,
    prochainApres((devis ?? []).map((d) => d.numeroDevis)),
  );
  const doublon = n !== null && minimum !== null && n < minimum;

  const enregistrer = async (confirme = false) => {
    if (n === null) return;
    if (!confirme) {
      // Relu au moment d'enregistrer : des devis ont pu être numérotés entre-temps
      const compteur = await getProchainDevis().catch(() => actuel ?? null);
      const min = plusGrand(compteur, minimum);
      if (min !== null && n < min) {
        const msg = `Les numéros jusqu'à ${formatNumeroDevis(min - 1)} ont déjà pu être donnés. En dessous de ${formatNumeroDevis(min)}, deux devis pourraient avoir le même numéro.`;
        if (Platform.OS === "web") {
          if (window.confirm(`${msg}\n\nEnregistrer ${formatNumeroDevis(n)} quand même ?`))
            void enregistrer(true);
        } else
          Alert.alert("Numéro peut-être déjà donné", msg, [
            { text: "Annuler", style: "cancel" },
            {
              text: "Enregistrer quand même",
              style: "destructive",
              onPress: () => void enregistrer(true),
            },
          ]);
        return;
      }
    }
    setBusy(true);
    try {
      await setProchainDevis(n, par.uid);
      await noterJournal(par, ["numeroDevis"]).catch(() => undefined);
      setActuel(n);
      onJournal();
      showToast(`Prochain devis : ${formatNumeroDevis(n)}`);
    } catch {
      showToast("Le numéro n'a pas pu être enregistré.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card style={styles.carte} testID="numerotation-devis">
      <SectionTitle title="Numérotation des devis" />
      <Text style={[styles.petit, { color: colors.textSecondary }]}>
        {actuel
          ? `Le prochain devis recevra le n° ${formatNumeroDevis(actuel)}, puis +1 à chaque devis. Le numéro n'est jamais modifiable sur le devis.`
          : "Indiquez le numéro du prochain devis (celui qui suit votre dernier devis). Ensuite chaque devis reçoit son numéro tout seul, +1 à chaque fois."}
      </Text>
      <TextField
        label="Prochain n° de devis"
        value={texte}
        onChangeText={setTexte}
        placeholder={minimum ? String(minimum) : "Ex. 1250"}
        keyboardType="number-pad"
        maxLength={9}
        error={
          texte.trim() && n === null ? "Un nombre entre 1 et 99 999 999." : null
        }
        hint={n !== null ? `Sera imprimé : ${formatNumeroDevis(n)}` : undefined}
        testID="prochain-devis"
      />
      {doublon ? (
        <Text style={[styles.alerte, { color: colors.warning }]}>
          {`Attention : les numéros jusqu'à ${formatNumeroDevis(minimum - 1)} ont déjà pu être donnés. En dessous de ${formatNumeroDevis(minimum)}, deux devis pourraient avoir le même numéro.`}
        </Text>
      ) : null}
      <Button
        title="Enregistrer le numéro"
        icon={Icons.check}
        variant="secondary"
        loading={busy}
        disabled={n === null || n === actuel || busy}
        onPress={() => void enregistrer()}
        testID="enregistrer-prochain-devis"
      />
    </Card>
  );
}

/** Le plus grand des deux (null : inconnu) */
function plusGrand(a: number | null, b: number | null): number | null {
  if (a === null) return b;
  if (b === null) return a;
  return Math.max(a, b);
}

const styles = StyleSheet.create({
  carte: { gap: Spacing.three },
  petit: { fontSize: Type.small, lineHeight: 20 },
  alerte: { fontSize: Type.small, fontWeight: "600" },
});
