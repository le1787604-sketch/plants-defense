import { uploadToDrive } from "./google-drive";
import { storage } from "./storage";
import { logger } from "./logger";
import { addBotLog } from "./bot-logger";

/**
 * Drive Upload Queue
 * Processes file uploads one at a time to avoid overwhelming bandwidth.
 * Tracks status: uploading → ready | failed
 */

import { Readable } from "stream";

interface QueueItem {
  driveFileDbId: number;       // ID in our driveFiles table
  buffer?: Buffer;             // File data for small files
  streamFactory?: () => Promise<Readable>; // Stream factory for large files
  fileName: string;
  folderName: string;
  taskId?: number;             // Auto task ID for logging
  entityType?: "mod" | "fusion";
  entityId?: number;
}

const queue: QueueItem[] = [];
let isProcessing = false;

/**
 * Add a file to the upload queue
 */
export async function enqueueDriveUpload(item: QueueItem): Promise<void> {
  queue.push(item);
  logger.info("Drive upload queued", {
    fileName: item.fileName,
    queueSize: queue.length,
  });

  if (item.taskId) {
    addBotLog(`File "${item.fileName}" đã vào hàng đợi upload Drive (vị trí #${queue.length})`, "info", undefined, item.taskId);
  }

  // Start processing if not already
  processQueue();
}

/**
 * Process the queue one item at a time
 */
async function processQueue(): Promise<void> {
  if (isProcessing || queue.length === 0) return;

  isProcessing = true;

  while (queue.length > 0) {
    const item = queue.shift()!;

    try {
      logger.info("Processing Drive upload", { fileName: item.fileName });

      if (item.taskId) {
        addBotLog(`Đang upload "${item.fileName}" lên Google Drive...`, "info", undefined, item.taskId);
      }

      // Update status to uploading
      await storage.updateDriveFile(item.driveFileDbId, { status: "uploading" });

      // Determine upload data (stream or buffer)
      const data = item.streamFactory ? await item.streamFactory() : item.buffer;
      if (!data) throw new Error("No data provided for upload");

      // Upload to Drive
      const result = await uploadToDrive(data, item.fileName, item.folderName);

      // Update DB with Drive info
      await storage.updateDriveFile(item.driveFileDbId, {
        status: "ready",
        driveFileId: result.fileId,
        driveFolderId: result.folderId,
        driveLink: result.link,
        fileSize: result.fileSize,
      });

      // Update the mod/fusion fileUrl to point to our download tracking endpoint
      if (item.entityType && item.entityId) {
        const downloadUrl = `/api/drive/download/${item.driveFileDbId}`;
        if (item.entityType === "mod") {
          await storage.updateMod(item.entityId, { fileUrl: downloadUrl });
        } else if (item.entityType === "fusion") {
          await storage.updateFusion(item.entityId, { fileUrl: downloadUrl });
        }
      }

      if (item.taskId) {
        addBotLog(
          `Upload Google Drive thành công! File: ${item.fileName}`,
          "success",
          JSON.stringify({ driveLink: result.link, fileSize: result.fileSize }),
          item.taskId,
        );
      }

      logger.info("Drive upload completed", {
        fileName: item.fileName,
        driveFileId: result.fileId,
        remaining: queue.length,
      });
    } catch (error: any) {
      logger.error("Drive upload failed", { fileName: item.fileName, error: error.message });

      await storage.updateDriveFile(item.driveFileDbId, {
        status: "failed",
        errorMessage: error.message,
      });

      if (item.taskId) {
        addBotLog(`Lỗi upload Drive: ${error.message}`, "error", undefined, item.taskId);
      }
    }
  }

  isProcessing = false;
}

/**
 * Get current queue status
 */
export function getQueueStatus(): { queueSize: number; isProcessing: boolean } {
  return { queueSize: queue.length, isProcessing };
}
