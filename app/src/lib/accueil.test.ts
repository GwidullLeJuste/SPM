import { bonsNonIntervenus, documentsNonTraites, fraisATraiter, interventionsNonFaites } from './accueil';
import type { Expense, Report, WorkOrder } from '@/types/models';

const bon = (id: string, p: Partial<WorkOrder> = {}): WorkOrder =>
  ({ id, numeroBon: id, bailleur: 'Erilia', residence: 'R', adresse: { rue: '', codePostal: '', ville: 'Nice' }, lieuType: 'logement', locataire: null, objet: 'x', dateEmission: '2026-12-01', delaiJours: null, dateEcheance: null, status: 'a_planifier', assignedTo: [], rdv: null, createdBy: 'a', createdAt: 0, updatedAt: 0, ...p }) as WorkOrder;

const TODAY = '2026-12-12';

describe('bonsNonIntervenus', () => {
  it('trie urgences, retards puis échéances, sans les bons terminés', () => {
    const l = bonsNonIntervenus(
      [
        bon('sans-echeance'),
        bon('proche', { dateEcheance: '2026-12-14' }),
        bon('retard-1', { dateEcheance: '2026-12-11' }),
        bon('termine', { status: 'termine', urgence: true }),
        bon('urgence', { urgence: true, status: 'planifie' }),
        bon('retard-5', { dateEcheance: '2026-12-07' }),
        bon('loin', { dateEcheance: '2026-12-30' }),
      ],
      TODAY,
    ).map((w) => w.id);
    expect(l).toEqual(['urgence', 'retard-5', 'retard-1', 'proche', 'loin', 'sans-echeance']);
  });
});

describe('interventionsNonFaites', () => {
  it('garde les bons au planning non terminés, par date', () => {
    const slot = (start: number) => ({ start, end: start + 1 });
    const l = interventionsNonFaites([
      bon('b', { status: 'planifie', rdv: slot(20) }),
      bon('fait', { status: 'termine', rdv: slot(1) }),
      bon('sans-rdv', { status: 'planifie' }),
      bon('a', { status: 'en_cours', rdv: slot(10) }),
    ]).map((w) => w.id);
    expect(l).toEqual(['a', 'b']);
  });
});

describe('documentsNonTraites', () => {
  const r = (id: string, p: Partial<Report>): Report => ({ id, type: 'attestation', status: 'finalise', authorId: 'u1', updatedAt: 0, ...p }) as Report;
  const docs = [
    r('brouillon', { status: 'brouillon' }),
    r('envoye', { status: 'envoye' }),
    r('devis', { type: 'devis' }),
    r('recent', { updatedAt: 5 }),
    r('ancien', { updatedAt: 1, authorId: 'u2', intervenant: { uid: 'u3', nom: 'X', image: null, signedAt: null } }),
  ];
  it('seulement les finalisés du bon type, les plus anciens d’abord', () => {
    expect(documentsNonTraites(docs, 'attestation').map((d) => d.id)).toEqual(['ancien', 'recent']);
    expect(documentsNonTraites(docs, 'devis').map((d) => d.id)).toEqual(['devis']);
  });
  it('un technicien ne voit que les siens (auteur ou intervenant)', () => {
    expect(documentsNonTraites(docs, 'attestation', 'u3').map((d) => d.id)).toEqual(['ancien']);
    expect(documentsNonTraites(docs, 'attestation', 'u1').map((d) => d.id)).toEqual(['recent']);
  });
});

describe('fraisATraiter', () => {
  it('garde les notes à traiter', () => {
    const e = (id: string, status: Expense['status']) => ({ id, status, createdAt: 0 }) as Expense;
    expect(fraisATraiter([e('a', 'a_traiter'), e('b', 'valide'), e('c', 'rembourse')]).map((x) => x.id)).toEqual(['a']);
  });
});
