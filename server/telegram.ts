import { TelegramClient, Api } from "telegram";
import { StringSession } from "telegram/sessions";
import { NewMessage, NewMessageEvent } from "telegram/events";
import { computeCheck } from "telegram/Password";
import { logger } from "./logger";
import { storage } from "./storage";
import { parseWithAI, extractEntityName, AIConfig } from "./ai";
import { scrapeVideoInfo } from "./scraper";
import { cache } from "./cache";
import { broadcastNewContent } from "./broadcast";
import { addBotLog } from "./bot-logger";
import { enqueueDriveUpload } from "./drive-queue";
import { isDriveReady, uploadImageToDrive } from "./google-drive";
import { Readable } from "stream";
import path from "path";
import fs from "fs";

/**
 * Telegram Integration Module
 * Connects to Telegram via MTProto (GramJS), listens for messages
 * in multiple groups, downloads files, and auto-publishes via AI.
 *
 * Groups are stored as JSON array: [{link, usernames}]
 * Links can be t.me/... or @username format.
 */

let client: TelegramClient | null = null;
let isListening = false;
let pendingPhoneCodeHash: string | null = null;
let activeHandler: ((event: NewMessageEvent) => Promise<void>) | null = null;

// Watched groups config
export interface WatchedGroup {
  link: string;          // t.me/xxx or @xxx
  usernames: string[];   // optional @username filters
}

// Buffer for matching images with files
interface PendingMedia {
  messageId: number;
  caption: string;
  imageBuffer?: Buffer;
  timestamp: number;
}

const pendingMediaMap = new Map<string, PendingMedia>();
const MEDIA_PAIR_TIMEOUT = 8000;

async function getAIConfig(): Promise<AIConfig> {
  const aiModel = await storage.getSetting("ai_model") || process.env.AI_MODEL || "gemini-2.0-flash";
  const geminiKey = await storage.getSetting("gemini_api_key") || process.env.GEMINI_API_KEY || "";
  const openaiKey = await storage.getSetting("openai_api_key") || process.env.OPENAI_API_KEY || "";
  return { model: aiModel, geminiKey, openaiKey };
}

/**
 * Get current Telegram connection status
 */
export function getTelegramStatus(): {
  connected: boolean;
  listening: boolean;
} {
  return {
    connected: client?.connected ?? false,
    listening: isListening,
  };
}

/**
 * Resolve a t.me/xxx link or @username to a usable entity string for GramJS
 */
function resolveGroupIdentifier(link: string): string {
  // Handle t.me/xxx or https://t.me/xxx
  const tmeMatch = link.match(/(?:https?:\/\/)?t\.me\/([a-zA-Z0-9_]+)/);
  if (tmeMatch) return tmeMatch[1];
  // Handle @username
  if (link.startsWith("@")) return link.slice(1);
  return link;
}

/**
 * Send verification code to phone number
 */
export async function sendTelegramCode(
  apiId: number,
  apiHash: string,
  phoneNumber: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const session = new StringSession("");
    client = new TelegramClient(session, apiId, apiHash, {
      connectionRetries: 5,
    });

    await client.connect();

    const result = await client.sendCode(
      { apiId, apiHash },
      phoneNumber
    );

    pendingPhoneCodeHash = result.phoneCodeHash;
    logger.info("Telegram verification code sent", {
      phone: phoneNumber.replace(/.(?=.{4})/g, "*"),
    });

    return { success: true };
  } catch (error: any) {
    logger.error("Failed to send Telegram code", { error: error.message });
    return { success: false, error: error.message };
  }
}

/**
 * Complete login with verification code
 */
export async function loginTelegram(
  apiId: number,
  apiHash: string,
  phoneNumber: string,
  code: string,
  password?: string
): Promise<{ success: boolean; sessionString?: string; error?: string }> {
  try {
    if (!client || !pendingPhoneCodeHash) {
      return { success: false, error: "No pending verification. Send code first." };
    }

    try {
      await client.invoke(
        new Api.auth.SignIn({
          phoneNumber,
          phoneCodeHash: pendingPhoneCodeHash,
          phoneCode: code,
        })
      );
    } catch (signInError: any) {
      if (signInError.errorMessage === "SESSION_PASSWORD_NEEDED") {
        if (!password) return { success: false, error: "2FA_REQUIRED" };
        const passwordResult = await client.invoke(new Api.account.GetPassword());
        await client.invoke(
          new Api.auth.CheckPassword({
            password: await computeCheck(passwordResult, password),
          })
        );
      } else {
        throw signInError;
      }
    }

    const sessionString = (client.session as StringSession).save();
    await storage.setSetting("telegram_session", sessionString);
    await storage.setSetting("telegram_api_id", String(apiId));
    await storage.setSetting("telegram_api_hash", apiHash);
    await storage.setSetting("telegram_phone", phoneNumber);

    pendingPhoneCodeHash = null;
    logger.info("Telegram login successful");

    return { success: true, sessionString };
  } catch (error: any) {
    logger.error("Telegram login failed", { error: error.message });
    return { success: false, error: error.message };
  }
}

/**
 * Disconnect Telegram client and clear ALL saved settings
 */
export async function disconnectTelegram(): Promise<void> {
  isListening = false;
  if (client) {
    if (activeHandler) {
      try { client.removeEventHandler(activeHandler, new NewMessage({})); } catch {}
      activeHandler = null;
    }
    try { 
      // Do not await forever, disconnect can sometimes hang
      Promise.race([
        client.disconnect(),
        new Promise(resolve => setTimeout(resolve, 3000))
      ]).catch(() => {});
    } catch {}
    client = null;
  }
  // Clear ALL telegram-related settings
  await storage.setSetting("telegram_session", "");
  await storage.setSetting("telegram_phone", "");
  await storage.setSetting("telegram_source_groups", "");
  logger.info("Telegram disconnected and settings cleared");
}

/**
 * Reconnect using saved session
 */
export async function reconnectTelegram(): Promise<boolean> {
  try {
    const sessionStr = await storage.getSetting("telegram_session");
    const apiIdStr = await storage.getSetting("telegram_api_id");
    const apiHash = await storage.getSetting("telegram_api_hash");

    if (!sessionStr || !apiIdStr || !apiHash) return false;

    const apiId = parseInt(apiIdStr);
    const session = new StringSession(sessionStr);
    client = new TelegramClient(session, apiId, apiHash, {
      connectionRetries: 5,
    });

    await client.connect();

    if (await client.isUserAuthorized()) {
      logger.info("Telegram reconnected from saved session");
      return true;
    }
    return false;
  } catch (error: any) {
    logger.error("Telegram reconnection failed", { error: error.message });
    return false;
  }
}

/**
 * Start listening for messages in MULTIPLE groups
 */
export async function startListening(
  groups: WatchedGroup[]
): Promise<{ success: boolean; error?: string }> {
  if (!client || !client.connected) {
    return { success: false, error: "Telegram not connected" };
  }
  if (isListening) {
    return { success: false, error: "Already listening" };
  }

  try {
    const aiModel = await storage.getSetting("ai_model") || process.env.AI_MODEL || "gemini-2.0-flash";
    const geminiKey = await storage.getSetting("gemini_api_key") || process.env.GEMINI_API_KEY || "";
    const openaiKey = await storage.getSetting("openai_api_key") || process.env.OPENAI_API_KEY || "";

    if (aiModel.startsWith("gpt-") && !openaiKey) {
      return { success: false, error: "OpenAI API key not configured" };
    }
    if (aiModel.startsWith("gemini-") && !geminiKey) {
      return { success: false, error: "Gemini API key not configured" };
    }

    const aiConfig: AIConfig = {
      model: aiModel,
      geminiKey,
      openaiKey,
    };

    // Save groups config
    await storage.setSetting("telegram_source_groups", JSON.stringify(groups));

    // Build a username-filter map and a group-link map
    const usernameFilters = new Map<string, Set<string>>();
    const groupLinks = new Map<string, string>(); // chatId -> link

    // Resolve all group entities
    const entities: any[] = [];
    for (const g of groups) {
      const identifier = resolveGroupIdentifier(g.link);
      try {
        const entity = await client.getEntity(identifier);
        entities.push(entity);
        const entityIdStr = entity.id?.toString();

        if (entityIdStr) {
          groupLinks.set(entityIdStr, g.link);
          groupLinks.set(`-100${entityIdStr}`, g.link);
          groupLinks.set(entityIdStr.replace(/^-100/, ''), g.link);
        }

        const validUsernames = (g.usernames || [])
          .map(u => u.trim().toLowerCase().replace(/^@/, ""))
          .filter(u => u.length > 0);
        if (validUsernames.length > 0) {
          const key = entity.id?.toString() || identifier;
          usernameFilters.set(key, new Set(validUsernames));
        }
      } catch (err: any) {
        logger.warn(`Could not resolve group: ${g.link}`, { error: err.message });
      }
    }

    if (entities.length === 0) {
      return { success: false, error: "Could not resolve any of the specified groups" };
    }

    activeHandler = async (event: NewMessageEvent) => {
      if (!isListening) return;

      const rawChatId = event.message?.chatId?.toString();
      if (!rawChatId) return;

      // 1. Manually check if the chat is in our groupLinks
      const matchedLink = groupLinks.get(rawChatId)
                       || groupLinks.get(rawChatId.replace(/^-100/, ''))
                       || groupLinks.get('-100' + rawChatId);

      if (!matchedLink) return; // Ignore messages from other chats

      // 2. Check username filter
      let allowed = usernameFilters.get(rawChatId)
                 || usernameFilters.get(rawChatId.replace(/^-100/, ''))
                 || usernameFilters.get('-100' + rawChatId);

      if (allowed && allowed.size > 0) {
        const senderUsername = (event.message?.sender as any)?.username?.toLowerCase();
        if (senderUsername && !allowed.has(senderUsername)) return;
        if (!senderUsername) return;
      }

      logger.info("Telegram message matched group rules", { chatId: rawChatId, link: matchedLink });
      await handleNewMessage(event, matchedLink);
    };

    client.addEventHandler(activeHandler, new NewMessage({ incoming: true }));
    client.addEventHandler(activeHandler, new NewMessage({ outgoing: true }));

    isListening = true;
    logger.info("Started listening to Telegram groups", {
      count: entities.length,
      groups: groups.map(g => g.link),
    });

    return { success: true };
  } catch (error: any) {
    logger.error("Failed to start listening", { error: error.message });
    return { success: false, error: error.message };
  }
}

/**
 * Stop listening
 */
export function stopListening(): void {
  if (client) {
    if (activeHandler) {
      try {
        client.removeEventHandler(activeHandler, new NewMessage({ incoming: true }));
        client.removeEventHandler(activeHandler, new NewMessage({ outgoing: true }));
      } catch {}
      activeHandler = null;
    }
    isListening = false;
    logger.info("Stopped listening to Telegram");
  }
}

/**
 * Handle incoming Telegram messages — core logic
 */
async function handleNewMessage(
  event: NewMessageEvent,
  sourceGroup: string
): Promise<void> {
  const aiConfig = await getAIConfig();
  const message = event.message;
  if (!message) return;

  const messageId = message.id;
  const caption = message.text || message.message || "";
  const hasPhoto = !!message.photo;
  const hasDocument = !!message.document;

  if (!hasPhoto && !hasDocument && !caption.trim()) return;

  try {
    const senderId = message.senderId?.toString() || "unknown";
    const uniqueKey = `${senderId}-${messageId}`;

    if (hasPhoto && !hasDocument) {
      const photoBuffer = await client!.downloadMedia(message, {});
      pendingMediaMap.set(uniqueKey, {
        messageId,
        caption,
        imageBuffer: photoBuffer as Buffer,
        timestamp: Date.now(),
      });

      setTimeout(() => {
        const p = pendingMediaMap.get(uniqueKey);
        if (p) {
          processPhotoOnly(p, sourceGroup).catch(e => {
            logger.error("Unhandled error in processPhotoOnly", { error: e.message });
          });
          pendingMediaMap.delete(uniqueKey);
        }
      }, MEDIA_PAIR_TIMEOUT);

      return;
    }

    if (hasDocument) {
      const doc = message.document as Api.Document;
      const fileName =
        (doc.attributes?.find(
          (a: any) => a.className === "DocumentAttributeFilename"
        ) as any)?.fileName || `file_${messageId}`;
      const fileSize = Number(doc.size || 0);

      // Find the most recent photo from this sender within timeout
      let matchKey: string | undefined;
      let pending: PendingMedia | undefined;
      for (const [k, p] of Array.from(pendingMediaMap.entries())) {
        if (k.startsWith(senderId + "-")) {
          matchKey = k;
          pending = p;
        }
      }

      const task = await storage.createAutoTask({
        telegramMessageId: messageId,
        sourceGroup,
        filename: fileName,
        fileSize,
        status: "downloading",
      });

      addBotLog(`Phát hiện file mới từ Telegram: ${fileName}`, "info", undefined, task.id);
      addBotLog("AI đang phân tích nội dung (file lớn sẽ được stream sang Drive sau)...", "info", undefined, task.id);

      try {
        await storage.updateAutoTask(task.id, { status: "parsing" });

        let imageBuffer: Buffer | undefined;
        let mergedCaption = caption;

        if (pending && matchKey) {
          imageBuffer = pending.imageBuffer;
          if (pending.caption && !mergedCaption) mergedCaption = pending.caption;
          pendingMediaMap.delete(matchKey);
        }

        addBotLog(`Đang trích xuất tên nhân vật từ ảnh để tìm kiếm video...`, "info", undefined, task.id);
        const entityName = await extractEntityName(aiConfig, mergedCaption || fileName, imageBuffer);
        
        addBotLog(`Đang tìm kiếm thông tin video cho: ${entityName}`, "info", undefined, task.id);
        const sourceUrl = await storage.getSetting("video_scrape_url");
        const sourceUrl2 = await storage.getSetting("video_scrape_url_2");
        const sourceUrls = [sourceUrl, sourceUrl2].filter(Boolean) as string[];
        const videoMetadata = await scrapeVideoInfo(entityName, sourceUrls);
        
        if (videoMetadata) {
          addBotLog(`Tìm thấy video: ${videoMetadata.title}`, "success", undefined, task.id);
        } else {
          addBotLog(`Không tìm thấy video, sẽ tự động dùng Google Search.`, "warning", undefined, task.id);
        }

        addBotLog(`Đang gửi toàn bộ dữ liệu tới AI (${aiConfig.model}) để phân tích sâu...`, "info", undefined, task.id);
        const parsed = await parseWithAI(aiConfig, mergedCaption || fileName, imageBuffer, videoMetadata || undefined, task.id);

        if (!parsed) {
          addBotLog("AI không thể trích xuất thông tin hợp lệ.", "error", undefined, task.id);
          await storage.updateAutoTask(task.id, {
            status: "error",
            errorMessage: "AI không thể phân tích nội dung tin nhắn",
          });
          return;
        }

        addBotLog("AI phân tích thành công", "success", JSON.stringify(parsed, null, 2), task.id);

        await storage.updateAutoTask(task.id, {
          status: "publishing",
          parsedData: JSON.stringify(parsed),
          resultType: parsed.type === "fusion" ? "fusion" : "mod",
        });

        addBotLog("Đang lưu nội dung vào cơ sở dữ liệu...", "info", undefined, task.id);

        // Upload image to Drive (small thumbnails)
        let imageUrl = "";
        if (imageBuffer) {
          const imgName = `${Date.now()}-${Math.round(Math.random() * 1e9)}.jpg`;
          try {
            imageUrl = await uploadImageToDrive(imageBuffer, imgName, "image/jpeg");
          } catch (e: any) {
            logger.error("Failed to upload image to Drive", { error: e.message });
          }
          
          if (!imageUrl) {
            try {
              const dir = path.join(process.cwd(), "dist", "public", "uploads");
              if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
              fs.writeFileSync(path.join(dir, imgName), imageBuffer);
              imageUrl = `/uploads/${imgName}`;
            } catch(e) {}
          }
        }
        
        if (!imageUrl && videoMetadata?.thumbnail) {
          imageUrl = videoMetadata.thumbnail;
        }

        // Queue file upload to Google Drive (async, non-blocking)
        const driveReady = await isDriveReady();
        if (driveReady) {
          const chatId = message.chatId?.toString() || "";
          const entityType = parsed.type === "fusion" ? "fusion" : "mod";

          // ── Thuật toán Gộp File (Title + Version + 24h) ────────────────
          // Kiểm tra xem đã có bài đăng cùng tên + version trong 24h chưa
          const existingEntity = await storage.findRecentEntity(
            entityType,
            parsed.title,
            parsed.version
          );

          let publishResult: { entityId: number; entityType: "mod" | "fusion" } | null = null;

          if (existingEntity) {
            // ✅ Đã có bài đăng rồi → KHÔNG đăng bài mới, chỉ gộp file vào thư mục Drive cũ
            publishResult = { entityId: existingEntity.id, entityType };
            addBotLog(
              `📦 Phát hiện file cùng version "${parsed.version}" cho "${parsed.title}" đã tồn tại → Gộp file vào bài đăng hiện có (ID: ${existingEntity.id})`,
              "info", undefined, task.id
            );
          } else {
            // 🆕 Chưa có → Đăng bài mới
            publishResult = await publishContent(task.id, parsed, imageUrl, "#", sourceGroup);
            if (publishResult && publishResult.entityType === "fusion" && videoMetadata?.url) {
              await storage.updateFusion(publishResult.entityId, { videoUrl: videoMetadata.url });
            }
          }

          if (publishResult) {
            // Lưu thông tin file vào DB
            const driveRecord = await storage.createDriveFile({
              fileName,
              fileSize,
              status: "uploading",
              telegramFileId: doc.id?.toString(),
              telegramChatId: chatId,
              telegramMessageId: messageId,
              sourceGroup,
              entityType,
              entityId: publishResult.entityId,
            });

            // 🚀 Dùng streamFactory thay vì Buffer → Không tốn RAM!
            const capturedMessage = message;
            enqueueDriveUpload({
              driveFileDbId: driveRecord.id,
              streamFactory: async () => {
                const stream = await client!.downloadMedia(capturedMessage, { outputFile: undefined });
                if (stream instanceof Buffer) return Readable.from(stream);
                return stream as unknown as Readable;
              },
              fileName,
              folderName: parsed.title || fileName,
              taskId: task.id,
              entityType,
              entityId: publishResult!.entityId,
            });
          }
        } else {
          // Drive không sẵn sàng → vẫn đăng bài với fileUrl placeholder
          const publishResult = await publishContent(task.id, parsed, imageUrl, "#", sourceGroup);
          if (publishResult && publishResult.entityType === "fusion" && videoMetadata?.url) {
            await storage.updateFusion(publishResult.entityId, { videoUrl: videoMetadata.url });
          }
          addBotLog("Xử lý hoàn tất và đăng tải thành công!", "success", undefined, task.id);
        }
      } catch (error: any) {
        addBotLog(`Lỗi xử lý file: ${error.message}`, "error", undefined, task.id);
        await storage.updateAutoTask(task.id, {
          status: "error",
          errorMessage: error.message,
        });
        logger.error("Auto-task failed", { taskId: task.id, error: error.message });
      }
    }

    // Text-only message
    if (!hasPhoto && !hasDocument && caption.trim().length > 20) {
      // Find latest pending photo to attach caption
      for (const [k, p] of Array.from(pendingMediaMap.entries())) {
        if (k.startsWith(senderId + "-")) {
          p.caption = caption;
        }
      }
    }
  } catch (error: any) {
    logger.error("Error handling Telegram message", { error: error.message });
  }
}

/**
 * Process a photo-only message (no document attached)
 */
async function processPhotoOnly(
  media: PendingMedia,
  sourceGroup: string
): Promise<void> {
  const aiConfig = await getAIConfig();
  let task: any = null;
  try {
    const captionToUse = media.caption.trim() || "Vui lòng phân tích hình ảnh này để lấy thông tin mod hoặc fusion.";

    task = await storage.createAutoTask({
      telegramMessageId: media.messageId,
      sourceGroup,
      filename: `photo_${media.messageId}.jpg`,
      status: "parsing",
    });

    addBotLog(`Đang trích xuất tên nhân vật từ ảnh để tìm kiếm video...`, "info", undefined, task.id);
    const entityName = await extractEntityName(aiConfig, captionToUse, media.imageBuffer);
    
    addBotLog(`Đang tìm kiếm thông tin video cho: ${entityName}`, "info", undefined, task.id);
    const sourceUrl = await storage.getSetting("video_scrape_url");
    const sourceUrl2 = await storage.getSetting("video_scrape_url_2");
    const sourceUrls = [sourceUrl, sourceUrl2].filter(Boolean) as string[];
    const videoMetadata = await scrapeVideoInfo(entityName, sourceUrls);
    
    if (videoMetadata) {
      addBotLog(`Tìm thấy video: ${videoMetadata.title}`, "success", undefined, task.id);
    } else {
      addBotLog(`Không tìm thấy video, AI sẽ sử dụng Google Search.`, "warning", undefined, task.id);
    }

    addBotLog(`Gửi toàn bộ dữ liệu tới AI (${aiConfig.model}) để phân tích...`, "info", undefined, task.id);

    const parsed = await parseWithAI(aiConfig, captionToUse, media.imageBuffer, videoMetadata || undefined, task.id);
    if (!parsed) {
      addBotLog("AI không thể trích xuất thông tin từ ảnh", "error", undefined, task.id);
      await storage.updateAutoTask(task.id, {
        status: "error",
        errorMessage: "AI không thể phân tích nội dung",
      });
      return;
    }

    let imageUrl = "";
    if (media.imageBuffer) {
      const imgName = `${Date.now()}-${Math.round(Math.random() * 1e9)}.jpg`;
      try {
        imageUrl = await uploadImageToDrive(media.imageBuffer, imgName, "image/jpeg");
      } catch (e: any) {
        logger.error("Failed to upload image to Drive", { error: e.message });
      }
      
      if (!imageUrl) {
        try {
          const dir = path.join(process.cwd(), "dist", "public", "uploads");
          if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
          fs.writeFileSync(path.join(dir, imgName), media.imageBuffer);
          imageUrl = `/uploads/${imgName}`;
        } catch(e) {}
      }
    }
    
    if (!imageUrl && videoMetadata?.thumbnail) {
      imageUrl = videoMetadata.thumbnail;
    }

    addBotLog("AI phân tích ảnh thành công", "success", JSON.stringify(parsed, null, 2), task.id);

    await storage.updateAutoTask(task.id, {
      status: "publishing",
      parsedData: JSON.stringify(parsed),
      resultType: parsed.type === "fusion" ? "fusion" : "mod",
    });

    const publishResult = await publishContent(task.id, parsed, imageUrl, "", sourceGroup);
    
    if (publishResult && publishResult.entityType === "fusion" && videoMetadata?.url) {
      await storage.updateFusion(publishResult.entityId, { videoUrl: videoMetadata.url });
    }
    addBotLog("Xử lý ảnh và đăng tải thành công!", "success", undefined, task.id);
  } catch (error: any) {
    if (task) {
      addBotLog(`Lỗi xử lý ảnh: ${error.message}`, "error", undefined, task.id);
      await storage.updateAutoTask(task.id, { status: "error", errorMessage: error.message });
    }
    logger.error("Error processing photo only", { error: error.message });
  }
}

/**
 * Publish parsed content as Mod or Fusion
 */
async function publishContent(
  taskId: number,
  parsed: any,
  imageUrl: string,
  fileUrl: string,
  sourceGroup: string,
): Promise<{ entityId: number; entityType: "mod" | "fusion" } | null> {
  if (parsed.type === "mod") {
    const mod = await storage.createMod({
      title: parsed.title,
      version: parsed.version || "1.0.0",
      description: parsed.description,
      changelog: parsed.changelog || null,
      imageUrl: imageUrl || "https://placehold.co/1200x630/1F2937/FFFFFF?text=" + encodeURIComponent(parsed.title),
      fileUrl: fileUrl || "#",
    });
    await storage.updateAutoTask(taskId, { status: "done", resultId: mod.id });
    cache.invalidate("mods"); cache.invalidate("search"); cache.invalidate("notifications");
    broadcastNewContent("mod", mod.id, mod.title, mod.imageUrl ?? undefined);
    logger.info("Auto-published mod", { modId: mod.id, title: mod.title });
    return { entityId: mod.id, entityType: "mod" };
  } else if (parsed.type === "fusion") {
    const fusion = await storage.createFusion({
      name: parsed.title,
      type: (parsed.fusionType as "Plant" | "Zombie") || "Plant",
      recipe: parsed.recipe || "Unknown",
      ability: parsed.ability || "Unknown",
      imageUrl: imageUrl || "https://placehold.co/640x640/166534/FFFFFF?text=" + encodeURIComponent(parsed.title),
      fileUrl: fileUrl || null,
      videoUrl: null,
    });
    await storage.updateAutoTask(taskId, { status: "done", resultId: fusion.id });
    cache.invalidate("fusions"); cache.invalidate("search"); cache.invalidate("notifications");
    broadcastNewContent("fusion", fusion.id, fusion.name, fusion.imageUrl ?? undefined);
    logger.info("Auto-published fusion", { fusionId: fusion.id, name: fusion.name });
    return { entityId: fusion.id, entityType: "fusion" };
  }
  return null;
}

/**
 * Restore an expired file from Telegram to Google Drive
 */
export async function restoreDriveFile(driveFileId: number): Promise<void> {
  const file = await storage.getDriveFile(driveFileId);
  if (!file) throw new Error("Drive file not found in database");
  if (!file.telegramMessageId || !file.telegramChatId) {
    throw new Error("Missing Telegram message or chat ID for recovery");
  }

  if (!client || !client.connected) {
    throw new Error("Telegram client is not connected");
  }

  // Update status to restoring
  await storage.updateDriveFile(driveFileId, { status: "restoring", errorMessage: null });

  try {
    logger.info("Restoring file from Telegram...", { driveFileId, messageId: file.telegramMessageId });
    
    // Determine folder name from mod or fusion title if available
    let folderName = file.fileName.replace(/\.[^/.]+$/, "");
    if (file.entityType && file.entityId) {
      if (file.entityType === "mod") {
        const mod = await storage.getMod(file.entityId);
        if (mod) folderName = mod.title;
      } else if (file.entityType === "fusion") {
        const fusion = await storage.getFusion(file.entityId);
        if (fusion) folderName = fusion.name;
      }
    }

    // Resolve chat entity
    let chatEntity: any;
    try {
      chatEntity = await client.getEntity(file.telegramChatId);
    } catch {
      chatEntity = await client.getEntity(file.sourceGroup || "");
    }

    // Fetch the message by ID
    const messages = await client.getMessages(chatEntity, { ids: [file.telegramMessageId] });
    if (!messages || messages.length === 0 || !messages[0]) {
      throw new Error("Telegram message containing the file was deleted or is inaccessible");
    }

    const message = messages[0];
    if (!message.document) {
      throw new Error("Telegram message does not contain a document anymore");
    }

    // 🚀 Enqueue dùng streamFactory (không cần tải hết vào RAM trước!)
    const capturedMessage = message;
    enqueueDriveUpload({
      driveFileDbId: file.id,
      streamFactory: async () => {
        const stream = await client!.downloadMedia(capturedMessage, { outputFile: undefined });
        if (stream instanceof Buffer) return Readable.from(stream);
        return stream as unknown as Readable;
      },
      fileName: file.fileName,
      folderName,
      entityType: (file.entityType as "mod" | "fusion" | undefined) || undefined,
      entityId: file.entityId || undefined,
    });

    logger.info("File restoration streamFactory enqueued for upload to Google Drive", { driveFileId, folderName });
  } catch (error: any) {
    logger.error("Failed to restore drive file from Telegram", { driveFileId, error: error.message });
    await storage.updateDriveFile(driveFileId, {
      status: "failed",
      errorMessage: `Khôi phục thất bại: ${error.message}`,
    });
    throw error;
  }
}

