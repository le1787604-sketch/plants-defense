/**
 * Cloudflare Turnstile CAPTCHA verification.
 *
 * Configured via environment variables:
 *   TURNSTILE_SECRET_KEY — server-side secret
 *   TURNSTILE_SITE_KEY   — public site key (used by frontend)
 *
 * In development, uses Turnstile test keys (always passes).
 */

// Test keys: https://developers.cloudflare.com/turnstile/troubleshooting/testing/
const DEFAULT_SECRET = "1x0000000000000000000000000000000AA"; // Always passes
const DEFAULT_SITE_KEY = "1x00000000000000000000AA"; // Always passes, visible widget

export const TURNSTILE_SITE_KEY =
  process.env.TURNSTILE_SITE_KEY || DEFAULT_SITE_KEY;

const TURNSTILE_SECRET =
  process.env.TURNSTILE_SECRET_KEY || DEFAULT_SECRET;

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/**
 * Verify a Turnstile token with Cloudflare's API.
 * Returns true if the token is valid.
 */
export async function verifyTurnstile(
  token: string,
  remoteIp?: string,
): Promise<boolean> {
  if (!token) return false;

  try {
    const body: Record<string, string> = {
      secret: TURNSTILE_SECRET,
      response: token,
    };
    if (remoteIp) body.remoteip = remoteIp;

    const res = await fetch(VERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(body).toString(),
    });

    const data = await res.json() as { success: boolean };
    return data.success === true;
  } catch (err) {
    console.error("[Turnstile] Verification failed:", err);
    return false;
  }
}
