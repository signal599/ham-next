import { describe, expect, it } from "vitest";
import {
  caFsa,
  isCaPostalCode,
  isUsZip,
  normalizePostalCode,
} from "@/lib/utils";

describe("isUsZip", () => {
  it("accepts five digits", () => {
    expect(isUsZip("03086")).toBe(true);
  });

  it("rejects anything else", () => {
    expect(isUsZip("0308")).toBe(false);
    expect(isUsZip("030866")).toBe(false);
    expect(isUsZip("T2W 4X4")).toBe(false);
  });
});

describe("isCaPostalCode", () => {
  it("accepts a postal code with or without the space", () => {
    expect(isCaPostalCode("T2W 4X4")).toBe(true);
    expect(isCaPostalCode("T2W4X4")).toBe(true);
    expect(isCaPostalCode("t2w4x4")).toBe(true);
  });

  it("accepts an FSA on its own", () => {
    expect(isCaPostalCode("T2W")).toBe(true);
    expect(isCaPostalCode("t2w")).toBe(true);
    expect(isCaPostalCode("B3M")).toBe(true);
  });

  it("rejects a partial code that is not a whole FSA", () => {
    expect(isCaPostalCode("T2")).toBe(false);
    expect(isCaPostalCode("T2W 4")).toBe(false);
    expect(isCaPostalCode("T2W 4X")).toBe(false);
    expect(isCaPostalCode("D2W")).toBe(false);
  });

  it("rejects a letter Canada Post never uses in the first position", () => {
    expect(isCaPostalCode("D2W 4X4")).toBe(false);
    expect(isCaPostalCode("Z2W 4X4")).toBe(false);
  });

  it("rejects the wrong shape", () => {
    expect(isCaPostalCode("T2W 4X44")).toBe(false);
    expect(isCaPostalCode("TT2 4X4")).toBe(false);
    expect(isCaPostalCode("03086")).toBe(false);
  });
});

describe("normalizePostalCode", () => {
  it("puts the space into a Canadian postal code", () => {
    expect(normalizePostalCode("t2w4x4")).toBe("T2W 4X4");
    expect(normalizePostalCode(" T2W 4X4 ")).toBe("T2W 4X4");
  });

  it("leaves an FSA on its own at three characters", () => {
    expect(normalizePostalCode("t2w")).toBe("T2W");
    expect(normalizePostalCode(" T2W ")).toBe("T2W");
  });

  it("leaves a zip alone", () => {
    expect(normalizePostalCode("03086")).toBe("03086");
  });

  it("leaves something that is neither alone apart from trimming", () => {
    expect(normalizePostalCode(" nonsense ")).toBe("NONSENSE");
  });
});

describe("caFsa", () => {
  it("takes the first three characters", () => {
    expect(caFsa("T2W 4X4")).toBe("T2W");
    expect(caFsa("t2w4x4")).toBe("T2W");
  });

  it("leaves an FSA that is already on its own alone", () => {
    expect(caFsa("t2w")).toBe("T2W");
  });
});
