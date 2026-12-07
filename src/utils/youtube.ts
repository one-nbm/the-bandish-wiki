/**
 * Utilities for parsing, validating, and building privacy-enhanced embeds
 * for YouTube rendition URLs.
 */

const YOUTUBE_ID_REGEX =
  /(?:youtu\.be\/|(?:www\.|m\.|music\.)?youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|v\/|shorts\/|live\/))([a-zA-Z0-9_-]{11})(?:[?&#/]|$)/i;

export function extractYouTubeId(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  const match = trimmed.match(YOUTUBE_ID_REGEX);
  return match ? match[1] : null;
}

export function isValidYouTubeUrl(url: string | null | undefined): boolean {
  return extractYouTubeId(url) !== null;
}

export function extractYouTubeStartSeconds(url: string | null | undefined): number | null {
  if (!url) return null;
  try {
    const parsed = new URL(url.trim());
    const tParam = parsed.searchParams.get("t") || parsed.searchParams.get("start");
    if (!tParam) return null;

    if (/^\d+$/.test(tParam)) {
      return parseInt(tParam, 10);
    }

    const hmsMatch = tParam.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/i);
    if (hmsMatch && (hmsMatch[1] || hmsMatch[2] || hmsMatch[3])) {
      const hours = parseInt(hmsMatch[1] || "0", 10);
      const minutes = parseInt(hmsMatch[2] || "0", 10);
      const seconds = parseInt(hmsMatch[3] || "0", 10);
      const total = hours * 3600 + minutes * 60 + seconds;
      return total > 0 ? total : null;
    }
    return null;
  } catch {
    return null;
  }
}

export function getYouTubeEmbedUrl(url: string, autoplay = true): string | null {
  const videoId = extractYouTubeId(url);
  if (!videoId) return null;
  const params = new URLSearchParams({
    rel: "0",
    modestbranding: "1",
    playsinline: "1",
  });
  if (autoplay) {
    params.set("autoplay", "1");
  }
  const start = extractYouTubeStartSeconds(url);
  if (start && start > 0) {
    params.set("start", String(start));
  }
  return `https://www.youtube-nocookie.com/embed/${videoId}?${params.toString()}`;
}

export function getYouTubeThumbnailUrl(urlOrId: string): string | null {
  const videoId = /^[a-zA-Z0-9_-]{11}$/.test(urlOrId)
    ? urlOrId
    : extractYouTubeId(urlOrId);
  if (!videoId) return null;
  return `https://img.youtube.com/vi/${videoId}/mqdefault.jpg`;
}
