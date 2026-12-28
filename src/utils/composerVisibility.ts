/**
 * Composer visibility rules for The Bandish Wiki.
 *
 * - Tier 1A classical composers (Khayal, Dhrupad, Tappa, Thumri & modern masters)
 *   appear everywhere: cards, quick-preview modal, Welcome screen, Raag/Book breakdowns,
 *   filter panels, and full Bandish pages.
 * - Tier 1B (Bhakti saint-poets & classical Braj authors) and Tier 2 (verified
 *   Kalpadruma chhap / regional Braj poets, plus Rasik Khushal) are displayed ONLY
 *   on the full Bandish detail page (`/bandish/[id]`) so summary surfaces remain
 *   focused on primary classical vaggeyakaras without losing historical attribution.
 */

const PLACEHOLDER_COMPOSERS = new Set([
  "unknown",
  "n/a",
  "none",
]);

/**
 * Tier 1B (21) + Tier 2 (20, including cleaned Rasik Khushal) — lowercase normalized.
 */
export const FULL_VIEW_ONLY_COMPOSERS = new Set<string>([
  // Tier 1B — Verified Bhakti Saint-Poets & Classical Braj Authors (21)
  "sant surdas",
  "goswami tulsidas",
  "paramananddas",
  "krishnadas",
  "nanddas",
  "gyandas",
  "kumbhandas",
  "chhitswami",
  "hit harivansh",
  "mirabai",
  "sant kabir",
  "vallabhacharya",
  "agradas",
  "charandas",
  "gadadhar",
  "guru nanak",
  "rasik govind",
  "sant malukdas",
  "shah hussain",
  "ramsakhe",
  "sur kishore",

  // Tier 2 — Verified Kalpadruma Chhap / Regional Braj Poets (20)
  "lachhandas",
  "chhavi nayak",
  "vishnudas",
  "jankidas",
  "ramrai",
  "rooprang",
  "chandrabhan",
  "chandsakha",
  "jankiram",
  "jugrajdas",
  "lallaramdas",
  "ragrang",
  "ramcharan",
  "shyamdas",
  "tantarang",
  "thakurdas",
  "mirza bala qadar 'qadar piya'",
  "ustad aman ali khan 'amarpiya'",
  "anandghan",
  "rasik khushal",
]);

/**
 * Returns a trimmed composer string or null for empty/placeholder values (`unknown`, `n/a`, `none`).
 * Use on the full Bandish page (`/bandish/[id]`) where Tier 1A, 1B, and 2 are all shown.
 */
export function normalizeComposerValue(value?: string | null): string | null {
  const trimmed = typeof value === "string" ? value.trim() : "";
  if (!trimmed) return null;
  if (PLACEHOLDER_COMPOSERS.has(trimmed.toLowerCase())) return null;
  return trimmed;
}

/**
 * Returns true if this composer belongs to Tier 1B or Tier 2 (full Bandish view only).
 */
export function isFullViewOnlyComposer(value?: string | null): boolean {
  const normalized = normalizeComposerValue(value);
  if (!normalized) return false;
  return FULL_VIEW_ONLY_COMPOSERS.has(normalized.toLowerCase());
}

/**
 * Returns the composer name ONLY if it should be displayed outside the full Bandish page
 * (i.e. non-placeholder AND not in Tier 1B / Tier 2).
 */
export function getSummaryComposer(value?: string | null): string | null {
  const normalized = normalizeComposerValue(value);
  if (!normalized) return null;
  if (FULL_VIEW_ONLY_COMPOSERS.has(normalized.toLowerCase())) return null;
  return normalized;
}
