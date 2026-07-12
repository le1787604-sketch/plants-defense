import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export const getImageUrl = (url?: string | null) => {
  if (!url) return "https://placehold.co/600x400/1a1a1a/ffffff?text=No+Image";
  const firstUrl = url.split("|")[0].trim();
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
