import crypto from "crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 16;
const SALT_LENGTH = 64;
const TAG_LENGTH = 16;

/**
 * Derives a 32-byte key from the SESSION_SECRET using PBKDF2.
 */
function getKey(salt: Buffer): Buffer {
  const secret = process.env.SESSION_SECRET || "pvz_fusion_secret_change_me_in_production";
  return crypto.pbkdf2Sync(secret, salt, 100000, 32, "sha512");
}

/**
 * Encrypts a string using AES-256-GCM.
 * Output format: base64(salt:iv:tag:encryptedData)
 */
export function encryptString(text: string): string {
  const salt = crypto.randomBytes(SALT_LENGTH);
  const iv = crypto.randomBytes(IV_LENGTH);
  const key = getKey(salt);

  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  
  let encrypted = cipher.update(text, "utf8", "hex");
  encrypted += cipher.final("hex");
  
  const tag = cipher.getAuthTag();

  // Format: salt:iv:tag:encryptedData (all in hex, then combined and base64 encoded for compactness)
  const combined = `${salt.toString("hex")}:${iv.toString("hex")}:${tag.toString("hex")}:${encrypted}`;
  return Buffer.from(combined).toString("base64");
}

/**
 * Decrypts a string that was encrypted with encryptString.
 */
export function decryptString(encryptedBase64: string): string {
  try {
    const combined = Buffer.from(encryptedBase64, "base64").toString("utf8");
    const [saltHex, ivHex, tagHex, encryptedHex] = combined.split(":");
    
    if (!saltHex || !ivHex || !tagHex || !encryptedHex) {
      throw new Error("Invalid encrypted format");
    }

    const salt = Buffer.from(saltHex, "hex");
    const iv = Buffer.from(ivHex, "hex");
    const tag = Buffer.from(tagHex, "hex");
    const key = getKey(salt);

    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(tag);

    let decrypted = decipher.update(encryptedHex, "hex", "utf8");
    decrypted += decipher.final("utf8");

    return decrypted;
  } catch (err) {
    throw new Error("Failed to decrypt string. Ensure SESSION_SECRET has not changed.");
  }
}
