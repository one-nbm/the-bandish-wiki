export type PraharBucket = "Morning" | "Afternoon" | "Evening" | "Night";

export type RituBucket =
  | "Spring"
  | "Summer"
  | "Monsoon"
  | "Autumn"
  | "Pre-Winter"
  | "Winter";

export type SamayBucket = PraharBucket | RituBucket | "Seasonal";

export const PRAHAR_BUCKETS: readonly PraharBucket[] = [
  "Morning",
  "Afternoon",
  "Evening",
  "Night",
] as const;

export const RITU_BUCKETS: readonly RituBucket[] = [
  "Spring",
  "Summer",
  "Monsoon",
  "Autumn",
  "Pre-Winter",
  "Winter",
] as const;

export const SAMAY_BUCKETS: readonly SamayBucket[] = [
  ...PRAHAR_BUCKETS,
  ...RITU_BUCKETS,
  "Seasonal",
] as const;

export function isRituBucket(bucket: SamayBucket): bucket is RituBucket {
  return (RITU_BUCKETS as readonly string[]).includes(bucket);
}

/**
 * Extracts all matching daily Prahar and seasonal Ritu tags from a Samay string
 * so dual-tagged raags (e.g. "Spring Season / Late Night", "Night / Monsoon")
 * appear under both their daily time and their seasonal Ritu filter.
 */
export function classifySamayTags(samay?: string | null): SamayBucket[] {
  const s = (samay || "").toLowerCase();
  if (!s) return ["Seasonal"];

  const tags: SamayBucket[] = [];

  // Ritus (check Pre-Winter before Winter to avoid substring collision)
  if (s.includes("spring") || s.includes("vasant") || s.includes("basant") || s.includes("holi")) {
    tags.push("Spring");
  }
  if (s.includes("summer") || s.includes("grishma")) {
    tags.push("Summer");
  }
  if (s.includes("monsoon") || s.includes("varsha") || s.includes("rain")) {
    tags.push("Monsoon");
  }
  if (s.includes("autumn") || s.includes("sharad")) {
    tags.push("Autumn");
  }
  const hasPreWinter =
    s.includes("pre-winter") || s.includes("pre winter") || s.includes("prewinter") || s.includes("hemant");
  if (hasPreWinter) {
    tags.push("Pre-Winter");
  }
  const withoutPreWinter = s.replace(/pre[-\s]?winter/g, "");
  if (withoutPreWinter.includes("winter") || s.includes("shishir")) {
    tags.push("Winter");
  }

  // Daily Prahars
  if (
    s.includes("dawn") ||
    s.includes("morning") ||
    s.includes("sunrise") ||
    s.includes("6 am") ||
    s.includes("9 am – 12") ||
    s.includes("9 am - 12")
  ) {
    tags.push("Morning");
  }
  if (
    s.includes("afternoon") ||
    s.includes("midday") ||
    s.includes("noon") ||
    s.includes("12 pm") ||
    s.includes("12:00 pm") ||
    s.includes("3 pm – 6") ||
    s.includes("3 pm - 6")
  ) {
    tags.push("Afternoon");
  }
  if (
    s.includes("evening") ||
    s.includes("twilight") ||
    s.includes("dusk") ||
    s.includes("sunset") ||
    s.includes("6 pm") ||
    s.includes("7 pm")
  ) {
    tags.push("Evening");
  }
  if (
    s.includes("night") ||
    s.includes("midnight") ||
    s.includes("9 pm") ||
    s.includes("10 pm") ||
    s.includes("12 am")
  ) {
    tags.push("Night");
  }

  if (tags.length === 0) {
    return ["Seasonal"];
  }
  return tags;
}

export function classifySamayBucket(samay?: string | null): SamayBucket {
  const tags = classifySamayTags(samay);
  // Prioritize Ritu for seasonal/ritu-associated raags, then daily Prahar
  const ritu = tags.find(isRituBucket);
  if (ritu) return ritu;
  return tags[0] || "Seasonal";
}

export function getPraharBackdrop(samay?: string | null): PraharBucket {
  const tags = classifySamayTags(samay);
  const prahar = tags.find((t): t is PraharBucket =>
    (PRAHAR_BUCKETS as readonly string[]).includes(t)
  );
  return prahar || "Evening";
}

export function getCurrentSamayBucket(date: Date = new Date()): PraharBucket {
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
    case "Spring":
      return "local_florist";
    case "Summer":
      return "light_mode";
    case "Monsoon":
      return "rainy";
    case "Autumn":
      return "eco";
    case "Pre-Winter":
      return "ac_unit";
    case "Winter":
      return "severe_cold";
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
