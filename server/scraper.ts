import youtubedl from "youtube-dl-exec";
import { logger } from "./logger";

export interface VideoMetadata {
  title: string;
  description: string;
  thumbnail: string;
  url: string;
  platform: "youtube" | "bilibili" | "other";
}

/**
 * Clean up the mod name for better search results
 */
function extractSearchQuery(rawName: string): string {
  // Remove file extensions, version numbers, brackets
  let query = rawName.replace(/\.(apk|zip|rar|7z)$/i, "");
  query = query.replace(/v\d+(\.\d+)*/gi, ""); // Remove v1.2.3
  query = query.replace(/[\[\(\{].*?[\]\)\}]/g, ""); // Remove [tags]
  return query.trim() || rawName;
}

/**
 * Searches for a video using yt-dlp.
 * @param query The extracted mod name or search keywords
 * @param sourceUrl The optional channel URL or website URL to search within
 */
export async function scrapeVideoInfo(query: string, sourceUrls?: string[]): Promise<VideoMetadata | null> {
  const searchQuery = extractSearchQuery(query);
  if (!searchQuery) return null;

  try {
    let platform: "youtube" | "bilibili" | "other" = "youtube";

    if (sourceUrls && sourceUrls.length > 0) {
      for (const sourceUrl of sourceUrls) {
        if (!sourceUrl) continue;
        
        let currentPlatform: "youtube" | "bilibili" | "other" = "other";
        if (sourceUrl.includes("youtube.com") || sourceUrl.includes("youtu.be")) {
          currentPlatform = "youtube";
        } else if (sourceUrl.includes("bilibili.com")) {
          currentPlatform = "bilibili";
        }

        // Normalize YouTube channel URLs to point to the /videos tab
        let normalizedUrl = sourceUrl;
        if ((sourceUrl.includes("youtube.com/@") || sourceUrl.includes("youtube.com/c/") || sourceUrl.includes("youtube.com/channel/"))
          && !sourceUrl.includes("/videos") && !sourceUrl.includes("/streams") && !sourceUrl.includes("/shorts")) {
          normalizedUrl = sourceUrl.replace(/\/?$/, "/videos");
        }

        const baseHeaders = [
          "User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          "Referer: https://www.bilibili.com/"
        ];
        if (process.env.BILIBILI_SESSDATA) {
          baseHeaders.push(`Cookie: SESSDATA=${process.env.BILIBILI_SESSDATA}`);
        }

        logger.info(`Fetching recent videos from channel to find query "${searchQuery}"`, { sourceUrl: normalizedUrl });
        const playlistOutput = await youtubedl(normalizedUrl, {
          addHeader: baseHeaders,
          dumpSingleJson: true,
          noWarnings: true,
          flatPlaylist: true,
          playlistEnd: 250,
          ignoreErrors: true,
        });

        if (playlistOutput) {
          const items = Array.isArray(playlistOutput) ? playlistOutput :
            (typeof playlistOutput === 'string' ? (playlistOutput as string).split('\n').filter(Boolean).map(line => {
              try { return JSON.parse(line); } catch { return null; }
            }).filter(Boolean) : (playlistOutput.entries || []));

          let bestMatch = null;
          for (const item of items) {
            if (item && item.title && item.title.toLowerCase().includes(searchQuery.toLowerCase())) {
              bestMatch = item;
              break;
            }
          }

          if (bestMatch) {
            logger.info("Matched video in channel playlist", { title: bestMatch.title });
            return {
              title: bestMatch.title,
              description: bestMatch.description || "",
              thumbnail: bestMatch.thumbnails?.length ? bestMatch.thumbnails[0].url : (bestMatch.thumbnail || ""),
              url: bestMatch.url || bestMatch.webpage_url || sourceUrl,
              platform: currentPlatform,
            };
          } else {
            logger.info(`Video not found in the channel's recent 250 videos: ${sourceUrl}`);
          }
        }
      }
    }

    // Fallback to global search if channel scraping didn't find it or no sourceUrl
    let targetUrl = `${searchQuery}`;

    logger.info(`Scraping video for query: "${searchQuery}"`, { targetUrl });

    const globalHeaders = [
      "User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      "Referer: https://www.bilibili.com/"
    ];
    if (process.env.BILIBILI_SESSDATA) {
      globalHeaders.push(`Cookie: SESSDATA=${process.env.BILIBILI_SESSDATA}`);
    }

    // Ensure we only get 1 item and no playlist metadata
    const output = await youtubedl(targetUrl, {
      addHeader: globalHeaders,
      dumpSingleJson: true,
      defaultSearch: "ytsearch",
      noWarnings: true,
      playlistItems: "1",
      maxDownloads: 1,
      ignoreErrors: true,
    });

    if (!output || (typeof output !== "object")) {
      logger.info("Video scraper returned no valid data.");
      return null;
    }

    // output might be an array if it's a playlist or search result
    const videoData = Array.isArray(output) ? output[0] : (output as any).entries ? (output as any).entries[0] : output;

    if (!videoData || !videoData.title) {
      return null;
    }

    logger.info("Successfully scraped video metadata", { title: videoData.title });

    return {
      title: videoData.title || "",
      description: videoData.description || "",
      thumbnail: videoData.thumbnail || "",
      url: videoData.webpage_url || videoData.original_url || targetUrl,
      platform,
    };
  } catch (error: any) {
    logger.error("Scraper failed", { error: error.message, query });
    return null;
  }
}

/**
 * Verifies if yt-dlp can fetch valid videos from a given channel URL.
 */
export async function verifyVideoSource(url: string): Promise<{ success: boolean; videos: any[]; error?: string }> {
  try {
    logger.info(`Verifying video source URL: ${url}`);

    // Normalize YouTube channel URLs to point to the /videos tab
    let normalizedUrl = url;
    if ((url.includes("youtube.com/@") || url.includes("youtube.com/c/") || url.includes("youtube.com/channel/"))
      && !url.includes("/videos") && !url.includes("/streams") && !url.includes("/shorts")) {
      normalizedUrl = url.replace(/\/?$/, "/videos");
    }

    // Fetch only the latest 3 videos
    const output = await youtubedl(normalizedUrl, {
      addHeader: [
        "User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Referer: https://www.bilibili.com/"
      ],
      dumpSingleJson: true,
      noWarnings: true,
      flatPlaylist: true,
      playlistEnd: 3,
      ignoreErrors: true,
    });

    if (!output) {
      return { success: false, videos: [], error: "No data returned from channel URL" };
    }

    const items = Array.isArray(output) ? output :
      (typeof output === 'string' ? (output as string).split('\n').filter(Boolean).map(line => {
        try { return JSON.parse(line); } catch { return null; }
      }).filter(Boolean) : (output.entries || (output.title ? [output] : [])));

    const videos = items.filter(i => i && i.title).map(i => ({
      title: i.title,
      url: i.url || i.webpage_url || "",
    }));

    if (videos.length === 0) {
      return { success: false, videos: [], error: "No videos found in the channel. Format might be incompatible or channel is empty." };
    }

    return { success: true, videos };
  } catch (error: any) {
    logger.error("Source verification failed", { error: error.message, url });
    return { success: false, videos: [], error: error.message };
  }
}
