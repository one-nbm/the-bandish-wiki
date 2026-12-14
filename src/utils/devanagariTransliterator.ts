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
  "ऋ": "ri",
  "ॠ": "ree",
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
  "\u0943": "ri", // ृ
  "\u0944": "ree",// ॄ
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
  "ट": "t",
  "ठ": "th",
  "ड": "d",
  "ढ": "dh",
  "ण": "n",
  "त": "t",
  "थ": "th",
  "द": "d",
  "ध": "dh",
  "न": "n",
  "ऩ": "n",
  "प": "p",
  "फ": "ph",
  "ब": "b",
  "भ": "bh",
  "म": "m",
  "य": "y",
  "र": "r",
  "ऱ": "r",
  "ल": "l",
  "ळ": "l",
  "व": "v",
  "श": "sh",
  "ष": "sh",
  "स": "s",
  "ह": "h",
  // Precomposed nukta consonants
  "क़": "q",
  "ख़": "kh",
  "ग़": "gh",
  "ज़": "z",
  "ड़": "d",
  "ढ़": "dh",
  "फ़": "f",
  "य़": "y",
};

const NUKTA_MAP: Record<string, string> = {
  "क": "q",
  "ख": "kh",
  "ग": "gh",
  "ज": "z",
  "ड": "d",
  "ढ": "dh",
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

  // Build syllable/phoneme tokens to apply Hindi/Braj schwa deletion cleanly
  interface Token {
    kind: "consonant" | "vowel" | "other";
    text: string;
    hasExplicitVowel: boolean;
    isConjunctEnd: boolean;
    followedByHalant: boolean;
    rawConsonant?: string;
  }

  const tokens: Token[] = [];
  let i = 0;

  while (i < n) {
    const ch = chars[i];

    // Special conjuncts: क्ष, ज्ञ, श्र
    if (ch === "क" && i + 2 < n && chars[i + 1] === HALANT && chars[i + 2] === "ष") {
      i += 3;
      const base = "ksh";
      if (i < n && chars[i] === HALANT) {
        tokens.push({ kind: "consonant", text: base, hasExplicitVowel: true, isConjunctEnd: true, followedByHalant: true });
        i += 1;
      } else if (i < n && isMatra(chars[i])) {
        tokens.push({ kind: "consonant", text: base + MATRAS[chars[i]], hasExplicitVowel: true, isConjunctEnd: true, followedByHalant: false });
        i += 1;
      } else {
        tokens.push({ kind: "consonant", text: base, hasExplicitVowel: false, isConjunctEnd: true, followedByHalant: false });
      }
      continue;
    }

    if (ch === "ज" && i + 2 < n && chars[i + 1] === HALANT && chars[i + 2] === "ञ") {
      i += 3;
      const base = "gya";
      if (i < n && chars[i] === HALANT) {
        tokens.push({ kind: "consonant", text: "gy", hasExplicitVowel: true, isConjunctEnd: true, followedByHalant: true });
        i += 1;
      } else if (i < n && isMatra(chars[i])) {
        tokens.push({ kind: "consonant", text: "gy" + MATRAS[chars[i]], hasExplicitVowel: true, isConjunctEnd: true, followedByHalant: false });
        i += 1;
      } else {
        tokens.push({ kind: "consonant", text: base, hasExplicitVowel: true, isConjunctEnd: true, followedByHalant: false });
      }
      continue;
    }

    if (ch === "श" && i + 2 < n && chars[i + 1] === HALANT && chars[i + 2] === "र") {
      i += 3;
      const base = "shr";
      if (i < n && chars[i] === HALANT) {
        tokens.push({ kind: "consonant", text: base, hasExplicitVowel: true, isConjunctEnd: true, followedByHalant: true });
        i += 1;
      } else if (i < n && isMatra(chars[i])) {
        tokens.push({ kind: "consonant", text: base + MATRAS[chars[i]], hasExplicitVowel: true, isConjunctEnd: true, followedByHalant: false });
        i += 1;
      } else {
        tokens.push({ kind: "consonant", text: base, hasExplicitVowel: false, isConjunctEnd: true, followedByHalant: false });
      }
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
      const nextCh = i + 1 < n ? chars[i + 1] : "";
      const nasal = LABIAL_CONSONANTS.has(nextCh) ? "m" : "n";
      tokens.push({ kind: "other", text: nasal, hasExplicitVowel: true, isConjunctEnd: false, followedByHalant: false });
      i += 1;
      continue;
    }

    if (ch === CHANDRABINDU) {
      tokens.push({ kind: "other", text: "n", hasExplicitVowel: true, isConjunctEnd: false, followedByHalant: false });
      i += 1;
      continue;
    }

    if (ch === VISARGA) {
      tokens.push({ kind: "other", text: "h", hasExplicitVowel: true, isConjunctEnd: false, followedByHalant: false });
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

  // Improved SwarGanga-style Hindustani / Braj schwa deletion:
  // Uses unambiguous vowel quantities (aa/ee/oo vs a/i/u) with natural Hindi
  // final & medial open-syllable schwa deletion, keeping final `a` on
  // single-consonant particles and semivowel/nasal consonant clusters (satya, krishna).
  const KEEP_FINAL_CLUSTER_CHARS = new Set(["य", "र", "ल", "व", "न", "ण"]);
  const phonemeIndices: number[] = [];
  for (let idx = 0; idx < tokens.length; idx++) {
    if (tokens[idx].kind === "consonant" || tokens[idx].kind === "vowel") {
      phonemeIndices.push(idx);
    }
  }

  const keepSchwa = new Array<boolean>(tokens.length).fill(true);
  let nextHasSoundedVowel = false;

  for (let p = phonemeIndices.length - 1; p >= 0; p--) {
    const idx = phonemeIndices[p];
    const tok = tokens[idx];

    if (tok.kind === "vowel") {
      nextHasSoundedVowel = true;
      continue;
    }

    if (tok.followedByHalant) {
      // Halant-joined consonant contributes no vowel; nextHasSoundedVowel stays as-is
      continue;
    }

    if (tok.hasExplicitVowel) {
      nextHasSoundedVowel = true;
      continue;
    }

    // Bare consonant without halant or matra
    if (p === phonemeIndices.length - 1) {
      // Word-final bare consonant: keep `a` only for 1-consonant words or
      // semivowel/nasal clusters (e.g. सत्य -> satya, कृष्ण -> krishna, चन्द्र -> chandra)
      const isSingleSyllableWord = phonemeIndices.length === 1;
      const keepClusterFinalA =
        tok.isConjunctEnd && tok.rawConsonant && KEEP_FINAL_CLUSTER_CHARS.has(tok.rawConsonant);
      const keepPriyaFinalA =
        tok.rawConsonant === "य" && p >= 2 && Boolean(tokens[phonemeIndices[p - 1]]?.isConjunctEnd);
      keepSchwa[idx] = isSingleSyllableWord || Boolean(keepClusterFinalA) || keepPriyaFinalA;
      nextHasSoundedVowel = keepSchwa[idx];
      continue;
    }

    if (p === 0) {
      // Never delete initial consonant's inherent `a`
      keepSchwa[idx] = true;
      nextHasSoundedVowel = true;
      continue;
    }

    const prevToken = tokens[idx - 1];
    const prevWasNasalOrVisarga =
      prevToken?.kind === "other" && (prevToken.text === "n" || prevToken.text === "m" || prevToken.text === "h");
    const prevPhonemeTok = tokens[phonemeIndices[p - 1]];
    const prevWasClusterOrHalant =
      tok.isConjunctEnd || Boolean(prevPhonemeTok?.followedByHalant);

    // Medial bare consonant drops `a` when followed by a sounded vowel and preceded
    // by a sounded syllable (without forming 3-consonant clusters after halant/anusvara).
    if (nextHasSoundedVowel && !prevWasNasalOrVisarga && !prevWasClusterOrHalant) {
      keepSchwa[idx] = false;
      nextHasSoundedVowel = false;
    } else {
      keepSchwa[idx] = true;
      nextHasSoundedVowel = true;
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
 * Deterministically transliterates Devanagari bandish lyrics into clean lowercase
 * Hindustani English phonetic text, preserving stanza and line breaks.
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
      .trim()
      .toLowerCase();
  });

  return outLines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/**
 * Derives a clean English Title Case bandish title from the first 4-5 words
 * of the transliterated Sthayi.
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
    .map((w) => (w.length > 0 ? w[0].toUpperCase() + w.slice(1) : ""))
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
