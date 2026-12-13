/**
 * Fiche d'un bon de travaux : infos, locataire, gestionnaire, fichier d'origine,
 * et ses attestations / devis associés (création directe depuis le bon).
 */
import {
  bonDeCommande,
  bonsAvecAttestation,
  commandePosee,
  detailsCommande,
  LIBELLE_FILTRE,
  libelleBon,
  lienBon,
  ouEstMateriel,
  phraseOu,
  referenceBon,
  resumeCommande,
  TON_STATUT,
} from "@/lib/commandes";
import { CommandeFlux } from "@/components/commande-flux";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { AccesBon } from "@/components/acces-bon";
import { ActionsRdv } from "@/components/actions-rdv";
import { useMemo, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { DocumentsLies } from "@/components/documents-lies";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { Tuile } from "@/components/ui/tuile";
import { RegularisationBon } from "@/components/regularisation-bon";
import { openStoredFile } from "@/lib/open-file";
import { EmptyState } from "@/components/ui/empty-state";
import { Icons } from "@/components/ui/icon";
import { ListGroup, ListRow } from "@/components/ui/list-row";
import { Screen } from "@/components/ui/screen";
import { Sheet } from "@/components/ui/sheet";
import { TextField } from "@/components/ui/text-field";
import { updateWorkOrder } from "@/services/workOrders";
import { SectionTitle } from "@/components/ui/section-title";
import { Spacing, Type } from "@/constants/theme";
import {
  useCommandes,
  useContacts,
  useReports,
  useUsers,
  useWorkOrder,
} from "@/hooks/use-collection";
import { useAuth } from "@/hooks/use-auth";
import { useDesign } from "@/hooks/use-design";
import {
  contactMail,
  contactPhone,
  copyAdresse,
  copyMail,
  copyPhone,
  openItinerary,
} from "@/lib/contact-actions";
import { quiOuOu } from "@/lib/bonLabels";
import { daysLate, isOverdue } from "@/lib/dates";
import {
  formatAdresse,
  formatDateLongFr,
  formatDateShortFr,
  formatPhoneFr,
  formatTime,
  statusLabel,
} from "@/lib/format";
import { findGestionnaire } from "@/lib/gestionnaire";
import { documentsDuBon } from "@/lib/liens";
import { exportBon } from "@/lib/export-bon";
import { couleurBon, techsDuBon } from "@/lib/technicien";
import { showToast } from "@/lib/toast";
import type { Commande, WorkOrder } from "@/types/models";

/** Suite administrative d'un bon terminé (patron et secrétaires) */
const SUITE_BON: WorkOrder["status"][] = [
  "termine",
  "a_regulariser",
  "facture",
  "paye",
];

const TON: Record<WorkOrder["status"], BadgeTone> = {
  a_planifier: "danger",
  planifie: "primary",
  en_cours: "warning",
  termine: "success",
  devis_a_faire: "primary",
  a_regulariser: "danger",
  facture: "warning",
  paye: "success",
  annule: "neutral",
};

export default function BonScreen() {
  const { id, ba } = useLocalSearchParams<{ id: string; ba?: string }>();
  // Variante à choisir par Ludwig : A = bouton dans la carte, B = carte à part au-dessus
  const varianteBa = ba === "B" ? "B" : "A";
  const { colors } = useDesign();
  const { role, user } = useAuth();
  const { data: wo, loading } = useWorkOrder(id);
  const { data: reports } = useReports();
  const { data: contacts } = useContacts();
  const { data: users } = useUsers();
  const [endroitOuvert, setEndroitOuvert] = useState(false);
  const [commandeOuverte, setCommandeOuverte] = useState(false);
  /** Commande liée au bon ouverte (suivi) */
  const [commandeVue, setCommandeVue] = useState<Commande | null>(null);
  const [endroit, setEndroit] = useState("");
  const [enregistre, setEnregistre] = useState(false);
  const [regulOuverte, setRegulOuverte] = useState(false);
  const editeur = role === "admin" || role === "secretaire";
  const { data: commandes } = useCommandes(user?.uid, editeur);
  /** Commandes de matériel liées à ce bon */
  const commandesDuBon = useMemo(
    () => (commandes ?? []).filter((c) => bonDeCommande(c) === id),
    [commandes, id],
  );
  const attestees = useMemo(
    () => bonsAvecAttestation(reports ?? []),
    [reports],
  );
  const nomDe = (uid?: string | null) =>
    (users ?? []).find((u) => u.uid === uid)?.displayName ?? "";

  const docs = useMemo(
    () => (wo && reports ? documentsDuBon(wo, reports) : []),
    [wo, reports],
  );
  const gest = useMemo(
    () =>
      wo
        ? (wo.contactSurPlace ??
          (contacts ? findGestionnaire(wo, contacts) : null))
        : null,
    [wo, contacts],
  );

  if (!wo) {
    return (
      <Screen>
        <Stack.Screen options={{ title: "Bon de travaux" }} />
        {loading ? (
          <ActivityIndicator color={colors.primary} />
        ) : (
          <EmptyState
            icon={Icons.documents}
            title="Bon introuvable"
            message="Ce bon n'existe plus."
          />
        )}
      </Screen>
    );
  }

  const n = wo.numeroBon.trim();
  const titre = wo.urgence ? "Urgence" : /^bt\b/i.test(n) ? n : `BT ${n}`;
  const equipe = new Map((users ?? []).map((u) => [u.uid, u]));
  if (user && !equipe.has(user.uid)) equipe.set(user.uid, user);
  const techs = techsDuBon(wo.assignedTo, equipe);
  const noms = techs.map((u) => u.displayName);
  const changerStatut = async (status: WorkOrder["status"]) => {
    if (status === wo.status) return;
    try {
      await updateWorkOrder(wo.id, { status });
      showToast(`Bon : ${statusLabel(status).toLowerCase()}`);
    } catch {
      showToast("Impossible d'enregistrer.");
    }
  };
  /** Le bon de l'urgence est arrivé : on le joint, l'urgence devient ce bon */
  const bonArrive = () =>
    router.push({ pathname: "/bon/nouveau", params: { urgenceId: wo.id } });
  const boutonBonArrive = (
    <Button
      title="Le bon est arrivé"
      icon={Icons.documents}
      onPress={bonArrive}
      fullWidth
      testID="bon-arrive"
    />
  );
  const texteBonArrive = (
    <Text style={[styles.meta, { color: colors.textSecondary }]}>
      Le bailleur a envoyé le bon de travaux ? Joignez-le : l&apos;urgence
      devient ce bon et ses attestations passent au n° du bon.
    </Text>
  );
  const nouveau = (type: "attestation" | "devis") =>
    router.push({
      pathname: "/document/nouveau",
      params: { wo: wo.id, type, nouveau: "1" },
    });

  return (
    <Screen testID="fiche-bon">
      <Stack.Screen options={{ title: titre }} />
      {wo.urgence && varianteBa === "B" ? (
        <Card testID="carte-bon-attendu">
          <Text style={[styles.titreUrgence, { color: colors.danger }]}>
            Bon de travaux pas encore reçu
          </Text>
          {texteBonArrive}
          {boutonBonArrive}
        </Card>
      ) : null}
      <Card
        accentColor={couleurBon(wo.assignedTo, equipe) ?? undefined}
        testID="carte-bon"
      >
        <Text style={[styles.h1, { color: colors.text }]}>{titre}</Text>
        <Text style={[styles.meta, { color: colors.textSecondary }]}>
          {wo.bailleur}
        </Text>
        <View style={styles.badges}>
          <Badge label={statusLabel(wo.status)} tone={TON[wo.status]} />
          {wo.rdv ? (
            <Badge
              label={`${formatDateLongFr(wo.rdv.start)} · ${formatTime(wo.rdv.start)}`}
              tone="primary"
            />
          ) : null}
          {isOverdue(wo) ? (
            <Badge label={`${daysLate(wo)} j de retard`} tone="danger" />
          ) : null}
        </View>
        <Text style={[styles.objet, { color: colors.text }]}>{wo.objet}</Text>
        {wo.urgence && varianteBa === "A" ? (
          <View style={styles.bonArrive}>
            {boutonBonArrive}
            {texteBonArrive}
          </View>
        ) : null}
        {wo.exUrgence ? (
          <View style={styles.exUrgence} testID="ex-urgence">
            <Text style={[styles.meta, { color: colors.textSecondary }]}>
              Urgence ({wo.exUrgence.numero}) · bon reçu le{" "}
              {formatDateShortFr(new Date(wo.exUrgence.recuLe))}
              {wo.exUrgence.parNom ? ` par ${wo.exUrgence.parNom}` : ""}
            </Text>
            {wo.exUrgence.piecePath ? (
              <Button
                title="Message de l'urgence"
                icon={Icons.image}
                variant="ghost"
                size="medium"
                onPress={() =>
                  openStoredFile(wo.exUrgence!.piecePath!).catch(() =>
                    showToast("Le fichier n'a pas pu être ouvert."),
                  )
                }
                testID="voir-piece-urgence"
              />
            ) : null}
          </View>
        ) : null}
        {wo.dateEcheance ? (
          <Text style={[styles.meta, { color: colors.textSecondary }]}>
            Échéance : {formatDateLongFr(wo.dateEcheance)}
          </Text>
        ) : null}
        {techs.length ? (
          <View style={styles.badges} testID="assignes">
            {techs.map((t) => (
              <View
                key={t.uid}
                style={[
                  styles.puce,
                  { borderColor: t.color ?? colors.primary },
                ]}
              >
                <View
                  style={[
                    styles.point,
                    { backgroundColor: t.color ?? colors.primary },
                  ]}
                />
                <Text style={[styles.meta, { color: colors.text }]}>
                  {t.displayName}
                </Text>
              </View>
            ))}
          </View>
        ) : (
          <Text style={[styles.meta, { color: colors.textSecondary }]}>
            {wo.assignedTo.length ? "Assigné à un collègue" : "Non assigné"}
          </Text>
        )}
        {wo.notes?.trim() ? (
          <Text style={[styles.meta, { color: colors.textSecondary }]}>
            Note : {wo.notes.trim()}
          </Text>
        ) : null}
        <Button
          title={
            wo.sourceFilePath
              ? wo.urgence
                ? "Voir la pièce jointe"
                : "Voir le bon (PDF)"
              : "PDF du bon"
          }
          icon={
            !wo.sourceFilePath || /\.pdf$/i.test(wo.sourceFilePath)
              ? Icons.pdf
              : Icons.image
          }
          variant="secondary"
          onPress={() =>
            exportBon(wo, { noms }).catch(() =>
              showToast("Le fichier n'a pas pu être ouvert."),
            )
          }
          testID="voir-fichier"
        />
      </Card>

      {editeur && SUITE_BON.includes(wo.status) ? (
        <Card testID="suite-bon">
          <Select
            label="Suite du bon"
            value={wo.status}
            options={SUITE_BON.map((v) => ({
              value: v,
              label: statusLabel(v),
            }))}
            onChange={(v) => void changerStatut(v)}
            hint="À régulariser : le bailleur doit renvoyer le bon avec d'autres codes BPU."
            testID="choix-suite-bon"
          />
          {wo.status === "a_regulariser" ? (
            <Button
              title="Bon régularisé reçu"
              icon={Icons.check}
              onPress={() => setRegulOuverte(true)}
              testID="bon-regularise"
            />
          ) : null}
        </Card>
      ) : null}
      {wo.regularisation ? (
        <Card testID="regularisation-info">
          <Text style={[styles.meta, { color: colors.text }]}>
            Régularisé le{" "}
            {new Date(wo.regularisation.recuLe).toLocaleDateString("fr-FR")}
            {wo.regularisation.parNom ? ` par ${wo.regularisation.parNom}` : ""}
            {wo.regularisation.documents?.length
              ? " · codes de l'attestation mis à jour"
              : ""}
          </Text>
          {wo.regularisation.fichierPath ? (
            <Button
              title="Voir le bon renvoyé"
              icon={Icons.documents}
              variant="secondary"
              onPress={() =>
                openStoredFile(wo.regularisation!.fichierPath!).catch(() =>
                  showToast("Le fichier n'a pas pu être ouvert."),
                )
              }
              testID="voir-bon-renvoye"
            />
          ) : null}
        </Card>
      ) : null}
      <RegularisationBon
        visible={regulOuverte}
        onClose={() => setRegulOuverte(false)}
        wo={wo}
        attestations={docs.filter((d) => d.type === "attestation")}
      />

      <AccesBon wo={wo} contacts={contacts} />
      <ActionsRdv wo={wo} />

      <ListGroup>
        <ListRow
          icon={Icons.location}
          title={wo.residence || wo.adresse.ville}
          subtitle={formatAdresse(wo.adresse)}
          onPress={() => openItinerary(wo.adresse)}
          onLongPress={() => copyAdresse(wo.adresse)}
          accessibilityHint="Ouvre l'itinéraire"
        />
        {wo.locataire ? (
          <ListRow
            icon={Icons.phone}
            title={wo.locataire.nom}
            subtitle={[
              "Locataire",
              wo.locataire.telephone
                ? formatPhoneFr(wo.locataire.telephone)
                : "pas de téléphone",
            ].join(" · ")}
            onPress={
              wo.locataire.telephone
                ? () => contactPhone(wo.locataire!.telephone, wo.locataire!.nom)
                : undefined
            }
            onLongPress={
              wo.locataire.telephone
                ? () => copyPhone(wo.locataire!.telephone)
                : undefined
            }
          />
        ) : (
          <ListRow
            icon={Icons.person}
            title={quiOuOu(wo)}
            subtitle={
              wo.lieuType === "parties_communes"
                ? "Pas de locataire · toucher pour modifier l'endroit"
                : "Pas de locataire"
            }
            onPress={
              wo.lieuType === "parties_communes"
                ? () => {
                    setEndroit(wo.endroit ?? "");
                    setEndroitOuvert(true);
                  }
                : undefined
            }
            testID="modifier-endroit"
          />
        )}
        {gest ? (
          <ListRow
            icon={Icons.phone}
            title={gest.nom}
            subtitle={[
              `${gest.role} de la résidence`,
              gest.telephone
                ? formatPhoneFr(gest.telephone)
                : "Pas de téléphone",
            ].join(" · ")}
            onPress={
              gest.telephone
                ? () => contactPhone(gest.telephone, gest.nom)
                : undefined
            }
            onLongPress={
              gest.telephone ? () => copyPhone(gest.telephone) : undefined
            }
          />
        ) : null}
        {gest?.mail ? (
          <ListRow
            icon={Icons.mail}
            title={gest.mail}
            subtitle="E-mail · appui long pour copier"
            onPress={() => contactMail(gest.mail, gest.nom)}
            onLongPress={() => copyMail(gest.mail)}
          />
        ) : null}
      </ListGroup>

      <View style={styles.section} testID="documents-associes">
        <SectionTitle
          title="Attestations et devis associés"
          count={docs.length}
        />
        {!reports ? (
          <ActivityIndicator color={colors.primary} />
        ) : (
          <DocumentsLies
            reports={docs}
            vide="Aucune attestation ni devis pour ce bon."
          />
        )}
        <View style={styles.tuiles}>
          <Tuile
            title="Attestation"
            icon={Icons.add}
            run={() => nouveau("attestation")}
            testID="bon-nouvelle-attestation"
          />
          <Tuile
            title="Devis"
            icon={Icons.add}
            run={() => nouveau("devis")}
            testID="bon-nouveau-devis"
          />
          <Tuile
            title="Commander"
            icon={Icons.commander}
            run={() => setCommandeOuverte(true)}
            testID="bon-commander-docs"
          />
        </View>
      </View>

      <View style={styles.section} testID="commandes-associees">
        <SectionTitle title="Commande associée" count={commandesDuBon.length} />
        {commandesDuBon.length ? (
          <ListGroup>
            {commandesDuBon.map((c, i) => {
              const posee = commandePosee(c, attestees);
              return (
                <ListRow
                  key={c.id}
                  icon={Icons.documents}
                  title={resumeCommande(c)}
                  subtitle={[
                    detailsCommande(c),
                    c.fournisseur?.nom
                      ? `Fournisseur : ${c.fournisseur.nom}`
                      : "",
                    c.statut === "recuperee" && c.recupereePar
                      ? `${c.livree ? "Reçue par" : "Récupérée par"} ${nomDe(c.recupereePar)}`
                      : "",
                    c.statut === "recuperee"
                      ? phraseOu(ouEstMateriel(c, nomDe))
                      : "",
                  ]
                    .filter(Boolean)
                    .join("\n")}
                  subtitleLines={4}
                  right={
                    <Badge
                      label={
                        posee ? LIBELLE_FILTRE.posee : LIBELLE_FILTRE[c.statut]
                      }
                      tone={posee ? "success" : TON_STATUT[c.statut]}
                    />
                  }
                  chevron
                  separator={i < commandesDuBon.length - 1}
                  onPress={() => setCommandeVue(c)}
                  testID={`bon-commande-${c.id}`}
                />
              );
            })}
          </ListGroup>
        ) : (
          <Text style={{ color: colors.textSecondary }}>
            Aucune commande de matériel pour ce bon.
          </Text>
        )}
      </View>
      <CommandeFlux
        visible={commandeVue !== null}
        onClose={() => setCommandeVue(null)}
        commande={
          commandesDuBon.find((c) => c.id === commandeVue?.id) ?? commandeVue
        }
      />
      <CommandeFlux
        visible={commandeOuverte}
        onClose={() => setCommandeOuverte(false)}
        commande={null}
        contexte={{
          workOrderId: wo.id,
          planning: wo.rdv ? lienBon(wo) : null,
          reference: referenceBon(wo),
          pour: [libelleBon(wo.numeroBon), wo.residence]
            .filter(Boolean)
            .join(" · "),
        }}
      />
      <Sheet
        visible={endroitOuvert}
        onClose={() => setEndroitOuvert(false)}
        title="Endroit"
      >
        <View style={{ gap: Spacing.three }}>
          <TextField
            label="Endroit dans les parties communes"
            value={endroit}
            onChangeText={setEndroit}
            placeholder="Ex. : hall bât A, local poubelles, parking, portail"
            testID="champ-endroit"
          />
          <Button
            title="Enregistrer"
            icon={Icons.check}
            loading={enregistre}
            onPress={async () => {
              setEnregistre(true);
              try {
                await updateWorkOrder(wo.id, { endroit: endroit.trim() });
                showToast("Endroit enregistré");
                setEndroitOuvert(false);
              } catch {
                showToast("L'endroit n'a pas pu être enregistré.");
              } finally {
                setEnregistre(false);
              }
            }}
            testID="enregistrer-endroit"
          />
        </View>
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  puce: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1.5,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  point: { width: 10, height: 10, borderRadius: 5 },
  h1: { fontSize: Type.title ?? 22, fontWeight: "700" },
  meta: { fontSize: Type.small },
  objet: { fontSize: Type.body, marginTop: Spacing.one },
  badges: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.one,
    marginVertical: Spacing.one,
  },
  section: { gap: Spacing.two },
  tuiles: { flexDirection: "row", gap: Spacing.two },
  titreUrgence: { fontSize: Type.body, fontWeight: "600" },
  bonArrive: { gap: Spacing.one, marginTop: Spacing.two },
  exUrgence: { alignItems: "flex-start", gap: Spacing.one },
});
