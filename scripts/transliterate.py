"""
Deterministic Hindustani / Braj Bhasha Devanagari -> English phonetic transliterator.

Uses a keyboard-friendly ASCII system designed for vocalists:
- Full medial vocal syllables (preserves inner `a`, drops silent word-final `a`)
- CAPITAL letters mark retroflex consonants (`T, Th, D, Dh, R, Rh, N, Sh, L`)
  and vocalic `Ri` / `Ree` (`ऋ` / `ॠ`), keeping lowercase for dentals and
  doubled long vowels (`aa, ee, oo`).

Algorithmically synced with `src/utils/devanagariTransliterator.ts`
and `bandish_files/pipeline/transliterate.py`.
"""

import re
from typing import Dict, List

INDEPENDENT_VOWELS: Dict[str, str] = {
    "अ": "a", "आ": "aa", "इ": "i", "ई": "ee", "उ": "u", "ऊ": "oo",
    "ऋ": "Ri", "ॠ": "Ree", "ए": "e", "ऐ": "ai", "ओ": "o", "औ": "au",
    "ऑ": "o", "ऍ": "e", "ॐ": "om",
}

MATRAS: Dict[str, str] = {
    "\u093e": "aa", "\u093f": "i", "\u0940": "ee", "\u0941": "u",
    "\u0942": "oo", "\u0943": "Ri", "\u0944": "Ree", "\u0947": "e",
    "\u0948": "ai", "\u094b": "o", "\u094c": "au", "\u0945": "e",
    "\u0949": "o",
}

CONSONANTS: Dict[str, str] = {
    "क": "k", "ख": "kh", "ग": "g", "घ": "gh", "ङ": "ng",
    "च": "ch", "छ": "chh", "ज": "j", "झ": "jh", "ञ": "ny",
    # Retroflex stops & nasal (CAPITAL = Retroflex)
    "ट": "T", "ठ": "Th", "ड": "D", "ढ": "Dh", "ण": "N",
    # Dental stops & nasal (lowercase)
    "त": "t", "थ": "th", "द": "d", "ध": "dh", "न": "n", "ऩ": "n",
    # Labials
    "प": "p", "फ": "ph", "ब": "b", "भ": "bh", "म": "m",
    # Semivowels, liquids & retroflex lateral
    "य": "y", "र": "r", "ऱ": "r", "ल": "l", "ळ": "L", "व": "v",
    # Sibilants (palatal sh, retroflex Sh, dental s) & aspirate
    "श": "sh", "ष": "Sh", "स": "s", "ह": "h",
    # Precomposed nukta consonants (retroflex flaps ड़=R, ढ़=Rh)
    "क़": "q", "ख़": "kh", "ग़": "gh", "ज़": "z", "ड़": "R", "ढ़": "Rh", "फ़": "f", "य़": "y",
}

NUKTA_MAP: Dict[str, str] = {
    "क": "q", "ख": "kh", "ग": "gh", "ज": "z", "ड": "R", "ढ": "Rh", "फ": "f", "य": "y",
}

HALANT = "\u094d"
NUKTA = "\u093c"
ANUSVARA = "\u0902"
CHANDRABINDU = "\u0901"
VISARGA = "\u0903"
AVAGRAHA = "\u093d"
LABIAL_CONSONANTS = {"प", "फ", "ब", "भ", "म"}
RETROFLEX_CONSONANTS = {"ट", "ठ", "ड", "ढ", "ण", "ड़", "ढ़"}
VELAR_STOPS = {"क", "ख", "ग", "घ"}
PALATAL_STOPS = {"च", "छ", "ज", "झ"}

DEVANAGARI_DIGITS = {
    "०": "0", "१": "1", "२": "2", "३": "3", "४": "4",
    "५": "5", "६": "6", "७": "7", "८": "8", "९": "9",
}


def clean_devanagari_lyrics(raw: str) -> str:
    if not raw:
        return ""
    normalized = raw.replace("\r\n", "\n").replace("\r", "\n")
    normalized = re.sub(r"([क-हक़-य़])\s+([\u093e-\u094c])", r"\1\2", normalized)
    normalized = re.sub(r"([क़-य़])\u093c+", r"\1", normalized)
    normalized = re.sub(r"\u093c{2,}", "\u093c", normalized)
    normalized = re.sub(r"\u093e\u0947|\u0947\u093e", "\u094b", normalized)
    normalized = re.sub(r"\u093e\u0948|\u0948\u093e", "\u094c", normalized)
    normalized = re.sub(r"\u093e{2,}", "\u093e", normalized)
    normalized = re.sub(r"\u0942\u0945", "\u0942\u0901", normalized)
    normalized = re.sub(r"([\u093e-\u094c])[\u093e-\u094c]+", r"\1", normalized)
    normalized = re.sub(r"([अ-औ])[\u093e-\u094c]+", r"\1", normalized)
    raw_stanzas = re.split(r"\n\s*\n", normalized)
    cleaned_stanzas: List[List[str]] = []

    for raw_stanza in raw_stanzas:
        lines: List[str] = []
        for line in raw_stanza.split("\n"):
            s = line.strip()
            s = re.sub(
                r"^(स्थायी|स्थाई|अन्तरा|अंतरा|संचारी|आभोग)(?:\s*[:ः\-–—]\s*|\s+[०-९0-9]+\s*[:ः.\-–—]?\s*|\s*$)",
                "",
                s,
            )
            s = re.sub(r"[।॥|]+\s*[०-९0-9]+\s*[।॥|]+", "", s)
            s = re.sub(r"\s*[।॥]+\s*(?!$)", ", ", s)
            s = re.sub(r"\s*[।॥|]+\s*$", "", s)
            s = re.sub(r"[ \t]+", " ", s)
            s = re.sub(r"\s+,", ",", s).strip()
            if s:
                lines.append(s)
        if lines:
            cleaned_stanzas.append(lines)

    if not cleaned_stanzas:
        return ""
    if len(cleaned_stanzas) < 2:
        return "\n".join(cleaned_stanzas[0]).strip()

    last_stanza_idx = len(cleaned_stanzas) - 1
    out_stanzas: List[str] = []
    for s_idx, lines in enumerate(cleaned_stanzas):
        bar = "।" if s_idx < last_stanza_idx else "॥"
        lines[-1] = re.sub(r"[,.;:\s।॥|]+$", "", lines[-1]).strip() + bar
        out_stanzas.append("\n".join(lines))

    return "\n\n".join(out_stanzas).strip()


def _transliterate_word(word: str) -> str:
    chars = list(word)
    n = len(chars)
    tokens = []
    i = 0

    while i < n:
        ch = chars[i]

        if ch == "क" and i + 2 < n and chars[i + 1] == HALANT and chars[i + 2] == "ष":
            i += 3
            if i < n and chars[i] == HALANT:
                tokens.append(("consonant", "kSh", True, True, True, "ष", False))
                i += 1
            elif i < n and chars[i] in MATRAS:
                tokens.append(("consonant", "kSh" + MATRAS[chars[i]], True, True, False, "ष", False))
                i += 1
            else:
                tokens.append(("consonant", "kSh", False, True, False, "ष", False))
            continue

        if ch == "ज" and i + 2 < n and chars[i + 1] == HALANT and chars[i + 2] == "ञ":
            i += 3
            if i < n and chars[i] == HALANT:
                tokens.append(("consonant", "gy", True, True, True, "ञ", False))
                i += 1
            elif i < n and chars[i] in MATRAS:
                tokens.append(("consonant", "gy" + MATRAS[chars[i]], True, True, False, "ञ", False))
                i += 1
            else:
                tokens.append(("consonant", "gy", False, True, False, "ञ", False))
            continue

        if ch == "श" and i + 2 < n and chars[i + 1] == HALANT and chars[i + 2] == "र":
            i += 3
            if i < n and chars[i] == HALANT:
                tokens.append(("consonant", "shr", True, True, True, "र", False))
                i += 1
            elif i < n and chars[i] in MATRAS:
                tokens.append(("consonant", "shr" + MATRAS[chars[i]], True, True, False, "र", False))
                i += 1
            else:
                tokens.append(("consonant", "shr", False, True, False, "र", False))
            continue

        if ch == "ङ" and i + 2 < n and chars[i + 1] == HALANT and chars[i + 2] in VELAR_STOPS:
            tokens.append(("consonant", "n", True, False, True, ch, False))
            i += 2
            continue

        if ch == "ञ" and i + 2 < n and chars[i + 1] == HALANT and chars[i + 2] in PALATAL_STOPS:
            tokens.append(("consonant", "n", True, False, True, ch, False))
            i += 2
            continue

        if ch in CONSONANTS:
            prev_halant = bool(tokens and tokens[-1][4])
            base = CONSONANTS[ch]
            i += 1
            while i < n and chars[i] == NUKTA:
                base = NUKTA_MAP.get(ch, base)
                i += 1
            if i < n and chars[i] == HALANT:
                tokens.append(("consonant", base, True, False, True, ch, False))
                i += 1
            elif i < n and chars[i] in MATRAS:
                tokens.append(("consonant", base + MATRAS[chars[i]], True, prev_halant, False, ch, False))
                i += 1
            else:
                tokens.append(("consonant", base, False, prev_halant, False, ch, False))
            continue

        if ch in INDEPENDENT_VOWELS:
            tokens.append(("vowel", INDEPENDENT_VOWELS[ch], True, False, False, None, False))
            i += 1
            continue

        if ch == ANUSVARA:
            j = i + 1
            while j < n and chars[j] in ("।", "॥", NUKTA, "\u200c", "\u200d"):
                j += 1
            next_ch = chars[j] if j < n else ""
            is_word_final_anusvara = (not next_ch) or (not re.match(r"[\u0904-\u0939\u0958-\u0961]", next_ch))
            prev_tok = tokens[-1] if tokens else None
            after_inherent_a = bool(prev_tok) and (
                (prev_tok[0] == "consonant" and not prev_tok[2] and not prev_tok[4])
                or (prev_tok[0] == "vowel" and prev_tok[1] == "a")
            )
            is_sanskrit_kim = (
                is_word_final_anusvara
                and len(tokens) == 1
                and bool(prev_tok)
                and prev_tok[0] == "consonant"
                and prev_tok[5] == "क"
                and prev_tok[1] == "ki"
            )
            if is_word_final_anusvara and (after_inherent_a or is_sanskrit_kim):
                nasal = "m"
            elif next_ch in LABIAL_CONSONANTS:
                nasal = "m"
            elif next_ch in RETROFLEX_CONSONANTS:
                nasal = "N"
            else:
                nasal = "n"
            tokens.append(("other", nasal, True, False, False, None, True))
            i += 1
            continue

        if ch == CHANDRABINDU:
            next_ch = chars[i + 1] if i + 1 < n else ""
            nasal = "N" if next_ch in RETROFLEX_CONSONANTS else "n"
            tokens.append(("other", nasal, True, False, False, None, True))
            i += 1
            continue

        if ch == VISARGA:
            tokens.append(("other", "h", True, False, False, None, True))
            i += 1
            continue

        if ch == AVAGRAHA or ch in ("।", "॥"):
            i += 1
            continue

        if ch in DEVANAGARI_DIGITS:
            tokens.append(("other", DEVANAGARI_DIGITS[ch], True, False, False, None, False))
            i += 1
            continue

        if re.match(r"[\u0900-\u0903\u093a-\u094f\u0951-\u0957\u0962-\u0963\u200c\u200d]", ch):
            i += 1
            continue

        tokens.append(("other", ch, True, False, False, None, False))
        i += 1

    keep_final_cluster_chars = {"य", "र", "ल", "व", "न", "ण", "ञ", "म", "ह"}
    phoneme_indices = [
        idx for idx, tok in enumerate(tokens) if tok[0] in ("consonant", "vowel")
    ]
    keep_schwa = [True] * len(tokens)

    if phoneme_indices:
        last_p = len(phoneme_indices) - 1
        last_idx = phoneme_indices[last_p]
        kind, _text, has_vowel, is_conjunct_end, followed_by_halant, raw_c, _marker = tokens[last_idx]

        if kind == "consonant" and not has_vowel and not followed_by_halant:
            next_tok = tokens[last_idx + 1] if last_idx + 1 < len(tokens) else None
            followed_by_marker = bool(next_tok and next_tok[6])
            is_single_syllable = len(phoneme_indices) == 1
            keep_cluster_final_a = is_conjunct_end and raw_c in keep_final_cluster_chars
            keep_priya_final_a = (
                raw_c == "य"
                and last_p >= 2
                and bool(tokens[phoneme_indices[last_p - 1]][3])
            )
            keep_schwa[last_idx] = (
                is_single_syllable
                or followed_by_marker
                or keep_cluster_final_a
                or keep_priya_final_a
            )

    out = []
    for idx, tok in enumerate(tokens):
        kind, text, has_vowel, _is_conjunct_end, _followed_by_halant, _raw_c, _marker = tok
        if kind != "consonant" or has_vowel:
            out.append(text)
        else:
            out.append(text + "a" if keep_schwa[idx] else text)

    return "".join(out)


def transliterate_devanagari(devanagari_text: str) -> str:
    if not devanagari_text:
        return ""
    cleaned = clean_devanagari_lyrics(devanagari_text)
    out_lines: List[str] = []
    for line in cleaned.split("\n"):
        if not line.strip():
            out_lines.append("")
            continue
        parts = re.split(r"(\s+|[,;:!?\"'()\-–—])", line)
        converted = []
        for part in parts:
            if not part or re.fullmatch(r"[\s,;:!?\"'()\-–—]+", part):
                converted.append(part)
            elif re.search(r"[\u0900-\u097F]", part):
                converted.append(_transliterate_word(part))
            else:
                converted.append(part.lower())
        joined = "".join(converted)
        joined = re.sub(r"[ \t]+", " ", joined)
        joined = re.sub(r"\s+,", ",", joined).strip()
        out_lines.append(joined)
    return re.sub(r"\n{3,}", "\n\n", "\n".join(out_lines)).strip()


def derive_title_from_devanagari(devanagari_lyrics: str, max_words: int = 5) -> str:
    eng = transliterate_devanagari(devanagari_lyrics)
    first_line = next((ln.strip() for ln in eng.split("\n") if ln.strip()), "")
    if not first_line:
        return "Untitled Bandish"
    words = [w for w in re.sub(r"[,;:!?\"'()]", "", first_line).split() if w][:max_words]
    return " ".join(w[0].upper() + w[1:].lower() if w else "" for w in words)
