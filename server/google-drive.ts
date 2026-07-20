import { google, drive_v3 } from "googleapis";
import { Readable } from "stream";
import { logger } from "./logger";
import { storage } from "./storage";
import { decryptString, encryptString } from "./crypto";

/**
 * Google Drive Integration Module (OAuth2)
 * Uses OAuth2 user authorization so files are uploaded as the user,
 * avoiding Service Account storage quota restrictions.
 */

let driveClient: drive_v3.Drive | null = null;
let rootFolderId: string | null = null;

/**
 * Initialize Google Drive client using OAuth2 refresh token
 */
export async function initDriveClient(): Promise<drive_v3.Drive | null> {
  if (driveClient) return driveClient;

  try {
    const clientId = await storage.getSetting("google_drive_client_id");
    const encryptedSecret = await storage.getSetting("google_drive_client_secret");
    const encryptedToken = await storage.getSetting("google_drive_refresh_token");
    const folderId = await storage.getSetting("google_drive_folder_id");

    if (!clientId || !encryptedSecret || !encryptedToken) {
      logger.warn("Google Drive OAuth2 not fully configured");
      return null;
    }
    if (!folderId) {
      logger.warn("Google Drive Folder ID not configured");
      return null;
    }

    const clientSecret = decryptString(encryptedSecret);
    const refreshToken = decryptString(encryptedToken);

    const oauth2Client = new google.auth.OAuth2(clientId, clientSecret);
    oauth2Client.setCredentials({ refresh_token: refreshToken });

    driveClient = google.drive({ version: "v3", auth: oauth2Client });
    rootFolderId = folderId;

    logger.info("Google Drive client initialized with OAuth2");
    return driveClient;
  } catch (error: any) {
    logger.error("Failed to initialize Google Drive client", { error: error.message });
    return null;
  }
}

/**
 * Reset Drive client (call when credentials change)
 */
export function resetDriveClient(): void {
  driveClient = null;
  rootFolderId = null;
}

/**
 * Generate Google OAuth2 authorization URL
 */
export function getGoogleAuthUrl(clientId: string, clientSecret: string, redirectUri: string): string {
  const oauth2Client = new google.auth.OAuth2(clientId, clientSecret, redirectUri);
  return oauth2Client.generateAuthUrl({
    access_type: "offline",
    scope: ["https://www.googleapis.com/auth/drive"],
    prompt: "consent",
  });
}

/**
 * Exchange OAuth2 authorization code for tokens
 */
export async function exchangeAuthCode(
  code: string, clientId: string, clientSecret: string, redirectUri: string
): Promise<string> {
  const oauth2Client = new google.auth.OAuth2(clientId, clientSecret, redirectUri);
  const { tokens } = await oauth2Client.getToken(code);
  if (!tokens.refresh_token) {
    throw new Error("No refresh token received. Please revoke app access in Google Account settings and try again.");
  }
  return tokens.refresh_token;
}

/**
 * Get or create a folder by name under a parent folder
 */
async function getOrCreateFolder(name: string, parentId: string, makePublic: boolean = true): Promise<string> {
  const drive = driveClient!;
  const q = `name='${name}' and mimeType='application/vnd.google-apps.folder' and '${parentId}' in parents and trashed=false`;

  const existing = await drive.files.list({ q, fields: "files(id, name)", spaces: "drive" });
  if (existing.data.files && existing.data.files.length > 0) {
    return existing.data.files[0].id!;
  }

  const folder = await drive.files.create({
    requestBody: {
      name,
      mimeType: "application/vnd.google-apps.folder",
      parents: [parentId],
    },
    fields: "id",
  });

  const folderId = folder.data.id!;

  // Make folder publicly accessible for download links ONLY if requested
  if (makePublic) {
    await drive.permissions.create({
      fileId: folderId,
      requestBody: { role: "reader", type: "anyone" },
    });
  }

  return folderId;
}

/**
 * Upload a file to Google Drive.
 * Creates a sub-folder named after the content title inside the root folder.
 */
export async function uploadToDrive(
  data: Buffer | Readable,
  fileName: string,
  folderName: string,
): Promise<{ fileId: string; link: string; folderId: string; fileSize: number }> {
  const drive = await initDriveClient();
  if (!drive) throw new Error("Google Drive not configured or not authorized");
  if (!rootFolderId) throw new Error("Google Drive root folder not set");

  // Create sub-folder for this content
  const folderId = await getOrCreateFolder(folderName, rootFolderId);

  // Create readable stream from buffer if needed
  const stream = data instanceof Buffer ? Readable.from(data) : data;

  // Upload file
  const res = await drive.files.create({
    requestBody: {
      name: fileName,
      parents: [folderId],
    },
    media: {
      body: stream,
    },
    fields: "id, size, webContentLink",
  });

  const fileId = res.data.id!;

  // Make file publicly accessible for download
  await drive.permissions.create({
    fileId,
    requestBody: { role: "reader", type: "anyone" },
  });

  // Generate link that opens the Drive folder (user-friendly, easy to download)
  const link = `https://drive.google.com/drive/folders/${folderId}?usp=sharing`;

  logger.info("File uploaded to Google Drive", {
    fileId,
    fileName,
    folder: folderName,
    size: buffer.length,
  });

  return { fileId, link, folderId, fileSize: buffer.length };
}

/**
 * Upload an image to Google Drive and return a direct view link
 * Direct link is used in <img> tags
 */
export async function uploadImageToDrive(
  data: Buffer | Readable,
  fileName: string,
  mimeType: string = "image/jpeg"
): Promise<string> {
  const drive = await initDriveClient();
  if (!drive) throw new Error("Google Drive not configured or not authorized");
  if (!rootFolderId) throw new Error("Google Drive root folder not set");

  // Create a dedicated "Website_Images" folder to keep things organized.
  // Passed 'false' to keep the folder itself PRIVATE, so users cannot view the full image gallery.
  // The individual images will still be public.
  const folderId = await getOrCreateFolder("Website_Images", rootFolderId, false);

  const stream = data instanceof Buffer ? Readable.from(data) : data;

  const res = await drive.files.create({
    requestBody: {
      name: fileName,
      parents: [folderId],
      mimeType,
    },
    media: {
      body: stream,
    },
    fields: "id",
  });

  const fileId = res.data.id!;

  // Make file publicly accessible for view
  await drive.permissions.create({
    fileId,
    requestBody: { role: "reader", type: "anyone" },
  });

  logger.info("Image uploaded to Google Drive", { fileId, fileName });

  // Direct link for <img> tags
  return `https://drive.google.com/uc?id=${fileId}`;
}

/**
 * Delete a file from Google Drive
 */
export async function deleteDriveFile(fileId: string): Promise<boolean> {
  try {
    const drive = await initDriveClient();
    if (!drive) return false;

    await drive.files.delete({ fileId });
    logger.info("File deleted from Google Drive", { fileId });
    return true;
  } catch (error: any) {
    logger.error("Failed to delete Drive file", { fileId, error: error.message });
    return false;
  }
}

/**
 * Get current Drive storage usage
 */
export async function getDriveStorageInfo(): Promise<{
  used: number;
  limit: number;
  fileCount: number;
} | null> {
  try {
    const drive = await initDriveClient();
    if (!drive) return null;

    const about = await drive.about.get({ fields: "storageQuota" });
    const quota = about.data.storageQuota;

    // Count files in our root folder
    const files = await drive.files.list({
      q: `'${rootFolderId}' in parents and trashed=false`,
      fields: "files(id)",
      spaces: "drive",
    });

    let limit = parseInt(quota?.limit || "16106127360");
    if (limit === 0 || isNaN(limit)) limit = 16106127360;

    let used = parseInt(quota?.usage || "0");
    if (isNaN(used)) used = 0;

    return {
      used,
      limit,
      fileCount: files.data.files?.length || 0,
    };
  } catch (error: any) {
    logger.error("Failed to get Drive storage info", { error: error.message });
    return null;
  }
}

/**
 * Check if Drive is configured and ready
 */
export async function isDriveReady(): Promise<boolean> {
  try {
    const drive = await initDriveClient();
    return !!drive;
  } catch {
    return false;
  }
}
