export type SamayBucket =
  | "Morning"
  | "Afternoon"
  | "Evening"
  | "Night"
  | "Seasonal";

export const SAMAY_BUCKETS: readonly SamayBucket[] = [
  "Morning",
  "Afternoon",
  "Evening",
  "Night",
  "Seasonal",
] as const;

export function classifySamayBucket(samay?: string | null): SamayBucket {
  const s = (samay || "").toLowerCase();
  if (!s) return "Seasonal";
  if (
    s.includes("any time") ||
    s.includes("anytime") ||
    s.includes("seasonal") ||
    s.includes("monsoon") ||
    s.includes("spring")
  ) {
    if (s.includes("morning") || s.includes("dawn")) return "Morning";
    if (s.includes("afternoon") || s.includes("midday")) return "Afternoon";
    if (s.includes("evening") || s.includes("twilight") || s.includes("dusk")) return "Evening";
    if (s.includes("night") || s.includes("midnight")) return "Night";
    return "Seasonal";
  }
  if (
    s.includes("dawn") ||
    s.includes("morning") ||
    s.includes("sunrise") ||
    s.includes("6 am") ||
    s.includes("9 am – 12")
  ) {
    return "Morning";
  }
  if (
    s.includes("afternoon") ||
    s.includes("midday") ||
    s.includes("noon") ||
    s.includes("12 pm") ||
    s.includes("3 pm – 6")
  ) {
    return "Afternoon";
  }
  if (
    s.includes("evening") ||
    s.includes("twilight") ||
    s.includes("dusk") ||
    s.includes("sunset") ||
    s.includes("6 pm") ||
    s.includes("7 pm")
  ) {
    return "Evening";
  }
  if (
    s.includes("night") ||
    s.includes("midnight") ||
    s.includes("9 pm") ||
    s.includes("12 am")
  ) {
    return "Night";
  }
  return "Seasonal";
}

export function getCurrentSamayBucket(date: Date = new Date()): "Morning" | "Afternoon" | "Evening" | "Night" {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return "Morning";
  if (hour >= 12 && hour < 17) return "Afternoon";
  if (hour >= 17 && hour < 21) return "Evening";
  return "Night";
}

export function getSamayIcon(bucket: SamayBucket): string {
  switch (bucket) {
    case "Morning":
      return "wb_twilight";
    case "Afternoon":
      return "wb_sunny";
    case "Evening":
      return "nights_stay";
    case "Night":
      return "bedtime";
    default:
      return "schedule";
  }
}

/**
 * Formats verbose Samay strings into crisp, non-wrapping card labels
 * while preserving the full original string for tooltips.
 */
export function formatConciseSamay(samay?: string | null): string {
  const raw = (samay || "").trim();
  if (!raw) return "Any Time";
  // Extract optional parenthesized time range e.g. "(6 PM – 9 PM)" -> "6–9 PM"
  const rangeMatch = raw.match(/\(([^)]+)\)/);
  const labelPart = raw.replace(/\s*\([^)]*\)\s*/g, " ").trim();
  const shortLabel = labelPart
    .split("/")[0]
    .replace(/\bSeason\b/i, "")
    .trim();

  if (rangeMatch) {
    const compactRange = rangeMatch[1]
      .replace(/Midday\s*\/\s*/i, "")
      .replace(/\s*([–-])\s*/g, "–")
      .replace(/(\d+)\s*([AP]M)\s*–\s*(\d+)\s*\2/i, "$1–$3 $2")
      .trim();
    if (shortLabel && compactRange && compactRange.length <= 16) {
      return `${shortLabel} · ${compactRange}`;
    }
  }
  return shortLabel || raw;
}

/**
 * Extracts compact swara notation token from labels like "Komal Dhaivat (d)" -> "d".
 */
export function extractSwaraSymbol(label?: string | null): string {
  const raw = (label || "").trim();
  if (!raw) return "";
  const match = raw.match(/\(([^)]+)\)/);
  return match ? match[1].trim() : raw;
}

export function formatVadiSamvadiCompact(
  vadi?: string | null,
  samvadi?: string | null
): string | null {
  const v = extractSwaraSymbol(vadi);
  const s = extractSwaraSymbol(samvadi);
  if (v && s) return `Vadi ${v} · Samvadi ${s}`;
  if (v) return `Vadi ${v}`;
  return null;
}

export function normalizePhoneticSearch(raw: string): string {
  return raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/aa+/g, "a")
    .replace(/ee+/g, "i")
    .replace(/oo+/g, "u")
    .replace(/w/g, "v")
    .replace(/shh/g, "sh")
    .replace(/bh/g, "b")
    .replace(/dh/g, "d")
    .replace(/gh/g, "g")
    .replace(/jh/g, "j")
    .replace(/kh/g, "k")
    .replace(/ph/g, "p")
    .replace(/th/g, "t")
    .replace(/\s+/g, " ")
    .trim();
}

export function isSafeHttpUrl(url?: string | null): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  return /^https?:\/\/[^\s]+$/i.test(trimmed);
}

/**
 * Decodes up to 4 notable swara tokens from an Aaroh/Avaroh string so beginners
 * see how the current raag maps onto Keyboard Sur Notation.
 */
export function decodeSurExamples(
  aaroh?: string | null,
  avaroh?: string | null
): Array<{ token: string; meaning: string }> {
  const combined = `${aaroh || ""} ${avaroh || ""}`;
  const tokens = combined.match(/[SRGMPDNrgmdn](?:\.\.|\.|''|')?/g) || [];
  const seen = new Set<string>();
  const decoded: Array<{ token: string; meaning: string }> = [];

  const SWARA_NAMES: Record<string, string> = {
    S: "Shadja (Sa)",
    R: "Shuddha Re",
    r: "Komal Re",
    G: "Shuddha Ga",
    g: "Komal Ga",
    m: "Shuddha Ma",
    M: "Teevra Ma",
    P: "Pancham (Pa)",
    D: "Shuddha Dha",
    d: "Komal Dha",
    N: "Shuddha Ni",
    n: "Komal Ni",
  };

  // Prioritize informative tokens (altered swaras + octave marks) first
  const prioritized = [
    ...tokens.filter((t) => /[rgMdnm.]|'/.test(t)),
    ...tokens,
  ];

  for (const tok of prioritized) {
    if (seen.has(tok)) continue;
    seen.add(tok);
    const base = tok[0];
    const mod = tok.slice(1);
    const baseName = SWARA_NAMES[base];
    if (!baseName) continue;
    let prefix = "";
    if (mod === "..") prefix = "Double-lower ";
    else if (mod === ".") prefix = "Lower ";
    else if (mod === "''") prefix = "Double-upper ";
    else if (mod === "'") prefix = "Upper ";
    decoded.push({ token: tok, meaning: `${prefix}${baseName}` });
    if (decoded.length >= 4) break;
  }

  return decoded;
}
