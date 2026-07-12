import { deleteDriveFile } from "./google-drive";
import { storage } from "./storage";
import { logger } from "./logger";
import { addBotLog } from "./bot-logger";

/**
 * Drive Cleanup Module
 * Runs every 24 hours to delete files from Google Drive
 * that haven't been downloaded in 30 days.
 */

const CLEANUP_INTERVAL = 24 * 60 * 60 * 1000; // 24 hours
const EXPIRY_DAYS = 30;

let cleanupTimer: ReturnType<typeof setInterval> | null = null;

/**
 * Start the cleanup cron job
 */
export function startDriveCleanup(): void {
  if (cleanupTimer) return;

  // Run first cleanup after 1 minute (let server fully start)
  setTimeout(() => runCleanup(), 60_000);

  // Then run every 24 hours
  cleanupTimer = setInterval(() => runCleanup(), CLEANUP_INTERVAL);
  if (cleanupTimer.unref) cleanupTimer.unref();

  logger.info("Drive cleanup cron started", { intervalHours: 24, expiryDays: EXPIRY_DAYS });
}

/**
 * Stop the cleanup cron
 */
export function stopDriveCleanup(): void {
  if (cleanupTimer) {
    clearInterval(cleanupTimer);
    cleanupTimer = null;
  }
}

/**
 * Run the cleanup process
 */
export async function runCleanup(): Promise<{ success: boolean; expiredCount: number }> {
  try {
    logger.info("Running Drive cleanup...");

    const expiredFiles = await storage.getExpiredDriveFiles(EXPIRY_DAYS);

    if (expiredFiles.length === 0) {
      logger.info("Drive cleanup: no expired files found");
      return { success: true, expiredCount: 0 };
    }

    logger.info(`Drive cleanup: found ${expiredFiles.length} expired files`);
    let deletedCount = 0;

    for (const file of expiredFiles) {
      try {
        if (file.driveFileId) {
          const deleted = await deleteDriveFile(file.driveFileId);
          if (!deleted) {
            logger.warn("Failed to delete Drive file, marking as expired anyway", {
              driveFileId: file.driveFileId,
            });
          }
        }

        // Mark as expired in DB
        await storage.updateDriveFile(file.id, {
          status: "expired",
          expiredAt: new Date().toISOString(),
        });

        deletedCount++;
        logger.info("Expired Drive file cleaned up", {
          id: file.id,
          fileName: file.fileName,
          lastDownload: file.lastDownloadedAt || "never",
        });
      } catch (err: any) {
        logger.error("Error cleaning up Drive file", {
          id: file.id,
          error: err.message,
        });
      }
    }

    if (deletedCount > 0) {
      addBotLog(
        `Drive cleanup: đã xóa ${deletedCount}/${expiredFiles.length} file hết hạn (>30 ngày không ai tải)`,
        "info",
      );
    }

    logger.info("Drive cleanup completed", { deleted: deletedCount, total: expiredFiles.length });
    return { success: true, expiredCount: deletedCount };
  } catch (error: any) {
    logger.error("Drive cleanup failed", { error: error.message });
    return { success: false, expiredCount: 0 };
  }
}
