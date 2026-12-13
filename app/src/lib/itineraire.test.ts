import { androidGeoUrl, itineraryChoices, itineraryUrl } from "./itineraire";

const a = "1 rue Exemple, 06000 Nice";
const q = encodeURIComponent(a);

describe("itinéraire", () => {
  it("liens par application", () => {
    expect(itineraryUrl("plans", a, "ios")).toBe(`maps://?daddr=${q}`);
    expect(itineraryUrl("google", a, "ios")).toBe(
      `comgooglemaps://?daddr=${q}&directionsmode=driving`,
    );
    expect(itineraryUrl("google", a, "web")).toBe(
      `https://www.google.com/maps/dir/?api=1&destination=${q}`,
    );
    expect(itineraryUrl("waze", a, "ios")).toBe(
      `https://waze.com/ul?q=${q}&navigate=yes`,
    );
    expect(androidGeoUrl(a)).toBe(`geo:0,0?q=${q}`);
  });
  it("choix selon le téléphone", () => {
    expect(
      itineraryChoices(a, "ios", { apple: true }).map((c) => c.app),
    ).toEqual(["plans"]);
    expect(
      itineraryChoices(a, "ios", {
        apple: true,
        installed: { waze: true },
      }).map((c) => c.app),
    ).toEqual(["plans", "waze"]);
    expect(
      itineraryChoices(a, "web", { apple: false }).map((c) => c.app),
    ).toEqual(["google", "waze"]);
    expect(
      itineraryChoices(a, "web", { apple: true }).map((c) => c.app),
    ).toEqual(["plans", "google", "waze"]);
  });
});
