import { parMois } from './par-mois';

it('regroupe par mois, le plus récent d’abord, sans date à la fin', () => {
  const g = parMois(['2026-11-03', '2026-12-01', null, '2026-12-20'], (d) => d);
  expect(g.map((x) => [x.label, x.items.length])).toEqual([
    ['Décembre 2026', 2],
    ['Novembre 2026', 1],
    ['Sans date', 1],
  ]);
});
