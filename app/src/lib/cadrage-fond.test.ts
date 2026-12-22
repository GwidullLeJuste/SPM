import { AUTO, deplacer, orientationDe, placer, zoomer } from "./cadrage-fond";

const PHOTO = { largeur: 4000, hauteur: 3000 };
const DEBOUT = { largeur: 400, hauteur: 800 };
const COUCHE = { largeur: 800, hauteur: 400 };
const couvre = (p: ReturnType<typeof placer>, e: typeof DEBOUT) => {
  expect(p.left).toBeLessThanOrEqual(0.001);
  expect(p.top).toBeLessThanOrEqual(0.001);
  expect(p.left + p.width).toBeGreaterThanOrEqual(e.largeur - 0.001);
  expect(p.top + p.height).toBeGreaterThanOrEqual(e.hauteur - 0.001);
};

test("automatique : remplit l'écran, centré, sans déformer, debout et couché", () => {
  const p = placer(PHOTO, DEBOUT, AUTO);
  expect(p.height).toBeCloseTo(800);
  expect(p.width / p.height).toBeCloseTo(4 / 3);
  expect(p.left).toBeCloseTo((400 - p.width) / 2);
  couvre(p, DEBOUT);
  couvre(placer(PHOTO, COUCHE, AUTO), COUCHE);
});

test("jamais de bord vide, même poussé très loin ou sur un autre écran", () => {
  const c = deplacer(PHOTO, DEBOUT, { ...AUTO, zoom: 2 }, 5000, -5000);
  for (const e of [
    DEBOUT,
    COUCHE,
    { largeur: 320, hauteur: 640 },
    { largeur: 1024, hauteur: 1366 },
  ])
    couvre(placer(PHOTO, e, c), e);
});

test("la photo suit le doigt, et repart tout de suite dans l'autre sens après le bord", () => {
  const avant = placer(PHOTO, DEBOUT, AUTO);
  expect(
    placer(PHOTO, DEBOUT, deplacer(PHOTO, DEBOUT, AUTO, 50, 0)).left -
      avant.left,
  ).toBeCloseTo(50);
  const bord = deplacer(PHOTO, DEBOUT, AUTO, 9999, 0);
  expect(placer(PHOTO, DEBOUT, bord).left).toBeCloseTo(0);
  expect(
    placer(PHOTO, DEBOUT, deplacer(PHOTO, DEBOUT, bord, -30, 0)).left,
  ).toBeCloseTo(-30);
});

test("agrandir : entre 1 et 5, jamais plus petit que l'écran", () => {
  expect(zoomer(PHOTO, DEBOUT, AUTO, 0.2).zoom).toBe(1);
  expect(zoomer(PHOTO, DEBOUT, AUTO, 99).zoom).toBe(5);
  const z = zoomer(PHOTO, DEBOUT, AUTO, 2);
  expect(placer(PHOTO, DEBOUT, z).width).toBeCloseTo(
    2 * placer(PHOTO, DEBOUT, AUTO).width,
  );
});

test("portrait ou paysage", () => {
  expect(orientationDe(DEBOUT)).toBe("portrait");
  expect(orientationDe(COUCHE)).toBe("paysage");
});
