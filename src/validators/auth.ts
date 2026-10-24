import { z } from "zod";
import { email, trimmed } from "./common";

// Keep in sync with PASSWORD_MIN_LENGTH / PASSWORD_MAX_LENGTH in src/server/auth/auth.ts
// (Better Auth enforces them again on the server).
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

const password = z
  .string({ error: "validation.required" })
  .min(PASSWORD_MIN, "validation.passwordTooShort")
  .max(PASSWORD_MAX, "validation.tooLong");

export const loginSchema = z.object({
  email,
  password: z.string({ error: "validation.required" }).min(1, "validation.required"),
});

export const registerSchema = z
  .object({
    name: trimmed(2, 80),
    email,
    password,
    confirmPassword: z.string({ error: "validation.required" }),
  })
  .refine((d) => d.password === d.confirmPassword, {
    path: ["confirmPassword"],
    message: "validation.passwordMismatch",
  });

export const forgotPasswordSchema = z.object({ email });

export const resetPasswordSchema = z
  .object({ password, confirmPassword: z.string({ error: "validation.required" }) })
  .refine((d) => d.password === d.confirmPassword, {
    path: ["confirmPassword"],
    message: "validation.passwordMismatch",
  });

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
