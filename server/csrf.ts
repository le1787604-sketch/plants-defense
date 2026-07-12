import crypto from "crypto";
import type { Request, Response, NextFunction } from "express";

const CSRF_COOKIE = "csrf_token";
const CSRF_HEADER = "x-csrf-token";
const TOKEN_LENGTH = 32;

/**
 * Double-Submit Cookie CSRF protection.
 *
 * How it works:
 * 1. Server sets a random CSRF token in a non-httpOnly cookie (so JS can read it)
 * 2. Frontend reads the cookie and sends the same token in the X-CSRF-Token header
 * 3. Server compares cookie value vs header value — must match
 *
 * This prevents CSRF because:
 * - An attacker site can cause the browser to SEND cookies, but cannot READ them (SameSite + different origin)
 * - Without reading the cookie, the attacker cannot set the matching header
 */

function generateToken(): string {
  return crypto.randomBytes(TOKEN_LENGTH).toString("hex");
}

/** Ensure a CSRF cookie exists on every response */
export function csrfCookieSetter() {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.cookies?.[CSRF_COOKIE]) {
      const token = generateToken();
      res.cookie(CSRF_COOKIE, token, {
        httpOnly: false, // JS must be able to read this
        sameSite: "strict",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 24 * 60 * 60 * 1000, // 24 hours
      });
    }
    next();
  };
}

/** Validate CSRF token on state-changing requests */
export function csrfProtection() {
  return (req: Request, res: Response, next: NextFunction) => {
    // Only validate on state-changing methods
    const safeMethods = ["GET", "HEAD", "OPTIONS"];
    if (safeMethods.includes(req.method)) {
      return next();
    }

    // Skip CSRF for non-API routes (e.g. Vite HMR)
    if (!req.path.startsWith("/api/")) {
      return next();
    }

    const cookieToken = req.cookies?.[CSRF_COOKIE];
    const headerToken = req.headers[CSRF_HEADER] as string | undefined;

    if (!cookieToken || !headerToken) {
      return res.status(403).json({
        message: "CSRF token missing. Please refresh the page.",
      });
    }

    // Timing-safe comparison to prevent timing attacks
    if (cookieToken.length !== headerToken.length) {
      return res.status(403).json({ message: "CSRF token mismatch." });
    }

    const isValid = crypto.timingSafeEqual(
      Buffer.from(cookieToken),
      Buffer.from(headerToken),
    );

    if (!isValid) {
      return res.status(403).json({ message: "CSRF token mismatch." });
    }

    next();
  };
}
