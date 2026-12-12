import { attestationFileName, attestationHtml } from './attestation-pdf';
import type { Report } from '@/types/models';

const base: Report = {
  id: 'r1', type: 'attestation', workOrderId: 'w1', numeroBon: '123', bailleur: 'Bailleur Test', residence: 'Les Tilleuls',
  adresse: { rue: '1 rue des Essais', ville: 'Nice' }, lieuType: 'logement_occupe', locataire: { nom: 'Martin Paul', telephone: '0600000001' },
  objet: 'Volet bloqué', dateIntervention: '2026-12-01', constat: 'Treuil cassé', travauxRealises: 'Remplacement du treuil',
  lignes: [{ code: 'X1', designation: 'Treuil <neuf>', quantite: 1, prixUnitaireHT: 10 }], tauxTVA: 10, totalHT: 10, totalTTC: 11,
  photoPaths: [], status: 'brouillon', authorId: 'u1', createdAt: 0, updatedAt: 0,
  intervenant: { uid: 'u1', nom: 'Julien Test', image: 'data:image/svg+xml,a', signedAt: 1 },
};

it('nomme le fichier avec le locataire et l’intervenant', () => {
  expect(attestationFileName(base)).toBe('Attestation - Martin Paul - Julien Test');
  expect(attestationFileName({ ...base, locataire: null, intervenant: null })).toBe('Attestation - Les Tilleuls');
});

it('met le cachet, la signature de l’intervenant et échappe le texte', () => {
  const html = attestationHtml(base, { cachet: 'cachet.jpg' });
  expect(html).toContain('Intervenant : Julien Test');
  expect(html).toContain('class="cachet" src="cachet.jpg"');
  expect(html).toContain('Treuil &lt;neuf&gt;');
  expect(html).toContain('Intervention terminée');
  expect(attestationHtml({ ...base, etatIntervention: 'a_reprendre', resteAFaire: 'Peinture' })).toContain('reste à faire : Peinture');
});

it('fait un devis avec prix et TVA', () => {
  const html = attestationHtml({ ...base, type: 'devis' }, { cachet: 'c.jpg' });
  expect(html).toContain('<h1>DEVIS');
  expect(html).toContain('Total TTC');
  expect(html).not.toContain('Intervention terminée');
  expect(attestationFileName({ ...base, type: 'devis' })).toMatch(/^Devis - /);
});
