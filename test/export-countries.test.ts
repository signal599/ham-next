import { describe, expect, it } from "vitest";
import {
  EXPORT_COUNTRIES,
  exportAreaMaxLength,
  isExportArea,
  isExportCountry,
} from "@/lib/export-countries";

describe("isExportCountry", () => {
  it("accepts the two countries the data covers", () => {
    expect(isExportCountry("US")).toBe(true);
    expect(isExportCountry("CA")).toBe(true);
  });

  it("rejects anything else", () => {
    expect(isExportCountry("")).toBe(false);
    expect(isExportCountry("GB")).toBe(false);
    expect(isExportCountry("us")).toBe(false);
  });

  it("matches the list the form renders", () => {
    expect(EXPORT_COUNTRIES.map((c) => c.code)).toEqual(["US", "CA"]);
  });
});

describe("isExportArea", () => {
  it("takes a five digit zip for the US", () => {
    expect(isExportArea("US", "03086")).toBe(true);
    expect(isExportArea("US", "0308")).toBe(false);
    expect(isExportArea("US", "030866")).toBe(false);
  });

  it("takes a three character FSA for Canada", () => {
    expect(isExportArea("CA", "T2W")).toBe(true);
    expect(isExportArea("CA", "t2w")).toBe(true);
    expect(isExportArea("CA", "B3M")).toBe(true);
  });

  // haminfo-cli prefix matches the stored value, so a full postal code would
  // be truncated to five characters and match nothing.
  it("rejects a full Canadian postal code", () => {
    expect(isExportArea("CA", "T2W 4X4")).toBe(false);
    expect(isExportArea("CA", "T2W4X4")).toBe(false);
  });

  it("rejects a first letter Canada Post never uses", () => {
    expect(isExportArea("CA", "D2W")).toBe(false);
    expect(isExportArea("CA", "Z2W")).toBe(false);
  });

  // The whole point of validating against the country: either of these would
  // queue an export that silently comes back empty.
  it("does not accept one country's area for the other", () => {
    expect(isExportArea("CA", "03086")).toBe(false);
    expect(isExportArea("US", "T2W")).toBe(false);
  });
});

describe("exportAreaMaxLength", () => {
  it("is three for Canada and five otherwise", () => {
    expect(exportAreaMaxLength("CA")).toBe(3);
    expect(exportAreaMaxLength("US")).toBe(5);
    expect(exportAreaMaxLength("")).toBe(5);
  });
});
