import { notifsBon, notifsCommande, notifsFacture, quandFr, texteRappel } from './messages';

const t = (j: number, h: number, m = 0) => Date.UTC(2026, 11, j, h - 1, m); // heure de Paris
const now = t(14, 8);
const bon = (o: object) => ({
  residence: 'Les Mimosas',
  adresse: { rue: '1 rue X', ville: 'Nice' },
  objet: 'Volet roulant bloqué',
  status: 'planifie',
  rdv: { start: t(14, 10), end: t(14, 11) },
  assignedTo: ['R'],
  ...o,
}) as never;

describe('notifications', () => {
  it('date de Paris', () => {
    expect(quandFr(t(14, 10))).toBe('lun. 14 déc. à 10:00');
  });

  it('nouveau rendez-vous, sans prévenir celui qui l’a posé', () => {
    const n = notifsBon('b1', bon({ rdv: null, assignedTo: [] }), bon({ assignedTo: ['R', 'L'], updatedBy: 'L' }), now);
    expect(n).toEqual([{ uids: ['R'], titre: 'Nouveau rendez-vous', corps: 'lun. 14 déc. à 10:00 · Les Mimosas, Nice\nVolet roulant bloqué', url: '/bon/b1' }]);
  });

  it('rendez-vous déplacé', () => {
    const n = notifsBon('b1', bon({}), bon({ rdv: { start: t(14, 14), end: t(14, 15) }, updatedBy: 'S' }), now);
    expect(n).toHaveLength(1);
    expect(n[0].titre).toBe('Rendez-vous déplacé');
    expect(n[0].corps).toBe('Les Mimosas, Nice : lun. 14 déc. à 14:00 (au lieu de lun. 14 déc. à 10:00)');
  });

  it('retiré du planning ; rien pour un rendez-vous passé ou sans changement', () => {
    expect(notifsBon('b1', bon({}), bon({ rdv: null, assignedTo: [], updatedBy: 'S' }), now)[0].titre).toBe('Rendez-vous retiré');
    expect(notifsBon('b1', bon({}), bon({ objet: 'autre' }), now)).toEqual([]);
    expect(notifsBon('b1', bon({ rdv: null }), bon({}), t(15, 8))).toEqual([]);
  });

  it('pas de nom ni de téléphone de locataire', () => {
    const n = notifsBon('b1', null, bon({ locataire: { nom: 'Mme X', telephone: '0600000000' } }), now);
    expect(JSON.stringify(n)).not.toMatch(/Mme X|0600000000/);
  });

  it('factures', () => {
    const f = { authorId: 'R', authorName: 'Romain', fournisseur: 'Quincaillerie', montantTTC: 42.5, date: '2026-12-14', status: 'a_traiter', paymentMethod: 'avance_ouvrier' } as never;
    expect(notifsFacture('f1', null, f, ['A', 'S', 'R'])).toEqual([{ uids: ['A', 'S'], titre: 'Nouvelle facture à traiter', corps: 'Romain · Quincaillerie · 42,50 €', url: '/facture/f1' }]);
    const remb = notifsFacture('f1', f, { ...(f as object), status: 'rembourse' } as never, ['A']);
    expect(remb[0]).toMatchObject({ uids: ['R'], titre: 'Facture remboursée' });
    expect(notifsFacture('f1', f, f, ['A'])).toEqual([]);
  });

  it('rappel du soir', () => {
    expect(texteRappel({ attestations: 2, devis: 1, sansAttestation: 0 })).toBe('Il vous reste 2 attestations à finir et 1 devis à finir.');
    expect(texteRappel({ attestations: 0, devis: 0, sansAttestation: 1 })).toBe("Il vous reste 1 intervention d'aujourd'hui sans attestation.");
    expect(texteRappel({ attestations: 0, devis: 0, sansAttestation: 0 })).toBeNull();
  });
});

describe('commande de matériel', () => {
  const c = { materiel: 'Tablier de volet roulant', quantite: 1, urgent: true, details: { largeur: '770', hauteur: '2300' }, demandePar: 'T1' };
  it('prévient le bureau à la création, sauf le demandeur', () => {
    const n = notifsCommande('k1', null, c, ['A', 'S', 'T1'], 'Romain');
    expect(n).toEqual([
      { uids: ['A', 'S'], titre: 'Matériel à commander · urgent', corps: 'Romain : Tablier de volet roulant (L 770 × H 2300 mm)', url: '/commandes?id=k1' },
    ]);
  });
  it('rien à la modification', () => {
    expect(notifsCommande('k1', c, { ...c, quantite: 2 }, ['A'], 'Romain')).toEqual([]);
  });
});
