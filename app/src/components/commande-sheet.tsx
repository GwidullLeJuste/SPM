/**
 * Commande de matériel : demande (technicien), suivi des étapes et mail au fournisseur
 * (patron et secrétaires seulement).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { type NewPhoto, PhotoSection } from "@/components/photo-section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Icons } from "@/components/ui/icon";
import { Select } from "@/components/ui/select";
import { Sheet } from "@/components/ui/sheet";
import { TextField } from "@/components/ui/text-field";
import { Spacing, Type } from "@/constants/theme";
import { useDesign } from "@/hooks/use-design";
import {
  champsManquants,
  champsVisibles,
  detailsAGarder,
  MODELES_COMMANDE,
  modeleParId,
} from "@/lib/commande-modeles";
import {
  actionSuivante,
  detailsCommande,
  etapeSuivante,
  cleLien,
  LIBELLE_STATUT,
  lienMail,
  lireQuantite,
  mailCommande,
  TON_STATUT,
} from "@/lib/commandes";
import { formatDateShortFr } from "@/lib/format";
import { showToast } from "@/lib/toast";
import {
  changerEtape,
  createCommande,
  deleteCommande,
  MAX_PHOTOS_COMMANDE,
  newCommandeId,
  updateCommande,
  uploadCommandePhoto,
} from "@/services/commandes";
import { getEntreprise } from "@/services/entreprise";
import type {
  AppUser,
  Commande,
  Contact,
  EvenementPhoto,
  PlanningLien,
  ReportPhoto,
} from "@/types/models";

const enMiniature = (p: EvenementPhoto): ReportPhoto => ({
  path: p.path,
  takenAt: p.takenAt,
  kind: "defaut",
});

const AUTRE = "__autre";

export type ContexteCommande = {
  workOrderId?: string | null;
  reportId?: string | null;
  pour?: string;
  /** Rendez-vous du planning déjà connu (bon) */
  planning?: PlanningLien | null;
  /** Référence proposée quand le bon n'a pas encore de rendez-vous */
  reference?: string;
};

type Props = {
  visible: boolean;
  onClose: () => void;
  /** Commande à voir / modifier ; null = nouvelle demande */
  commande: Commande | null;
  /** Nouvelle demande faite depuis un bon ou un document */
  contexte?: ContexteCommande;
  /** Patron ou secrétaire : étapes, mail au fournisseur, récupération */
  editeur: boolean;
  uid: string;
  fournisseurs: Contact[];
  users: AppUser[];
  /** Ouvre l'événement « récupérer la commande » (patron, secrétaires) */
  onPlanifier?: (c: Commande) => void;
  /** Rendez-vous du planning proposés pour rattacher la commande */
  rdvs: PlanningLien[];
};

/** Mail du fournisseur : fiche de l'annuaire, sinon saisi */
export function mailFournisseur(
  c: Commande,
  fournisseurs: Contact[],
): string | undefined {
  const fiche = c.fournisseur?.contactId
    ? fournisseurs.find((f) => f.id === c.fournisseur?.contactId)
    : undefined;
  return fiche?.mail?.trim() || c.fournisseur?.mail?.trim() || undefined;
}

/** Ouvre la messagerie avec la commande prête (une ou plusieurs commandes du même fournisseur) */
export async function preparerMail(
  l: Commande[],
  fournisseurs: Contact[],
  nom?: string,
): Promise<void> {
  const entreprise = await getEntreprise().catch(() => null);
  const m = mailCommande(
    l.map((c) => ({
      ...c,
      fournisseur: c.fournisseur
        ? { ...c.fournisseur, mail: mailFournisseur(c, fournisseurs) }
        : c.fournisseur,
    })),
    {
      nom,
      entreprise: entreprise ?? {
        sigle: "S.P.M.",
        nom: "Société Provençale de Métallerie",
      },
    },
  );
  if (!m.a)
    showToast(
      "Pas d'adresse mail pour ce fournisseur dans l'annuaire : à compléter dans le mail.",
    );
  try {
    await Linking.openURL(lienMail(m));
  } catch {
    showToast("La messagerie n'a pas pu s'ouvrir.");
  }
}

export function CommandeSheet({
  visible,
  onClose,
  commande,
  contexte,
  editeur,
  uid,
  fournisseurs,
  users,
  onPlanifier,
  rdvs,
}: Props) {
  const { colors } = useDesign();
  const [modele, setModele] = useState<string>("tablier-vr");
  const [materiel, setMateriel] = useState("");
  const [details, setDetails] = useState<Record<string, string>>({});
  const [quantite, setQuantite] = useState("1");
  const [reference, setReference] = useState("");
  const [urgent, setUrgent] = useState(false);
  const [fournisseurId, setFournisseurId] = useState<string | null>(null);
  const [fNom, setFNom] = useState("");
  const [fTel, setFTel] = useState("");
  const [fMail, setFMail] = useState("");
  const [notes, setNotes] = useState("");
  const [lien, setLien] = useState<PlanningLien | null>(null);
  const [photos, setPhotos] = useState<EvenementPhoto[]>([]);
  const photosRef = useRef<EvenementPhoto[]>([]);
  const cid = useRef("");
  const [essai, setEssai] = useState(false);
  const [saving, setSaving] = useState(false);

  const majPhotos = (n: EvenementPhoto[]) => {
    photosRef.current = n;
    setPhotos(n);
  };

  useEffect(() => {
    if (!visible) return;
    setEssai(false);
    cid.current = commande ? commande.id : newCommandeId();
    setModele(commande?.modele ?? (commande ? "autre" : "tablier-vr"));
    setMateriel(commande?.materiel ?? "");
    setDetails(commande?.details ?? {});
    setQuantite(String(commande?.quantite ?? 1).replace(".", ","));
    setUrgent(commande?.urgent ?? false);
    const f = commande?.fournisseur;
    setFournisseurId(f ? (f.contactId ?? AUTRE) : null);
    setFNom(f && !f.contactId ? f.nom : "");
    setFTel(f && !f.contactId ? (f.telephone ?? "") : "");
    setFMail(f && !f.contactId ? (f.mail ?? "") : "");
    setNotes(commande?.notes ?? "");
    const l0 = commande?.planning ?? contexte?.planning ?? null;
    setLien(l0);
    setReference(
      commande
        ? (commande.reference ?? "")
        : (l0?.reference ?? contexte?.reference ?? ""),
    );
    majPhotos(commande?.photos ?? []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, commande?.id]);

  const m = modeleParId(modele) ?? MODELES_COMMANDE[0];
  const demandeur = commande ? commande.demandePar === uid : true;
  const modifiable =
    !commande || editeur || (demandeur && commande.statut === "a_commander");
  const nomDe = (id?: string | null) =>
    users.find((u) => u.uid === id)?.displayName ?? "";

  const optionsFournisseurs = useMemo(
    () => [
      ...fournisseurs.map((f) => ({
        value: f.id,
        label: f.sub ? `${f.nom} · ${f.sub}` : f.nom,
      })),
      { value: AUTRE, label: "Autre fournisseur (saisir)" },
    ],
    [fournisseurs],
  );

  const fournisseurChoisi = (): Commande["fournisseur"] => {
    if (!fournisseurId) return null;
    if (fournisseurId === AUTRE)
      return fNom.trim()
        ? {
            nom: fNom.trim(),
            telephone: fTel.trim() || undefined,
            mail: editeur ? fMail.trim() || undefined : undefined,
          }
        : null;
    const f = fournisseurs.find((x) => x.id === fournisseurId);
    if (!f) return commande?.fournisseur ?? null;
    // Le mail n'est pas recopié : pris dans l'annuaire au moment du mail (patron, secrétaires)
    return {
      contactId: f.id,
      nom: f.nom,
      adresse: f.adresse || undefined,
      telephone: f.tels[0]?.numero,
    };
  };

  const q = lireQuantite(quantite);
  const manquants = m.id === "autre" ? [] : champsManquants(m, details);
  const visibles = champsVisibles(m, details);
  // Commande rattachée à un rendez-vous du planning (obligatoire pour une nouvelle demande)
  const sansRdv = !commande && !lien;
  // Référence (locataire et résidence, ou l'endroit) : obligatoire pour une nouvelle demande
  const sansReference = !commande && !reference.trim();
  const choisirRdv = (l: PlanningLien | null) => {
    // La référence suit le rendez-vous tant qu'elle n'a pas été modifiée à la main
    if (!reference.trim() || reference === lien?.reference)
      setReference(l?.reference ?? "");
    setLien(l);
  };
  const sansPhotoObligatoire = !!m.photoRequise && !photos.length;
  const titreMateriel =
    m.id === "autre" ? materiel.trim() : materiel.trim() || m.titre;

  const enregistrer = async (sansPhotoOk = false) => {
    setEssai(true);
    if (sansRdv) {
      showToast("Choisissez le rendez-vous du planning.");
      return;
    }
    if (sansReference) {
      showToast("Indiquez la référence (locataire ou endroit).");
      return;
    }
    if (sansPhotoObligatoire) {
      showToast(`Photo obligatoire pour : ${m.titre.toLowerCase()}.`);
      return;
    }
    if (!titreMateriel || !q || manquants.length) {
      showToast(
        manquants.length
          ? `${manquants.length} champ${manquants.length > 1 ? "s" : ""} à remplir (en rouge)`
          : "Indiquez le matériel et la quantité.",
      );
      return;
    }
    // Nouvelle demande sans photo de l'existant : on demande confirmation
    if (!commande && !photosRef.current.length && !sansPhotoOk) {
      const msg =
        "Aucune photo de l'existant. Le bureau en a besoin pour commander la bonne pièce.";
      if (Platform.OS === "web") {
        if (window.confirm(`${msg}\n\nEnvoyer quand même sans photo ?`))
          void enregistrer(true);
      } else
        Alert.alert("Envoyer sans photo ?", msg, [
          { text: "Prendre une photo", style: "cancel" },
          { text: "Envoyer sans photo", onPress: () => void enregistrer(true) },
        ]);
      return;
    }
    setSaving(true);
    try {
      const garder = detailsAGarder(m, details);
      const data = {
        modele: m.id,
        details: Object.keys(garder).length ? garder : undefined,
        materiel: titreMateriel,
        quantite: q,
        reference: reference.trim() || undefined,
        urgent,
        fournisseur: fournisseurChoisi(),
        notes: notes.trim() || undefined,
        photos: photosRef.current.length ? photosRef.current : undefined,
        ...(lien ? { planning: lien } : {}),
      };
      if (commande) await updateCommande(commande.id, data);
      else
        await createCommande(
          {
            ...data,
            workOrderId:
              contexte?.workOrderId ??
              (lien?.type === "bon" ? lien.id : undefined),
            reportId: contexte?.reportId ?? undefined,
            pour: contexte?.pour || lien?.libelle || undefined,
          },
          cid.current,
        );
      showToast(commande ? "Commande modifiée" : "Demande envoyée au bureau");
      onClose();
    } catch (e) {
      showToast(
        e instanceof Error
          ? e.message
          : "La commande n'a pas pu être enregistrée.",
      );
    } finally {
      setSaving(false);
    }
  };

  const avancer = async () => {
    if (!commande) return;
    const s = etapeSuivante(commande.statut);
    if (!s) return;
    try {
      await changerEtape(commande.id, s);
      showToast(LIBELLE_STATUT[s]);
      if (s === "a_recuperer" && editeur && onPlanifier)
        onPlanifier({ ...commande, statut: s });
      else onClose();
    } catch {
      showToast("L'étape n'a pas pu être enregistrée.");
    }
  };

  const supprimer = () => {
    if (!commande) return;
    const go = () =>
      deleteCommande(commande.id)
        .then(() => {
          showToast("Commande supprimée");
          onClose();
        })
        .catch(() => showToast("La commande n'a pas pu être supprimée."));
    if (Platform.OS === "web") {
      if (window.confirm(`Supprimer la commande « ${commande.materiel} » ?`))
        go();
    } else
      Alert.alert("Supprimer la commande", commande.materiel, [
        { text: "Annuler", style: "cancel" },
        { text: "Supprimer", style: "destructive", onPress: go },
      ]);
  };

  const ajouterPhoto = async (np: NewPhoto) => {
    if (photosRef.current.length >= MAX_PHOTOS_COMMANDE) {
      showToast(`${MAX_PHOTOS_COMMANDE} photos au plus par commande.`);
      return;
    }
    try {
      const p = await uploadCommandePhoto(cid.current, np);
      majPhotos([...photosRef.current, p]);
      showToast("Photo ajoutée");
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : "La photo n'a pas pu être envoyée.",
      );
    }
  };

  const retirerPhoto = (r: ReportPhoto) =>
    majPhotos(photosRef.current.filter((p) => p.path !== r.path));

  // Celui qui va la chercher (ou le demandeur) peut la marquer récupérée
  const peutRecuperer =
    !!commande &&
    commande.statut === "a_recuperer" &&
    (editeur || commande.recuperateur === uid || demandeur);
  const action = commande ? actionSuivante(commande.statut) : null;

  const suivi = commande ? (
    <View style={styles.suivi}>
      <View style={styles.ligne}>
        <Badge
          label={LIBELLE_STATUT[commande.statut]}
          tone={TON_STATUT[commande.statut]}
        />
        {commande.urgent ? <Badge label="Urgent" tone="danger" /> : null}
      </View>
      <Text style={[styles.info, { color: colors.textSecondary }]}>
        {[
          `Demandée par ${nomDe(commande.demandePar) || "—"} le ${formatDateShortFr(commande.createdAt)}`,
          commande.commandeeLe
            ? `Commandée le ${formatDateShortFr(commande.commandeeLe)}${commande.commandeePar ? ` par ${nomDe(commande.commandeePar)}` : ""}`
            : "",
          commande.preteLe
            ? `Prête chez le fournisseur le ${formatDateShortFr(commande.preteLe)}`
            : "",
          commande.recuperateur
            ? `Récupération : ${nomDe(commande.recuperateur)}`
            : "",
          commande.recupereeLe
            ? `Récupérée le ${formatDateShortFr(commande.recupereeLe)}${commande.recupereePar ? ` par ${nomDe(commande.recupereePar)}` : ""}`
            : "",
          commande.pour ? `Pour : ${commande.pour}` : "",
        ]
          .filter(Boolean)
          .join("\n")}
      </Text>
      {editeur && commande.statut === "a_commander" ? (
        <Button
          title="Préparer le mail au fournisseur"
          icon={Icons.mail}
          variant="secondary"
          fullWidth
          onPress={() =>
            void preparerMail([commande], fournisseurs, nomDe(uid))
          }
          testID="commande-mail"
        />
      ) : null}
      {editeur && action && commande.statut !== "a_recuperer" ? (
        <Button
          title={action}
          icon={Icons.check}
          fullWidth
          onPress={() => void avancer()}
          testID="commande-etape"
        />
      ) : null}
      {commande.statut === "a_recuperer" && commande.evenementId ? (
        <Text style={[styles.info, { color: colors.textSecondary }]}>
          Récupération planifiée dans l&apos;agenda.
        </Text>
      ) : null}
      {editeur &&
      commande.statut === "a_recuperer" &&
      onPlanifier &&
      !commande.evenementId ? (
        <Button
          title="Planifier la récupération"
          icon={Icons.calendar}
          variant="secondary"
          fullWidth
          onPress={() => onPlanifier(commande)}
          testID="commande-planifier"
        />
      ) : null}
      {peutRecuperer ? (
        <Button
          title="Marquer récupérée"
          icon={Icons.check}
          fullWidth
          onPress={() => void avancer()}
          testID="commande-recuperee"
        />
      ) : null}
    </View>
  ) : null;

  const lecture = commande && !modifiable;

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={
        commande
          ? lecture
            ? commande.materiel
            : "Commande de matériel"
          : "Commander du matériel"
      }
    >
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.body}
        testID="commande-sheet"
      >
        {suivi}
        {lecture && commande ? (
          <>
            <Text style={[styles.titre, { color: colors.text }]}>
              {commande.materiel} × {commande.quantite}
            </Text>
            {detailsCommande(commande) ? (
              <Text style={[styles.info, { color: colors.text }]}>
                {detailsCommande(commande)}
              </Text>
            ) : null}
            {commande.reference ? (
              <Text style={[styles.info, { color: colors.text }]}>
                Réf. {commande.reference}
              </Text>
            ) : null}
            {commande.fournisseur ? (
              <Text style={[styles.info, { color: colors.text }]}>
                Fournisseur : {commande.fournisseur.nom}
              </Text>
            ) : null}
            {commande.notes ? (
              <Text style={[styles.info, { color: colors.textSecondary }]}>
                {commande.notes}
              </Text>
            ) : null}
            {photos.length ? (
              <PhotoSection
                kind="defaut"
                title={`Photos (${photos.length})`}
                photos={photos.map(enMiniature)}
                onAdd={ajouterPhoto}
                onRemove={retirerPhoto}
                readOnly
              />
            ) : null}
          </>
        ) : (
          <>
            {!commande && contexte?.pour ? (
              <Text style={[styles.info, { color: colors.textSecondary }]}>
                Pour : {contexte.pour}
              </Text>
            ) : null}
            {contexte?.planning ? (
              <Text
                style={[styles.info, { color: colors.text }]}
                testID="commande-rdv-fixe"
              >
                Rendez-vous : {contexte.planning.libelle}
              </Text>
            ) : (
              <Select
                label="Rendez-vous du planning"
                value={lien ? cleLien(lien) : null}
                options={(lien &&
                !rdvs.some((r) => cleLien(r) === cleLien(lien))
                  ? [lien, ...rdvs]
                  : rdvs
                ).map((r) => ({ value: cleLien(r), label: r.libelle }))}
                onChange={(v) =>
                  choisirRdv(
                    rdvs.find((r) => cleLien(r) === v) ??
                      (lien && cleLien(lien) === v ? lien : null),
                  )
                }
                placeholder="Choisir le rendez-vous"
                hint={
                  essai && sansRdv
                    ? "Obligatoire : la commande est pour quel rendez-vous ?"
                    : "Le bon ou l'événement du planning pour lequel on commande."
                }
                testID="commande-rdv"
              />
            )}
            <Select
              label="Type de matériel"
              value={m.id}
              options={MODELES_COMMANDE.map((x) => ({
                value: x.id,
                label: x.titre,
              }))}
              onChange={(v) => {
                setModele(v);
                if (materiel === m.titre) setMateriel("");
              }}
              testID="modele"
            />
            {m.fixe?.length ? (
              <Text
                style={[
                  styles.rappel,
                  {
                    color: colors.primary,
                    backgroundColor: colors.primarySoft,
                  },
                ]}
                testID="commande-rappel"
              >
                {m.fixe.join(" · ")}
              </Text>
            ) : null}
            <PhotoSection
              kind="defaut"
              title={
                photos.length
                  ? `Photos de l'existant (${photos.length})`
                  : m.photoRequise
                    ? "Photos de l'existant (obligatoire)"
                    : "Photos de l'existant"
              }
              hint={`À prendre : ${m.photos ?? "l'élément à remplacer de près et son étiquette."} Elles montrent au bureau ce qu'il faut commander.`}
              photos={photos.map(enMiniature)}
              onAdd={ajouterPhoto}
              onRemove={retirerPhoto}
            />
            {m.id === "autre" ? (
              <TextField
                label="Matériel"
                value={materiel}
                onChangeText={setMateriel}
                placeholder="Ex. Grille de ventilation inox"
                required
                error={
                  essai && !materiel.trim() ? "Indiquez le matériel." : null
                }
                testID="commande-materiel"
              />
            ) : null}
            {visibles.map((c) =>
              c.type === "choix" && (c.options?.length ?? 0) > 2 ? (
                // Plus de 2 choix : menu déroulant
                <Select
                  key={c.cle}
                  label={c.label}
                  value={details[c.cle] || null}
                  options={(c.options ?? []).map((o) => ({
                    value: o,
                    label: o,
                  }))}
                  onChange={(o) => setDetails((d) => ({ ...d, [c.cle]: o }))}
                  placeholder="Choisir"
                  required={c.requis}
                  error={
                    essai && c.requis && !details[c.cle] ? "À choisir." : null
                  }
                  testID={`champ-${c.cle}`}
                />
              ) : c.type === "choix" ? (
                <View key={c.cle} style={styles.groupe}>
                  <Text
                    style={[
                      styles.label,
                      {
                        color:
                          essai && c.requis && !details[c.cle]
                            ? colors.danger
                            : colors.text,
                      },
                    ]}
                  >
                    {c.label}
                    {c.requis ? " *" : ""}
                  </Text>
                  <View style={styles.chips}>
                    {(c.options ?? []).map((o) => (
                      <Chip
                        key={o}
                        label={o}
                        selected={details[c.cle] === o}
                        onPress={() =>
                          setDetails((d) => ({
                            ...d,
                            [c.cle]: d[c.cle] === o ? "" : o,
                          }))
                        }
                        testID={`champ-${c.cle}-${o}`}
                      />
                    ))}
                  </View>
                </View>
              ) : (
                <TextField
                  key={c.cle}
                  label={c.label}
                  value={details[c.cle] ?? ""}
                  onChangeText={(v) =>
                    setDetails((d) => ({ ...d, [c.cle]: v }))
                  }
                  placeholder={c.placeholder}
                  keyboardType={c.type === "mm" ? "number-pad" : "default"}
                  required={c.requis}
                  error={
                    essai && c.requis && !(details[c.cle] ?? "").trim()
                      ? "À remplir."
                      : null
                  }
                  testID={`champ-${c.cle}`}
                />
              ),
            )}
            <TextField
              label="Quantité"
              value={quantite}
              onChangeText={setQuantite}
              keyboardType="decimal-pad"
              required
              error={essai && !q ? "Quantité invalide." : null}
              testID="commande-quantite"
            />
            <TextField
              label="Référence"
              value={reference}
              onChangeText={setReference}
              placeholder="Ex. Dupont · Les Oliviers ou Local vide-ordures · Les Oliviers"
              hint="Nom du locataire et résidence ; sans locataire, l'endroit dans la résidence. Repris sur le mail au fournisseur."
              required={!commande}
              error={essai && sansReference ? "À remplir." : null}
              testID="commande-reference"
            />
            <Select
              label="Fournisseur"
              value={fournisseurId}
              options={optionsFournisseurs}
              onChange={setFournisseurId}
              placeholder="Choisir dans l'annuaire"
              hint="Fournisseurs de l'annuaire. Facultatif : le bureau peut le choisir."
              testID="commande-fournisseur"
            />
            {fournisseurId === AUTRE ? (
              <>
                <TextField
                  label="Nom du fournisseur"
                  value={fNom}
                  onChangeText={setFNom}
                  testID="commande-f-nom"
                />
                <TextField
                  label="Téléphone (facultatif)"
                  value={fTel}
                  onChangeText={setFTel}
                  keyboardType="phone-pad"
                />
                {editeur ? (
                  <TextField
                    label="Mail (facultatif)"
                    value={fMail}
                    onChangeText={setFMail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                  />
                ) : null}
              </>
            ) : null}
            <View style={styles.groupe}>
              <Text style={[styles.label, { color: colors.text }]}>
                Urgence
              </Text>
              <View style={styles.chips}>
                <Chip
                  label="Normal"
                  selected={!urgent}
                  onPress={() => setUrgent(false)}
                  testID="commande-normal"
                />
                <Chip
                  label="Urgent"
                  icon={Icons.urgent}
                  tone="danger"
                  selected={urgent}
                  onPress={() => setUrgent(true)}
                  testID="commande-urgent"
                />
              </View>
            </View>
            <TextField
              label="Notes (facultatif)"
              value={notes}
              onChangeText={setNotes}
              multiline
              testID="commande-notes"
            />
            <Button
              title={commande ? "Enregistrer" : "Envoyer la demande"}
              icon={Icons.check}
              fullWidth
              loading={saving}
              onPress={() => void enregistrer()}
              testID="commande-enregistrer"
            />
            {commande &&
            (editeur || (demandeur && commande.statut === "a_commander")) ? (
              <Button
                title="Supprimer la commande"
                icon={Icons.close}
                variant="danger"
                fullWidth
                onPress={supprimer}
                testID="commande-supprimer"
              />
            ) : null}
          </>
        )}
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  scroll: { maxHeight: 640 },
  body: { gap: Spacing.three, paddingBottom: Spacing.three },
  suivi: { gap: Spacing.two },
  ligne: { flexDirection: "row", gap: Spacing.two, flexWrap: "wrap" },
  titre: { fontSize: Type.section, fontWeight: "700" },
  info: { fontSize: Type.body, lineHeight: 24 },
  label: { fontSize: Type.body, fontWeight: "600" },
  groupe: { gap: Spacing.two },
  rappel: {
    fontSize: Type.body,
    fontWeight: "600",
    padding: Spacing.two,
    borderRadius: 8,
    overflow: "hidden",
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.two },
});
