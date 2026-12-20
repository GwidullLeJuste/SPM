import { buildIcs, escapeText, eventDescription, eventSummary, foldLine, icsDate } from './ics';

const base = {
  id: 'wo-1',
  numeroBon: '2026 000001',
  bailleur: 'Erilia',
  residence: 'Les Oliviers Fictifs',
  adresse: { rue: '1 rue de l’Exemple, Bât A', codePostal: '06000', ville: 'Nice' },
  lieuType: 'logement_occupe' as const,
  locataire: { nom: 'Mme Martin Claire', telephone: '06 00 00 00 07' },
  objet: 'Serrure porte palière bloquée',
  status: 'planifie' as const,
  rdv: { start: Date.UTC(2026, 11, 14, 8, 0), end: Date.UTC(2026, 11, 14, 9, 0) },
  updatedAt: Date.UTC(2026, 11, 1),
};

describe('ics', () => {
  it('échappe et formate', () => {
    expect(escapeText('a,b;c\nd')).toBe('a\\,b\\;c\\nd');
    expect(escapeText('a\rb')).not.toContain('\r');
    expect(escapeText('a\u2028b\x0bc')).toBe('a b c');
    expect(icsDate(Date.UTC(2026, 11, 14, 8, 30))).toBe('20261214T083000Z');
    const long = 'X'.repeat(200);
    expect(foldLine(long).split('\r\n ').every((l) => Buffer.byteLength(l) <= 75)).toBe(true);
  });

  it('titre lisible', () => {
    expect(eventSummary(base)).toBe('Mme Martin Claire · Les Oliviers Fictifs · BT 2026 000001');
    expect(eventSummary({ ...base, urgence: true })).toBe('URGENCE · Mme Martin Claire · Les Oliviers Fictifs');
  });

  it("gestionnaire quand il n'y a pas de locataire", () => {
    const d = eventDescription({ ...base, locataire: null, lieuType: 'parties_communes', contactSurPlace: { nom: 'Bruno Exemple', role: 'Gestionnaire', telephone: '06 00 00 00 06' } });
    expect(d).toContain('Gestionnaire : Bruno Exemple · 06 00 00 00 06');
  });

  it('calendrier complet, sans les bons annulés ni sans rendez-vous', () => {
    const ics = buildIcs(
      [base, { ...base, id: 'wo-2', status: 'annule' }, { ...base, id: 'wo-3', rdv: null }],
      { calendarName: 'SPM – Julien', now: Date.UTC(2026, 11, 12) },
    );
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect(ics).toContain('UID:wo-1@spm-bons');
    expect(ics).toContain('DTSTART:20261214T080000Z');
    expect(ics).toContain('LOCATION:1 rue de l’Exemple\\, Bât A\\, 06000 Nice');
    expect(ics).toContain('X-WR-CALNAME:SPM – Julien');
  });
});

describe('événements sans bon', () => {
  it('ajoute les événements avec titre, lieu et note', () => {
    const ics = buildIcs([], { calendarName: 'SPM', now: Date.UTC(2026, 11, 12) }, [
      { id: 'e1', titre: "Réunion d'équipe", lieu: 'Dépôt', notes: 'Apporter les bons', rdv: { start: Date.UTC(2026, 11, 14, 7, 30), end: Date.UTC(2026, 11, 14, 8, 0) }, updatedAt: 1 },
    ]);
    expect(ics).toContain('UID:ev-e1@spm-bons');
    expect(ics).toContain("SUMMARY:Réunion d'équipe");
    expect(ics).toContain('LOCATION:Dépôt');
    expect(ics).toContain('DESCRIPTION:Apporter les bons');
    expect(ics).toContain('DTSTART:20261214T073000Z');
  });

  it("signale les photos d'un événement sans les envoyer", () => {
    const ics = buildIcs([], { calendarName: 'SPM', now: Date.UTC(2026, 11, 12) }, [
      { id: 'e2', titre: 'Livraison', notes: 'Quai B', photos: [{ path: 'evenements/e2/photos/1.jpg', takenAt: 1 }, { path: 'evenements/e2/photos/2.jpg', takenAt: 2 }], rdv: { start: Date.UTC(2026, 11, 14, 9, 0), end: Date.UTC(2026, 11, 14, 9, 30) }, updatedAt: 1 },
    ]);
    expect(ics).toContain("DESCRIPTION:Quai B\\n2 photos dans l'application SPM");
    expect(ics).not.toContain('evenements/e2/photos');
  });

  it('une donnée piégée ou mal formée ne casse ni le flux ni ses lignes', () => {
    const ev = { id: 'e1', titre: 'Réunion', updatedAt: 0, rdv: { start: Date.UTC(2026, 11, 15, 8), end: Date.UTC(2026, 11, 15, 9) } };
    const ics = buildIcs(
      [
        { ...base, id: 'x\r\nATTENDEE:mailto:pirate@example.com' },
        { ...base, id: 'w-nan', rdv: { start: NaN, end: NaN } },
        { ...base, id: 'w-type', notes: 42 as unknown as string, objet: { a: 1 } as unknown as string },
      ],
      { calendarName: 'SPM', now: Date.UTC(2026, 11, 1) },
      [
        ev,
        { ...ev, id: 'e-texte', rdv: { start: 'demain', end: 'après' } as unknown as typeof ev.rdv },
        { ...ev, id: 'e-lieu', lieu: { x: 1 } as unknown as string, notes: 7 as unknown as string },
      ],
    );
    expect(ics).not.toMatch(/\r\nATTENDEE/);
    expect(ics).toContain('UID:ev-e1@');
    expect(ics).toContain('UID:ev-e-lieu@');
    expect(ics).not.toContain('w-nan');
    expect(ics).not.toContain('e-texte');
    expect(ics.match(/BEGIN:VEVENT/g)?.length).toBe(4);
  });
});
