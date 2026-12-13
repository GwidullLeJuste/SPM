import {
  bonDuDocument,
  cleBon,
  documentsAssocies,
  documentsDuBon,
} from "./liens";
import type { Report, WorkOrder } from "@/types/models";

const wo = { id: "w1", numeroBon: "BT 2026-123" } as WorkOrder;
const rep = (id: string, extra: Partial<Report>) =>
  ({ id, workOrderId: null, numeroBon: "", updatedAt: 0, ...extra }) as Report;

it("compare les n° de bon sans BT, espaces ni tirets", () => {
  expect(cleBon("BT 2026-123")).toBe(cleBon("2026 123"));
  expect(cleBon("")).toBe("");
});

it("relie par bon ou par n° de bon", () => {
  const reports = [
    rep("a", { workOrderId: "w1", updatedAt: 1 }),
    rep("b", { numeroBon: "2026-123", updatedAt: 2 }),
    rep("c", { numeroBon: "999" }),
  ];
  expect(documentsDuBon(wo, reports).map((r) => r.id)).toEqual(["b", "a"]);
  expect(bonDuDocument(reports[1], [wo])?.id).toBe("w1");
  expect(bonDuDocument(reports[2], [wo])).toBeNull();
  expect(documentsAssocies(reports[0], wo, reports).map((r) => r.id)).toEqual([
    "b",
  ]);
});
