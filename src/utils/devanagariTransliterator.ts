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
 * while preserving exact Devanagari words, matras, and stanza line breaks.
 */
export function cleanDevanagariLyrics(raw: string): string {
  if (!raw) return "";

  const normalized = raw.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lines = normalized.split("\n");
  const cleanedLines: string[] = [];

  for (const line of lines) {
    let s = line.trim();
    // Strip structural section prefixes on lines if present
    s = s.replace(/^(स्थायी|स्थाई|अन्तरा|अंतरा|संचारी|आभोग)\s*[:ः\-–—]?\s*/u, "");
    // Strip trailing verse numbers like ॥१॥, ॥ 1 ॥, |1|
    s = s.replace(/[।॥]+\s*[०-९0-9]+\s*[।॥]+/gu, "");
    // Strip lone dandas at end of lines for cleaner bandish display, keep commas
    s = s.replace(/\s*[।॥]+\s*$/gu, "");
    // Replace internal dandas with comma/space
    s = s.replace(/\s*[।॥]+\s*/gu, ", ");
    // Normalize whitespace
    s = s.replace(/[ \t]+/g, " ").trim();
    cleanedLines.push(s);
  }

  // Collapse 3+ consecutive newlines into stanza separator \n\n
  return cleanedLines
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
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

      // Handle combining nukta
      if (i < n && chars[i] === NUKTA) {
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

    tokens.push({ kind: "other", text: ch, hasExplicitVowel: true, isConjunctEnd: false, followedByHalant: false });
    i += 1;
  }

  // Count letter tokens to distinguish monosyllables (like न -> "na")
  const letterCount = tokens.filter((t) => t.kind === "consonant" || t.kind === "vowel").length;

  let out = "";
  for (let idx = 0; idx < tokens.length; idx++) {
    const t = tokens[idx];
    if (t.kind !== "consonant" || t.hasExplicitVowel) {
      out += t.text;
      continue;
    }

    // Decide whether to emit the inherent schwa "a"
    const isLastLetter =
      idx === tokens.length - 1 ||
      tokens.slice(idx + 1).every((nextTok) => nextTok.kind === "other" && !/[a-z]/i.test(nextTok.text));

    if (letterCount === 1) {
      // Single consonant word (e.g. न -> na) keeps its schwa
      out += t.text + "a";
    } else if (isLastLetter) {
      // Drop final schwa UNLESS after a conjunct (e.g. कृष्ण -> krishna, भक्त -> bhakta)
      // or final य after i/ee (e.g. प्रिय -> priya)
      const prev = idx > 0 ? tokens[idx - 1] : null;
      const keepFinalSchwa =
        t.isConjunctEnd ||
        (t.rawConsonant === "य" && prev && (prev.text.endsWith("i") || prev.text.endsWith("ee")));
      out += keepFinalSchwa ? t.text + "a" : t.text;
    } else {
      // Medial schwa: drop if preceded by a vowel-bearing syllable and followed by a consonant with explicit vowel
      // (standard Hindi syncope, e.g. कमल -> kamal, सजना -> sajnaa, समझत -> samjhat)
      const next = idx + 1 < tokens.length ? tokens[idx + 1] : null;
      const prev = idx > 0 ? tokens[idx - 1] : null;
      const canSyncopate =
        idx >= 1 &&
        prev !== null &&
        prev.kind !== "other" &&
        !t.isConjunctEnd &&
        next !== null &&
        next.kind === "consonant" &&
        next.hasExplicitVowel &&
        !next.followedByHalant &&
        idx + 1 === tokens.length - 1;

      out += canSyncopate ? t.text : t.text + "a";
    }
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
