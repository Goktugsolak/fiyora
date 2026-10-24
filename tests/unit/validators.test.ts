import { describe, expect, it } from "vitest";
import { addressSchema, profileSchema } from "@/validators/account";
import { loginSchema, registerSchema } from "@/validators/auth";
import { trPhone } from "@/validators/common";

const validAddress = {
  title: "Ev",
  fullName: "Ayşe Yılmaz",
  phone: "0532 123 45 67",
  city: "İstanbul",
  district: "Kadıköy",
  neighborhood: "",
  line: "Örnek Sokak No: 12 Daire: 3",
  postalCode: "",
  isDefault: false,
};

describe("trPhone", () => {
  it.each(["05321234567", "0532 123 45 67", "+90 532 123 45 67", "5321234567", "(0532) 123-45-67"])(
    "normalizes %j to +90 format",
    (input) => {
      expect(trPhone.parse(input)).toBe("+905321234567");
    },
  );

  it("is idempotent (server re-validates client-normalized values)", () => {
    expect(trPhone.parse("+905321234567")).toBe("+905321234567");
  });

  it.each(["02161234567", "0532123456", "053212345678", "abc"])("rejects %j", (input) => {
    expect(trPhone.safeParse(input).success).toBe(false);
  });
});

describe("addressSchema", () => {
  it("accepts a valid address and normalizes optional blanks to undefined", () => {
    const parsed = addressSchema.parse(validAddress);
    expect(parsed.phone).toBe("+905321234567");
    expect(parsed.neighborhood).toBeUndefined();
    expect(parsed.postalCode).toBeUndefined();
  });

  it("rejects an invalid postal code with an i18n key", () => {
    const r = addressSchema.safeParse({ ...validAddress, postalCode: "34A" });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toBe("validation.postalCode");
  });

  it("rejects a too-short street line", () => {
    expect(addressSchema.safeParse({ ...validAddress, line: "kısa" }).success).toBe(false);
  });

  it("enforces max lengths", () => {
    expect(addressSchema.safeParse({ ...validAddress, line: "x".repeat(251) }).success).toBe(false);
  });

  it("strips unknown keys such as userId (cannot reassign ownership)", () => {
    const parsed = addressSchema.parse({ ...validAddress, userId: "someone-else" });
    expect("userId" in parsed).toBe(false);
  });
});

describe("profileSchema", () => {
  it("allows an empty phone", () => {
    expect(profileSchema.parse({ name: "Ali Veli", phone: "" }).phone).toBeUndefined();
  });

  it("ignores role in input", () => {
    const parsed = profileSchema.parse({ name: "Ali Veli", phone: "", role: "ADMIN" });
    expect("role" in parsed).toBe(false);
  });
});

describe("registerSchema / loginSchema", () => {
  it("lowercases and trims email", () => {
    const r = loginSchema.parse({ email: "  Ali@Example.COM ", password: "x" });
    expect(r.email).toBe("ali@example.com");
  });

  it("requires matching passwords of at least 8 characters", () => {
    const base = { name: "Ali Veli", email: "ali@example.com" };
    expect(
      registerSchema.safeParse({ ...base, password: "1234567", confirmPassword: "1234567" }).success,
    ).toBe(false);
    const mismatch = registerSchema.safeParse({ ...base, password: "12345678", confirmPassword: "12345679" });
    expect(mismatch.error?.issues[0]?.message).toBe("validation.passwordMismatch");
    expect(
      registerSchema.safeParse({ ...base, password: "12345678", confirmPassword: "12345678" }).success,
    ).toBe(true);
  });
});
