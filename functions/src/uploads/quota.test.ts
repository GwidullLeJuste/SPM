import { ajouterEnvoi, QUOTA_OCTETS_JOUR } from "./quota";

const t0 = Date.UTC(2026, 11, 22, 10);

it("1 Go par compte et par jour, remis à zéro le lendemain", () => {
  const presque = ajouterEnvoi(undefined, QUOTA_OCTETS_JOUR, t0);
  expect(presque).toEqual({ garder: true, compte: { jour: "2026-12-22", octets: QUOTA_OCTETS_JOUR } });
  const trop = ajouterEnvoi(presque.compte, 1, t0);
  expect(trop.garder).toBe(false);
  // Un fichier effacé ne prend pas de place
  expect(trop.compte.octets).toBe(QUOTA_OCTETS_JOUR);
  expect(ajouterEnvoi(trop.compte, 1, t0 + 24 * 3600_000).garder).toBe(true);
});
