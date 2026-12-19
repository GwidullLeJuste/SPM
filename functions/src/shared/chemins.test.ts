import { cheminDeLaNote, cheminDuBon, cheminDuDocument, cheminSous, docDe } from './chemins';

describe('chemins Storage des documents', () => {
  it('accepte les chemins rangés sous le document', () => {
    expect(cheminDuDocument('reports/r1/photos/avant-1.jpg', 'r1')).toBe(true);
    expect(cheminDuDocument('reports/r1/Attestation 12.pdf', 'r1')).toBe(true);
    expect(cheminDuBon('sources/w1/bon.pdf', 'w1')).toBe(true);
    expect(cheminDeLaNote('expenses/u1/e1/1.jpg', 'u1', 'e1')).toBe(true);
  });

  it("refuse le dossier d'un autre document ou une autre racine", () => {
    expect(cheminDuDocument('reports/r2/photos/a.jpg', 'r1')).toBe(false);
    expect(cheminDuDocument('reports/r10/a.jpg', 'r1')).toBe(false);
    expect(cheminDuDocument('absences/u1/a1/arret.pdf', 'r1')).toBe(false);
    expect(cheminDuDocument('parametres/cachet.jpg', 'r1')).toBe(false);
    expect(cheminDeLaNote('expenses/u2/e1/1.jpg', 'u1', 'e1')).toBe(false);
    expect(cheminDuBon('uploads/u1/x.pdf', 'w1')).toBe(false);
  });

  it('refuse « .. », les segments vides et les valeurs bizarres', () => {
    expect(cheminDuDocument('reports/r1/../../absences/u1/a/arret.pdf', 'r1')).toBe(false);
    expect(cheminDuDocument('reports/r1/./a.jpg', 'r1')).toBe(false);
    expect(cheminDuDocument('reports/r1//a.jpg', 'r1')).toBe(false);
    expect(cheminDuDocument('reports/r1/', 'r1')).toBe(false);
    expect(cheminDuDocument('reports/r1/a\\..\\b.jpg', 'r1')).toBe(false);
    expect(cheminDuDocument('reports/r1/a\nb.jpg', 'r1')).toBe(false);
    expect(cheminDuDocument(42, 'r1')).toBe(false);
    expect(cheminDuDocument(undefined, 'r1')).toBe(false);
    expect(cheminDuDocument(`reports/r1/${'a'.repeat(600)}`, 'r1')).toBe(false);
  });

  it("refuse un identifiant qui sort du dossier", () => {
    expect(cheminDuDocument('reports/../x.jpg', '..')).toBe(false);
    expect(cheminDeLaNote('expenses/a/b/c/1.jpg', 'a/b', 'c')).toBe(false);
    expect(cheminDeLaNote('expenses//e1/1.jpg', '', 'e1')).toBe(false);
    expect(cheminSous('reports/x.jpg', 'reports/')).toBe(true);
  });
});

describe('docDe (chemin Firestore depuis un id reçu)', () => {
  it("donne le document de la collection", () => {
    expect(docDe('reports', 'r1')).toBe('reports/r1');
  });
  it("refuse un id qui ferait sortir de la collection (sous-collection, « .. », vide)", () => {
    expect(docDe('reports', 'r1/versions/r2')).toBeNull();
    expect(docDe('reports', '..')).toBeNull();
    expect(docDe('reports', '')).toBeNull();
    expect(docDe('reports', undefined)).toBeNull();
  });
});
