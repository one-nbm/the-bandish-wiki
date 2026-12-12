/**
 * Archival formatting utilities for Gharana traditions, Lay tempos, and Artist names.
 */

/**
 * Normalizes a tradition string for database storage:
 * - Strips any occurrences of "Gharana" (e.g., "Kirana Gharana" -> "Kirana")
 * - Converts slashes into commas (e.g., "Gwalior / Agra" -> "Gwalior, Agra")
 * - Strictly preserves "N/A" as "N/A" (never "N, A")
 * - Returns clean comma-separated list or null
 */
export function normalizeTradition(val: string | null | undefined): string | null {
  if (!val) return null;
  const trimmed = val.trim();
  if (!trimmed) return null;
  if (trimmed === "N/A" || trimmed === "None") return "N/A";

  // First replace slashes with commas, unless part of N/A
  const withCommas = trimmed.replace(/\//g, ",");

  // Split by commas, clean each part
  const parts = withCommas
    .split(",")
    .map((p) => {
      // Strip word "gharana" case-insensitively with boundary
      const clean = p.replace(/\bgharana\b/gi, "").trim();
      return clean.replace(/\s+/g, " ");
    })
    .filter(Boolean);

  if (parts.length === 0) return null;

  // Deduplicate while maintaining order
  const seen = new Set<string>();
  const uniqueParts: string[] = [];

  for (const part of parts) {
    const lower = part.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      uniqueParts.push(part);
    }
  }

  // If the single remaining item is N/A
  if (uniqueParts.length === 1 && uniqueParts[0].toLowerCase() === "n/a") {
    return "N/A";
  }

  return uniqueParts.join(", ");
}

/**
 * Formats a tradition string into individual display bubbles:
 * - Splits comma lists into individual tokens
 * - Appends " Gharana" to each token (e.g. "Agra" -> "Agra Gharana")
 * - Preserves "N/A" and "Independent" without appending " Gharana"
 * - Avoids double appending (e.g., "Agra Gharana" -> "Agra Gharana")
 */
export function formatGharanaDisplay(tradition: string | null | undefined): string[] {
  if (!tradition) return ["N/A"];
  const trimmed = tradition.trim();
  if (!trimmed || trimmed === "N/A" || trimmed === "None") return ["N/A"];

  const items = trimmed
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  if (items.length === 0) return ["N/A"];

  return items.map((item) => {
    if (item === "N/A") return "N/A";
    if (item.toLowerCase() === "independent") return "Independent";

    // Clean off any existing "Gharana" suffix first to avoid duplicate
    const base = item.replace(/\s*gharana\b/gi, "").trim();
    if (!base) return item;
    return `${base} Gharana`;
  });
}

/**
 * Canonical Lay (tempo) presets ordered from slowest to fastest.
 */
export const CANONICAL_LAY_PRESETS = [
  "Vilambit",
  "Dheema",
  "Madhyalay",
  "Drut",
  "Ati Drut",
] as const;

const CANONICAL_LAY_MAP: Record<string, string> = {
  vilambit: "Vilambit",
  bilambit: "Vilambit",
  "ati vilambit": "Ati Vilambit",
  ativilambit: "Ati Vilambit",
  "ati-vilambit": "Ati Vilambit",
  dheema: "Dheema",
  dhima: "Dheema",
  madhya: "Madhyalay",
  madhyalay: "Madhyalay",
  madhyalaya: "Madhyalay",
  madhyalaay: "Madhyalay",
  drut: "Drut",
  dhrut: "Drut",
  jalad: "Drut",
  jalada: "Drut",
  "ati drut": "Ati Drut",
  "ati dhrut": "Ati Drut",
  atidrut: "Ati Drut",
  atidhrut: "Ati Drut",
  "ati-drut": "Ati Drut",
  "ati-dhrut": "Ati Drut",
};

/**
 * Normalizes a single lay/tempo item to its canonical archival form:
 * - Maps "Madhya" / "Madhya Lay" / "Madhyalaya" -> "Madhyalay"
 * - Maps "Dhrut" / "Drut Lay" / "Jalad" -> "Drut"
 * - Maps "Dhima" / "Dheema Lay" -> "Dheema"
 * - Strips trailing "Lay" or "Laya" before canonical lookup
 */
export function normalizeLayItem(lay: string): string {
  if (!lay) return "";
  const collapsed = lay.trim().replace(/\s+/g, " ");
  if (!collapsed) return "";
  const direct = CANONICAL_LAY_MAP[collapsed.toLowerCase()];
  if (direct) return direct;

  // Strip trailing "lay" or "laya" preceded by space, then re-check dictionary
  const stripped = collapsed.replace(/\s+lay(a)?$/i, "").trim();
  if (!stripped) return collapsed;
  return CANONICAL_LAY_MAP[stripped.toLowerCase()] || stripped;
}

/**
 * Normalizes an array or comma-separated string of lay tempos
 */
export function normalizeLayArray(lay: unknown): string[] {
  if (!lay) return [];
  const rawList: string[] = Array.isArray(lay)
    ? lay.filter((item): item is string => typeof item === "string")
    : typeof lay === "string"
    ? lay.split(/[,/]/)
    : [];

  const cleaned = rawList.map(normalizeLayItem).filter(Boolean);
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const item of cleaned) {
    const key = item.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(item);
    }
  }
  return unique;
}

/**
 * Strips honorific prefix titles from artist names:
 * E.g., "Pandit Bhimsen Joshi" -> "Bhimsen Joshi"
 *       "Pt. C. R. Vyas" -> "C. R. Vyas"
 *       "Ustad Amir Khan" -> "Amir Khan"
 *       "Vidushi Ashwini Bhide Deshpande" -> "Ashwini Bhide Deshpande"
 *       "Dr. Prabha Atre" -> "Prabha Atre"
 */
export function stripArtistTitles(name: string): string {
  if (!name) return "";
  let cleaned = name.trim();

  // Strip prefixes iteratively in case multiple honorifics exist (e.g. "Pandit Dr. ...")
  const titlePrefixRegex = /^(?:(pandit|pt\.?|pnt\.?|ustad|ust\.?|vidushi|vid\.?|dr\.?|shri|smt\.?)\s+)+/gi;
  cleaned = cleaned.replace(titlePrefixRegex, "").trim();

  return cleaned;
}

/**
 * Canonical archival Taal list (primary & classical rare taals).
 */
export const CANONICAL_TAALS = [
  "Tintaal",
  "Ektaal",
  "Jhaptaal",
  "Rupak",
  "Tilwada",
  "Ada Chautaal",
  "Jhoomra",
  "Chautaal",
  "Dhamar",
  "Deepchandi",
  "Keherwa",
  "Dadra",
  "Sawari",
  "Addha Taal",
  "Aditaal",
  "Teevra",
  "Sultaal",
  "Farodast",
  "Khemta",
  "Pashto",
  "Punjabi",
  "Dhumali",
  "Jat",
  "Vishnu Taal",
  "Rudra Taal",
  "Shattaal",
  "Matta Taal",
  "Gajajhampa",
  "Shikhar Taal",
  "Basant Taal",
] as const;

/**
 * Canonical dictionary mapping common spelling & OCR variants to standard archival spelling.
 */
export const CANONICAL_TAAL_MAP: Record<string, string> = {
  // Tintaal
  tintal: "Tintaal",
  teental: "Tintaal",
  teentaal: "Tintaal",
  "teen taal": "Tintaal",
  "tin taal": "Tintaal",
  tintaal: "Tintaal",
  trital: "Tintaal",
  tritaal: "Tintaal",
  teetaalaa: "Tintaal",
  titaala: "Tintaal",
  titala: "Tintaal",
  sitaala: "Tintaal",
  dheemaa: "Tintaal",
  "dheema tintal": "Tintaal",
  "dheema tintaal": "Tintaal",

  // Ektaal
  ektal: "Ektaal",
  "ek taal": "Ektaal",
  ektaal: "Ektaal",
  ikataalaa: "Ektaal",
  iktala: "Ektaal",
  jalada: "Ektaal",
  "jalda ekataanaa": "Ektaal",
  "jalad ektaal": "Ektaal",
  "jalad ektal": "Ektaal",

  // Jhaptaal
  jhaptal: "Jhaptaal",
  "jhap taal": "Jhaptaal",
  "jhapa taala": "Jhaptaal",
  jhapataanaa: "Jhaptaal",
  jhaptaal: "Jhaptaal",
  jhampaa: "Jhaptaal",
  jhampa: "Jhaptaal",

  // Rupak
  rupak: "Rupak",
  roopak: "Rupak",
  rudaka: "Rupak",
  roopataala: "Rupak",
  roopataalaa: "Rupak",
  "rupak taal": "Rupak",
  "roopak taal": "Rupak",

  // Tilwada
  tilwada: "Tilwada",
  tilvada: "Tilwada",
  "tilwada taal": "Tilwada",

  // Ada Chautaal
  "ada chautal": "Ada Chautaal",
  "ada chautala": "Ada Chautaal",
  "ada chautaal": "Ada Chautaal",
  "adha chautal": "Ada Chautaal",
  "adha chautala": "Ada Chautaal",
  "aadaa chautaal": "Ada Chautaal",
  adaadooree: "Ada Chautaal",
  aadaa: "Ada Chautaal",

  // Jhoomra
  jhoomraa: "Jhoomra",
  jhumra: "Jhoomra",
  jhumraa: "Jhoomra",
  jhoomra: "Jhoomra",

  // Chautaal
  chautal: "Chautaal",
  chautaal: "Chautaal",
  chautala: "Chautaal",
  chautalaa: "Chautaal",
  chartal: "Chautaal",
  chartaal: "Chautaal",

  // Dhamar (incl. Hori Taal in SRK)
  dhamar: "Dhamar",
  dhamaar: "Dhamar",
  "horee taala": "Dhamar",
  horee: "Dhamar",
  hori: "Dhamar",
  "hori taal": "Dhamar",
  "dhoree taala": "Dhamar",

  // Deepchandi
  deepchandi: "Deepchandi",
  dipchandi: "Deepchandi",
  deepachanda: "Deepchandi",
  "deepchandi taal": "Deepchandi",

  // Keherwa
  keherwa: "Keherwa",
  kaharwa: "Keherwa",
  kaharvaa: "Keherwa",
  kehervaa: "Keherwa",

  // Dadra
  dadra: "Dadra",
  daadraa: "Dadra",
  "dadra taal": "Dadra",

  // Sawari
  sawari: "Sawari",
  savaaree: "Sawari",
  savaara: "Sawari",
  savaagee: "Sawari",
  "sawari taal": "Sawari",
  "pancham sawari": "Sawari",

  // Addha Taal
  "addha taal": "Addha Taal",
  "adha taal": "Addha Taal",
  addha: "Addha Taal",
  "aadaa titaala": "Addha Taal",
  adhataalaa: "Addha Taal",
  adataalaa: "Addha Taal",
  adachchaa: "Addha Taal",
  "addha tintaal": "Addha Taal",

  // Aditaal
  aditaal: "Aditaal",
  adital: "Aditaal",
  aaditaala: "Aditaal",
  aditaala: "Aditaal",
  "adi taal": "Aditaal",

  // Teevra
  teevra: "Teevra",
  tivra: "Teevra",
  tevra: "Teevra",
  "teevra taal": "Teevra",
  "tivra taal": "Teevra",

  // Sultaal / Surfakta
  sultaal: "Sultaal",
  sultal: "Sultaal",
  sooltaal: "Sultaal",
  sooltal: "Sultaal",
  surfakta: "Sultaal",
  surphakta: "Sultaal",
  suraphaaktaa: "Sultaal",
  saraphaakataa: "Sultaal",
  sarapadadaa: "Sultaal",

  // Farodast
  farodast: "Farodast",
  farodasta: "Farodast",
  pharodasta: "Farodast",
  "pharodaasta taala": "Farodast",
  "paancha pharodasta": "Farodast",
  "panch farodast": "Farodast",
  "farodast taal": "Farodast",

  // Khemta
  khemta: "Khemta",
  khemataa: "Khemta",
  khammataa: "Khemta",
  khemmataa: "Khemta",
  khamaasaa: "Khemta",
  khamasaa: "Khemta",
  khasasaa: "Khemta",

  // Pashto
  pashto: "Pashto",
  pasto: "Pashto",
  "pashto taal": "Pashto",

  // Punjabi
  punjabi: "Punjabi",
  panjaabee: "Punjabi",
  "punjabi taal": "Punjabi",
  "punjabi tintaal": "Punjabi",
  sitarkhani: "Punjabi",

  // Dhumali
  dhumali: "Dhumali",
  dhumaalee: "Dhumali",

  // Jat
  jat: "Jat",
  jata: "Jat",
  "jat taal": "Jat",
  "jata phaarasee": "Jat",
  "jat phaarasee": "Jat",
  "jat farsi": "Jat",

  // Rare Classical Taals
  "vishnu taal": "Vishnu Taal",
  vishnutaala: "Vishnu Taal",
  "rudra taal": "Rudra Taal",
  rudrataala: "Rudra Taal",
  shattaal: "Shattaal",
  shattaala: "Shattaal",
  shatataala: "Shattaal",
  "shat taal": "Shattaal",
  "matta taal": "Matta Taal",
  mattataala: "Matta Taal",
  "matt taal": "Matta Taal",
  gajajhampa: "Gajajhampa",
  gajajhampaa: "Gajajhampa",
  gajjhampa: "Gajajhampa",
  "shikhar taal": "Shikhar Taal",
  shikharataala: "Shikhar Taal",
  "basant taal": "Basant Taal",
  "vasant taal": "Basant Taal",
  "vasanta taala": "Basant Taal",

  // Non-taal OCR leaks & unknown markers
  unknown: "unknown",
  "n/a": "unknown",
  none: "unknown",
  janggala: "unknown",
  janggalaa: "unknown",
  "jang\u200claa": "unknown",
  jaunapuree: "unknown",
  gaandhaaree: "unknown",
  jayatishree: "unknown",
  jayatitree: "unknown",
  jayatashree: "unknown",
  jagatashree: "unknown",
  saavanee: "unknown",
  bahaaduree: "unknown",
  laachaaree: "unknown",
  baravaa: "unknown",
  kalingga: "unknown",
  dhuna: "unknown",
  gazalaa: "unknown",
  thumaree: "unknown",
  mishra: "unknown",
  rakhataa: "unknown",
  tanva: "unknown",
  jhambhautee: "unknown",
  "haaleeyaa taala": "unknown",
};

/**
 * Normalizes a single taal token to its canonical archival spelling.
 */
export function normalizeSingleTaal(token: string): string {
  const cleaned = token
    .replace(/\u200c/g, "")
    .trim()
    .replace(/\s+/g, " ");
  if (!cleaned) return "";
  const lower = cleaned.toLowerCase();
  if (lower in CANONICAL_TAAL_MAP) {
    return CANONICAL_TAAL_MAP[lower];
  }
  const rawLower = token.trim().replace(/\s+/g, " ").toLowerCase();
  if (rawLower in CANONICAL_TAAL_MAP) {
    return CANONICAL_TAAL_MAP[rawLower];
  }
  return cleaned;
}

/**
 * Parses a comma- (or slash-/semicolon-) separated taal string into
 * deduplicated canonical taal names (filtering out "unknown" when real taals exist).
 */
export function parseTaalList(val: string | null | undefined): string[] {
  if (!val) return [];
  const trimmed = val.trim();
  if (!trimmed) return [];

  // Preserve "N/A" as a single unknown token rather than splitting N and A
  if (trimmed.toLowerCase() === "n/a") return [];

  const parts = trimmed
    .split(/[,;/&]+/)
    .map(normalizeSingleTaal)
    .filter(Boolean);

  const seen = new Set<string>();
  const unique: string[] = [];
  for (const part of parts) {
    if (part.toLowerCase() === "unknown") continue;
    const key = part.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(part);
    }
  }
  return unique;
}

/**
 * Normalizes a taal string (single or comma-separated multi-taal) to canonical
 * comma-separated archival spelling:
 * E.g., "Tintal, Ektal" -> "Tintaal, Ektaal", "Jhaptal / Roopak" -> "Jhaptaal, Rupak"
 */
export function normalizeTaal(val: string | null | undefined): string {
  if (!val) return "Tintaal";
  const trimmed = val.trim();
  if (!trimmed) return "Tintaal";
  const lower = trimmed.toLowerCase();
  if (lower === "unknown" || lower === "n/a" || lower === "none") {
    return "unknown";
  }
  const list = parseTaalList(trimmed);
  if (list.length === 0) {
    return "unknown";
  }
  return list.join(", ");
}

/**
 * Checks whether a bandish's (possibly comma-separated) taal string matches a
 * selected canonical taal filter value.
 */
export function taalMatchesFilter(
  bandishTaal: string | null | undefined,
  filterValue: string
): boolean {
  const target = normalizeSingleTaal(filterValue).toLowerCase();
  if (!target) return false;
  return parseTaalList(bandishTaal).some((t) => t.toLowerCase() === target);
}

