/**
 * Input sanitization utilities.
 * Defense-in-depth: even with Zod validation, always sanitize before DB writes.
 */

/** Strip HTML tags to prevent stored XSS */
export function stripHtml(input: string): string {
  return input.replace(/<[^>]*>/g, "");
}

/** Escape HTML entities for safe display */
export function escapeHtml(input: string): string {
  const map: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#x27;",
    "/": "&#x2F;",
  };
  return input.replace(/[&<>"'/]/g, (char) => map[char] || char);
}

/** Sanitize a general string: trim, limit length, strip HTML */
export function sanitizeString(
  input: string | null | undefined,
  maxLength = 2000,
): string {
  if (!input) return "";
  return stripHtml(input.trim()).slice(0, maxLength);
}

/** Sanitize a URL: must be http/https or relative path */
export function sanitizeUrl(input: string | null | undefined): string {
  if (!input) return "";
  const trimmed = input.trim();

  // Allow relative URLs
  if (trimmed.startsWith("/")) return trimmed;

  // Only allow http(s) URLs
  try {
    const url = new URL(trimmed);
    if (url.protocol === "http:" || url.protocol === "https:") {
      return trimmed;
    }
    return "";
  } catch {
    return "";
  }
}

/** Force upgrade http:// image URLs to https:// to prevent mixed content warnings */
export function forceHttpsUrl(input: string | null | undefined): string {
  if (!input) return "";
  return input.replace(/^http:\/\//i, "https://");
}

/** Sanitize for SQL LIKE patterns — escape % and _ */
export function sanitizeLikePattern(input: string): string {
  return input.replace(/[%_\\]/g, (char) => `\\${char}`);
}

/**
 * Deep-sanitize an object's string values.
 * Useful for sanitizing entire request bodies.
 */
export function sanitizeObject<T extends Record<string, any>>(
  obj: T,
  maxStringLength = 5000,
): T {
  const sanitized = { ...obj };
  for (const key of Object.keys(sanitized)) {
    const val = sanitized[key];
    if (typeof val === "string") {
      // URL fields get URL sanitization
      if (key.toLowerCase().includes("url")) {
        (sanitized as any)[key] = sanitizeUrl(val);
      } else {
        (sanitized as any)[key] = sanitizeString(val, maxStringLength);
      }
    }
  }
  return sanitized;
}
