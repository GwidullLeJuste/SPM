/**
 * Lecteur de bons : textes de test entièrement inventés (mise en page des bons Erilia / DT Batigère).
 */
import { ocrFromText, parseBon } from './index';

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

describe('lecteur de bons', () => {
  test('bon Erilia', () => {
    const f = parseBon(ocrFromText(ERILIA), 'scan.pdf');
    expect(f.bailleur).toBe('Erilia');
    expect(f.numeroBon).toBe('BT 2026 135790');
    expect(f.residence).toBe('Les Jardins Fictifs');
    expect(f.adresse).toEqual({ codePostal: '06400', ville: 'Cannes', rue: '12 avenue des Essais, Bât B, Esc 02, Étage 3, Apt 31' });
    expect(f.locataire).toEqual({ nom: 'Mme Martin Claire', telephone: '06 00 00 00 03' });
    expect(f.objet).toBe('Volet roulant de la chambre bloqué en position basse');
    expect(f.delaiJours).toBe(8);
    expect(f.dateEmission).toBe('2026-11-02');
    expect(f.dateEcheance).toBe('2026-11-09');
    expect(f.lieuType).toBe('logement_occupe');
    expect(f.confidence).toBe(1);
  });

  test('le numéro du nom de fichier est prioritaire (BT-2026-123456.pdf)', () => {
    expect(parseBon(ocrFromText(ERILIA), 'BT-2026-123456.pdf').numeroBon).toBe('BT 2026 123456');
  });

  test('DT Batigère', () => {
    const f = parseBon(ocrFromText(BATIGERE), 'DT-2026-4242.pdf');
    expect(f.bailleur).toBe('Batigère');
    expect(f.numeroBon).toBe('DT2026-4242');
    expect(f.adresse?.ville).toBe('Nice');
    expect(f.adresse?.codePostal).toBe('06200');
    expect(f.adresse?.rue).toBe('12 rue des Tests, Esc 01, RDC, Porte 12');
    expect(f.objet).toBe('Serrure de la porte de cave cassée');
    expect(f.dateEmission).toBe('2026-11-05');
    expect(f.dateEcheance).toBe('2026-11-20');
    expect(f.lieuType).toBe('parties_communes');
  });
});
