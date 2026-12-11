import type { DiffChunk } from "@/utils/devanagariTransliterator";
import type { StagingBandishRecord } from "@/app/actions";

export interface ExistingBandishRef {
  id: string;
  title: string;
  raag: string;
  taal: string;
  book?: string | null;
  lyrics?: { devanagari?: string; english?: string } | null;
  is_published?: boolean;
}

export const LAY_OPTIONS = ["Vilambit", "Madhyalay", "Drut"] as const;

export const COMMON_TAALS = [
  "Tintaal",
  "Ektaal",
  "Jhaptaal",
  "Rupak",
  "Ada Chautaal",
  "Chautaal",
  "Tilwada",
  "Jhoomra",
  "Dhamar",
  "Dadra",
  "Keherwa",
  "Deepchandi",
  "Sooltaal",
  "Teevra",
];

export function formatCanonicalStatus(status: StagingBandishRecord["status"]): string {
  switch (status) {
    case "needs_review":
      return "Needs Review";
    case "pending":
      return "Unreviewed";
    case "approved":
      return "Verified";
    case "duplicate":
      return "Duplicate";
    case "rejected":
      return "Dismissed";
  }
}

/**
 * Formats printed book or PDF citations without double-prefixing strings
 * that already start with "Vol.", "p.", or "page" (fixes `p. Vol. 4, p. 71`).
 */
export function formatPageCitation(
  bookPage?: string | null,
  pdfPage?: number | null
): string {
  const cleanedBook = (bookPage || "").trim();
  if (cleanedBook) {
    if (/^(vol\.?|v\.|p\.?|pp\.?|page\b)/i.test(cleanedBook)) {
      return cleanedBook;
    }
    return `p. ${cleanedBook}`;
  }
  if (pdfPage) {
    return `PDF p. ${pdfPage}`;
  }
  return "Source Scan";
}

export function formatScanAlt(
  book: string,
  bookPage?: string | null,
  pdfPage?: number | null,
  title?: string | null
): string {
  const citation = formatPageCitation(bookPage, pdfPage);
  const parts = [book.trim() || "Source Book"];
  if (citation !== "Source Scan") {
    parts.push(citation);
  }
  if (title?.trim()) {
    return `${parts.join(", ")} — ${title.trim()}`;
  }
  return parts.join(", ");
}

export function formatOcrModelShort(
  modelName: string | null | undefined,
  fallback: string
): string {
  const raw = (modelName || "").trim();
  if (!raw) return fallback;
  const lower = raw.toLowerCase();
  if (lower.includes("gemini-2.5-pro")) return `${fallback} · Gemini 2.5 Pro`;
  if (lower.includes("gemini-2.5-flash")) return `${fallback} · Gemini 2.5 Flash`;
  if (lower.includes("gemini-2.0")) return `${fallback} · Gemini 2.0`;
  if (lower.includes("gemini")) return `${fallback} · Gemini`;
  if (lower.includes("tesseract")) return `${fallback} · Tesseract`;
  if (lower.includes("vision") || lower.includes("cloud")) return `${fallback} · Cloud Vision`;
  if (lower.includes("gpt") || lower.includes("openai")) return `${fallback} · GPT`;
  if (lower.includes("claude")) return `${fallback} · Claude`;
  const trimmed = raw.length > 18 ? `${raw.slice(0, 18)}…` : raw;
  return `${fallback} · ${trimmed}`;
}

/**
 * Detects when an OCR pass (typically Pass B / raw Tesseract) captured Bhatkhande
 * swarlipi notation noise instead of clean lyrics (avagraha `S S`, beat numbers,
 * `×`, isolated swara runs, or oversized unaligned diff blocks).
 */
export function isSwarlipiNoisyPass(
  passBText: string | null | undefined,
  diffChunks: DiffChunk[]
): boolean {
  const raw = (passBText || "").trim();
  if (!raw) return false;

  const hasRepeatedAvagraha = /(?:^|\s)S(?:\s+S){2,}/i.test(raw) || /S{3,}/i.test(raw);
  const digitAndSymbolCount = (raw.match(/[0-9०-९×X|()\[\]]/g) || []).length;
  const symbolDensity = digitAndSymbolCount / Math.max(raw.length, 1);
  const hasLongDiffChunk = diffChunks.some(
    (c) =>
      c.type === "diff" &&
      (c.textB.trim().split(/\s+/).filter(Boolean).length >= 10 ||
        c.textA.trim().split(/\s+/).filter(Boolean).length >= 10)
  );

  return hasRepeatedAvagraha || symbolDensity > 0.08 || hasLongDiffChunk;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildWhitespaceTolerantRegex(phrase: string): RegExp | null {
  const words = phrase.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;
  return new RegExp(words.map(escapeRegExp).join("\\s+"), "g");
}

/**
 * Whitespace- and newline-aware nth-occurrence replacement for OCR diff chunks.
 * Returns `{ text, applied }` so callers NEVER falsely mark a failed edit as resolved.
 */
export function applyIndexedWordReplacement(
  currentText: string,
  chunks: DiffChunk[],
  chunkIndex: number,
  oldToken: string,
  newToken: string
): { text: string; applied: boolean } {
  const cleanOld = oldToken.trim();
  const cleanNew = newToken.trim();

  // Pure deletion ("Remove")
  if (!cleanNew && cleanOld) {
    const rx = buildWhitespaceTolerantRegex(cleanOld);
    if (!rx) return { text: currentText, applied: false };

    let priorOccurrences = 0;
    for (let i = 0; i < chunkIndex; i++) {
      const seg = chunks[i].textA || chunks[i].textB;
      if (seg) {
        const priorMatches = seg.match(rx);
        if (priorMatches) priorOccurrences += priorMatches.length;
      }
    }

    const matches = Array.from(currentText.matchAll(rx));
    const chosen = matches[priorOccurrences] || matches[0];
    if (!chosen || chosen.index === undefined) {
      return { text: currentText, applied: false };
    }

    const before = currentText.slice(0, chosen.index);
    const after = currentText.slice(chosen.index + chosen[0].length);
    const nextText = `${before}${after}`
      .replace(/[ \t]{2,}/g, " ")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n[ \t]+/g, "\n")
      .trim();
    return { text: nextText, applied: nextText !== currentText };
  }

  // Pure insertion: anchor immediately after preceding equal words (newline-tolerant)
  if (!cleanOld && cleanNew) {
    const prevChunk = chunkIndex > 0 ? chunks[chunkIndex - 1] : null;
    const anchorWords = prevChunk?.textA?.trim().split(/\s+/).filter(Boolean) || [];
    const anchor = anchorWords.slice(-2).join(" ");
    if (anchor) {
      const anchorRx = buildWhitespaceTolerantRegex(anchor);
      if (anchorRx) {
        const match = Array.from(currentText.matchAll(anchorRx))[0];
        if (match && match.index !== undefined) {
          const insertAt = match.index + match[0].length;
          return {
            text: `${currentText.slice(0, insertAt)} ${cleanNew}${currentText.slice(insertAt)}`,
            applied: true,
          };
        }
      }
    }
    return { text: `${currentText} ${cleanNew}`.trim(), applied: true };
  }

  // Whitespace/newline-tolerant nth-occurrence substitution
  const rx = buildWhitespaceTolerantRegex(cleanOld);
  if (!rx) return { text: currentText, applied: false };

  let priorOccurrences = 0;
  for (let i = 0; i < chunkIndex; i++) {
    const seg = chunks[i].textA || "";
    if (seg) {
      const priorMatches = seg.match(rx);
      if (priorMatches) priorOccurrences += priorMatches.length;
    }
  }

  const matches = Array.from(currentText.matchAll(rx));
  const chosen = matches[priorOccurrences] || matches[0];
  if (!chosen || chosen.index === undefined) {
    return { text: currentText, applied: false };
  }

  // Preserve original newline structure if the matched span crossed a line break
  const matchedSpan = chosen[0];
  let replacement = cleanNew;
  if (matchedSpan.includes("\n") && !cleanNew.includes("\n")) {
    const newWords = cleanNew.split(/\s+/).filter(Boolean);
    const firstLineWordCount = matchedSpan
      .split("\n")[0]
      .trim()
      .split(/\s+/)
      .filter(Boolean).length;
    if (firstLineWordCount > 0 && newWords.length > firstLineWordCount) {
      replacement = `${newWords.slice(0, firstLineWordCount).join(" ")}\n${newWords
        .slice(firstLineWordCount)
        .join(" ")}`;
    }
  }

  const nextText =
    currentText.slice(0, chosen.index) +
    replacement +
    currentText.slice(chosen.index + matchedSpan.length);

  return { text: nextText, applied: true };
}

export function normalizePhoneticKey(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .replace(/aa+/g, "a")
    .replace(/ee+/g, "i")
    .replace(/oo+/g, "u")
    .replace(/shh/g, "sh")
    .replace(/bh/g, "b")
    .replace(/dh/g, "d")
    .replace(/gh/g, "g")
    .replace(/jh/g, "j")
    .replace(/kh/g, "k")
    .replace(/ph/g, "p")
    .replace(/th/g, "t")
    .replace(/taala?$/, "tal")
    .replace(/^darbari$/, "darbarikanada")
    .replace(/^todi$/, "miyankitodi")
    .replace(/^gaurmalhar$/, "gaudmalhar")
    .replace(/^gaundmalhar$/, "gaudmalhar")
    .replace(/^vasant$/, "basant");
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  const curr = new Array<number>(b.length + 1);
  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }
  return prev[b.length];
}

/**
 * Checks whether a value matches a canonical list (case-insensitive) and returns
 * the closest canonical suggestion when non-canonical (e.g. `Shuddha Kalyaan` -> `Shuddha Kalyan`,
 * `Jhapa Taala` -> `Jhaptaal`).
 */
export function checkCanonicalTerm(
  value: string,
  canonicalList: readonly string[]
): { isCanonical: boolean; suggestion: string | null } {
  const trimmed = value.trim();
  if (!trimmed || canonicalList.length === 0) {
    return { isCanonical: true, suggestion: null };
  }
  const lower = trimmed.toLowerCase();
  if (canonicalList.some((c) => c.toLowerCase() === lower)) {
    return { isCanonical: true, suggestion: null };
  }

  const inputPhonetic = normalizePhoneticKey(trimmed);
  let bestCandidate: string | null = null;
  let bestScore = Infinity;

  for (const candidate of canonicalList) {
    const candPhonetic = normalizePhoneticKey(candidate);
    if (candPhonetic === inputPhonetic) {
      return { isCanonical: false, suggestion: candidate };
    }
    const dist = levenshtein(inputPhonetic, candPhonetic);
    const maxLen = Math.max(inputPhonetic.length, candPhonetic.length, 1);
    const ratio = dist / maxLen;
    if (ratio <= 0.42 && dist < bestScore) {
      bestScore = dist;
      bestCandidate = candidate;
    }
  }

  return { isCanonical: false, suggestion: bestCandidate };
}

export function normalizeDuplicateRaagKey(r: string): string {
  return r
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .replace(/aa+/g, "a")
    .replace(/ee/g, "i")
    .replace(/oo/g, "u")
    .replace(/^darbari$/, "darbarikanada")
    .replace(/^todi$/, "miyankitodi")
    .replace(/^gaurmalhar$/, "gaudmalhar")
    .replace(/^gaundmalhar$/, "gaudmalhar")
    .replace(/^vasant$/, "basant");
}

export function findMatchedExistingBandish(
  item: StagingBandishRecord,
  existingById: Map<string, ExistingBandishRef>,
  existingBandishes: ExistingBandishRef[]
): ExistingBandishRef | null {
  if (item.matched_bandish_id && existingById.has(item.matched_bandish_id)) {
    return existingById.get(item.matched_bandish_id) || null;
  }
  const normTitle = (item.title || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const normRaag = (item.raag || "").toLowerCase().trim();
  const normRaagKey = normalizeDuplicateRaagKey(normRaag);
  if (!normTitle) return null;

  return (
    existingBandishes.find((b) => {
      const bRaag = (b.raag || "").toLowerCase().trim();
      const raagMatches =
        bRaag === normRaag || (normRaagKey !== "" && normalizeDuplicateRaagKey(bRaag) === normRaagKey);
      if (!raagMatches) return false;
      const bTitle = (b.title || "").toLowerCase().replace(/[^a-z0-9]/g, "");
      if (!bTitle) return false;
      const prefixMatch = bTitle.slice(0, 12) === normTitle.slice(0, 12);
      return bTitle === normTitle || (normTitle.length >= 10 && prefixMatch);
    }) || null
  );
}
