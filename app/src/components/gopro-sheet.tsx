/**
 * Fenêtre « Photos de la GoPro » : se connecte toute seule, montre les photos (la plus
 * récente d'abord), copie celles qui sont cochées puis quitte la GoPro. À monter
 * seulement quand elle est ouverte : la fermer coupe la liaison.
 */
import { Image } from "expo-image";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon, Icons } from "@/components/ui/icon";
import { PressableScale } from "@/components/ui/pressable-scale";
import { Sheet } from "@/components/ui/sheet";
import { Radius, Spacing, Type } from "@/constants/theme";
import { gopro } from "@/gopro";
import type { PhotoCopiee } from "@/gopro/index";
import { useDesign } from "@/hooks/use-design";
import {
  memePhoto,
  messageGopro,
  photosDeLaListe,
  TEXTE_ETAPE,
  type EtapeGopro,
  type PhotoAttendue,
  type PhotoGopro,
} from "@/lib/gopro";
import { supprimerFichier } from "@/lib/hors-ligne/stockage";
import { showToast } from "@/lib/toast";

/** Vignettes chargées d'un coup (le Wi-Fi de la GoPro est lent) */
const PAR_PAGE = 24;

export function GoproSheet({
  attendues,
  onClose,
  onPhotos,
}: {
  /** Photos prises depuis la montre : elles seules sont montrées, cochées si la date convient */
  attendues?: PhotoAttendue[];
  onClose: () => void;
  /** Photos copiées sur l'iPhone ; à effacer après l'envoi */
  onPhotos: (photos: (PhotoCopiee & { chemin: string })[]) => void;
}) {
  const { colors } = useDesign();
  const [essai, setEssai] = useState(0);
  const [etape, setEtape] = useState<EtapeGopro>("recherche");
  const [erreur, setErreur] = useState<string | null>(null);
  const [photos, setPhotos] = useState<PhotoGopro[] | null>(null);
  const [vignettes, setVignettes] = useState<Record<string, string>>({});
  const [visibles, setVisibles] = useState(PAR_PAGE);
  const [choisies, setChoisies] = useState<string[]>([]);
  const [copie, setCopie] = useState<number | null>(null);
  const ouverte = useRef(true);
  const aPrendre = useRef(attendues);

  useEffect(() => {
    ouverte.current = true;
    return () => {
      ouverte.current = false;
    };
  }, []);

  useEffect(() => {
    let actif = true;
    void gopro
      .connecter((e) => actif && setEtape(e))
      .then((r) => {
        if (!actif) return;
        if (r.erreur !== undefined) setErreur(r.erreur);
        else {
          const liste = photosDeLaListe(r.liste);
          const voulues = aPrendre.current;
          const retenues = voulues
            ? liste.filter((p) => voulues.some((v) => v.chemin === p.chemin))
            : liste;
          setPhotos(retenues);
          if (voulues)
            setChoisies(
              retenues
                .filter((p) =>
                  voulues.some(
                    (v) => v.chemin === p.chemin && memePhoto(p, v.takenAt),
                  ),
                )
                .map((p) => p.chemin),
            );
        }
      });
    return () => {
      actif = false;
      void gopro.fermer();
    };
  }, [essai]);

  // Vignettes une par une, en pause pendant la copie des photos entières
  const enCopie = copie !== null;
  const suivante = enCopie
    ? undefined
    : photos?.slice(0, visibles).find((p) => vignettes[p.chemin] === undefined)
        ?.chemin;
  useEffect(() => {
    if (!suivante) return;
    let actif = true;
    void gopro.vignette(suivante).then((r) => {
      if (actif)
        setVignettes((v) => ({
          ...v,
          [suivante]: r.erreur === undefined ? r.uri : "",
        }));
    });
    return () => {
      actif = false;
    };
  }, [suivante]);

  const reessayer = () => {
    setErreur(null);
    setPhotos(null);
    setVignettes({});
    setChoisies([]);
    setEtape("recherche");
    setEssai((n) => n + 1);
  };

  const cocher = (chemin: string) =>
    setChoisies((c) =>
      c.includes(chemin) ? c.filter((x) => x !== chemin) : [...c, chemin],
    );

  const joindre = async () => {
    const copiees: (PhotoCopiee & { chemin: string })[] = [];
    let rate: string | null = null;
    for (const chemin of choisies) {
      setCopie(copiees.length);
      const r = await gopro.photo(chemin);
      if (r.erreur === undefined) copiees.push({ ...r, chemin });
      if (!ouverte.current) break;
      if (r.erreur === undefined) continue;
      // Une photo illisible n'empêche pas les autres ; une liaison coupée, si
      rate = r.erreur;
      if (rate !== "photo") break;
    }
    // D'abord quitter la GoPro : l'iPhone retrouve Internet pour envoyer
    if (ouverte.current && copiees.length) await gopro.fermer();
    // Fenêtre fermée pendant la copie : rien n'est joint, rien ne reste sur l'iPhone
    if (!ouverte.current) {
      copiees.forEach((p) => supprimerFichier(p.uri));
      return;
    }
    if (!copiees.length) {
      setCopie(null);
      setErreur(rate ?? "inconnue");
      return;
    }
    if (rate)
      showToast(
        `${copiees.length} photo${copiees.length > 1 ? "s" : ""} sur ${choisies.length}. ${messageGopro(rate)}`,
      );
    onPhotos(copiees);
    onClose();
  };

  const n = choisies.length;
  return (
    <Sheet
      visible
      onClose={onClose}
      title="Photos de la GoPro"
      fixe={
        photos?.length && !erreur ? (
          <View style={styles.barre}>
            <Button
              title={
                enCopie
                  ? `Copie ${Math.min(copie + 1, n)} sur ${n}`
                  : n
                    ? `Joindre ${n} photo${n > 1 ? "s" : ""}`
                    : "Touchez les photos à joindre"
              }
              icon={Icons.add}
              loading={enCopie}
              disabled={!n}
              onPress={joindre}
              fullWidth
              testID="gopro-joindre"
            />
          </View>
        ) : undefined
      }
    >
      {erreur ? (
        <View style={styles.bloc}>
          <EmptyState
            icon={Icons.warning}
            title="Photos non récupérées"
            message={messageGopro(erreur)}
          />
          <Button
            title="Réessayer"
            onPress={reessayer}
            fullWidth
            testID="gopro-reessayer"
          />
        </View>
      ) : !photos ? (
        <View style={styles.attente} accessibilityLiveRegion="polite">
          <ActivityIndicator size="large" />
          <Text style={[styles.texte, { color: colors.text }]}>
            {TEXTE_ETAPE[etape]}
          </Text>
          <Text style={[styles.aide, { color: colors.textSecondary }]}>
            GoPro allumée, à côté de l&apos;iPhone. Si l&apos;iPhone demande de
            rejoindre son réseau, touchez « Rejoindre ».
          </Text>
        </View>
      ) : !photos.length ? (
        <EmptyState
          icon={Icons.image}
          title="Aucune photo"
          message={
            attendues
              ? "Les photos prises depuis la montre ne sont pas sur cette GoPro."
              : "La carte de la GoPro ne contient pas de photo."
          }
        />
      ) : (
        <View style={styles.bloc}>
          <View style={styles.grille}>
            {photos.slice(0, visibles).map((p, i) => {
              const cochee = choisies.includes(p.chemin);
              const uri = vignettes[p.chemin];
              return (
                <PressableScale
                  key={p.chemin}
                  onPress={() => cocher(p.chemin)}
                  disabled={enCopie}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: cochee, disabled: enCopie }}
                  accessibilityLabel={`Photo ${i + 1}`}
                  testID={`gopro-photo-${i}`}
                  style={[
                    styles.case,
                    {
                      backgroundColor: colors.backgroundSelected,
                      borderColor: cochee ? colors.primary : "transparent",
                    },
                  ]}
                >
                  {uri ? (
                    <Image
                      source={{ uri }}
                      style={StyleSheet.absoluteFill}
                      contentFit="cover"
                      cachePolicy="memory"
                    />
                  ) : uri === "" ? (
                    <Icon
                      name={Icons.image}
                      size={28}
                      color={colors.textSecondary}
                    />
                  ) : (
                    <ActivityIndicator />
                  )}
                  {cochee ? (
                    <View
                      style={[
                        styles.coche,
                        {
                          backgroundColor: colors.primary,
                          borderColor: colors.onPrimary,
                        },
                      ]}
                    >
                      <Icon
                        name={Icons.check}
                        size={16}
                        color={colors.onPrimary}
                      />
                    </View>
                  ) : null}
                </PressableScale>
              );
            })}
          </View>
          {photos.length > visibles ? (
            <Button
              title="Voir plus de photos"
              variant="secondary"
              disabled={enCopie}
              onPress={() => setVisibles((v) => v + PAR_PAGE)}
              fullWidth
            />
          ) : null}
        </View>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  barre: { paddingHorizontal: Spacing.three, paddingVertical: Spacing.two },
  bloc: { gap: Spacing.three },
  attente: {
    alignItems: "center",
    gap: Spacing.three,
    paddingVertical: Spacing.five,
  },
  texte: { fontSize: Type.section, fontWeight: "700", textAlign: "center" },
  aide: { fontSize: Type.body, textAlign: "center" },
  grille: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.two },
  case: {
    flexBasis: "30%",
    flexGrow: 1,
    maxWidth: "32%",
    aspectRatio: 1,
    borderRadius: Radius.medium,
    borderWidth: 4,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  coche: {
    position: "absolute",
    top: 4,
    right: 4,
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
});
