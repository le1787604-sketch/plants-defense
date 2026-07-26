import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export const getImageUrl = (url?: string | null) => {
  if (!url) return "https://placehold.co/600x400/1a1a1a/ffffff?text=No+Image";
  let firstUrl = url.split("|")[0].trim();

  // Upgrade HTTP to HTTPS for Bilibili or others to prevent mixed content blocks
  if (firstUrl.startsWith("http://")) {
    firstUrl = firstUrl.replace("http://", "https://");
  }

  // Optimize YouTube thumbnails: Strip 'sqp' which serves blurry micro-thumbnails
  // Upgrade to sddefault.jpg (640x480) for a good balance of sharpness and low size
  if (firstUrl.includes("i.ytimg.com") || firstUrl.includes("img.youtube.com")) {
    try {
      const urlObj = new URL(firstUrl);
      urlObj.search = ""; // Strip query params like sqp
      firstUrl = urlObj.toString().replace("hqdefault.jpg", "sddefault.jpg");
    } catch (e) {
      // Ignore invalid URL
    }
  }

  // Optimize Bilibili thumbnails: Strip @ suffixes that might crop/shrink the image
  // And route them through our proxy to avoid 403 Forbidden hotlink blocks
  if (firstUrl.includes("hdslb.com")) {
    if (firstUrl.includes("@")) {
      firstUrl = firstUrl.split("@")[0];
    }
    return `/api/proxy-image?url=${encodeURIComponent(firstUrl)}`;
  }

  if (firstUrl.startsWith("http")) return firstUrl;
  if (firstUrl.startsWith("data:")) return firstUrl;
  if (firstUrl.startsWith("/api/")) return firstUrl;
  if (firstUrl.startsWith("/objects/")) {
    const entityId = firstUrl.split("/").pop();
    return `/api/objects/${entityId}`;
  }
  if (firstUrl.startsWith("/uploads/")) {
    const filename = firstUrl.split("/").pop();
    return `/api/uploads/${filename}`;
  }
  return firstUrl;
};
