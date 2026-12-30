/**
 * Deterministic Hindustani / Braj Bhasha Devanagari -> English phonetic transliterator,
 * title builder, and dual-OCR word diff utility.
 *
 * Kept algorithmically in sync with `bandish_files/pipeline/transliterate.py`.
 */

const INDEPENDENT_VOWELS: Record<string, string> = {
  "अ": "a",
  "आ": "aa",
  "इ": "i",
  "ई": "ee",
  "उ": "u",
  "ऊ": "oo",
  "ऋ": "Ri",
  "ॠ": "Ree",
  "ए": "e",
  "ऐ": "ai",
  "ओ": "o",
  "औ": "au",
  "ऑ": "o",
  "ऍ": "e",
  "ॐ": "om",
};

const MATRAS: Record<string, string> = {
  "\u093e": "aa", // ा
  "\u093f": "i",  // ि
  "\u0940": "ee", // ी
  "\u0941": "u",  // ु
  "\u0942": "oo", // ू
  "\u0943": "Ri", // ृ
  "\u0944": "Ree",// ॄ
  "\u0947": "e",  // े
  "\u0948": "ai", // ै
  "\u094b": "o",  // ो
  "\u094c": "au", // ौ
  "\u0945": "e",  // ॅ
  "\u0949": "o",  // ॉ
};

const CONSONANTS: Record<string, string> = {
  "क": "k",
  "ख": "kh",
  "ग": "g",
  "घ": "gh",
  "ङ": "ng",
  "च": "ch",
  "छ": "chh",
  "ज": "j",
  "झ": "jh",
  "ञ": "ny",
  // Retroflex stops & nasal (CAPITAL = Retroflex)
  "ट": "T",
  "ठ": "Th",
  "ड": "D",
  "ढ": "Dh",
  "ण": "N",
  // Dental stops & nasal (lowercase)
  "त": "t",
  "थ": "th",
  "द": "d",
  "ध": "dh",
  "न": "n",
  "ऩ": "n",
  // Labials
  "प": "p",
  "फ": "ph",
  "ब": "b",
  "भ": "bh",
  "म": "m",
  // Semivowels, liquids & retroflex lateral
  "य": "y",
  "र": "r",
  "ऱ": "r",
  "ल": "l",
  "ळ": "L",
  "व": "v",
  // Sibilants (palatal sh, retroflex Sh, dental s) & aspirate
  "श": "sh",
  "ष": "Sh",
  "स": "s",
  "ह": "h",
  // Precomposed nukta consonants (retroflex flaps ड़=R, ढ़=Rh)
  "क़": "q",
  "ख़": "kh",
  "ग़": "gh",
  "ज़": "z",
  "ड़": "R",
  "ढ़": "Rh",
  "फ़": "f",
  "य़": "y",
};

const NUKTA_MAP: Record<string, string> = {
  "क": "q",
  "ख": "kh",
  "ग": "gh",
  "ज": "z",
  "ड": "R",
  "ढ": "Rh",
  "फ": "f",
  "य": "y",
};

const HALANT = "\u094d";
const NUKTA = "\u093c";
const ANUSVARA = "\u0902";
const CHANDRABINDU = "\u0901";
const VISARGA = "\u0903";
const AVAGRAHA = "\u093d";

const LABIAL_CONSONANTS = new Set(["प", "फ", "ब", "भ", "म"]);
const RETROFLEX_CONSONANTS = new Set(["ट", "ठ", "ड", "ढ", "ण", "ड़", "ढ़"]);
const VELAR_STOPS = new Set(["क", "ख", "ग", "घ"]);
const PALATAL_STOPS = new Set(["च", "छ", "ज", "झ"]);
const DEVANAGARI_DIGITS: Record<string, string> = {
  "०": "0",
  "१": "1",
  "२": "2",
  "३": "3",
  "४": "4",
  "५": "5",
  "६": "6",
  "७": "7",
  "८": "8",
  "९": "9",
};

function isConsonant(ch: string): boolean {
  return ch in CONSONANTS;
}

function isMatra(ch: string): boolean {
  return ch in MATRAS;
}

/**
 * Cleans structural labels and verse numerals (e.g. `स्थायी:`, `अंतरा:`, `॥१॥`)
 * and automatically applies standard Devanagari bandish bar punctuation:
 * - Single danda (`।`) on the final line of Sthayi and any non-final stanzas.
 * - Double danda (`॥`) on the final line of Antara / the final stanza.
 * - No mid-stanza trailing bars.
 */
export function cleanDevanagariLyrics(raw: string): string {
  if (!raw) return "";

  const normalized = raw
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    // Repair malformed OCR/PDF Devanagari matra & nukta sequences
    .replace(/([क-हक़-य़])\s+([\u093e-\u094c])/gu, "$1$2")
    .replace(/([क़-य़])\u093c+/gu, "$1")
    .replace(/\u093c{2,}/gu, "\u093c")
    .replace(/\u093e\u0947|\u0947\u093e/gu, "\u094b") // ाे / ेा -> ो
    .replace(/\u093e\u0948|\u0948\u093e/gu, "\u094c") // ाै / ैा -> ौ
    .replace(/\u093e{2,}/gu, "\u093e")               // ाा -> ा
    .replace(/\u0942\u0945/gu, "\u0942\u0901")       // ूॅ -> ूँ
    .replace(/([\u093e-\u094c])[\u093e-\u094c]+/gu, "$1") // collapse remaining double matras
    .replace(/([अ-औ])[\u093e-\u094c]+/gu, "$1");     // drop orphaned matra after independent vowel
  const rawStanzas = normalized.split(/\n\s*\n/);
  const cleanedStanzas: string[][] = [];

  for (const rawStanza of rawStanzas) {
    const rawLines = rawStanza.split("\n");
    const lines: string[] = [];

    for (const line of rawLines) {
      let s = line.trim();
      // Strip standalone structural section labels (e.g. `स्थायी:`, `अन्तरा १`, or lone `स्थायी`)
      s = s.replace(/^(स्थायी|स्थाई|अन्तरा|अंतरा|संचारी|आभोग)(?:\s*[:ः\-–—]\s*|\s+[०-९0-9]+\s*[:ः.\-–—]?\s*|\s*$)/u, "");
      // Strip embedded verse numbers like ॥१॥, ॥ 1 ॥, |1|
      s = s.replace(/[।॥|]+\s*[०-९0-9]+\s*[।॥|]+/gu, "");
      // Replace internal dandas/pipes with comma/space
      s = s.replace(/\s*[।॥]+\s*(?!$)/gu, ", ");
      // Strip trailing dandas or pipes on all lines before canonical placement
      s = s.replace(/\s*[।॥|]+\s*$/gu, "");
      // Collapse spaces and normalize spaces before commas
      s = s.replace(/[ \t]+/g, " ").replace(/\s+,/g, ",").trim();
      if (s) lines.push(s);
    }

    if (lines.length > 0) {
      cleanedStanzas.push(lines);
    }
  }

  if (cleanedStanzas.length === 0) return "";
  if (cleanedStanzas.length < 2) {
    return cleanedStanzas[0].join("\n").trim();
  }

  const lastStanzaIdx = cleanedStanzas.length - 1;
  return cleanedStanzas
    .map((lines, sIdx) => {
      const bar = sIdx < lastStanzaIdx ? "।" : "॥";
      const lastLineIdx = lines.length - 1;
      lines[lastLineIdx] = lines[lastLineIdx].replace(/[,.;:\s।॥|]+$/gu, "").trim() + bar;
      return lines.join("\n");
    })
    .join("\n\n")
    .trim();
}

function transliterateWord(word: string): string {
  const chars = Array.from(word);
  const n = chars.length;

  // Build syllable/phoneme tokens for vocal-friendly full-syllable Hindustani transliteration
  interface Token {
    kind: "consonant" | "vowel" | "other";
    text: string;
    hasExplicitVowel: boolean;
    isConjunctEnd: boolean;
    followedByHalant: boolean;
    rawConsonant?: string;
    isCombiningMarker?: boolean;
  }

  const tokens: Token[] = [];
  let i = 0;

  while (i < n) {
    const ch = chars[i];

    // Special conjuncts: क्ष, ज्ञ, श्र
    if (ch === "क" && i + 2 < n && chars[i + 1] === HALANT && chars[i + 2] === "ष") {
      i += 3;
      const base = "kSh";
      if (i < n && chars[i] === HALANT) {
        tokens.push({ kind: "consonant", text: base, hasExplicitVowel: true, isConjunctEnd: true, followedByHalant: true, rawConsonant: "ष" });
        i += 1;
      } else if (i < n && isMatra(chars[i])) {
        tokens.push({ kind: "consonant", text: base + MATRAS[chars[i]], hasExplicitVowel: true, isConjunctEnd: true, followedByHalant: false, rawConsonant: "ष" });
        i += 1;
      } else {
        tokens.push({ kind: "consonant", text: base, hasExplicitVowel: false, isConjunctEnd: true, followedByHalant: false, rawConsonant: "ष" });
      }
      continue;
    }

    if (ch === "ज" && i + 2 < n && chars[i + 1] === HALANT && chars[i + 2] === "ञ") {
      i += 3;
      if (i < n && chars[i] === HALANT) {
        tokens.push({ kind: "consonant", text: "gy", hasExplicitVowel: true, isConjunctEnd: true, followedByHalant: true, rawConsonant: "ञ" });
        i += 1;
      } else if (i < n && isMatra(chars[i])) {
        tokens.push({ kind: "consonant", text: "gy" + MATRAS[chars[i]], hasExplicitVowel: true, isConjunctEnd: true, followedByHalant: false, rawConsonant: "ञ" });
        i += 1;
      } else {
        tokens.push({ kind: "consonant", text: "gy", hasExplicitVowel: false, isConjunctEnd: true, followedByHalant: false, rawConsonant: "ञ" });
      }
      continue;
    }

    if (ch === "श" && i + 2 < n && chars[i + 1] === HALANT && chars[i + 2] === "र") {
      i += 3;
      const base = "shr";
      if (i < n && chars[i] === HALANT) {
        tokens.push({ kind: "consonant", text: base, hasExplicitVowel: true, isConjunctEnd: true, followedByHalant: true, rawConsonant: "र" });
        i += 1;
      } else if (i < n && isMatra(chars[i])) {
        tokens.push({ kind: "consonant", text: base + MATRAS[chars[i]], hasExplicitVowel: true, isConjunctEnd: true, followedByHalant: false, rawConsonant: "र" });
        i += 1;
      } else {
        tokens.push({ kind: "consonant", text: base, hasExplicitVowel: false, isConjunctEnd: true, followedByHalant: false, rawConsonant: "र" });
      }
      continue;
    }

    // Homorganic nasal conjuncts: ङ् before velars -> n (अङ्ग -> ang), ञ् before palatals -> n (पञ्चम -> pancham)
    if (
      ch === "ङ" &&
      i + 2 < n &&
      chars[i + 1] === HALANT &&
      VELAR_STOPS.has(chars[i + 2])
    ) {
      tokens.push({
        kind: "consonant",
        text: "n",
        hasExplicitVowel: true,
        isConjunctEnd: false,
        followedByHalant: true,
        rawConsonant: ch,
      });
      i += 2;
      continue;
    }

    if (
      ch === "ञ" &&
      i + 2 < n &&
      chars[i + 1] === HALANT &&
      PALATAL_STOPS.has(chars[i + 2])
    ) {
      tokens.push({
        kind: "consonant",
        text: "n",
        hasExplicitVowel: true,
        isConjunctEnd: false,
        followedByHalant: true,
        rawConsonant: ch,
      });
      i += 2;
      continue;
    }

    if (isConsonant(ch)) {
      const prevWasHalant = tokens.length > 0 && tokens[tokens.length - 1].followedByHalant;
      let base = CONSONANTS[ch];
      i += 1;

      // Handle one or more combining nuktas (including redundant nukta after precomposed nukta consonants)
      while (i < n && chars[i] === NUKTA) {
        base = NUKTA_MAP[ch] || base;
        i += 1;
      }

      if (i < n && chars[i] === HALANT) {
        tokens.push({
          kind: "consonant",
          text: base,
          hasExplicitVowel: true,
          isConjunctEnd: false,
          followedByHalant: true,
          rawConsonant: ch,
        });
        i += 1;
      } else if (i < n && isMatra(chars[i])) {
        tokens.push({
          kind: "consonant",
          text: base + MATRAS[chars[i]],
          hasExplicitVowel: true,
          isConjunctEnd: prevWasHalant,
          followedByHalant: false,
          rawConsonant: ch,
        });
        i += 1;
      } else {
        tokens.push({
          kind: "consonant",
          text: base,
          hasExplicitVowel: false,
          isConjunctEnd: prevWasHalant,
          followedByHalant: false,
          rawConsonant: ch,
        });
      }
      continue;
    }

    if (ch in INDEPENDENT_VOWELS) {
      tokens.push({
        kind: "vowel",
        text: INDEPENDENT_VOWELS[ch],
        hasExplicitVowel: true,
        isConjunctEnd: false,
        followedByHalant: false,
      });
      i += 1;
      continue;
    }

    if (ch === ANUSVARA) {
      // Look ahead past trailing dandas / joiners to accurately detect word-final anusvara (e.g. शरणं॥)
      let j = i + 1;
      while (
        j < n &&
        (chars[j] === "।" ||
          chars[j] === "॥" ||
          chars[j] === NUKTA ||
          chars[j] === "\u200c" ||
          chars[j] === "\u200d")
      ) {
        j += 1;
      }
      const nextCh = j < n ? chars[j] : "";
      const isWordFinalAnusvara = !nextCh || !/[\u0904-\u0939\u0958-\u0961]/.test(nextCh);
      const prevTok = tokens.length > 0 ? tokens[tokens.length - 1] : null;
      const afterInherentA =
        Boolean(prevTok) &&
        ((prevTok!.kind === "consonant" && !prevTok!.hasExplicitVowel && !prevTok!.followedByHalant) ||
          (prevTok!.kind === "vowel" && prevTok!.text === "a"));
      const isSanskritKim =
        isWordFinalAnusvara &&
        tokens.length === 1 &&
        prevTok?.kind === "consonant" &&
        prevTok.rawConsonant === "क" &&
        prevTok.text === "ki";

      let nasal: string;
      if (isWordFinalAnusvara && (afterInherentA || isSanskritKim)) {
        // Word-final anusvara after inherent short 'a' (Sanskrit/Persian -am: शरणं, स्वयं, अहं, दिल्बरं)
        // or standalone Sanskrit किं (kim) resolves to 'm'; matra-final Hindi/Braj anusvara stays 'n'.
        nasal = "m";
      } else if (LABIAL_CONSONANTS.has(nextCh)) {
        nasal = "m";
      } else if (RETROFLEX_CONSONANTS.has(nextCh)) {
        nasal = "N";
      } else {
        nasal = "n";
      }

      tokens.push({
        kind: "other",
        text: nasal,
        hasExplicitVowel: true,
        isConjunctEnd: false,
        followedByHalant: false,
        isCombiningMarker: true,
      });
      i += 1;
      continue;
    }

    if (ch === CHANDRABINDU) {
      const nextCh = i + 1 < n ? chars[i + 1] : "";
      const nasal = RETROFLEX_CONSONANTS.has(nextCh) ? "N" : "n";
      tokens.push({
        kind: "other",
        text: nasal,
        hasExplicitVowel: true,
        isConjunctEnd: false,
        followedByHalant: false,
        isCombiningMarker: true,
      });
      i += 1;
      continue;
    }

    if (ch === VISARGA) {
      tokens.push({
        kind: "other",
        text: "h",
        hasExplicitVowel: true,
        isConjunctEnd: false,
        followedByHalant: false,
        isCombiningMarker: true,
      });
      i += 1;
      continue;
    }

    if (ch === AVAGRAHA) {
      i += 1;
      continue;
    }

    if (ch in DEVANAGARI_DIGITS) {
      tokens.push({ kind: "other", text: DEVANAGARI_DIGITS[ch], hasExplicitVowel: true, isConjunctEnd: false, followedByHalant: false });
      i += 1;
      continue;
    }

    if (ch === "।" || ch === "॥") {
      i += 1;
      continue;
    }

    // Never leak orphaned Devanagari combining marks, matras, halants, nuktas,
    // or Vedic/svara accents (e.g. ॑) into English transliteration.
    if (/[\u0900-\u0903\u093a-\u094f\u0951-\u0957\u0962-\u0963\u200c\u200d]/.test(ch)) {
      i += 1;
      continue;
    }

    tokens.push({ kind: "other", text: ch, hasExplicitVowel: true, isConjunctEnd: false, followedByHalant: false });
    i += 1;
  }

  // Bandish Wiki Vocal-Syllable Schwa Rule (Option B — Full Medial Syllable Preservation):
  // - All medial bare consonants retain their inherent `a` so sung Braj/Hindi/Sanskrit
  //   syllables align cleanly with taal matras (e.g. बदरिया -> badariyaa, सावनकी -> saavanakee,
  //   उमगे -> umage, जियरा -> jiyaraa, जयती -> jayatee).
  // - Only the word-final bare consonant drops its trailing `a`, except on single-consonant
  //   words (न -> na), syllables followed by visarga/anusvara/chandrabindu (नमः -> namah),
  //   and final semivowel/nasal/liquid consonant clusters (कृष्ण -> kRiShNa, सत्य -> satya,
  //   चन्द्र -> chandra, भस्म -> bhasma, यज्ञ -> yagya, मिश्र -> mishra).
  const KEEP_FINAL_CLUSTER_CHARS = new Set(["य", "र", "ल", "व", "न", "ण", "ञ", "म", "ह"]);
  const phonemeIndices: number[] = [];
  for (let idx = 0; idx < tokens.length; idx++) {
    if (tokens[idx].kind === "consonant" || tokens[idx].kind === "vowel") {
      phonemeIndices.push(idx);
    }
  }

  const keepSchwa = new Array<boolean>(tokens.length).fill(true);

  if (phonemeIndices.length > 0) {
    const lastP = phonemeIndices.length - 1;
    const lastIdx = phonemeIndices[lastP];
    const lastTok = tokens[lastIdx];

    if (lastTok.kind === "consonant" && !lastTok.hasExplicitVowel && !lastTok.followedByHalant) {
      const nextTok = lastIdx + 1 < tokens.length ? tokens[lastIdx + 1] : null;
      const followedByMarker = Boolean(nextTok?.isCombiningMarker);
      const isSingleSyllableWord = phonemeIndices.length === 1;
      const keepClusterFinalA =
        lastTok.isConjunctEnd &&
        Boolean(lastTok.rawConsonant) &&
        KEEP_FINAL_CLUSTER_CHARS.has(lastTok.rawConsonant!);
      const keepPriyaFinalA =
        lastTok.rawConsonant === "य" &&
        lastP >= 2 &&
        Boolean(tokens[phonemeIndices[lastP - 1]]?.isConjunctEnd);

      keepSchwa[lastIdx] =
        isSingleSyllableWord || followedByMarker || keepClusterFinalA || keepPriyaFinalA;
    }
  }

  let out = "";
  for (let idx = 0; idx < tokens.length; idx++) {
    const t = tokens[idx];
    if (t.kind !== "consonant" || t.hasExplicitVowel) {
      out += t.text;
      continue;
    }
    out += keepSchwa[idx] ? t.text + "a" : t.text;
  }

  return out;
}

/**
 * Deterministically transliterates Devanagari bandish lyrics into Bandish Wiki
 * phonetic English (Capital = Retroflex, full vocal syllables), preserving stanza
 * and line breaks.
 */
export function transliterateDevanagari(devanagariText: string): string {
  if (!devanagariText) return "";

  const cleaned = cleanDevanagariLyrics(devanagariText);
  const lines = cleaned.split("\n");

  const outLines = lines.map((line) => {
    if (!line.trim()) return "";
    // Split preserving punctuation tokens like commas and hyphens
    const parts = line.split(/(\s+|[,;:!?"'()\-–—])/);
    const converted = parts
      .map((part) => {
        if (!part || /^[\s,;:!?"'()\-–—]+$/.test(part)) return part;
        if (/[\u0900-\u097F]/.test(part)) {
          return transliterateWord(part);
        }
        return part.toLowerCase();
      })
      .join("");

    return converted
      .replace(/[ \t]+/g, " ")
      .replace(/\s+,/g, ",")
      .trim();
  });

  return outLines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/**
 * Derives a clean standard Title Case bandish title from the first 4-5 words
 * of the transliterated Sthayi (normalizing mid-word retroflex capitals so display
 * titles stay clean while lyrics preserve exact retroflex notation).
 */
export function deriveTitleFromDevanagari(devanagariLyrics: string, maxWords = 5): string {
  const eng = transliterateDevanagari(devanagariLyrics);
  const firstLine = eng
    .split("\n")
    .map((l) => l.trim())
    .find((l) => l.length > 0);
  if (!firstLine) return "";

  const words = firstLine
    .replace(/[,;:!?"'()]/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, maxWords);

  return words
    .map((w) => (w.length > 0 ? w[0].toUpperCase() + w.slice(1).toLowerCase() : ""))
    .join(" ");
}

export interface DiffChunk {
  type: "equal" | "diff";
  textA: string;
  textB: string;
}

/**
 * Computes a word-level alignment between OCR Pass A and OCR Pass B using LCS
 * so the reviewer's eyes immediately snap to every syllable where the two models disagreed.
 */
export function computeWordDiff(passA: string, passB: string): DiffChunk[] {
  const wordsA = (passA || "").trim().split(/\s+/).filter(Boolean);
  const wordsB = (passB || "").trim().split(/\s+/).filter(Boolean);

  if (wordsA.length === 0 && wordsB.length === 0) return [];
  if (wordsB.length === 0) {
    return [{ type: "equal", textA: wordsA.join(" "), textB: "" }];
  }

  const m = wordsA.length;
  const n = wordsB.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));

  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (wordsA[i] === wordsB[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const chunks: DiffChunk[] = [];
  let i = 0;
  let j = 0;

  while (i < m || j < n) {
    if (i < m && j < n && wordsA[i] === wordsB[j]) {
      const last = chunks[chunks.length - 1];
      if (last && last.type === "equal") {
        last.textA += " " + wordsA[i];
        last.textB += " " + wordsB[j];
      } else {
        chunks.push({ type: "equal", textA: wordsA[i], textB: wordsB[j] });
      }
      i++;
      j++;
    } else {
      const diffA: string[] = [];
      const diffB: string[] = [];
      while (i < m || j < n) {
        if (i < m && j < n && wordsA[i] === wordsB[j]) break;
        if (i < m && (j >= n || dp[i + 1][j] >= dp[i][j + 1])) {
          diffA.push(wordsA[i]);
          i++;
        } else if (j < n) {
          diffB.push(wordsB[j]);
          j++;
        }
      }
      chunks.push({
        type: "diff",
        textA: diffA.join(" "),
        textB: diffB.join(" "),
      });
    }
  }

  return chunks;
}
