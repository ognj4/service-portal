import { describe, expect, it } from "vitest";
import { initials } from "./initials";

describe("initials", () => {
  it("uzima prvo slovo imena i prezimena", () => {
    expect(initials("ognjen", "Stepanović")).toBe("OS");
  });

  it("radi i sa slovima kao što su Š i Đ", () => {
    expect(initials("Šime", "đorđević")).toBe("ŠĐ");
  });

  it("bez prezimena vraća samo prvo slovo imena", () => {
    expect(initials("Ana", " ")).toBe("A");
  });

  it("bez imena vraća upitnik", () => {
    expect(initials("", "")).toBe("?");
  });
});
