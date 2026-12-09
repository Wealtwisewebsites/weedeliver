import { Router, Request, Response } from "express";
import * as authService from "../services/authService.js";
import { authenticate } from "../middleware/auth.js";
import prisma from "../prisma.js";
import { notifyCustomerWelcome, notifyPasswordReset } from "../services/notifications.js";

const router = Router();

// Zod validation errors arrive as a JSON blob in err.message — turn them into one readable sentence.
const FIELD_LABEL: Record<string, string> = { email: "Email", password: "Password", firstName: "First name", lastName: "Last name" };
function friendly(err: any): string {
  const first = err?.errors?.[0];
  if (!first) return err?.message || "Something went wrong";
  const field = FIELD_LABEL[first.path?.[0]] || "This field";
  if (first.code === "too_small" && first.path?.[0] === "password") return "Password must be at least 6 characters";
  if (first.validation === "email") return "Please enter a valid email address";
  if (first.code === "too_small") return `${field} is required`;
  return `${field}: ${first.message}`;
}

router.post("/register", async (req: Request, res: Response) => {
  try {
    const result = await authService.register(req.body);
    res.cookie("refreshToken", result.refreshToken, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: process.env.NODE_ENV === "production" ? "none" : "lax", maxAge: 7 * 24 * 60 * 60 * 1000 });
    // Customers get a welcome email on signup; dispensaries/drivers are emailed when they apply.
    if (result.user.role === "CUSTOMER") void notifyCustomerWelcome(result.user.email, result.user.firstName);
    // refreshToken is also returned in the body: the SPA and API are on different sites, so the
    // httpOnly cookie is third-party and Safari/iOS blocks it. The client keeps this only when
    // the user ticks "Remember me".
    res.status(201).json({ user: result.user, accessToken: result.accessToken, refreshToken: result.refreshToken });
  } catch (err: any) {
    res.status(400).json({ error: friendly(err) });
  }
});

router.post("/login", async (req: Request, res: Response) => {
  try {
    const result = await authService.login(req.body);
    res.cookie("refreshToken", result.refreshToken, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: process.env.NODE_ENV === "production" ? "none" : "lax", maxAge: 7 * 24 * 60 * 60 * 1000 });
    res.json({ user: result.user, accessToken: result.accessToken, refreshToken: result.refreshToken });
  } catch (err: any) {
    res.status(401).json({ error: err?.errors ? "Please enter a valid email and password" : "Incorrect email or password" });
  }
});

router.post("/logout", (_req: Request, res: Response) => {
  res.clearCookie("refreshToken");
  res.json({ message: "Logged out" });
});

router.post("/refresh", async (req: Request, res: Response) => {
  try {
    // Fall back to the body when the cookie is unavailable (Safari/iOS block third-party cookies).
    const token = req.cookies?.refreshToken || req.body?.refreshToken;
    if (!token) return res.status(401).json({ error: "No refresh token" });
    const tokens = await authService.refreshAccessToken(token);
    res.cookie("refreshToken", tokens.refreshToken, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: process.env.NODE_ENV === "production" ? "none" : "lax", maxAge: 7 * 24 * 60 * 60 * 1000 });
    res.json({ accessToken: tokens.accessToken, refreshToken: tokens.refreshToken });
  } catch (err: any) {
    res.status(401).json({ error: err.message });
  }
});

const REFRESH_COOKIE = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: (process.env.NODE_ENV === "production" ? "none" : "lax") as "none" | "lax", maxAge: 7 * 24 * 60 * 60 * 1000 };

// Forgot password — always answers the same way, so it can't be used to discover who has an account.
router.post("/forgot-password", async (req: Request, res: Response) => {
  try {
    const result = await authService.createPasswordResetToken(String(req.body?.email || ""));
    if (result) void notifyPasswordReset(result.user.email, result.user.firstName, result.token);
  } catch (err) {
    console.error("[auth] forgot-password failed", err instanceof Error ? err.message : err);
  }
  res.json({ message: "If an account exists for that email, we've sent a link to reset your password." });
});

router.post("/reset-password", async (req: Request, res: Response) => {
  try {
    const result = await authService.resetPassword(req.body);
    res.cookie("refreshToken", result.refreshToken, REFRESH_COOKIE);
    res.json({ user: result.user, accessToken: result.accessToken, refreshToken: result.refreshToken });
  } catch (err: any) {
    const message = err?.errors?.[0]?.message || err.message || "Couldn't reset your password";
    res.status(400).json({ error: message });
  }
});

router.post("/verify-age", authenticate, async (req: Request, res: Response) => {
  try {
    const result = await authService.verifyAge(req.user!.id, req.body.dateOfBirth);
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Get current user profile (for session restoration)
router.get("/me", authenticate, async (req: Request, res: Response) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { id: true, email: true, role: true, firstName: true, lastName: true, phone: true, isAgeVerified: true, createdAt: true },
    });
    if (!user) return res.status(404).json({ error: "User not found" });
    res.json({ user });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
