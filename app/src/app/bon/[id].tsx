/**
 * Fiche d'un bon de travaux, dans l'ordre utile sur le chantier :
 * 1. où aller (adresse, codes d'accès) ; 2. Y aller / Appeler / Prévenir puis le gros bouton
 * de l'étape (Je commence, attestation, Terminé) ; 3. ce qu'il y a à faire ;
 * 4. la suite administrative (bureau) ; 5. le reste replié pour le technicien et ouvert pour
 * le bureau : attestations et devis, matériel, contacts, détails et historique du bon.
 */
import {
  bonDeCommande,
  attestationsFaites,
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
import { BonEtape } from "@/components/bon-etape";
import { useEffect, useMemo, useRef, useState } from "react";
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
import { PressableScale } from "@/components/ui/pressable-scale";
import { Screen } from "@/components/ui/screen";
import { Sheet } from "@/components/ui/sheet";
import { TextField } from "@/components/ui/text-field";
import { updateWorkOrder } from "@/services/workOrders";
import { SectionRepliable } from "@/components/ui/section-repliable";
import { OmbreSurFond, Radius, Spacing, Type } from "@/constants/theme";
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
import { etapeFicheBon } from "@/lib/etape-fiche-bon";
import { exportBon } from "@/lib/export-bon";
import { techsDuBon } from "@/lib/technicien";
import { montrerCoche } from "@/lib/coche";
import { showToast } from "@/lib/toast";
import { AvatarTech } from "@/components/avatar-tech";
import { BulleBailleur } from "@/components/bulle-bailleur";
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
  const { id, regul } = useLocalSearchParams<{ id: string; regul?: string }>();
  return <FicheBon id={id} regul={regul} />;
}

/** La fiche d'un bon ; `volet` : affichée à côté de la liste (écrans larges), sans en-tête */
export function FicheBon({
  id,
  regul,
  volet,
}: {
  id: string;
  regul?: string;
  volet?: boolean;
}) {
  const { colors, fondImage } = useDesign();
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
  // Arrivé depuis « Nouveau bon » avec un bon régularisé : la fiche s'ouvre tout de suite
  const regulDemandee = useRef(regul === "1");
  useEffect(() => {
    if (regulDemandee.current && wo && editeur) {
      regulDemandee.current = false;
      setRegulOuverte(true);
    }
  }, [wo, editeur]);
  const { data: commandes } = useCommandes(user?.uid, editeur);
  /** Commandes de matériel liées à ce bon */
  const commandesDuBon = useMemo(
    () => (commandes ?? []).filter((c) => bonDeCommande(c) === id),
    [commandes, id],
  );
  const attestees = useMemo(() => attestationsFaites(reports ?? []), [reports]);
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
        {volet ? null : <Stack.Screen options={{ title: "Bon de travaux" }} />}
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
  const titre = wo.urgence
    ? "Intervention sans bon"
    : /^bt\b/i.test(n)
      ? n
      : `BT ${n}`;
  const equipe = new Map((users ?? []).map((u) => [u.uid, u]));
  // Pastilles : soi-même aussi (un technicien ne lit pas les fiches de ses collègues)
  const equipeEtMoi = new Map(equipe);
  if (user) equipeEtMoi.set(user.uid, user);
  if (user && !equipe.has(user.uid)) equipe.set(user.uid, user);
  const techs = techsDuBon(wo.assignedTo, equipe);
  const noms = techs.map((u) => u.displayName);
  const changerStatut = async (status: WorkOrder["status"]) => {
    if (status === wo.status) return;
    try {
      await updateWorkOrder(wo.id, { status });
      // Bon fait, facturé ou payé : coche de réussite ; autre état : simple message
      if (SUITE_BON.includes(status) && status !== "a_regulariser")
        montrerCoche(`Bon ${statusLabel(status).toLowerCase()}`);
      else showToast(`Bon : ${statusLabel(status).toLowerCase()}`);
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
      Le bailleur a envoyé le bon de travaux ? Joignez-le : l&apos;intervention
      devient ce bon et ses attestations passent au n° du bon.
    </Text>
  );
  const nouveau = (type: "attestation" | "devis") =>
    router.push({
      pathname: "/document/nouveau",
      params: { wo: wo.id, type, nouveau: "1" },
    });

  const surFond = [{ color: colors.surFond }, fondImage && OmbreSurFond];
  const lieu = wo.residence || wo.adresse.ville;
  const adresse = formatAdresse(wo.adresse);
  const qui = quiOuOu(wo);
  const note = wo.notes?.trim();

  const urgenceBloc = wo.urgence ? (
    <View style={styles.bonArrive}>
      {boutonBonArrive}
      {texteBonArrive}
    </View>
  ) : null;

  return (
    <Screen testID="fiche-bon">
      {volet ? null : <Stack.Screen options={{ title: titre }} />}

      {/* 1. Le bon : bailleur et n° en grand, puis son état */}
      <View style={styles.tete} testID="carte-bon">
        {wo.bailleur?.trim() ? (
          <BulleBailleur bailleur={wo.bailleur} size={56} />
        ) : null}
        <View style={styles.flex}>
          {wo.bailleur?.trim() ? (
            <Text style={[styles.meta, surFond]}>{wo.bailleur}</Text>
          ) : null}
          <Text style={[styles.numero, surFond]} accessibilityRole="header">
            {titre}
          </Text>
        </View>
        {wo.assignedTo.length ? (
          <AvatarTech
            assignedTo={wo.assignedTo}
            users={equipeEtMoi}
            size={40}
            testID="pastilles-bon"
          />
        ) : null}
      </View>
      <View style={styles.badges}>
        <Badge label={statusLabel(wo.status)} tone={TON[wo.status]} />
        {wo.urgence ? <Badge label="Urgent" tone="danger" /> : null}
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

      {/* 2. Sur place : qui, où aller, Y aller / Appeler / SMS */}
      <Card>
        <PressableScale
          onPress={() => void openItinerary(wo.adresse)}
          onLongPress={() => copyAdresse(wo.adresse)}
          accessibilityRole="button"
          accessibilityLabel={[qui, lieu, adresse].filter(Boolean).join(", ")}
          accessibilityHint="Ouvre l'itinéraire. Appui long pour copier l'adresse"
          style={styles.ou}
          testID="adresse-bon"
        >
          {qui ? (
            <Text style={[styles.lieu, { color: colors.text }]}>{qui}</Text>
          ) : null}
          {lieu ? (
            <Text style={[styles.adresse, { color: colors.text }]}>{lieu}</Text>
          ) : null}
          {adresse ? (
            <Text
              style={[styles.qui, { color: colors.textSecondary }]}
              selectable
            >
              {adresse}
            </Text>
          ) : null}
        </PressableScale>
        {/* puis le gros bouton de l'étape */}
        <ActionsRdv
          wo={wo}
          yAllerSecondaire={
            !!reports && !!etapeFicheBon(wo, reports, user?.uid)
          }
        />
      </Card>

      <AccesBon wo={wo} contacts={contacts} />

      {/* Attend les documents : sinon « Faire l'attestation » en créerait une seconde */}
      {reports ? <BonEtape wo={wo} reports={reports} uid={user?.uid} /> : null}
      {urgenceBloc}

      {/* 3. Ce qu'il y a à faire */}
      {wo.objet?.trim() || note || wo.dateEcheance ? (
        <Card testID="a-faire">
          <Text style={[styles.etiquette, { color: colors.textSecondary }]}>
            À faire
          </Text>
          {wo.objet?.trim() ? (
            <Text style={[styles.objet, { color: colors.text }]} selectable>
              {wo.objet.trim()}
            </Text>
          ) : null}
          {note ? (
            <Text style={[styles.note, { color: colors.text }]} selectable>
              <Text style={styles.gras}>Note : </Text>
              {note}
            </Text>
          ) : null}
          {wo.dateEcheance ? (
            <Text
              style={[
                styles.meta,
                {
                  color: isOverdue(wo) ? colors.danger : colors.textSecondary,
                },
              ]}
            >
              Échéance : {formatDateLongFr(wo.dateEcheance)}
            </Text>
          ) : null}
        </Card>
      ) : null}

      {/* 4. Bureau : suite administrative */}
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
          <Button
            title={
              wo.status === "a_regulariser"
                ? "Bon régularisé reçu"
                : "Ajouter un bon régularisé"
            }
            icon={wo.status === "a_regulariser" ? Icons.check : Icons.add}
            variant={wo.status === "a_regulariser" ? "primary" : "secondary"}
            onPress={() => setRegulOuverte(true)}
            testID="bon-regularise"
          />
        </Card>
      ) : null}
      {/* Intervention faite mais bon pas encore passé en « Terminé » */}
      {editeur &&
      !SUITE_BON.includes(wo.status) &&
      wo.status !== "annule" &&
      docs.some((d) => d.type === "attestation") ? (
        <Button
          title="Ajouter un bon régularisé"
          icon={Icons.add}
          variant="secondary"
          onPress={() => setRegulOuverte(true)}
          testID="bon-regularise"
        />
      ) : null}
      <RegularisationBon
        visible={regulOuverte}
        onClose={() => setRegulOuverte(false)}
        wo={wo}
        attestations={docs.filter((d) => d.type === "attestation")}
      />

      {/* 5. Le reste, replié pour le technicien, ouvert pour le bureau */}
      <View testID="documents-associes">
        <SectionRepliable
          title="Attestations et devis"
          count={docs.length}
          resume={docs.length ? undefined : "Aucun pour ce bon"}
          initialOpen={editeur}
          testID="section-documents"
        >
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
        </SectionRepliable>
      </View>

      <View testID="commandes-associees">
        <SectionRepliable
          title="Matériel commandé"
          count={commandesDuBon.length}
          resume={
            commandesDuBon.length
              ? undefined
              : "Aucune commande de matériel pour ce bon"
          }
          key={commandesDuBon.length ? "avec" : "sans"}
          initialOpen={commandesDuBon.length > 0}
          testID="section-commandes"
        >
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
                          posee
                            ? LIBELLE_FILTRE.posee
                            : LIBELLE_FILTRE[c.statut]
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
            <Text style={[styles.vide, { color: colors.textSecondary }]}>
              Aucune commande de matériel pour ce bon.
            </Text>
          )}
          {!commandesDuBon.length ? (
            <Button
              title="Commander du matériel"
              icon={Icons.commander}
              variant="secondary"
              onPress={() => setCommandeOuverte(true)}
              testID="bon-commander"
            />
          ) : null}
        </SectionRepliable>
      </View>

      <SectionRepliable
        title="Contacts"
        resume={
          [wo.locataire?.nom?.trim(), gest?.nom].filter(Boolean).join(" · ") ||
          "Adresse et gestionnaire"
        }
        initialOpen={editeur}
        testID="section-contacts"
      >
        <ListGroup>
          <ListRow
            icon={Icons.location}
            title={lieu}
            subtitle={adresse}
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
                  ? () =>
                      contactPhone(wo.locataire!.telephone, wo.locataire!.nom)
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
              title={qui}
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
      </SectionRepliable>

      <SectionRepliable
        title="Détails du bon"
        resume={[titre, wo.bailleur, noms.join(", ")]
          .filter(Boolean)
          .join(" · ")}
        initialOpen={editeur}
        testID="section-details"
      >
        <Card>
          <Ligne label="Bon" valeur={titre} />
          {wo.bailleur ? <Ligne label="Bailleur" valeur={wo.bailleur} /> : null}
          {techs.length ? (
            <View style={styles.badges} testID="assignes">
              {techs.map((t) => (
                <View
                  key={t.uid}
                  style={[styles.puce, { borderColor: colors.separator }]}
                >
                  <Text style={[styles.puceTexte, { color: colors.text }]}>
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
          {wo.exUrgence ? (
            <View style={styles.historique} testID="ex-urgence">
              <Text style={[styles.meta, { color: colors.textSecondary }]}>
                Sans bon ({wo.exUrgence.numero}) · bon reçu le{" "}
                {formatDateShortFr(new Date(wo.exUrgence.recuLe))}
                {wo.exUrgence.parNom ? ` par ${wo.exUrgence.parNom}` : ""}
              </Text>
              {wo.exUrgence.piecePath ? (
                <Button
                  title="Message reçu (sans bon)"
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
          {wo.regularisation ? (
            <View style={styles.historique} testID="regularisation-info">
              <Text style={[styles.meta, { color: colors.textSecondary }]}>
                Régularisé le{" "}
                {new Date(wo.regularisation.recuLe).toLocaleDateString("fr-FR")}
                {wo.regularisation.parNom
                  ? ` par ${wo.regularisation.parNom}`
                  : ""}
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
            </View>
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
      </SectionRepliable>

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
          // Le bon lui-même, même pas encore planifié
          planning: lienBon(wo),
          residence: wo.residence,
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

/** Ligne « libellé : valeur » des détails */
function Ligne({ label, valeur }: { label: string; valeur: string }) {
  const { colors } = useDesign();
  return (
    <Text style={[styles.ligne, { color: colors.text }]} selectable>
      <Text style={{ color: colors.textSecondary }}>{label} : </Text>
      {valeur}
    </Text>
  );
}

const styles = StyleSheet.create({
  puce: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1.5,
    borderRadius: Radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
    minHeight: 32,
  },
  tete: { flexDirection: "row", alignItems: "center", gap: Spacing.two },
  flex: { flex: 1 },
  numero: { fontSize: Type.largeTitle, fontWeight: "800" },
  puceTexte: { fontSize: Type.small, fontWeight: "600" },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.one },
  ou: { gap: Spacing.one, paddingVertical: Spacing.one },
  lieu: { fontSize: Type.header, fontWeight: "800" },
  adresse: { fontSize: Type.bodyLarge, lineHeight: 24, fontWeight: "600" },
  qui: { fontSize: Type.body, lineHeight: 22 },
  meta: { fontSize: Type.small },
  etiquette: { fontSize: Type.small, fontWeight: "700" },
  objet: { fontSize: Type.bodyLarge, lineHeight: 25, fontWeight: "600" },
  note: { fontSize: Type.body, lineHeight: 23 },
  gras: { fontWeight: "700" },
  ligne: { fontSize: Type.body, lineHeight: 23 },
  vide: { fontSize: Type.body },
  tuiles: { flexDirection: "row", gap: Spacing.two },
  bonArrive: { gap: Spacing.one },
  historique: { alignItems: "flex-start", gap: Spacing.one },
});

export { ErreurEcran as ErrorBoundary } from "@/components/erreur-ecran";
