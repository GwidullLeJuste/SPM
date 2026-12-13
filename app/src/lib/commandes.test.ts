import type { Commande } from '@/types/models';

import { champsEtape, compterCommandes, etapeSuivante, evenementRecuperation, lireQuantite, resumeCommande, trierCommandes } from './commandes';

const c = (o: Partial<Commande>): Commande => ({
  id: 'c', materiel: 'Volet roulant PVC', quantite: 1, urgent: false, statut: 'a_commander', demandePar: 'u1', createdAt: 0, updatedAt: 0, ...o,
});

it('enchaîne les étapes', () => {
  expect(etapeSuivante('a_commander')).toBe('commandee');
  expect(etapeSuivante('a_recuperer')).toBe('recuperee');
  expect(etapeSuivante('recuperee')).toBeNull();
  expect(champsEtape('commandee', 'p', 5)).toEqual({ statut: 'commandee', commandeeLe: 5, commandeePar: 'p' });
  expect(champsEtape('recuperee', 'r', 6)).toEqual({ statut: 'recuperee', recupereeLe: 6, recupereePar: 'r' });
});

it('trie : urgentes, puis par étape, récupérées à la fin', () => {
  const l = trierCommandes([
    c({ id: 'fini', statut: 'recuperee' }),
    c({ id: 'cmd', statut: 'commandee' }),
    c({ id: 'normal', createdAt: 1 }),
    c({ id: 'urgent', urgent: true, createdAt: 2 }),
  ]);
  expect(l.map((x) => x.id)).toEqual(['urgent', 'normal', 'cmd', 'fini']);
});

it('compte par étape et les urgentes à commander', () => {
  const n = compterCommandes([c({ urgent: true }), c({}), c({ statut: 'a_recuperer', urgent: true })]);
  expect(n.a_commander).toBe(2);
  expect(n.a_recuperer).toBe(1);
  expect(n.urgentes).toBe(1);
});

it('résume et prépare l’événement de récupération', () => {
  const x = c({ quantite: 2, dimensions: '770 × 2300 mm', reference: 'AB12', pour: 'BT 1 · Les Pins', fournisseur: { nom: 'Fournisseur Test', adresse: '1 rue des Essais, Nice', telephone: '06 00 00 00 09' } });
  expect(resumeCommande(x)).toBe('2 × Volet roulant PVC (770 × 2300 mm)');
  const e = evenementRecuperation(x);
  expect(e.titre).toBe('Récupérer commande – Fournisseur Test');
  expect(e.lieu).toBe('Fournisseur Test, 1 rue des Essais, Nice');
  expect(e.notes).toContain('Réf. AB12');
  expect(e.notes).toContain('Pour : BT 1 · Les Pins');
});

it('lit la quantité', () => {
  expect(lireQuantite('1,5')).toBe(1.5);
  expect(lireQuantite('0')).toBeNull();
  expect(lireQuantite('abc')).toBeNull();
});

import { champsManquants, modeleParId, resumeDetails } from './commande-modeles';

it('modèle tablier : champs obligatoires et résumé', () => {
  const m = modeleParId('tablier-vr')!;
  expect(champsManquants(m, { largeur: '770' })).toEqual(['Hauteur finie (mm)', 'Coloris', 'Matériau', 'Lame']);
  const d = { largeur: '770', hauteur: '2300', coloris: 'Blanc', materiau: 'PVC', lame: 'Petite lame' };
  expect(champsManquants(m, d)).toEqual([]);
  expect(resumeDetails(m, d)).toBe('L 770 × H 2300 mm · Blanc · PVC · Petite lame');
  expect(resumeDetails(modeleParId('cylindre'), { type: 'Cylindre européen', cotes: '30 × 40' })).toBe('Cylindre européen · Cotes du cylindre : 30 × 40');
});

import { lienMail, mailCommande, parFournisseur } from './commandes';

it('prépare le mail de commande sans infos du locataire', () => {
  const f = { nom: 'Fournisseur Test', mail: 'contact@fournisseur.test' };
  const a = c({ modele: 'tablier-vr', materiel: 'Tablier de volet roulant', details: { largeur: '770', hauteur: '2300', coloris: 'Blanc', materiau: 'PVC', lame: 'Petite lame' }, reference: 'AB12', pour: 'BT 1 · Mme Test', fournisseur: f });
  const m = mailCommande([a], { nom: 'Patron Test', entreprise: { sigle: 'S.P.M.', nom: 'Entreprise Test', telIntervention: '06 00 00 00 10' } });
  expect(m.a).toBe('contact@fournisseur.test');
  expect(m.objet).toBe('Commande S.P.M. – Tablier de volet roulant');
  expect(m.corps).toContain('- Tablier de volet roulant × 1\n   L 770 × H 2300 mm · Blanc · PVC · Petite lame\n   Réf. AB12');
  expect(m.corps).not.toContain('Mme Test');
  expect(m.corps).toContain('Tél. 06 00 00 00 10');
  expect(lienMail(m)).toMatch(/^mailto:contact@fournisseur\.test\?subject=Commande%20S\.P\.M\./);
  const g = parFournisseur([a, c({ id: 'b', fournisseur: f }), c({ id: 'x', statut: 'commandee', fournisseur: f }), c({ id: 'y' })]);
  expect(g.map((x) => [x.nom, x.commandes.length])).toEqual([['Fournisseur Test', 2], ['Fournisseur à choisir', 1]]);
  expect(mailCommande(g[0].commandes, { entreprise: { sigle: 'S.P.M.', nom: 'E' } }).objet).toBe('Commande S.P.M. – 2 articles');
});

it('porte de garage : cotes hors tout ou de la porte existante ; fenêtre : hors tout et pose en rénovation', () => {
  const pg = modeleParId('porte-garage')!;
  expect(champsManquants(pg, { type: 'Basculante', largeur: '2400', hauteur: '2000', coloris: 'Blanc', motorisation: 'Manuelle' })).toEqual(['Cotes']);
  expect(resumeDetails(pg, { type: 'Basculante', cotes: 'Cotes de la porte existante', largeur: '2400', hauteur: '2000', coloris: 'Blanc', motorisation: 'Manuelle' })).toBe(
    'L 2400 × H 2000 mm (cotes de la porte existante) · Basculante · Blanc · Manuelle',
  );
  const fe = modeleParId('fenetre')!;
  expect(resumeDetails(fe, { type: 'Fenêtre', largeur: '1200', hauteur: '1350', ouverture: '2 vantaux', materiau: 'PVC', coloris: 'Blanc' })).toBe(
    'L 1200 × H 1350 mm (cotes hors tout) · Fenêtre · 2 vantaux · PVC · Blanc · Pose en rénovation',
  );
});

import { libelleBon } from './commandes';

it('ne double pas le « BT »', () => {
  expect(libelleBon('BT 2026 128027')).toBe('BT 2026 128027');
  expect(libelleBon('OS-26-000123')).toBe('OS-26-000123');
  expect(libelleBon('123')).toBe('BT 123');
  expect(libelleBon('')).toBe('');
});
