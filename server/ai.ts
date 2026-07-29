import { GoogleGenAI } from "@google/genai";
import OpenAI from "openai";
import { logger } from "./logger";
import { VideoMetadata } from "./scraper";
import { addBotLog } from "./bot-logger";

const waitForRetry = (attempt: number) => new Promise(resolve => setTimeout(resolve, 1000 * Math.pow(2, attempt)));
export interface ParsedContent {
  title: string;
  version: string;
  type: "mod" | "fusion";
  fusionType?: "Plant" | "Zombie";
  description: string;
  recipe?: string;
  ability?: string;
  changelog?: string;
}

export interface AIConfig {
  model: string;
  geminiKey: string;
  openaiKey: string;
}

const SYSTEM_PROMPT = `Bạn là một AI chuyên phân tích nội dung về game PvZ Fusion. 
Khi nhận được thông tin (tin nhắn Telegram, ảnh, nội dung cào từ video YouTube/Bilibili, và kết quả Google Search), hãy phân tích TỔNG THỂ toàn bộ bức tranh. Trích xuất thông tin và trả về JSON.

Quy tắc:
1. Nếu dữ liệu liên quan đến một bản MOD (file APK, bản cập nhật, gameplay tổng thể), trả về type = "mod".
2. Nếu dữ liệu tập trung giới thiệu nhân vật lai/fusion, trả về type = "fusion".
3. Luôn cố gắng tìm phiên bản (version) từ nội dung. Nếu không tìm thấy, dùng "1.0.0".
4. BẮT BUỘC SỬ DỤNG DẤU CHẤM LƠ LỬNG: Ở các phần description, ability, hoặc changelog, nếu liệt kê các đặc điểm riêng biệt, BẮT BUỘC phải dùng dấu chấm lơ lửng ('• ') ở đầu mỗi dòng. KHÔNG viết dính liền thành một đoạn văn dài.
5. Phân tích phải bao quát toàn bộ nội dung trong ảnh, text và mô tả video. Ưu tiên thông tin từ mô tả Video và kết quả tìm kiếm Google nếu có sự mâu thuẫn.
6. CHANGELOG phải được viết theo định dạng DANH SÁCH RÕ RÀNG: mỗi mục thay đổi trên một dòng riêng, bắt đầu bằng '• '. Nhóm theo chủ đề nếu có nhiều loại thay đổi. Ví dụ:
   • Tên Hiệu Ứng: Mô tả ngắn gọn hiệu ứng đó
   • Tên Hiệu Ứng 2: Mô tả ngắn gọn
   KHÔNG viết dạng JSON, KHÔNG dùng dấu ngoặc kép, KHÔNG viết dính liền thành đoạn văn.

Trả về ĐÚNG ĐỊNH DẠNG JSON sau (không thêm markdown code block):
{
  "title": "Tên bản mod hoặc tên nhân vật",
  "version": "1.0.0",
  "type": "mod" hoặc "fusion",
  "fusionType": "Plant" hoặc "Zombie" (chỉ khi type = "fusion"),
  "description": "Mô tả ngắn gọn",
  "recipe": "Công thức ghép (chỉ khi type = fusion)",
  "ability": "Khả năng đặc biệt (chỉ khi type = fusion)",
  "changelog": "• Hiệu ứng 1: Mô tả\n• Hiệu ứng 2: Mô tả (chỉ khi type = mod)"
}`;

let genAI: GoogleGenAI | null = null;
let openai: OpenAI | null = null;

function getGenAI(apiKey: string): GoogleGenAI {
  if (!genAI) {
    genAI = new GoogleGenAI({ apiKey });
  }
  return genAI;
}

function getOpenAI(apiKey: string): OpenAI {
  if (!openai) {
    openai = new OpenAI({ apiKey });
  }
  return openai;
}

export function resetAIClient(): void {
  genAI = null;
  openai = null;
}

/**
 * Post-process changelog string: convert raw JSON-style or run-on text
 * into clean bullet-point list format.
 * Handles cases like: {"Key1":"Value1"."Key2":"Value2"} or "Key1: Val1."Key2: Val2"
 */
export function formatChangelog(raw: string): string {
  if (!raw) return raw;

  // Already well-formatted (has bullet points and newlines) — return as-is
  if (raw.includes("• ") && raw.includes("\n")) return raw.trim();

  let text = raw.trim();

  // Case 1: looks like a JSON object string → parse and convert to bullets
  if (text.startsWith("{") && text.endsWith("}")) {
    try {
      const obj = JSON.parse(text) as Record<string, string>;
      return Object.entries(obj)
        .map(([k, v]) => `• ${k}: ${v}`)
        .join("\n");
    } catch {
      // Not valid JSON, fall through to string parsing
    }
  }

  // Case 2: AI returned run-on string with "." as separator between items
  // e.g. `"Mắt May Mắn: Giảm 75.""Cường Hóa Vòng Lặp 1: Tăng 20% máu."`
  // Split on patterns like: `."` or `"."` or just `."`
  // We try to identify entries by looking for repeated Key: Value patterns
  text = text
    .replace(/^["'{}\[\]]+|["'{}\[\]]+$/g, "") // strip outer quotes/braces
    .replace(/"\s*\.\s*"/g, "\n")               // "." → newline
    .replace(/\.\s*"/g, "\n")                   // ." → newline
    .replace(/"\s*\./g, "\n")                   // ". → newline
    .replace(/•\s*/g, "");                      // strip existing bullets to re-add

  // Split into lines and re-bullet each non-empty line
  const lines = text
    .split(/\n/)
    .map(l => l.replace(/^["'\s]+|["'\s]+$/g, "").trim())
    .filter(l => l.length > 0);

  if (lines.length === 0) return raw;

  return lines.map(l => `• ${l}`).join("\n");
}

// Generic placeholder captions that contain no useful entity name
const GENERIC_CAPTIONS = [
  "vui lòng phân tích hình ảnh",
  "hãy phân tích hình ảnh",
  "please analyze",
  "photo_",
];

function isGenericCaption(text: string): boolean {
  const lower = text.toLowerCase();
  return GENERIC_CAPTIONS.some(g => lower.startsWith(g));
}

/**
 * Step 1: Fast extraction of Mod/Entity Name from image + caption.
 * Always uses the image when available for best accuracy.
 * Caption text is included as supplementary context.
 */
export async function extractEntityName(config: AIConfig, text: string, imageBuffer?: Buffer): Promise<string> {
  const MAX_RETRIES = 3;
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const hasUsefulText = text.trim().length > 3 && !isGenericCaption(text);

      if (config.model.startsWith("gpt-")) {
        const ai = getOpenAI(config.openaiKey);
        const contentParts: any[] = [];

        if (imageBuffer) {
          const textHint = hasUsefulText ? `\n\nGợi ý thêm từ caption: "${text}"` : "";
          contentParts.push({ type: "text", text: `Hình ảnh này từ game PvZ Fusion. Hãy nhận diện và trích xuất TÊN nhân vật (Plant hoặc Zombie fusion) hoặc tên bản mod hiện trong ảnh. Chỉ trả về duy nhất CÁI TÊN, không thêm bất kỳ từ ngữ nào khác.${textHint}` });
          contentParts.push({ type: "image_url", image_url: { url: `data:image/jpeg;base64,${imageBuffer.toString("base64")}` } });
        } else {
          contentParts.push({ type: "text", text: `Trích xuất ngắn gọn tên bản mod, nhân vật, hoặc chủ đề chính từ đoạn văn bản/tên file sau. Chỉ trả về duy nhất CÁI TÊN, không thêm bất kỳ từ ngữ nào khác.\n\nVăn bản: ${text}` });
        }

        const response = await ai.chat.completions.create({
          model: config.model,
          messages: [{ role: "user", content: contentParts }],
        });
        return response.choices[0]?.message?.content?.trim() || text;
      } else {
        const ai = getGenAI(config.geminiKey);
        const parts: any[] = [];

        if (imageBuffer) {
          const textHint = hasUsefulText ? `\n\nGợi ý thêm từ caption: "${text}"` : "";
          parts.push({ text: `Hình ảnh này từ game PvZ Fusion. Hãy nhận diện và trích xuất TÊN nhân vật (Plant hoặc Zombie fusion) hoặc tên bản mod hiện trong ảnh. Chỉ trả về duy nhất CÁI TÊN, không thêm bất kỳ từ ngữ nào khác.${textHint}` });
          parts.push({ inlineData: { mimeType: "image/jpeg", data: imageBuffer.toString("base64") } });
        } else {
          parts.push({ text: `Trích xuất ngắn gọn tên bản mod, nhân vật, hoặc chủ đề chính từ đoạn văn bản/tên file sau. Chỉ trả về duy nhất CÁI TÊN, không thêm bất kỳ từ ngữ nào khác.\n\nVăn bản: ${text}` });
        }

        const response = await ai.models.generateContent({
          model: "gemini-2.0-flash",
          contents: [{ role: "user", parts }],
        });
        return response.text?.trim() || text;
      }
    } catch (error: any) {
      const isOverloaded = error?.status === 429 || error?.status === 503
        || error?.message?.includes("429") || error?.message?.includes("503")
        || error?.message?.includes("UNAVAILABLE") || error?.message?.includes("high demand");
      if (isOverloaded && attempt < MAX_RETRIES) {
        await waitForRetry(attempt);
        continue;
      }
      logger.warn("Extract entity name failed, returning raw text", { error });
      return text; // fallback: use raw text so the process can continue
    }
  }
  return text;
}

/**

 * Step 4: Parse the aggregated context (Telegram + Scraped Video + Google Search Grounding)
 */
let aiQueue = Promise.resolve<any>(null);

export async function parseWithAI(
  config: AIConfig,
  caption: string,
  imageBuffer?: Buffer,
  videoMetadata?: VideoMetadata,
  taskId?: number
): Promise<ParsedContent | null> {
  return new Promise((resolve, reject) => {
    aiQueue = aiQueue.then(async () => {
      try {
        const result = await doParseWithAI(config, caption, imageBuffer, videoMetadata, taskId);
        resolve(result);
      } catch (error) {
        reject(error);
      }
      // Add a 4 second delay between AI requests to prevent rate limit/overload
      await new Promise(r => setTimeout(r, 4000));
    });
  });
}

async function doParseWithAI(
  config: AIConfig,
  caption: string,
  imageBuffer?: Buffer,
  videoMetadata?: VideoMetadata,
  taskId?: number
): Promise<ParsedContent | null> {
  const MAX_RETRIES = 3;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      let textResult = "";

      // Build context string
      let contextStr = `Tin nhắn Telegram/Tên file:\n${caption}\n`;
      if (videoMetadata) {
        contextStr += `\n--- Thông tin lấy được từ Video (${videoMetadata.platform}) ---\n`;
        contextStr += `Tiêu đề Video: ${videoMetadata.title}\n`;
        contextStr += `Mô tả Video: ${videoMetadata.description}\n`;
      }

      if (config.model.startsWith("gpt-")) {
        // ─── OpenAI Logic ──────────────────────────────
        if (!config.openaiKey) throw new Error("OpenAI API Key is not configured");
        const ai = getOpenAI(config.openaiKey);
        
        const contentParts: any[] = [{ type: "text", text: contextStr }];

        if (imageBuffer) {
          const base64Image = imageBuffer.toString("base64");
          contentParts.push({
            type: "image_url",
            image_url: { url: `data:image/jpeg;base64,${base64Image}` }
          });
        }

        const response = await ai.chat.completions.create({
          model: config.model,
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            { role: "user", content: contentParts }
          ],
          response_format: { type: "json_object" },
        });

        textResult = response.choices[0]?.message?.content || "";

      } else {
        // ─── Gemini Logic (With Google Search Grounding) ───
        if (!config.geminiKey) throw new Error("Gemini API Key is not configured");
        const ai = getGenAI(config.geminiKey);

        const parts: any[] = [
          { text: SYSTEM_PROMPT },
          { text: `\n\nContext:\n${contextStr}` },
        ];

        if (imageBuffer) {
          parts.push({
            inlineData: {
              mimeType: "image/jpeg",
              data: imageBuffer.toString("base64"),
            },
          });
          parts.push({
            text: "\n\nHình ảnh đi kèm tin nhắn hoặc thumbnail video. Hãy sử dụng hình ảnh này để hỗ trợ phân tích.",
          });
        }

        // Enable Google Search Grounding only if video metadata was not found
        // Because if we have video metadata, we probably don't need to search the web and save latency.
        const tools = !videoMetadata ? [{ googleSearch: {} }] : undefined;

        const response = await ai.models.generateContent({
          model: config.model,
          contents: [{ role: "user", parts }],
          tools: tools as any,
        });

        if (tools && taskId) {
          const groundingMetadata = (response as any).candidates?.[0]?.groundingMetadata;
          if (groundingMetadata?.searchEntryPoint || groundingMetadata?.webSearchQueries?.length > 0) {
             const queries = groundingMetadata.webSearchQueries?.join(", ") || "Dữ liệu liên quan";
             addBotLog(`AI đã sử dụng Google Search để tìm thông tin: ${queries}`, "info", undefined, taskId);
          } else {
             addBotLog(`AI đã duyệt Google Search nhưng không tìm thấy thông tin cụ thể, sẽ tự dự đoán.`, "warning", undefined, taskId);
          }
        }

        textResult = response.text?.trim() || "";
      }

      if (!textResult) {
        throw new Error("AI returned empty response");
      }

      // Clean up response — sometimes AI wraps in ```json ... ```
      let cleaned = textResult.trim();
      if (cleaned.startsWith("\`\`\`")) {
        cleaned = cleaned.replace(/^\`\`\`(?:json)?\s*/i, "").replace(/\`\`\`\s*$/i, "");
      }

      const parsed = JSON.parse(cleaned) as ParsedContent;

      if (!parsed.title || !parsed.type) {
        throw new Error("AI response missing required fields");
      }

      // Post-process: clean up changelog if AI returned JSON-style string
      if (parsed.changelog) {
        parsed.changelog = formatChangelog(parsed.changelog);
      }

      return parsed;
    } catch (error: any) {
      const isRateLimit = error?.status === 429 || error?.status === 503 || error?.message?.includes("429") || error?.message?.includes("503") || error?.message?.includes("high demand") || error?.message?.includes("UNAVAILABLE");

      if (isRateLimit && attempt < MAX_RETRIES) {
        const waitMs = attempt * 5000;
        logger.warn(`AI rate-limited (429). Retry ${attempt}/${MAX_RETRIES} in ${waitMs / 1000}s...`);
        await new Promise(r => setTimeout(r, waitMs));
        continue;
      }

      logger.error("AI parsing failed", { error: error.message, attempt });
      throw error;
    }
  }

  throw new Error("AI parsing failed after all retries");
}
