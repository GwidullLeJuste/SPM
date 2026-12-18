/**
 * Lecteur de bons : textes de test entièrement inventés (mise en page des bons Erilia / DT Batigère).
 */
import { ocrFromText, parseBon } from "./index";

const ERILIA = `
                                                                        ERILIA                                                    PAGE N°       1
                 NOM ET ADRESSE DE L'EXPÉDITEUR
 ERILIA                                                                               BON DE TRAVAUX                     N° 2026 135790
 AGENCE EXEMPLE
 10 rue des Essais
 06000 NICE
 Tél : 04 00 00 00 01                                                                                SPM/SOC PROV DE METALLERIE
 No Intracommunautaire FR00000000000                                                                 56 AV DE GAIRAUT
Réf. fournisseur  F / 0000
Marché n°         2026 000 0 0                                                                       06100 NICE
Objet             Récl. Tech. n° 2026/9999999
SERVICE                 AGENCE EXEMPLE                                      ÉMETTEUR DURAND PAUL                        Tél 06 00 00 00 02
LOCALISATION            MME MARTIN CLAIRE                                   ADRESSE        12 AVENUE DES ESSAIS
Programme 77  LES JARDINS FICTIFS                                                          06400 CANNES
Tranche   TLO1 Ensemble BATB     Escalier 02                       Étage 03
Logement 31     Module                                                                                         Tél. personnel     06 00 00 00 03
Commentaire : Volet roulant de la chambre bloqué en position basse
                                                 Réclamation n° 2026 9999999 1

                 DÉLAI D'EXÉCUTION                 8 JOURS                                PÉRIODE DU              02-11-2026 AU           09-11-2026

 ARTICLE                                  DÉSIGNATION                                       UNITÉ       QUANTITÉ          PRIX UNITAIRE H.T.               TOTAL T.T.C.
ME2-6              Révision, mise en jeu et ajustement d'un                                   FOR          1,00                    74,62                   82,08
                   volet de tout type
 TOTAL H.T.                                                                                                                                                    74,62
`;

const BATIGERE = `
DT 2026-4242 - Remplacement serrure porte de cave

LIEU DE L'INTERVENTION                         FOURNISSEUR
Esc : 01 | Etage : 00 | Porte : 0012           STE PROVENCALE DE METALLERIE
12 RUE DES TESTS                               56 AVENUE DE GAIRAUT
06200 NICE                                     06100 NICE
Réf fournisseur : F/00
Travaux à réaliser entre le 05/11/2026 et le 20/11/2026
MOTIF : Serrure de la porte de cave cassée
`;

/** Autre modèle de DT Batigère (agence PACA), colonnes collées comme sur une photo lue par l'OCR. */
const BATIGERE_PACA = `
BATIGERE-DT-2026-0777
BatigereRhone-Alpes p/c BatigereHabitat
AGENCE PACA DEMANDE DE TRAVAUX
SPACE C 1 Boulevard des Essais 2026 - 0777
06000 NICE
Attente associée n° 2026-000000001 Transmission DT
Saisie le 02/11/2026 10h00 > pen _ 0911202-1208 } Per pégeg
CLIENT - Appel téléphonique Dématérialisée
LIEU DE L'INTERVENTION FOURNISSEUR
M DURAND PAUL STE PROVENCALE DE METTALERIE
Ens:0001\\Eta:03\\Porte B012 56 AVENUE DE GAIRAUT
8 RUE DES ESSAIS
NICE 06100 NICE
06300 NICE
Tél personnel: Réf fournisseur : F/00 Marché:
Télportable: 06 00 00 00 11 Bordereau
Tél bureau :
Demandeur : M DURAND PAUL Votre correspondant:
INTERVENTION
DEMANDE : Parking / garage / Stationnement extérieur / Place occupée
MOTIF : Suite à récla 2026/0001, Monsieur informe ne pas avoir les clés de son garage
mais paie son garage tous les mois.
COMPLEMENT
TECHNIQUE : Merci d'ouvrir la serrure du box n° A12 et de changer la serrure.
Ramener les clés à l'agence.
[Montant estimatif des travaux: 0,00 €TTC
DISPONIBILITE CLIENT :
CLÉS : GARDIEN : MARTIN LUC
Saisie : 05/11/2026 - 12h00m00 / DUPONT ANNE
|Validé : 05/11/2026 - 12h05m59 / DUPONT ANNE
`;

const CDC = `
                                   Bon de Commande
                                   N° F01/Y00001
                                   du 07/12/2026                                              Page 1/1
Adresse de facturation :
CDC Habitat Social
SIRET : 000000000 00000
Comptabilité Fournisseurs                              SARL SOCIETE PROVENCALE DE METALLERIE
10 avenue de l'Exemple
75000 Paris CEDEX 13                                   56 AVENUE DE GAIRAUT
Contact :      DUPONT Jean                             06100 NICE
Travaux à réaliser entre le 07/12/2026 et le 09/12/2026      mail : contact@exemple.fr
Marché n°000000/T00/001     Référence GIE-2026-00-R00-P       Tél : 06 00 00 00 08
                                                             Portable : 06 00 00 00 09
Prestation Parties Privatives
LES OLIVIERS FICTIFS (0F01-000A-01-01)                Occupant actuel : MME MARTIN Claire (000000/00)
LES PINS BAT 4 PLACE DES ESSAIS
06340 DRAP
Appartement n°000001, porte n°25, 02ème étage, Type 3       Portable : 06 00 00 00 07
Prestation                                  P.U.HT (€)      Quantité     Montant HT (€)     TVA (€)
0F01-000A LES OLIVIERS FICTIFS
REV FEN PVC SANS FOURN. (MEX102)                89,00          1,00 U          89,00            8,90
Réglage des paumellesRevissage des accessoires (poignée, ....)Délai d'in tervention : sous 48 heures.Condition d'intervention :
logement occupé.
                                                Total HT                                    89,00 €
`;

describe("lecteur de bons", () => {
  test("bon Erilia", () => {
    const f = parseBon(ocrFromText(ERILIA), "scan.pdf");
    expect(f.bailleur).toBe("Erilia");
    expect(f.numeroBon).toBe("BT 2026 135790");
    expect(f.residence).toBe("Les Jardins Fictifs");
    expect(f.adresse).toEqual({
      codePostal: "06400",
      ville: "Cannes",
      rue: "12 avenue des Essais, Bât B, Esc 02, Étage 3, Apt 31",
    });
    expect(f.locataire).toEqual({
      nom: "Mme Martin Claire",
      telephone: "06 00 00 00 03",
    });
    expect(f.objet).toBe(
      "Volet roulant de la chambre bloqué en position basse",
    );
    expect(f.delaiJours).toBe(8);
    expect(f.dateEmission).toBe("2026-11-02");
    expect(f.dateEcheance).toBe("2026-11-09");
    expect(f.lieuType).toBe("logement_occupe");
    expect(f.confidence).toBe(1);
  });

  test("le numéro du nom de fichier est prioritaire (BT-2026-123456.pdf)", () => {
    expect(parseBon(ocrFromText(ERILIA), "BT-2026-123456.pdf").numeroBon).toBe(
      "BT 2026 123456",
    );
  });

  test("bon Erilia photographié : colonnes collées par l'OCR", () => {
    const f = parseBon(
      ocrFromText(`
ERILIA PAGEN° 1
NOM ET ADRESSE DE L'EXPÉDITEUR
ERILIA BON DE TRAVAUX N° 2026 100001
AGENCE EXEMPLE
10 rue des Essais
06150 CANNES
Tél : 04 00 00 00 01 SPM/SOC PROV DE METALLERIE
No Intracommunautaire_FR00000000000 56 AV DE GAIRAUT
Réf. fournisseur F / 0000
Marché n° 2026 000 0 0 06100 NICE
Provenance
Objet Récl. Tech. n° 2026/0000001
Fax 04 00 00 00 04
SERVICE AGENCE EXEMPLE ÉMETTEUR DURAND PAUL Tél 0400000002
LOCALISATION ADRESSE | M. OU MME MARTIN CLAIRE et LUC
Programme 1000 LES JARDINS FICTIFS 8IMPASSE DES ESSAIS
Tranche TLO1 Ensemble BAT Escalier 08 Étage 01 06400 CANNES
Logement 147 Module E10000147L Tél. mobile 0600000003
L Réclamation n° 2026 0000001 1 l
DÉLAI D'EXÉCUTION 6 JOURS PÉRIODE DU 03-12-2026 AU 08-12-2026
ARTICLE DÉSIGNATION UNITÉ QUANTITÉ PRIX UNITAIRE H.T. TOTAL TTC.)
ME2-6 Révision, mise en jeu et ajustement d'un FOR 1,00 86,00 94,60
ouvrant de tout type
LA PORTE FENETRE DE LA CHAMBRE LAISSE PASSER L'AIR
TOTAL HT. 86,00
`),
    );
    expect(f.numeroBon).toBe("BT 2026 100001");
    expect(f.residence).toBe("Les Jardins Fictifs");
    expect(f.adresse).toEqual({
      codePostal: "06400",
      ville: "Cannes",
      rue: "8 impasse des Essais, Esc 08, Étage 1, Apt 147, Module E10000147L",
    });
    expect(f.locataire).toEqual({
      nom: "M. ou Mme Martin Claire et Luc",
      telephone: "06 00 00 00 03",
    });
    expect(f.objet).toBe("La porte fenetre de la chambre laisse passer l'air");
    expect(f.dateEmission).toBe("2026-12-03");
    expect(f.dateEcheance).toBe("2026-12-08");
  });

  test("locataire nommé = logement occupé, même pour une porte d'entrée", () => {
    const erilia = parseBon(
      ocrFromText(
        ERILIA.replace(
          "Volet roulant de la chambre bloqué en position basse",
          "Barre de seuil porte d'entrée décollée",
        ),
      ),
    );
    expect(erilia.locataire?.nom).toBeTruthy();
    expect(erilia.lieuType).toBe("logement_occupe");
    const cdc = parseBon(
      ocrFromText(CDC.replace("REV FEN PVC", "FERME-PORTE HALL")),
    );
    expect(cdc.locataire?.nom).toBeTruthy();
    expect(cdc.lieuType).toBe("logement_occupe");
  });

  test("DT Batigère", () => {
    const f = parseBon(ocrFromText(BATIGERE), "DT-2026-4242.pdf");
    expect(f.bailleur).toBe("Batigère");
    expect(f.numeroBon).toBe("DT2026-4242");
    expect(f.adresse?.ville).toBe("Nice");
    expect(f.adresse?.codePostal).toBe("06200");
    expect(f.adresse?.rue).toBe("12 rue des Tests, Esc 01, RDC, Porte 12");
    expect(f.objet).toBe("Serrure de la porte de cave cassée");
    expect(f.dateEmission).toBe("2026-11-05");
    expect(f.dateEcheance).toBe("2026-11-20");
    expect(f.lieuType).toBe("parties_communes");
  });
  test("DT Batigère, modèle agence PACA (photo)", () => {
    const f = parseBon(ocrFromText(BATIGERE_PACA), "IMG_0001.jpeg");
    expect(f.bailleur).toBe("Batigère");
    expect(f.numeroBon).toBe("DT2026-0777");
    expect(f.adresse?.codePostal).toBe("06300");
    expect(f.adresse?.ville).toBe("Nice");
    expect(f.adresse?.rue).toBe("8 rue des Essais, Étage 3, Porte B012");
    expect(f.locataire).toEqual({
      nom: "M. Durand Paul",
      telephone: "06 00 00 00 11",
    });
    expect(f.objet).toBe(
      "Merci d'ouvrir la serrure du box n° A12 et de changer la serrure. Ramener les clés à l'agence.",
    );
    expect(f.lieuType).toBe("logement_occupe");
    // dates de la période illisibles : date de validation en bas du bon
    expect(f.dateEmission).toBe("2026-11-05");
    expect(f.warnings).toEqual([]);
  });

  test("DT Batigère, période « entre le … et le … » sous son libellé", () => {
    const f = parseBon(
      ocrFromText(
        BATIGERE_PACA.replace(
          /Saisie le .*\n/,
          "Travaux à réaliser entre le\nSaisie le 02/11/2026 10h00   03/11/2026   04/11/2026 - 12h03   03/11/2026 et le 01/12/2026\n",
        ),
      ),
    );
    expect(f.dateEmission).toBe("2026-11-03");
    expect(f.dateEcheance).toBe("2026-12-01");
  });

  test("DT Batigère : étage lu même sans séparateur", () => {
    const f = parseBon(
      ocrFromText(BATIGERE_PACA.replace("\\Eta:03\\", "Eta:03 ")),
    );
    expect(f.adresse?.rue).toBe("8 rue des Essais, Étage 3, Porte B012");
  });

  test("bon CDC Habitat : « pour le … », remarque du gestionnaire, rez-de-chaussée", () => {
    const f = parseBon(
      ocrFromText(`
Bon de Commande
N° F01/Y00002
du 09/11/2026                                     Page 1/1
Adresse de facturation :
CDC Habitat Social
TSA 00000 SARL SOCIETE PROVENCALE DE METALLERIE
Contact: DUPONT Jean 56 AVENUE DE GAIRAUT
06100 NICE
Travaux à réaliser pour le 13/11/2026 mail : contact@exemple.fr
Marché n°000000/T00/001 Référence GIE-2026-00-R00-P Tél : 06 00 00 00 08
Portable : 06 00 00 00 09
-révision 2 Volet ,salon cuisine
Prestation Parties Privatives
RESIDENCE LES ESSAIS (0F01-000A-01-0B) Occupant actuel : MME MARTIN Claire (000000/00)
RES LES ESSAIS BAT B 50 ROUTE DES ESSAIS
06200 NICE
Appartement n°000001, porte n°13, Rez-de-chaussée, Type 3 Tél. : 06 00 00 00 07 - Portable : 07 00 00 00 07
Prestation P.U.HT (€) Quantité Montant HT (€) TVA (€)
0F01-000A RESIDENCE LES ESSAIS
VOLET ROULANT REVISION (FER303) 120,00 2,00 U 240,00 24,00
Révision d'un volet roulant avec rapport (U)
Total HT 240,00 €
`),
    );
    expect(f.numeroBon).toBe("F01/Y00002");
    expect(f.dateEmission).toBe("2026-11-09");
    expect(f.dateEcheance).toBe("2026-11-13");
    expect(f.objet).toBe("Révision 2 Volet, salon cuisine");
    expect(f.adresse?.rue).toBe(
      "50 route des Essais, Res les Essais Bât B, Porte 13, RDC",
    );
    expect(f.locataire).toEqual({
      nom: "Mme Martin Claire",
      telephone: "07 00 00 00 07",
    });
  });

  test("bon de commande CDC Habitat", () => {
    const f = parseBon(ocrFromText(CDC), "scan.pdf");
    expect(f.bailleur).toBe("CDC Habitat");
    expect(f.numeroBon).toBe("F01/Y00001");
    expect(f.dateEmission).toBe("2026-12-07");
    expect(f.dateEcheance).toBe("2026-12-09");
    expect(f.residence).toBe("Les Oliviers Fictifs");
    expect(f.adresse).toEqual({
      codePostal: "06340",
      ville: "Drap",
      rue: "Place des Essais, Les Pins Bât 4, Porte 25, Étage 2",
    });
    expect(f.locataire).toEqual({
      nom: "Mme Martin Claire",
      telephone: "06 00 00 00 07",
    });
    expect(f.objet).toBe(
      "Réglage des paumelles. Revissage des accessoires (poignée, ....)",
    );
    expect(f.delaiJours).toBe(2);
    expect(f.lieuType).toBe("logement_occupe");
  });
});
