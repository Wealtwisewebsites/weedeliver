import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import prisma from "../prisma.js";
import { z } from "zod";

// Emails are stored lowercase and looked up case-insensitively, so "Thabo@Gmail.com" and
// "thabo@gmail.com" are the same account (older accounts may still hold mixed case).
const emailField = z.string().trim().email().transform((e) => e.toLowerCase());
const findUserByEmail = (email: string) =>
  prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } } });

const registerSchema = z.object({
  email: emailField,
  phone: z.string().optional(),
  password: z.string().min(6),
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  // SECURITY: ADMIN role forbidden via public registration — create admins via DB seed only
  role: z.enum(["CUSTOMER", "DISPENSARY", "DRIVER"]).optional().default("CUSTOMER"),
});

const loginSchema = z.object({
  email: emailField,
  password: z.string(),
});

export function generateTokens(userId: string) {
  const accessToken = jwt.sign({ userId }, process.env.JWT_SECRET!, { expiresIn: "15m" });
  const refreshToken = jwt.sign({ userId }, process.env.JWT_REFRESH_SECRET!, { expiresIn: "7d" });
  return { accessToken, refreshToken };
}

export async function register(data: unknown) {
  const parsed = registerSchema.parse(data);
  const existing = await findUserByEmail(parsed.email);
  if (existing) throw new Error("Email already registered");

  const passwordHash = await bcrypt.hash(parsed.password, 12);
  const phone = parsed.phone && parsed.phone.trim() !== "" ? parsed.phone.trim() : null;
  const user = await prisma.user.create({
    data: {
      email: parsed.email,
      phone,
      passwordHash,
      firstName: parsed.firstName,
      lastName: parsed.lastName,
      role: parsed.role,
    },
  });

  // Auto-create driver/dispensary profile if role matches
  if (user.role === "DRIVER") {
    await prisma.driver.create({ data: { userId: user.id } });
  }

  const tokens = generateTokens(user.id);
  return { user: { id: user.id, email: user.email, role: user.role, firstName: user.firstName, lastName: user.lastName }, ...tokens };
}

export async function login(data: unknown) {
  const parsed = loginSchema.parse(data);
  const user = await findUserByEmail(parsed.email);
  if (!user || !user.passwordHash) throw new Error("Invalid credentials");

  const valid = await bcrypt.compare(parsed.password, user.passwordHash);
  if (!valid) throw new Error("Invalid credentials");

  const tokens = generateTokens(user.id);
  return { user: { id: user.id, email: user.email, role: user.role, firstName: user.firstName, lastName: user.lastName, isAgeVerified: user.isAgeVerified }, ...tokens };
}

export async function refreshAccessToken(refreshToken: string) {
  const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET!) as { userId: string };
  const user = await prisma.user.findUnique({ where: { id: decoded.userId } });
  if (!user) throw new Error("User not found");
  return generateTokens(user.id);
}

export async function verifyAge(userId: string, dateOfBirth: string) {
  const dob = new Date(dateOfBirth);
  if (!dateOfBirth || Number.isNaN(dob.getTime()) || dob.getTime() > Date.now()) {
    throw new Error("Please enter a valid date of birth");
  }
  const age = Math.floor((Date.now() - dob.getTime()) / (365.25 * 24 * 60 * 60 * 1000));
  if (age > 120) throw new Error("Please enter a valid date of birth");

  if (age < 18) {
    await prisma.user.update({ where: { id: userId }, data: { dateOfBirth: dob, isAgeVerified: false } });
    throw new Error("Must be 18 or older");
  }

  await prisma.user.update({ where: { id: userId }, data: { dateOfBirth: dob, isAgeVerified: true } });
  return { verified: true, age };
}

// ─── Password reset ───
// The reset token is a short-lived JWT whose signing key includes the current password hash, so it
// stops working the moment the password changes (single use) — no extra table needed.
const RESET_TTL = "1h";
const resetKey = (passwordHash: string | null) => `${process.env.JWT_SECRET}:reset:${passwordHash ?? ""}`;

/** Returns the user and a reset token, or null when no password account exists for that email. */
export async function createPasswordResetToken(email: string) {
  const parsed = emailField.safeParse(email);
  if (!parsed.success) return null;
  const user = await findUserByEmail(parsed.data);
  if (!user || !user.passwordHash) return null;
  const token = jwt.sign({ userId: user.id, purpose: "reset" }, resetKey(user.passwordHash), { expiresIn: RESET_TTL });
  return { user, token };
}

const resetSchema = z.object({ token: z.string().min(10), password: z.string().min(6, "Password must be at least 6 characters") });

export async function resetPassword(data: unknown) {
  const { token, password } = resetSchema.parse(data);
  const unverified = jwt.decode(token) as { userId?: string; purpose?: string } | null;
  if (!unverified?.userId || unverified.purpose !== "reset") throw new Error("This reset link is invalid. Please request a new one.");
  const user = await prisma.user.findUnique({ where: { id: unverified.userId } });
  if (!user) throw new Error("This reset link is invalid. Please request a new one.");
  try {
    jwt.verify(token, resetKey(user.passwordHash));
  } catch {
    throw new Error("This reset link has expired or was already used. Please request a new one.");
  }
  const passwordHash = await bcrypt.hash(password, 12);
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash } });
  const tokens = generateTokens(user.id);
  return { user: { id: user.id, email: user.email, role: user.role, firstName: user.firstName, lastName: user.lastName, isAgeVerified: user.isAgeVerified }, ...tokens };
}
