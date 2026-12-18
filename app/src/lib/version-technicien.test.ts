import { versionDuTechnicien } from "./version-technicien";
import type { Report, ReportVersion } from "@/types/models";

const base = {
  id: "r1",
  type: "attestation",
  status: "finalise",
  authorId: "t",
  constat: "Fuite sous évier",
  travauxRealises: "Joint changé",
  createdAt: 1,
  updatedAt: 10,
  updatedBy: "t",
} as unknown as Report;

const validation = (data: Partial<Report>, savedAt = 10): ReportVersion => {
  const { id: _id, ...reste } = { ...base, ...data };
  return {
    id: `v${savedAt}`,
    reportId: "r1",
    data: reste as ReportVersion["data"],
    motif: "validation",
    savedAt,
    savedBy: "t",
    savedByNom: "T",
  };
};

describe("versionDuTechnicien", () => {
  it("rien à cacher : pas de validation, ou document inchangé", () => {
    expect(versionDuTechnicien(base, "t", [])).toBeNull();
    expect(versionDuTechnicien(base, "t", [validation({})])).toBeNull();
  });

  it("modifiée par la secrétaire : le technicien revoit sa version", () => {
    const modifie = {
      ...base,
      travauxRealises: "Joint et siphon changés",
      updatedBy: "s",
      updatedAt: 20,
      revision: { n: 2, le: 20, parNom: "Justine" },
    } as Report;
    const vue = versionDuTechnicien(modifie, "t", [validation({})]);
    expect(vue?.travauxRealises).toBe("Joint changé");
    expect(vue?.revision).toBeUndefined();
    expect(vue?.id).toBe("r1");
  });

  it("rouverte par le bureau : toujours validée pour lui", () => {
    const rouverte = {
      ...base,
      status: "brouillon",
      constat: "Autre",
      updatedBy: "s",
    } as Report;
    expect(versionDuTechnicien(rouverte, "t", [validation({})])?.status).toBe(
      "finalise",
    );
  });

  it("seulement marquée envoyée : pas une modification", () => {
    const envoyee = {
      ...base,
      status: "envoye",
      envoyeLe: 30,
      updatedBy: "s",
    } as Report;
    expect(versionDuTechnicien(envoyee, "t", [validation({})])).toBeNull();
  });

  it("envoyée après modification : statut envoyé gardé", () => {
    const r = {
      ...base,
      status: "envoye",
      envoyeLe: 30,
      constat: "Autre",
      updatedBy: "s",
    } as Report;
    const vue = versionDuTechnicien(r, "t", [validation({})]);
    expect(vue?.status).toBe("envoye");
    expect(vue?.constat).toBe("Fuite sous évier");
  });

  it("sa dernière validation compte", () => {
    const r = { ...base, constat: "C", updatedBy: "s" } as Report;
    const vue = versionDuTechnicien(r, "t", [
      validation({ constat: "A" }, 10),
      validation({ constat: "B" }, 15),
    ]);
    expect(vue?.constat).toBe("B");
  });

  it("il la reprend lui-même, ou c'est un devis : le document", () => {
    const r = {
      ...base,
      status: "brouillon",
      constat: "C",
      updatedBy: "t",
    } as Report;
    expect(versionDuTechnicien(r, "t", [validation({})])).toBeNull();
    const devis = { ...base, type: "devis", constat: "C", updatedBy: "s" } as Report;
    expect(versionDuTechnicien(devis, "t", [validation({})])).toBeNull();
  });
});
