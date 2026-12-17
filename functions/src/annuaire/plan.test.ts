import type { Report, WorkOrder } from '../partage/models';
import { isReportEligible, planForReport, planForWorkOrder, workOrderDoc } from './plan';

const wo = (over: Partial<WorkOrder> = {}): Partial<WorkOrder> & { id: string } => ({
  id: 'wo1',
  numeroBon: '2026 000001',
  bailleur: 'Bailleur Test',
  residence: 'Les Tilleuls',
  adresse: { rue: '1 rue des Essais, Bât B, 2e étage, Apt 21', codePostal: '00000', ville: 'Testville' },
  lieuType: 'logement_occupe',
  locataire: { nom: 'M. Exemple', telephone: '0600000001' },
  objet: 'Fuite robinet',
  dateEmission: '2026-03-04',
  sourceFilePath: 'sources/wo1/bon.pdf',
  ...over,
});

describe('planForWorkOrder', () => {
  it('avec locataire : résidence + locataire, BT sur le locataire', () => {
    const p = planForWorkOrder(wo())!;
    expect(p.residence).toMatchObject({
      cat: 'Résidences',
      nom: 'Les Tilleuls',
      adresse: '1 rue des Essais, 00000 Testville',
      ville: 'Testville',
      bailleur: 'Bailleur Test',
    });
    expect(p.residence.docs).toBeUndefined();
    expect(p.locataire).toMatchObject({
      cat: 'Locataires',
      nom: 'M. Exemple',
      sub: 'Bât B · 2e étage · Logt 21 · Les Tilleuls',
      residence: 'Les Tilleuls',
      tels: [{ label: 'Appeler', numero: '06 00 00 00 01' }],
    });
    expect(p.locataire!.docs).toEqual([
      {
        type: 'BT',
        numero: 'BT 2026 000001',
        date: '2026-03-04',
        objet: 'Fuite robinet',
        storagePath: 'sources/wo1/bon.pdf',
        workOrderId: 'wo1',
      },
    ]);
  });
  it('parties communes : BT sur la résidence', () => {
    const p = planForWorkOrder(wo({ lieuType: 'parties_communes', locataire: { nom: 'X' } }))!;
    expect(p.locataire).toBeNull();
    expect(p.residence.docs?.[0].numero).toBe('BT 2026 000001');
  });
  it('sans fichier source : pas de document', () => {
    expect(workOrderDoc(wo({ sourceFilePath: undefined }))).toBeNull();
    const p = planForWorkOrder(wo({ sourceFilePath: undefined, locataire: null }))!;
    expect(p.residence.docs).toBeUndefined();
  });
  it('sans résidence : la rue sert de nom', () => {
    const p = planForWorkOrder(wo({ residence: '', locataire: null }))!;
    expect(p.residence.nom).toBe('1 rue des Essais');
  });
  it('bon vide : rien', () => {
    expect(planForWorkOrder({ id: 'z', residence: '', adresse: { rue: '', ville: '' }, locataire: null })).toBeNull();
  });
});

const report = (over: Partial<Report> = {}): Partial<Report> & { id: string } => ({
  id: 'r1',
  type: 'devis',
  status: 'finalise',
  pdfPath: 'reports/r1/report.pdf',
  numeroBon: '2026 000001',
  bailleur: 'Bailleur Test',
  residence: 'Les Tilleuls',
  adresse: { rue: '1 rue des Essais', ville: 'Testville' },
  lieuType: 'logement_occupe',
  locataire: { nom: 'M. Exemple' },
  objet: 'Remplacement serrure',
  dateIntervention: '2026-03-10',
  workOrderId: 'wo1',
  ...over,
});

describe('planForReport', () => {
  it('attestations jamais', () => {
    expect(planForReport(report({ type: 'attestation' }))).toBeNull();
    expect(isReportEligible(report({ type: 'attestation' }))).toBe(false);
  });
  it('devis brouillon ou sans PDF : ignoré', () => {
    expect(planForReport(report({ status: 'brouillon' }))).toBeNull();
    expect(planForReport(report({ pdfPath: undefined }))).toBeNull();
  });
  it('devis finalisé → doc Devis sur le locataire', () => {
    const p = planForReport(report({ status: 'envoye' }))!;
    expect(p.locataire!.docs).toEqual([
      {
        type: 'Devis',
        numero: 'Devis 2026 000001',
        date: '2026-03-10',
        objet: 'Remplacement serrure',
        storagePath: 'reports/r1/report.pdf',
        reportId: 'r1',
        workOrderId: 'wo1',
      },
    ]);
  });
  it('devis sans bon ni locataire → résidence, numéro résidence + date', () => {
    const p = planForReport(report({ numeroBon: '', locataire: null, workOrderId: null }))!;
    expect(p.locataire).toBeNull();
    expect(p.residence.docs?.[0]).toMatchObject({ numero: 'Devis Les Tilleuls 2026-03-10', type: 'Devis' });
    expect(p.residence.docs?.[0].workOrderId).toBeUndefined();
  });
});
