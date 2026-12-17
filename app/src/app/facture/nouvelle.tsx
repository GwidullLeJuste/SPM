/**
 * Ajouter une facture (fournisseur, essence, péage…) :
 * scanner comme un vrai scanner (téléphone) → PDF, ou importer un PDF / une photo.
 * Le ticket est lu sur l'appareil pour pré-remplir fournisseur, date et montant.
 * « Payé de ma poche » : la somme due à l'ouvrier apparaît chez le patron et les secrétaires.
 * Bon de livraison (matériel reçu ou récupéré, sans prix) : même scan, sans montant ni paiement.
 */
import * as DocumentPicker from "expo-document-picker";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Icon, Icons } from "@/components/ui/icon";
import { Screen } from "@/components/ui/screen";
import { SectionTitle } from "@/components/ui/section-title";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select } from "@/components/ui/select";
import { TextField } from "@/components/ui/text-field";
import { Spacing, Type } from "@/constants/theme";
import { useAuth } from "@/hooks/use-auth";
import { useDesign } from "@/hooks/use-design";
import { readDocument } from "@/lib/bonReader/read";
import { todayIso } from "@/lib/dates";
import { CATEGORIE_LABELS, parseMontant } from "@/lib/factures";
import { parseReceipt } from "@/lib/receiptParser";
import {
  ajoutPage,
  canScan,
  type ScanResult,
  scanAuto,
  scanFacture,
} from "@/lib/scan-facture";
import { montrerCoche } from "@/lib/coche";
import { showToast } from "@/lib/toast";
import { createExpenseWithId, newExpenseId } from "@/services/expenses";
import { envoyerFichierPlusTard } from "@/services/uploads";
import type {
  ExpenseCategory,
  ExpenseNature,
  PaymentMethod,
} from "@/types/models";

type Fichier = {
  uri: string;
  mimeType: string;
  name: string;
  lecture: string;
  scan?: ScanResult;
};

const isoToFr = (iso: string) => iso.split("-").reverse().join("/");
const frToIso = (fr: string) => {
  const m = fr.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : "";
};

export default function NouvelleFacture() {
  const { colors } = useDesign();
  const { user } = useAuth();
  // ?nature=bl : ouvert par « Scanner un bon de livraison »
  const params = useLocalSearchParams<{ scan?: string; nature?: string }>();
  const [nature, setNature] = useState<ExpenseNature>(
    params.nature === "bl" ? "bon_livraison" : "facture",
  );
  const bl = nature === "bon_livraison";
  const doc = bl ? "le bon de livraison" : "la facture";
  const [fichier, setFichier] = useState<Fichier | null>(null);
  const [lecture, setLecture] = useState<string | null>(null);
  const [categorie, setCategorie] = useState<ExpenseCategory>("materiel");
  const [fournisseur, setFournisseur] = useState("");
  const [date, setDate] = useState(isoToFr(todayIso()));
  const [ttc, setTtc] = useState("");
  const [paiement, setPaiement] = useState<PaymentMethod>("carte_societe");
  const [du, setDu] = useState("");
  const [duTouche, setDuTouche] = useState(false);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const lire = async (f: Fichier) => {
    setFichier(f);
    setLecture("Lecture du ticket…");
    try {
      const ocr = await readDocument({
        uri: f.lecture,
        mimeType: f.lecture === f.uri ? f.mimeType : "image/jpeg",
        // image de la 1re page : un nom en .pdf la ferait lire comme un PDF
        name: f.lecture === f.uri ? f.name : "page-1.jpg",
        onProgress: setLecture,
      });
      const r = parseReceipt({ lines: ocr.lines });
      if (r.fournisseur) setFournisseur((v) => v || r.fournisseur!);
      if (r.date) setDate(isoToFr(r.date));
      if (r.montantTTC != null && !bl) {
        setTtc(String(r.montantTTC).replace(".", ","));
        if (!duTouche) setDu(String(r.montantTTC).replace(".", ","));
      }
      if (r.categorie) setCategorie(r.categorie);
      setLecture(
        bl
          ? r.fournisseur
            ? "Bon lu : vérifiez le fournisseur et la date."
            : "Bon illisible : saisissez le fournisseur."
          : r.montantTTC != null || r.fournisseur
            ? "Ticket lu : vérifiez les montants."
            : "Ticket illisible : saisissez les montants.",
      );
    } catch {
      setLecture(
        bl
          ? "Bon illisible : saisissez le fournisseur."
          : "Ticket illisible : saisissez les montants.",
      );
    }
  };

  const scanner = async () => {
    try {
      const s = await scanFacture();
      if (s)
        await lire({
          uri: s.uri,
          mimeType: s.mimeType,
          name: s.name,
          lecture: s.firstPage,
          scan: s,
        });
    } catch {
      showToast("Le scanner n'a pas pu s'ouvrir.");
    }
  };
  // Appli web : une photo par page, ajoutée à la fin du PDF (déjà lu à la 1re page)
  const ajouterPage = async () => {
    if (!fichier?.scan) return;
    try {
      const s = await scanFacture(fichier.scan);
      if (s) {
        setFichier({ ...fichier, uri: s.uri, scan: s });
        showToast(`Page ${s.pages?.length ?? 2} ajoutée au PDF`);
      }
    } catch {
      showToast("Le scanner n'a pas pu s'ouvrir.");
    }
  };
  // « Ajouter une facture » ouvre directement le scanner (téléphone)
  const { scan } = params;
  const scanLance = useRef(false);
  useEffect(() => {
    if (scan === "1" && scanAuto && !scanLance.current) {
      scanLance.current = true;
      scanner();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scan]);

  const importer = async () => {
    const r = await DocumentPicker.getDocumentAsync({
      type: scanAuto ? ["application/pdf"] : ["application/pdf", "image/*"],
      copyToCacheDirectory: true,
    });
    const a = r.canceled ? null : r.assets?.[0];
    if (!a) return;
    const mimeType =
      a.mimeType ??
      (a.name.toLowerCase().endsWith(".pdf")
        ? "application/pdf"
        : "image/jpeg");
    await lire({ uri: a.uri, mimeType, name: a.name, lecture: a.uri });
  };
  const montant = parseMontant(ttc);
  const montantDu =
    !bl && paiement === "avance_ouvrier" ? (parseMontant(du) ?? montant) : null;
  const dateIso = frToIso(date);
  const manques = [
    ...(fichier ? [] : [`la photo ou le PDF de ${doc} (obligatoire)`]),
    ...(fournisseur.trim() ? [] : ["le fournisseur"]),
    ...(montant == null && !bl ? ["le montant"] : []),
    ...(dateIso ? [] : ["la date (jj/mm/aaaa)"]),
  ];

  const enregistrer = async () => {
    if (!user || !fichier || (montant == null && !bl)) return;
    setSaving(true);
    try {
      const id = newExpenseId();
      const ext = fichier.mimeType.includes("pdf")
        ? "pdf"
        : fichier.mimeType.includes("png")
          ? "png"
          : "jpg";
      const path = `expenses/${user.uid}/${id}/1.${ext}`;
      await envoyerFichierPlusTard(fichier.uri, path, fichier.mimeType);
      await createExpenseWithId(id, {
        authorId: user.uid,
        authorName: user.displayName,
        date: dateIso,
        fournisseur: fournisseur.trim(),
        // Bon de livraison : pas de prix, rien à rembourser
        ...(bl ? { nature } : {}),
        categorie: bl ? "materiel" : categorie,
        montantTTC: bl ? 0 : (montant ?? 0),
        paymentMethod: bl ? "carte_societe" : paiement,
        ...(montantDu != null ? { montantDu } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
        photoPaths: [path],
        status: "a_traiter",
      });
      montrerCoche(bl ? "Bon de livraison enregistré" : "Facture enregistrée");
      router.replace(`/facture/${id}`);
    } catch {
      showToast(
        bl
          ? "Le bon de livraison n'a pas pu être enregistré."
          : "La facture n'a pas pu être enregistrée.",
      );
      setSaving(false);
    }
  };

  return (
    <Screen keyboardAvoiding testID="nouvelle-facture">
      <Stack.Screen
        options={{
          title: bl ? "Nouveau bon de livraison" : "Nouvelle facture",
        }}
      />
      <SegmentedControl
        options={[
          { value: "facture", label: "Facture" },
          { value: "bon_livraison", label: "Bon de livraison" },
        ]}
        value={nature}
        onChange={setNature}
        testID="facture-nature"
      />
      <Card>
        <SectionTitle title={bl ? "Le bon de livraison" : "La facture"} />
        {fichier ? (
          <View style={styles.fichier} testID="facture-fichier">
            <Icon
              name={fichier.mimeType.includes("pdf") ? Icons.pdf : Icons.image}
              size={22}
              color={colors.primary}
            />
            <Text
              style={[styles.flex, styles.body, { color: colors.text }]}
              numberOfLines={1}
            >
              {fichier.mimeType.includes("pdf")
                ? (fichier.scan?.pages?.length ?? 0) > 1
                  ? `PDF prêt (${fichier.scan!.pages!.length} pages)`
                  : "PDF prêt"
                : "Photo prête"}{" "}
              · {fichier.name}
            </Text>
          </View>
        ) : (
          <Text style={[styles.body, { color: colors.textSecondary }]}>
            {scanAuto
              ? `Posez ${doc} à plat : le scanner du téléphone (comme dans Notes) détecte la page, la redresse et en fait un PDF.`
              : `Posez ${doc} à plat et photographiez-${bl ? "le" : "la"} en entier : la photo est éclaircie comme un scan et mise en PDF. Plusieurs pages ? Ajoutez-les ensuite.`}
          </Text>
        )}
        {lecture ? (
          <View style={styles.fichier}>
            {lecture.endsWith("…") ? (
              <ActivityIndicator color={colors.primary} />
            ) : null}
            <Text
              style={[styles.small, { color: colors.textSecondary }]}
              testID="lecture-ticket"
            >
              {lecture}
            </Text>
          </View>
        ) : null}
        {canScan ? (
          <Button
            title={fichier ? "Scanner à nouveau" : `Scanner ${doc}`}
            icon={Icons.camera}
            onPress={scanner}
            testID="scanner"
          />
        ) : null}
        {ajoutPage && fichier?.scan ? (
          <Button
            title="Ajouter une page"
            icon={Icons.add}
            variant="secondary"
            onPress={ajouterPage}
            testID="ajouter-page"
          />
        ) : null}
        <Button
          title={
            scanAuto
              ? "Importer un PDF reçu par mail"
              : "Importer un PDF ou une photo"
          }
          icon={Icons.attach}
          variant={canScan ? "ghost" : "secondary"}
          onPress={importer}
          testID="importer-facture"
        />
      </Card>

      <Card>
        {bl ? null : (
          <Select
            label="Type"
            value={categorie}
            options={(Object.keys(CATEGORIE_LABELS) as ExpenseCategory[]).map(
              (k) => ({ value: k, label: CATEGORIE_LABELS[k] }),
            )}
            onChange={setCategorie}
            testID="facture-type"
          />
        )}
        <TextField
          label="Fournisseur"
          value={fournisseur}
          placeholder="Point P, Total, Leroy Merlin…"
          onChangeText={setFournisseur}
          testID="facture-fournisseur"
        />
        <TextField
          label="Date"
          value={date}
          placeholder="jj/mm/aaaa"
          keyboardType="numbers-and-punctuation"
          onChangeText={setDate}
          testID="facture-date"
        />
        {bl ? null : (
          <TextField
            label="Montant TTC (€)"
            value={ttc}
            keyboardType="decimal-pad"
            placeholder="0,00"
            onChangeText={(t) => {
              setTtc(t);
              if (!duTouche) setDu(t);
            }}
            testID="facture-ttc"
          />
        )}
      </Card>

      <Card>
        {bl ? null : (
          <>
            <SectionTitle title="Qui a payé ?" />
            <SegmentedControl
              options={[
                { value: "carte_societe", label: "L'entreprise" },
                { value: "avance_ouvrier", label: "De ma poche" },
              ]}
              value={paiement}
              onChange={setPaiement}
              testID="facture-paiement"
            />
            {paiement === "avance_ouvrier" ? (
              <TextField
                label="Montant qu'on me doit (€)"
                hint="Il apparaît chez le patron et les secrétaires jusqu'au remboursement."
                value={du}
                keyboardType="decimal-pad"
                placeholder="0,00"
                onChangeText={(t) => {
                  setDu(t);
                  setDuTouche(true);
                }}
                testID="facture-du"
              />
            ) : null}
          </>
        )}
        <TextField
          label="Note"
          value={notes}
          placeholder={
            bl
              ? "Matériel reçu, commande, chantier…"
              : "Chantier, bon de travaux…"
          }
          multiline
          onChangeText={setNotes}
        />
      </Card>

      {manques.length ? (
        <Text style={[styles.body, { color: colors.warning }]}>
          Il manque : {manques.join(", ")}.
        </Text>
      ) : null}
      <Button
        title={
          bl ? "Enregistrer le bon de livraison" : "Enregistrer la facture"
        }
        icon={Icons.check}
        disabled={!!manques.length}
        loading={saving}
        onPress={enregistrer}
        testID="enregistrer-facture"
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: "row", gap: Spacing.two },
  fichier: { flexDirection: "row", alignItems: "center", gap: Spacing.two },
  body: { fontSize: Type.body },
  small: { fontSize: Type.small },
});

export { ErreurEcran as ErrorBoundary } from "@/components/erreur-ecran";
