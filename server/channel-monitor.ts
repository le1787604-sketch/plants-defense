/**
 * Channel Monitor Module
 * Automatically checks configured YouTube/Bilibili channels for new videos.
 * Runs daily at 5:00 AM (Vietnam time, UTC+7 → 22:00 UTC previous day).
 * If a new video is found: fetches thumbnail, translates title + description,
 * analyzes fusion info, and auto-publishes to the website.
 */

import youtubedl from "youtube-dl-exec";
import { logger } from "./logger";
import { storage } from "./storage";
import { addBotLog } from "./bot-logger";
import { parseWithAI, AIConfig } from "./ai";
import * as cheerio from "cheerio";
import { GoogleGenAI } from "@google/genai";
import OpenAI from "openai";
import { cache } from "./cache";
import { broadcastNewContent } from "./broadcast";
import https from "https";
import http from "http";
import path from "path";
import fs from "fs";
import os from "os";
import { uploadImageToDrive } from "./google-drive";

/**
 * Write BILIBILI_SESSDATA to a Netscape cookie file for yt-dlp.
 * Returns the temp file path, or null if no SESSDATA configured.
 * Caller must delete the file after use.
 */
function createBilibiliCookieFile(): string | null {
  const sessdata = (process.env.BILIBILI_SESSDATA || "").trim();
  if (!sessdata) return null;
  try {
    const tmpPath = path.join(os.tmpdir(), `bili_cookies_${Date.now()}.txt`);
    // Netscape cookie file format required by yt-dlp
    const content = [
      "# Netscape HTTP Cookie File",
      "# This file is generated automatically. Do not edit.",
      `.bilibili.com\tTRUE\t/\tFALSE\t0\tSESSDATA\t${sessdata}`,
    ].join("\n") + "\n";
    fs.writeFileSync(tmpPath, content, "utf8");
    return tmpPath;
  } catch {
    return null;
  }
}

/** Delete a temp cookie file safely */
function cleanupCookieFile(filePath: string | null) {
  if (!filePath) return;
  try { fs.unlinkSync(filePath); } catch { }
}

/**
 * Download an image URL and return as base64 + mimeType for Gemini Vision
 */
async function fetchImageAsBase64(url: string): Promise<{ data: string; mimeType: string } | null> {
  return new Promise((resolve) => {
    try {
      const protocol = url.startsWith("https") ? https : http;
      const chunks: Buffer[] = [];

      const processResponse = (response: any) => {
        if (response.statusCode === 301 || response.statusCode === 302) {
          const redirectUrl = response.headers.location as string;
          const rp = redirectUrl.startsWith("https") ? https : http;
          rp.get(redirectUrl, processResponse).on("error", () => resolve(null));
          return;
        }
        if (response.statusCode !== 200) { resolve(null); return; }
        response.on("data", (chunk: Buffer) => chunks.push(chunk));
        response.on("end", () => {
          const buffer = Buffer.concat(chunks);
          const base64 = buffer.toString("base64");
          const contentType = (response.headers["content-type"] as string) || "image/jpeg";
          const mimeType = contentType.split(";")[0].trim();
          resolve({ data: base64, mimeType });
        });
      };

      protocol.get(url, {
        headers: { "User-Agent": "Mozilla/5.0", "Referer": "https://www.bilibili.com" }
      }, processResponse).on("error", () => resolve(null));
    } catch {
      resolve(null);
    }
  });
}

/**
 * Use Gemini + Google Search to find the correct image URL for a PvZ ingredient plant.
 * Returns a direct image URL (.png/.jpg/.webp) or null.
 */
async function searchIngredientImageWithAI(
  aiConfig: AIConfig,
  nameCN: string,
  nameVN: string
): Promise<string | null> {
  if (!aiConfig.geminiKey || aiConfig.model.startsWith("gpt-")) return null;
  try {
    const genAI = new GoogleGenAI({ apiKey: aiConfig.geminiKey });
    const prompt = `Tìm URL ảnh chính thức của cây/nhân vật trong game PvZ Fusion (Plants vs Zombies Fusion Edition):
- Tên tiếng Trung: "${nameCN}"
- Tên tiếng Việt: "${nameVN}"

Yêu cầu:
1. Tìm ảnh từ: plantsvszombies.fandom.com, pvz.fandom.com, hoặc miraheze wiki
2. Ảnh phải là file ảnh trực tiếp kết thúc bằng .png, .jpg, hoặc .webp
3. Ưu tiên ảnh nhân vật đứng riêng lẻ, không có nền phức tạp
4. Chỉ trả về URL ảnh thuần túy, không có text gì khác
5. Nếu không tìm được URL ảnh trực tiếp, trả về: null`;

    const response = await genAI.models.generateContent({
      model: aiConfig.model,
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      tools: [{ googleSearch: {} }] as any,
    });

    const result = response.text?.trim() || "";
    if (!result || result.toLowerCase() === "null") return null;

    // Extract direct image URL
    const urlMatch = result.match(/https?:\/\/[^\s"'<>\n]+\.(?:png|jpg|jpeg|webp)(?:\?[^\s"'<>\n]*)?/i);
    return urlMatch ? urlMatch[0] : null;
  } catch {
    return null;
  }
}

/**
 * Search PvZ Fandom Wiki (Chinese version) for a plant image URL.
 * Uses the free MediaWiki API — no key needed.
 */
async function searchFandomWikiImage(term: string): Promise<string | null> {
  try {
    // Step 1: Search for matching page on zh fandom wiki
    const searchUrl = `https://plantsvszombies.fandom.com/zh/api.php?action=query&list=search&srsearch=${encodeURIComponent(term)}&format=json&srlimit=3&srprop=title`;
    const searchRes = await fetch(searchUrl, { signal: AbortSignal.timeout(8000) });
    if (!searchRes.ok) return null;
    const searchData = await searchRes.json() as any;
    const pageTitle = searchData?.query?.search?.[0]?.title;
    if (!pageTitle) return null;

    // Step 2: Get the main image for that page
    const imgUrl = `https://plantsvszombies.fandom.com/zh/api.php?action=query&titles=${encodeURIComponent(pageTitle)}&prop=pageimages&piprop=original&format=json`;
    const imgRes = await fetch(imgUrl, { signal: AbortSignal.timeout(8000) });
    if (!imgRes.ok) return null;
    const imgData = await imgRes.json() as any;
    const pages = imgData?.query?.pages;
    if (!pages) return null;

    const page = Object.values(pages)[0] as any;
    const src: string | undefined = page?.original?.source;
    // Only return clean image URLs (skip revision history blobs)
    if (src && (src.includes(".png") || src.includes(".jpg") || src.includes(".webp"))) {
      return src;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Find ingredient image URL by searching with 3 progressive fallbacks:
 *   1. Raw Chinese name (e.g. "大嘴花")
 *   2. Name + " pvz"
 *   3. Name + " pvz fusion"
 * Returns null if nothing found.
 */
export async function findIngredientImageUrl(
  nameCN: string,
  nameVN?: string,
  aiConfig?: AIConfig
): Promise<string | null> {
  if (!nameCN || !nameCN.trim()) return null;
  const name = nameCN.trim();

  // Step 1: Fandom Wiki search with Chinese name variants
  const cnSearches = [name, `${name} pvz`, `${name} pvz fusion`, `${name} 植物`];
  for (const term of cnSearches) {
    addMonitorLog(`  🔍 Tìm ảnh (CN): "${term}"`);
    const found = await searchFandomWikiImage(term);
    if (found) {
      addMonitorLog(`  ✅ Tìm thấy ảnh cho "${name}"`, "success");
      return found;
    }
  }

  // Step 2: Fandom Wiki search with Vietnamese name (if provided)
  if (nameVN && nameVN.trim() && nameVN.trim().toLowerCase() !== name.toLowerCase()) {
    const vnSearches = [nameVN.trim(), `${nameVN.trim()} pvz`];
    for (const term of vnSearches) {
      addMonitorLog(`  🔍 Tìm ảnh (VN): "${term}"`);
      const found = await searchFandomWikiImage(term);
      if (found) {
        addMonitorLog(`  ✅ Tìm thấy ảnh (VN) cho "${nameVN}"`, "success");
        return found;
      }
    }
  }

  // Step 3: AI-powered Google Search fallback
  if (aiConfig && nameVN) {
    addMonitorLog(`  🤖 Đang dùng AI tìm ảnh cho "${name}" / "${nameVN}"...`);
    const aiFound = await searchIngredientImageWithAI(aiConfig, name, nameVN);
    if (aiFound) {
      addMonitorLog(`  ✅ AI tìm thấy ảnh cho "${nameVN}"`, "success");
      return aiFound;
    }
  }

  addMonitorLog(`  ⚠️ Không tìm được ảnh cho "${name}"`, "warning");
  return null;
}


/**
 * Encode ingredient image URLs into the recipe string.
 * Format: "<recipe text>\n~~IMG:url1|url2"
 * Both url1/url2 can be empty string if not found.
 */
function encodeIngredientsInRecipe(recipe: string, img1: string, img2: string): string {
  if (!img1 && !img2) return recipe;
  return `${recipe}\n~~IMG:${img1}|${img2}`;
}

export interface ChannelMonitorConfig {
  enabled: boolean;
  channelUrls: string[];
  lastCheckedAt?: string;
}

export interface MonitorLog {
  id: number;
  timestamp: string;
  message: string;
  type: "info" | "success" | "error" | "warning";
}

const monitorLogs: MonitorLog[] = [];
let monitorLogCounter = 1;

function addMonitorLog(message: string, type: MonitorLog["type"] = "info") {
  monitorLogs.unshift({
    id: monitorLogCounter++,
    timestamp: new Date().toISOString(),
    message,
    type,
  });
  if (monitorLogs.length > 150) monitorLogs.pop();
  logger.info(`[ChannelMonitor] ${message}`);
}

export function getMonitorLogs() {
  return monitorLogs;
}

async function getAIConfig(): Promise<AIConfig> {
  const aiModel = await storage.getSetting("ai_model") || process.env.AI_MODEL || "gemini-2.0-flash";
  const geminiKey = await storage.getSetting("gemini_api_key") || process.env.GEMINI_API_KEY || "";
  const openaiKey = await storage.getSetting("openai_api_key") || process.env.OPENAI_API_KEY || "";
  return { model: aiModel, geminiKey, openaiKey };
}

/**
 * Download thumbnail image from URL and upload to Google Drive
 */
async function downloadThumbnail(url: string): Promise<string | null> {
  return new Promise((resolve) => {
    try {
      const uploadDir = path.join(process.cwd(), "client/public/uploads");
      if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

      const fileName = `monitor_${Date.now()}.jpg`;
      const filePath = path.join(uploadDir, fileName);
      const file = fs.createWriteStream(filePath);

      const protocol = url.startsWith("https") ? https : http;
      
      const processDownload = () => {
        file.close();
        // Upload to Google Drive
        const stream = fs.createReadStream(filePath);
        uploadImageToDrive(stream, fileName, "image/jpeg")
          .then((driveUrl) => {
            try { fs.unlinkSync(filePath); } catch (e) {} // cleanup
            resolve(driveUrl);
          })
          .catch((err) => {
            logger.error("Failed to upload thumbnail to Drive", { error: err.message });
            resolve(null);
          });
      };

      const options = {
        headers: { "User-Agent": "Mozilla/5.0", "Referer": "https://www.bilibili.com" }
      };

      protocol.get(url, options, (response) => {
        if (response.statusCode === 301 || response.statusCode === 302) {
          // Follow redirect
          const redirectUrl = response.headers.location!;
          const rp = redirectUrl.startsWith("https") ? https : http;
          rp.get(redirectUrl, options, (r2) => {
            if (r2.statusCode !== 200) { resolve(null); return; }
            r2.pipe(file);
            file.on("finish", processDownload);
          }).on("error", () => resolve(null));
        } else if (response.statusCode === 200) {
          response.pipe(file);
          file.on("finish", processDownload);
        } else {
          resolve(null);
        }
      }).on("error", () => resolve(null));
    } catch {
      resolve(null);
    }
  });
}

/**
 * Normalize YouTube/Bilibili channel URL to videos tab
 */
function normalizeChannelUrl(url: string): string {
  if (
    (url.includes("youtube.com/@") || url.includes("youtube.com/c/") || url.includes("youtube.com/channel/")) &&
    !url.includes("/videos") && !url.includes("/streams") && !url.includes("/shorts")
  ) {
    return url.replace(/\/?$/, "/videos");
  }
  return url;
}

/**
 * Get the most recent video from the channel that was uploaded today (or yesterday Vietnam time)
 */
async function getLatestVideoFromChannel(channelUrl: string): Promise<any | null> {
  const normalizedUrl = normalizeChannelUrl(channelUrl);
  addMonitorLog(`Đang kiểm tra kênh: ${channelUrl}`);

  const isBilibili = normalizedUrl.includes("bilibili.com");
  const cookieFile = createBilibiliCookieFile();
  try {
    const ytdlpOptions: any = {
      dumpSingleJson: true,
      noWarnings: true,
      flatPlaylist: true,
      playlistEnd: 5, // Only check the 5 most recent videos
      ignoreErrors: true,
      userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
      ...(isBilibili ? {
        addHeader: ["Referer:https://www.bilibili.com", "Origin:https://www.bilibili.com"],
        extractorArgs: "bilibili:player_client=web",
      } : {}),
    };
    if (isBilibili && cookieFile) ytdlpOptions.cookies = cookieFile;

    const output = await youtubedl(normalizedUrl, ytdlpOptions) as any;

    if (!output) {
      addMonitorLog("Không lấy được dữ liệu từ kênh.", "warning");
      return null;
    }

    const items: any[] = Array.isArray(output)
      ? output
      : (output.entries || (output.title ? [output] : []));

    if (items.length === 0) {
      addMonitorLog("Không tìm thấy video nào trong kênh.", "warning");
      return null;
    }

    // Get today's date in Vietnam time (UTC+7)
    const now = new Date();
    const vietnamOffset = 7 * 60 * 60 * 1000;
    const vietnamDate = new Date(now.getTime() + vietnamOffset);
    const todayStr = vietnamDate.toISOString().slice(0, 10).replace(/-/g, ""); // e.g. "20260615"

    // Check if the latest video was uploaded today
    let latest = items[0];
    if (!latest.upload_date && latest.url) {
      addMonitorLog(`[DEBUG] flatPlaylist thiếu thông tin, đang tải chi tiết video: ${latest.url}`, "info");
      const fullInfo = await getFullVideoInfo(latest.url);
      if (fullInfo) latest = fullInfo;
    }
    const uploadDate = latest?.upload_date || "";

    addMonitorLog(`Video mới nhất: "${latest?.title}" — Ngày đăng: ${uploadDate}`);

    if (uploadDate === todayStr) {
      addMonitorLog(`Phát hiện video mới hôm nay: ${latest.title}`, "success");
      return latest;
    } else {
      addMonitorLog(`Không có video mới hôm nay (video mới nhất: ${uploadDate}). Bỏ qua.`);
      return null;
    }
  } catch (error: any) {
    addMonitorLog(`Lỗi khi kiểm tra kênh: ${error.message}`, "error");
    return null;
  } finally {
    cleanupCookieFile(cookieFile);
  }
}

/**
 * Get full video info including description from the video URL
 */
async function getFullVideoInfo(videoUrl: string): Promise<any | null> {
  const isBilibili = videoUrl.includes("bilibili.com");
  const cookieFile = createBilibiliCookieFile();
  try {
    addMonitorLog(`Đang tải thông tin chi tiết video...`);
    const ytdlpOptions: any = {
      dumpSingleJson: true,
      noWarnings: true,
      skipDownload: true,
      userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
      ...(isBilibili ? {
        addHeader: ["Referer:https://www.bilibili.com", "Origin:https://www.bilibili.com"],
        extractorArgs: "bilibili:player_client=web",
      } : {}),
    };
    if (isBilibili && cookieFile) ytdlpOptions.cookies = cookieFile;

    const output = await youtubedl(videoUrl, ytdlpOptions) as any;
    return output || null;
  } catch (error: any) {
    addMonitorLog(`Lỗi khi lấy thông tin video: ${error.message}`, "error");
    return null;
  } finally {
    cleanupCookieFile(cookieFile);
  }
}

/**
 * Use AI to translate and analyze the video content into fusion/mod info
 */
async function analyzeVideoWithAI(
  aiConfig: AIConfig,
  title: string,
  description: string,
  thumbnailUrl: string
): Promise<any | null> {
  // Try to download thumbnail for Gemini Vision (only for Gemini models)
  let thumbnailBase64: { data: string; mimeType: string } | null = null;
  if (!aiConfig.model.startsWith("gpt-") && thumbnailUrl) {
    addMonitorLog("📸 Đang tải thumbnail cho Gemini Vision phân tích...");
    thumbnailBase64 = await fetchImageAsBase64(thumbnailUrl);
    if (thumbnailBase64) {
      addMonitorLog("✅ Thumbnail đã sẵn sàng cho Vision AI");
    } else {
      addMonitorLog("⚠️ Không tải được thumbnail, sẽ phân tích từ text", "warning");
    }
  }

  const visionNote = thumbnailBase64
    ? `\nTôi đã đính kèm ảnh THUMBNAIL của video. Hãy nhìn vào ảnh để:\n- Xác định cây FUSION KẾT QUẢ trông như thế nào\n- Hỗ trợ xác định tên và hình dạng của 2 cây nguyên liệu`
    : "";

  const prompt = `Bạn là AI chuyên phân tích video PvZ Fusion (Plants vs Zombies Fusion Edition).${visionNote}

Dưới đây là tiêu đề và mô tả của video YouTube/Bilibili (thường bằng tiếng Trung):

**Tiêu đề gốc:** ${title}
**Mô tả gốc:** ${description}

Hãy thực hiện:
1. Dịch tiêu đề sang tiếng Việt (tự nhiên, đúng tên nhân vật PvZ)
2. Xác định đây là FUSION hay MOD
3. Nếu là fusion:
   - Tìm dòng "融合配方" hoặc "配方" trong mô tả để lấy tên 2 nguyên liệu tiếng Trung
   - Dịch tên 2 nguyên liệu sang tiếng Việt CHUẨN XÁC (tên nhân vật PvZ gốc, ví dụ: "大嘴花" = "Cây Miệng Rộng", "豌豆射手" = "Cây Bắn Đậu")
   - Mô tả ngắn visual appearance của từng nguyên liệu (màu sắc, hình dạng chính)
4. Tìm thống kê (máu, sát thương, tầm bắt) trong mô tả, để "?" nếu không có

Trả về ĐÚNG ĐỊNH DẠNG JSON (không dùng markdown, không giải thích thêm):
{
  "translatedTitle": "Tên đã dịch sang tiếng Việt",
  "type": "fusion" hoặc "mod",
  "fusionType": "Plant" hoặc "Zombie" (chỉ khi type=fusion),
  "originalName": "Tên gốc tiếng Trung",
  "recipe": "Công thức lai tạo tiếng Việt (ví dụ: Hoa Hướng Dương + Cây Đậu)",
  "ingredient1NameCN": "Tên tiếng Trung nguyên liệu 1 (lấy từ 融合配方)",
  "ingredient1NameVN": "Tên tiếng Việt nguyên liệu 1 (dịch CHUẨN XÁC tên PvZ)",
  "ingredient2NameCN": "Tên tiếng Trung nguyên liệu 2 (lấy từ 融合配方)",
  "ingredient2NameVN": "Tên tiếng Việt nguyên liệu 2 (dịch CHUẨN XÁC tên PvZ)",
  "hp": "Máu, ví dụ: 300, hoặc ? nếu không rõ",
  "damage": "Sát thương, ví dụ: 40, hoặc ? nếu không rõ",
  "range": "Tầm bắt, ví dụ: 3x3 hoặc ? nếu không rõ",
  "ability": "Khả năng đặc biệt tiếng Việt (chỉ khi type=fusion)",
  "description": "Mô tả dễ hiểu tiếng Việt",
  "version": "Phiên bản nếu có, không thì 1.0.0",
  "changelog": "Thay đổi nếu là mod"
}`;

  try {
    let textResult = "";

    if (aiConfig.model.startsWith("gpt-")) {
      const openai = new OpenAI({ apiKey: aiConfig.openaiKey });
      const response = await openai.chat.completions.create({
        model: aiConfig.model,
        messages: [{ role: "user", content: prompt }],
        response_format: { type: "json_object" },
      });
      textResult = response.choices[0]?.message?.content || "";
    } else {
      const genAI = new GoogleGenAI({ apiKey: aiConfig.geminiKey });
      // Build parts: text + optional image for vision
      const parts: any[] = [{ text: prompt }];
      if (thumbnailBase64) {
        parts.push({ inlineData: { mimeType: thumbnailBase64.mimeType, data: thumbnailBase64.data } });
      }
      const response = await genAI.models.generateContent({
        model: aiConfig.model,
        contents: [{ role: "user", parts }],
        tools: [{ googleSearch: {} }] as any,
      });
      textResult = response.text?.trim() || "";
    }

    if (!textResult) return null;

    let cleaned = textResult.trim();
    if (cleaned.startsWith("```")) {
      cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "");
    }
    // Extract JSON from response (in case AI adds extra text around it)
    const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
    if (jsonMatch) cleaned = jsonMatch[0];

    return JSON.parse(cleaned);
  } catch (error: any) {
    addMonitorLog(`Lỗi AI phân tích video: ${error.message}`, "error");
    return null;
  }
}


/**
 * Main function: check channel and publish if new video found
 */
export async function runChannelMonitor(): Promise<{ ran: boolean; message: string }> {
  addMonitorLog("=== Bắt đầu kiểm tra kênh ===", "info");

  const enabledStr = await storage.getSetting("channel_monitor_enabled");
  if (enabledStr !== "true") {
    addMonitorLog("Tính năng theo dõi kênh đang TẮT. Bỏ qua.", "warning");
    return { ran: false, message: "Tính năng đang tắt" };
  }

  const channelUrlsStr = await storage.getSetting("channel_monitor_urls");
  let channelUrls: string[] = [];
  try {
    channelUrls = JSON.parse(channelUrlsStr || "[]");
  } catch { }

  if (!channelUrls || channelUrls.length === 0) {
    addMonitorLog("Chưa cấu hình link kênh nào. Bỏ qua.", "warning");
    return { ran: false, message: "Chưa cấu hình link kênh" };
  }

  const historyStr = await storage.getSetting("channel_monitor_history");
  let history: string[] = [];
  try {
    history = JSON.parse(historyStr || "[]");
  } catch { }

  const aiConfig = await getAIConfig();
  await storage.setSetting("channel_monitor_last_checked_at", new Date().toISOString());

  let ranAny = false;
  let lastMessage = "Hoàn tất";

  for (let i = 0; i < channelUrls.length; i++) {
    const channelUrl = channelUrls[i];
    if (!channelUrl.trim()) continue;

    if (i > 0) {
      addMonitorLog("Đang chờ 30 giây để tránh quá tải AI...", "info");
      await new Promise(r => setTimeout(r, 30000));
    }

    // Step 1: Get latest video
    const latestVideo = await getLatestVideoFromChannel(channelUrl);

    if (!latestVideo) {
      addMonitorLog(`Không có video mới hôm nay trên kênh này.`, "info");
      continue;
    }

    const videoId = latestVideo.id || latestVideo.url || latestVideo.webpage_url || "";

    // Step 2: Check if already processed (deduplication)
    if (videoId && history.includes(videoId)) {
      addMonitorLog(`Video này đã bị trùng lắp với nội dung đã đăng trước đó (ID đã xử lý). Bỏ qua.`, "info");
      continue;
    }

    // Step 3: Get full video info (with description)
    const videoUrl = latestVideo.url || latestVideo.webpage_url || "";
    let fullInfo = videoUrl ? await getFullVideoInfo(videoUrl) : null;
    if (!fullInfo) fullInfo = latestVideo; // fallback to flat playlist data

    const title = fullInfo.title || latestVideo.title || "Unknown";
    const description = fullInfo.description || "";
    const rawThumbnail = fullInfo.thumbnail || latestVideo.thumbnail || (fullInfo.thumbnails?.[0]?.url) || "";

    addMonitorLog(`Tiêu đề gốc: ${title}`);
    addMonitorLog(`Đang phân tích nội dung và dịch sang tiếng Việt...`);

    // Step 4: AI analyze + translate
    const analyzed = await analyzeVideoWithAI(aiConfig, title, description, rawThumbnail);

    if (!analyzed) {
      addMonitorLog("AI không thể phân tích video. Thử lại vào lần sau.", "error");
      continue;
    }

    addMonitorLog(`Tiêu đề đã dịch: ${analyzed.translatedTitle}`, "success");

    // Step 5: Download thumbnail
    let imageUrl = "";
    if (rawThumbnail) {
      addMonitorLog("Đang tải ảnh thumbnail...");
      imageUrl = (await downloadThumbnail(rawThumbnail)) || rawThumbnail;
    }

    // Step 5.5: Search ingredient images (fusion only, free Fandom Wiki API)
    let finalRecipe = analyzed.recipe || "Chưa rõ";
    let img1Url = "";
    let img2Url = "";
    if (analyzed.type === "fusion" && (analyzed.ingredient1NameCN || analyzed.ingredient2NameCN)) {
      addMonitorLog("🎨 Đang tìm ảnh nguyên liệu...", "info");
      const [img1, img2] = await Promise.all([
        findIngredientImageUrl(analyzed.ingredient1NameCN || "", analyzed.ingredient1NameVN, aiConfig),
        findIngredientImageUrl(analyzed.ingredient2NameCN || "", analyzed.ingredient2NameVN, aiConfig),
      ]);
      img1Url = img1 || "";
      img2Url = img2 || "";
    }

    // Step 6: Publish to website
    addMonitorLog(`Đang đăng bài lên web (loại: ${analyzed.type})...`);

    try {
      if (analyzed.type === "fusion") {
        const fusion = await storage.createFusion({
          name: analyzed.translatedTitle || analyzed.originalName || title,
          type: (analyzed.fusionType as "Plant" | "Zombie") || "Plant",
          recipe: finalRecipe,
          ability: analyzed.ability || analyzed.description || "Chưa rõ",
          imageUrl: imageUrl || `https://placehold.co/640x640/166534/FFFFFF?text=${encodeURIComponent(analyzed.translatedTitle || title)}`,
          fileUrl: null,
          videoUrl: videoUrl || null,
          ingredient1Image: img1Url || null,
          ingredient2Image: img2Url || null,
          hp: analyzed.hp && analyzed.hp !== "?" ? analyzed.hp : null,
          damage: analyzed.damage && analyzed.damage !== "?" ? analyzed.damage : null,
          range: analyzed.range && analyzed.range !== "?" ? analyzed.range : null,
        });
        cache.invalidate("fusions"); cache.invalidate("search"); cache.invalidate("notifications");
        broadcastNewContent("fusion", fusion.id, fusion.name, fusion.imageUrl ?? undefined);
        addMonitorLog(`Đã đăng thành công: Fusion "${fusion.name}" (ID: ${fusion.id})`, "success");
      } else {
        const mod = await storage.createMod({
          title: analyzed.translatedTitle || title,
          version: analyzed.version || "1.0.0",
          description: analyzed.description || "",
          changelog: analyzed.changelog || null,
          imageUrl: imageUrl || `https://placehold.co/1200x630/1F2937/FFFFFF?text=${encodeURIComponent(analyzed.translatedTitle || title)}`,
          fileUrl: "#",
        });
        cache.invalidate("mods"); cache.invalidate("search"); cache.invalidate("notifications");
        broadcastNewContent("mod", mod.id, mod.title, mod.imageUrl ?? undefined);
        addMonitorLog(`Đã đăng thành công: Mod "${mod.title}" (ID: ${mod.id})`, "success");
      }

      // Record history
      if (videoId) {
        history.push(videoId);
        if (history.length > 200) history = history.slice(-200);
        await storage.setSetting("channel_monitor_history", JSON.stringify(history));
      }
      
      ranAny = true;
      lastMessage = `Đã đăng: ${analyzed.translatedTitle || title}`;

    } catch (error: any) {
      addMonitorLog(`Lỗi khi đăng bài: ${error.message}`, "error");
    }
  }
  
  addMonitorLog("=== Hoàn tất quá trình kiểm tra! ===", "success");
  return { ran: ranAny, message: lastMessage };
}

/**
 * Manually analyze the latest video from a channel (regardless of date)
 */
export async function analyzeLatestVideo(channelUrl: string): Promise<{ success: boolean; message: string }> {
  addMonitorLog(`=== Bắt đầu phân tích thủ công: ${channelUrl} ===`, "info");

  const normalizedUrl = normalizeChannelUrl(channelUrl);
  const aiConfig = await getAIConfig();

  const isBilibili = normalizedUrl.includes("bilibili.com");
  const cookieFile = createBilibiliCookieFile();
  try {
    // Fetch latest video (no date filter)
    addMonitorLog("Đang lấy danh sách video mới nhất...", "info");
    const ytdlpOptions: any = {
      dumpSingleJson: true,
      noWarnings: true,
      flatPlaylist: true,
      playlistEnd: 1,
      ignoreErrors: true,
      userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
      ...(isBilibili ? {
        addHeader: ["Referer:https://www.bilibili.com", "Origin:https://www.bilibili.com"],
        extractorArgs: "bilibili:player_client=web",
      } : {}),
    };
    if (isBilibili && cookieFile) ytdlpOptions.cookies = cookieFile;

    const output = await youtubedl(normalizedUrl, ytdlpOptions) as any;

    if (!output) {
      addMonitorLog("Không lấy được dữ liệu từ kênh.", "error");
      return { success: false, message: "Không lấy được dữ liệu từ kênh" };
    }

    const items: any[] = Array.isArray(output)
      ? output
      : (output.entries || (output.title ? [output] : []));

    if (items.length === 0) {
      addMonitorLog("Không tìm thấy video nào.", "warning");
      return { success: false, message: "Không tìm thấy video nào" };
    }

    let latest = items[0];

    // Get full details if needed
    if ((!latest.title || !latest.upload_date) && latest.url) {
      addMonitorLog(`Đang tải thông tin chi tiết: ${latest.url}`, "info");
      const fullInfo = await getFullVideoInfo(latest.url);
      if (fullInfo) latest = fullInfo;
    }

    const title = latest.title || "Unknown";
    const description = latest.description || "";
    const rawThumbnail = latest.thumbnail || (latest.thumbnails?.[0]?.url) || "";
    const videoUrl = latest.webpage_url || latest.url || "";

    addMonitorLog(`Video mới nhất: "${title}"`, "success");
    addMonitorLog("Đang phân tích và dịch sang tiếng Việt bằng AI...", "info");

    // AI Analysis
    const analyzed = await analyzeVideoWithAI(aiConfig, title, description, rawThumbnail);

    if (!analyzed) {
      addMonitorLog("AI không thể phân tích video.", "error");
      return { success: false, message: "AI phân tích thất bại" };
    }

    addMonitorLog(`Tiêu đề đã dịch: ${analyzed.translatedTitle}`, "success");

    // Download thumbnail
    let imageUrl = "";
    if (rawThumbnail) {
      addMonitorLog("Đang tải ảnh thumbnail...", "info");
      imageUrl = (await downloadThumbnail(rawThumbnail)) || rawThumbnail;
    }

    // Search ingredient images (fusion only, free Fandom Wiki API)
    let finalRecipe = analyzed.recipe || "Chưa rõ";
    let img1Url = "";
    let img2Url = "";
    if (analyzed.type === "fusion" && (analyzed.ingredient1NameCN || analyzed.ingredient2NameCN)) {
      addMonitorLog("🎨 Đang tìm ảnh nguyên liệu...", "info");
      const [img1, img2] = await Promise.all([
        findIngredientImageUrl(analyzed.ingredient1NameCN || "", analyzed.ingredient1NameVN, aiConfig),
        findIngredientImageUrl(analyzed.ingredient2NameCN || "", analyzed.ingredient2NameVN, aiConfig),
      ]);
      img1Url = img1 || "";
      img2Url = img2 || "";
    }

    // Publish to website
    addMonitorLog(`Đang đăng bài lên web (loại: ${analyzed.type})...`, "info");

    if (analyzed.type === "fusion") {
      const fusion = await storage.createFusion({
        name: analyzed.translatedTitle || analyzed.originalName || title,
        type: (analyzed.fusionType as "Plant" | "Zombie") || "Plant",
        recipe: finalRecipe,
        ability: analyzed.ability || analyzed.description || "Chưa rõ",
        imageUrl: imageUrl || `https://placehold.co/640x640/166534/FFFFFF?text=${encodeURIComponent(analyzed.translatedTitle || title)}`,
        fileUrl: null,
        videoUrl: videoUrl || null,
        ingredient1Image: img1Url || null,
        ingredient2Image: img2Url || null,
        hp: analyzed.hp && analyzed.hp !== "?" ? analyzed.hp : null,
        damage: analyzed.damage && analyzed.damage !== "?" ? analyzed.damage : null,
        range: analyzed.range && analyzed.range !== "?" ? analyzed.range : null,
      });
      cache.invalidate("fusions"); cache.invalidate("search"); cache.invalidate("notifications");
      broadcastNewContent("fusion", fusion.id, fusion.name, fusion.imageUrl ?? undefined);
      addMonitorLog(`✅ Đã đăng thành công: Fusion "${fusion.name}" (ID: ${fusion.id})`, "success");
      return { success: true, message: `Đã đăng Fusion: ${fusion.name}` };
    } else {
      const mod = await storage.createMod({
        title: analyzed.translatedTitle || title,
        version: analyzed.version || "1.0.0",
        description: analyzed.description || "",
        changelog: analyzed.changelog || null,
        imageUrl: imageUrl || `https://placehold.co/1200x630/1F2937/FFFFFF?text=${encodeURIComponent(analyzed.translatedTitle || title)}`,
        fileUrl: "#",
      });
      cache.invalidate("mods"); cache.invalidate("search"); cache.invalidate("notifications");
      broadcastNewContent("mod", mod.id, mod.title, mod.imageUrl ?? undefined);
      addMonitorLog(`✅ Đã đăng thành công: Mod "${mod.title}" (ID: ${mod.id})`, "success");
      return { success: true, message: `Đã đăng Mod: ${mod.title}` };
    }
  } catch (error: any) {
    addMonitorLog(`Lỗi khi phân tích thủ công: ${error.message}`, "error");
    return { success: false, message: error.message };
  } finally {
    cleanupCookieFile(cookieFile);
  }
}

/**
 * Setup the daily cron job at 5:00 AM Vietnam time (22:00 UTC)
 */
export function startChannelMonitorScheduler() {
  logger.info("Channel Monitor Scheduler started (runs at 5:00 AM Vietnam time daily)");

  function scheduleNextRun() {
    const now = new Date();
    // Vietnam is UTC+7; 5:00 AM VN = 22:00 UTC previous day
    const nextRun = new Date();
    nextRun.setUTCHours(22, 0, 0, 0); // 22:00 UTC = 05:00 VN
    if (nextRun <= now) {
      nextRun.setUTCDate(nextRun.getUTCDate() + 1);
    }
    const msUntilNextRun = nextRun.getTime() - now.getTime();
    const hoursUntil = Math.round(msUntilNextRun / 1000 / 60 / 60 * 10) / 10;
    logger.info(`Channel Monitor: next run in ${hoursUntil}h (at ${nextRun.toISOString()})`);

    setTimeout(async () => {
      try {
        await runChannelMonitor();
      } catch (err: any) {
        logger.error("Channel Monitor scheduler error", { error: err.message });
      }
      scheduleNextRun(); // Schedule next day
    }, msUntilNextRun);
  }

  scheduleNextRun();
}

/**
 * Search and update ingredient images for all fusions that are missing them.
 * Triggered via admin API route.
 */
export async function bulkUpdateFusionImages(): Promise<{ updated: number; errors: number }> {
  const { data: allFusions } = await storage.getFusions();
  let updated = 0;
  let errors = 0;

  for (const fusion of allFusions) {
    if (fusion.ingredient1Image && fusion.ingredient2Image) continue; // already has images

    // Parse recipe to get ingredient names
    const recipe = fusion.recipe || "";
    const parts = recipe.split(/\s*[+&/]|加|和|cộng|và\s*/i).map((p: string) => p.trim()).filter(Boolean);
    if (parts.length < 2) continue;

    const name1 = parts[0];
    const name2 = parts[1];

    try {
      addMonitorLog(`🔍 Tìm ảnh cho fusion #${fusion.id}: "${name1}" + "${name2}"`);
      const aiConfig = await getAIConfig();
      const [img1, img2] = await Promise.all([
        fusion.ingredient1Image ? Promise.resolve(fusion.ingredient1Image) : findIngredientImageUrl(name1, undefined, aiConfig),
        fusion.ingredient2Image ? Promise.resolve(fusion.ingredient2Image) : findIngredientImageUrl(name2, undefined, aiConfig),
      ]);

      if (img1 || img2) {
        await storage.updateFusion(fusion.id, {
          ingredient1Image: img1 || fusion.ingredient1Image || null,
          ingredient2Image: img2 || fusion.ingredient2Image || null,
        } as any);
        addMonitorLog(`✅ Cập nhật ảnh cho fusion #${fusion.id} thành công`, "success");
        updated++;
      }
    } catch (err: any) {
      addMonitorLog(`❌ Lỗi khi cập nhật fusion #${fusion.id}: ${err.message}`, "error");
      errors++;
    }

    // Small delay to avoid rate limiting
    await new Promise(resolve => setTimeout(resolve, 500));
  }

  addMonitorLog(`🎉 Hoàn tất cập nhật ảnh: ${updated} fusion được cập nhật, ${errors} lỗi`, "success");
  return { updated, errors };
}

/**
 * Manually analyze a specific video URL
 */
export async function analyzeSpecificVideo(videoUrl: string): Promise<{ success: boolean; message: string }> {
  addMonitorLog(`=== Bắt đầu phân tích video cụ thể: ${videoUrl} ===`, "info");

  const aiConfig = await getAIConfig();
  const cookieFile = createBilibiliCookieFile();
  
  try {
    addMonitorLog(`Đang tải thông tin chi tiết video: ${videoUrl}`, "info");
    const latest = await getFullVideoInfo(videoUrl);
    
    if (!latest) {
      addMonitorLog("Không lấy được dữ liệu video.", "error");
      return { success: false, message: "Không lấy được dữ liệu video" };
    }

    const title = latest.title || "Unknown";
    const description = latest.description || "";
    const rawThumbnail = latest.thumbnail || "";
    const finalVideoUrl = latest.url || videoUrl;

    addMonitorLog(`Đang gửi AI phân tích: "${title}"...`, "info");

    const analyzed = await analyzeVideoWithAI(aiConfig, title, description, rawThumbnail);
    if (!analyzed) {
      addMonitorLog("AI không thể phân tích được video này.", "error");
      return { success: false, message: "AI phân tích thất bại" };
    }

    // Process image ...
    addMonitorLog("Đang tải ảnh thumbnail về server...");
    let imageUrl = null;
    if (rawThumbnail) {
      const uploaded = await downloadThumbnail(rawThumbnail);
      if (uploaded) imageUrl = uploaded;
    }

    let finalRecipe = analyzed.recipe;
    let img1Url = null;
    let img2Url = null;
    
    if (analyzed.type === "fusion" && analyzed.ingredient1NameCN && analyzed.ingredient2NameCN) {
      addMonitorLog(`Phát hiện nguyên liệu gốc: ${analyzed.ingredient1NameCN} + ${analyzed.ingredient2NameCN}`);
      
      const [img1, img2] = await Promise.all([
        findIngredientImageUrl(analyzed.ingredient1NameCN || "", analyzed.ingredient1NameVN, aiConfig),
        findIngredientImageUrl(analyzed.ingredient2NameCN || "", analyzed.ingredient2NameVN, aiConfig),
      ]);
      img1Url = img1 || "";
      img2Url = img2 || "";
    }

    addMonitorLog(`Đang đăng bài lên web (loại: ${analyzed.type})...`, "info");

    if (analyzed.type === "fusion") {
      const fusion = await storage.createFusion({
        name: analyzed.translatedTitle || analyzed.originalName || title,
        type: (analyzed.fusionType as "Plant" | "Zombie") || "Plant",
        recipe: finalRecipe,
        ability: analyzed.ability || analyzed.description || "Chưa rõ",
        imageUrl: imageUrl || `https://placehold.co/640x640/166534/FFFFFF?text=${encodeURIComponent(analyzed.translatedTitle || title)}`,
        fileUrl: null,
        videoUrl: finalVideoUrl,
        ingredient1Image: img1Url || null,
        ingredient2Image: img2Url || null,
        hp: analyzed.hp && analyzed.hp !== "?" ? analyzed.hp : null,
        damage: analyzed.damage && analyzed.damage !== "?" ? analyzed.damage : null,
        range: analyzed.range && analyzed.range !== "?" ? analyzed.range : null,
      });
      cache.invalidate("fusions"); cache.invalidate("search"); cache.invalidate("notifications");
      broadcastNewContent("fusion", fusion.id, fusion.name, fusion.imageUrl ?? undefined);
      addMonitorLog(`✅ Đã đăng thành công: Fusion "${fusion.name}" (ID: ${fusion.id})`, "success");
      return { success: true, message: `Đã đăng Fusion: ${fusion.name}` };
    } else {
      const mod = await storage.createMod({
        title: analyzed.translatedTitle || title,
        version: analyzed.version || "1.0.0",
        description: analyzed.description || "",
        changelog: analyzed.changelog || null,
        imageUrl: imageUrl || `https://placehold.co/1200x630/1F2937/FFFFFF?text=${encodeURIComponent(analyzed.translatedTitle || title)}`,
        fileUrl: "#",
      });
      cache.invalidate("mods"); cache.invalidate("search"); cache.invalidate("notifications");
      broadcastNewContent("mod", mod.id, mod.title, mod.imageUrl ?? undefined);
      addMonitorLog(`✅ Đã đăng thành công: Mod "${mod.title}" (ID: ${mod.id})`, "success");
      return { success: true, message: `Đã đăng Mod: ${mod.title}` };
    }
  } catch (error: any) {
    addMonitorLog(`Lỗi khi phân tích video: ${error.message}`, "error");
    return { success: false, message: error.message };
  } finally {
    cleanupCookieFile(cookieFile);
  }
}

