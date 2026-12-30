import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import ts from "typescript";
import Fuse from "fuse.js";

const ROOT = process.cwd();
const TS_PATH = path.join(ROOT, "src", "utils", "devanagariTransliterator.ts");
const PY_DIR = path.join(ROOT, "bandish_files", "pipeline");
const STANDALONE_PY_DIR = path.join(ROOT, "scripts");

// Transpile TypeScript module in-memory so this test runs with zero build artifacts or extra tools
const source = fs.readFileSync(TS_PATH, "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;

const mod = { exports: {} };
const fn = new Function("exports", "require", "module", compiled);
fn(mod.exports, () => {
  throw new Error("Unexpected require inside devanagariTransliterator.ts");
}, mod);

const {
  transliterateDevanagari,
  deriveTitleFromDevanagari,
  cleanDevanagariLyrics,
} = mod.exports;

/** @type {Array<{ label: string; input: string; expected: string }>} */
const WORD_AND_LINE_CASES = [
  // 1. User's exact screenshot stanza (Option B full vocal syllables + retroflex capitals)
  {
    label: "Screenshot Sthayi (बदरिया -> badariyaa)",
    input: "झुक आई बदरिया सावनकी सावनकी मनभावनकी।",
    expected: "jhuk aaee badariyaa saavanakee saavanakee manabhaavanakee",
  },
  {
    label: "Screenshot Antara (उमगे, जोबनवा, छाँड, परदेस, पियरवा, आवनकी)",
    input: "सावनमें उमगे जोबनवा छाँड चले परदेस पियरवा सुध न रही घर आवनकी॥",
    expected: "saavanamen umage jobanavaa chhaaND chale parades piyaravaa sudh na rahee ghar aavanakee",
  },
  {
    label: "Full multi-stanza bandish formatting preserved",
    input: "झुक आई बदरिया सावनकी सावनकी मनभावनकी।\n\nसावनमें उमगे जोबनवा छाँड चले परदेस पियरवा सुध न रही घर आवनकी॥",
    expected:
      "jhuk aaee badariyaa saavanakee saavanakee manabhaavanakee\n\nsaavanamen umage jobanavaa chhaaND chale parades piyaravaa sudh na rahee ghar aavanakee",
  },

  // 2. Option B medial schwa preservation on classic Braj/Hindi/Sanskrit words
  { label: "बदरिया", input: "बदरिया", expected: "badariyaa" },
  { label: "चुनरिया", input: "चुनरिया", expected: "chunariyaa" },
  { label: "गगरिया", input: "गगरिया", expected: "gagariyaa" },
  { label: "मुरलिया", input: "मुरलिया", expected: "muraliyaa" },
  { label: "बँसुरिया", input: "बँसुरिया", expected: "bansuriyaa" },
  { label: "जियरा", input: "जियरा", expected: "jiyaraa" },
  { label: "जयती", input: "जयती", expected: "jayatee" },
  { label: "सपना", input: "सपना", expected: "sapanaa" },
  { label: "बलमा", input: "बलमा", expected: "balamaa" },
  { label: "बिरहा", input: "बिरहा", expected: "birahaa" },
  { label: "कितहुँ", input: "कितहुँ", expected: "kitahun" },
  { label: "निकसो", input: "निकसो", expected: "nikaso" },
  { label: "शरणागत", input: "शरणागत", expected: "sharaNaagat" },
  { label: "जगमगाये", input: "जगमगाये", expected: "jagamagaaye" },
  { label: "गजवदन", input: "गजवदन", expected: "gajavadan" },
  { label: "बिनती", input: "बिनती", expected: "binatee" },
  { label: "बरखा", input: "बरखा", expected: "barakhaa" },
  { label: "तुमरे", input: "तुमरे", expected: "tumare" },
  { label: "भामनि", input: "भामनि", expected: "bhaamani" },
  { label: "नटवर", input: "नटवर", expected: "naTavar" },

  // 3. Retroflex vs Dental stops: ट / ठ / ड / ढ vs त / थ / द / ध
  { label: "ट vs त (नट / तान / मुकुट)", input: "नट तान मुकुट", expected: "naT taan mukuT" },
  { label: "ठ vs थ (मीठी / नाथ / निठुराई)", input: "मीठी नाथ निठुराई", expected: "meeThee naath niThuraaee" },
  { label: "ड vs द (डगर / दरस / ठाडो)", input: "डगर दरस ठाडो", expected: "Dagar daras ThaaDo" },
  { label: "ढ vs ध (ढोल / सुध / ढूँढन)", input: "ढोल सुध ढूँढन", expected: "Dhol sudh DhooNDhan" },

  // 4. Retroflex flaps ड़ / ढ़ (precomposed & decomposed nukta) vs ड / ढ vs र
  { label: "ड़ precomposed (बड़ा / छोड़ा / गौड़)", input: "बड़ा छोड़ा गौड़", expected: "baRaa chhoRaa gauR" },
  { label: "ड़ decomposed (बड\u093cा / पड\u093cी)", input: "बड\u093cा पड\u093cी", expected: "baRaa paRee" },
  { label: "ढ़ precomposed & decomposed (चढ़ / ठाढ़े)", input: "चढ़ ठाढ\u093cे", expected: "chaRh ThaaRhe" },
  { label: "र vs ड़ vs ड contrast", input: "पर पड़ पड", expected: "par paR paD" },

  // 5. Retroflex nasal ण vs dental न
  { label: "ण vs न (प्राण / मन / गुणी / चरण / गणेश)", input: "प्राण मन गुणी चरण गणेश", expected: "praaN man guNee charaN gaNesh" },

  // 6. Sibilants: स vs श vs ष
  { label: "स vs श vs ष (रस / श्याम / बरषा / षड्ज / पुरुष)", input: "रस श्याम बरषा षड्ज पुरुष", expected: "ras shyaam baraShaa ShaDj puruSh" },

  // 7. Vocalic ऋ / ृ vs रि / रु / रू
  { label: "ऋ vs रि vs रु vs रू", input: "ऋतु रितु रुत रूप", expected: "Ritu ritu rut roop" },
  { label: "ृ matra (कृष्ण / वृन्दावन / शृंगार / अमृत / नृत्य)", input: "कृष्ण वृन्दावन शृंगार अमृत नृत्य", expected: "kRiShNa vRindaavan shRingaar amRit nRitya" },
  { label: "ऋषि / ऋषभ", input: "ऋषि ऋषभ", expected: "RiShi RiShabh" },
  { label: "ॠ / ॄ long vocalic", input: "ॠ कॄ", expected: "Ree kRee" },

  // 8. Retroflex lateral ळ vs ल
  { label: "ळ vs ल (बाळ / लाल)", input: "बाळ लाल", expected: "baaL laal" },

  // 9. Special conjuncts: क्ष, ज्ञ, श्र
  { label: "क्ष (लक्ष्मी / अक्षर / पक्ष)", input: "लक्ष्मी अक्षर पक्ष", expected: "lakShmee akShar pakSh" },
  { label: "ज्ञ (ज्ञान / यज्ञ / प्रज्ञा)", input: "ज्ञान यज्ञ प्रज्ञा", expected: "gyaan yagya pragyaa" },
  { label: "श्र (श्री / मिश्र / श्रम)", input: "श्री मिश्र श्रम", expected: "shree mishra shram" },

  // 10. Homorganic nasals: ं, ँ, ङ, ञ
  { label: "Anusvara before labials -> m", input: "शंभो लंबोदर चंपक", expected: "shambho lambodar champak" },
  { label: "Anusvara before retroflexes -> N", input: "कंठ कुंडल पंडित ढूंढन", expected: "kaNTh kuNDal paNDit DhooNDhan" },
  { label: "Anusvara elsewhere -> n", input: "शंकर रंग बंसी में नहीं", expected: "shankar rang bansee men naheen" },
  { label: "Chandrabindu assimilation & plain", input: "छाँड माँड गाँठ हूँ जाऊँ चाँद", expected: "chhaaND maaND gaaNTh hoon jaaoon chaand" },
  { label: "ङ+् before velars & standalone ङ", input: "अङ्ग शङ्कर कालिङ्गड़ा", expected: "ang shankar kaalingaRaa" },
  { label: "ञ+् before palatals", input: "पञ्चम चञ्चल मञ्जरी", expected: "pancham chanchal manjaree" },

  // 11. Visarga & word-final combining markers (नमः -> namah; Sanskrit/Persian -am & किं -> -m)
  { label: "Visarga preserves schwa", input: "नमो नमः पुनः प्रातः", expected: "namo namah punah praatah" },
  {
    label: "Word-final anusvara after bare consonant -> -m (Sanskrit/Persian/Tarana)",
    input: "स्वयं अहं त्वं एवं शरणं दिल्बरं गुफ़्तं बंबं",
    expected: "svayam aham tvam evam sharaNam dilbaram guftam bambam",
  },
  {
    label: "Word-final anusvara with trailing dandas & Sanskrit किं -> kim",
    input: "विधि लिखितमविचलितं त्वन्यथा, किं भविष्यति।\n\nनरहरि चरण युगमेव खलु शरणं ते शरणं ते शरणं॥",
    expected: "vidhi likhitamavichalitam tvanyathaa, kim bhaviShyati\n\nnarahari charaN yugamev khalu sharaNam te sharaNam te sharaNam",
  },
  {
    label: "Hindi/Braj matra-final anusvara stays -n",
    input: "में मैं नहीं सों हों हैं तूं कहूं नहिं मोहिं कबहुं जहां बतियां",
    expected: "men main naheen son hon hain toon kahoon nahin mohin kabahun jahaan batiyaan",
  },

  // 12. Word-final clusters & single-consonant particles
  { label: "Single-consonant particle keeps a", input: "न त", expected: "na ta" },
  { label: "Final clusters keeping a", input: "सत्य चन्द्र भस्म ब्रह्म पद्म शुक्ल तत्त्व कन्ह प्रिय", expected: "satya chandra bhasma brahma padma shukla tattva kanha priya" },
  { label: "Final stop clusters dropping a", input: "भक्त संत कष्ट मस्त दन्त द्वन्द शब्द", expected: "bhakt sant kaShT mast dant dvand shabd" },

  // 13. Perso-Arabic nukta consonants
  { label: "क़ ख़ ग़ ज़ फ़ (precomposed & decomposed)", input: "क़लम ख़बर ग़ज़ल ज़माना फ़रियाद ज\u093cोर फ\u093cूल", expected: "qalam khabar ghazal zamaanaa fariyaad zor fool" },

  // 14. Digits, punctuation, and avagraha
  { label: "Punctuation & digits preserved", input: "आली री, कैसे कहूँ (१२)?", expected: "aalee ree, kaise kahoon (12)?" },
];

/** @type {Array<{ label: string; input: string; expected: string }>} */
const TITLE_CASES = [
  {
    label: "Title from Screenshot Sthayi",
    input: "झुक आई बदरिया सावनकी सावनकी मनभावनकी।",
    expected: "Jhuk Aaee Badariyaa Saavanakee Saavanakee",
  },
  {
    label: "Title normalizes mid-word retroflex capitals cleanly",
    input: "छाँड चले परदेस पियरवा",
    expected: "Chhaand Chale Parades Piyaravaa",
  },
  {
    label: "Title with Krishna & Dhoondhan",
    input: "बन बन ढूंढन जाऊं कृष्ण",
    expected: "Ban Ban Dhoondhan Jaaoon Krishna",
  },
  {
    label: "Title with Ritu & ThaaRhe",
    input: "ऋतु बरखा ठाढ़े रहियो",
    expected: "Ritu Barakhaa Thaarhe Rahiyo",
  },
];

let failures = 0;

for (const tc of WORD_AND_LINE_CASES) {
  const actual = transliterateDevanagari(tc.input);
  if (actual !== tc.expected) {
    failures++;
    console.error(`FAIL [TS transliterate] ${tc.label}`);
    console.error(`  input:    ${JSON.stringify(tc.input)}`);
    console.error(`  expected: ${JSON.stringify(tc.expected)}`);
    console.error(`  actual:   ${JSON.stringify(actual)}`);
  }
}

for (const tc of TITLE_CASES) {
  const actual = deriveTitleFromDevanagari(tc.input);
  if (actual !== tc.expected) {
    failures++;
    console.error(`FAIL [TS title] ${tc.label}`);
    console.error(`  input:    ${JSON.stringify(tc.input)}`);
    console.error(`  expected: ${JSON.stringify(tc.expected)}`);
    console.error(`  actual:   ${JSON.stringify(actual)}`);
  }
}

// Sanity check cleanDevanagariLyrics bar placement
const cleaned = cleanDevanagariLyrics("स्थायी:\nझुक आई बदरिया\n\nअंतरा:\nसावनमें उमगे");
if (cleaned !== "झुक आई बदरिया।\n\nसावनमें उमगे॥") {
  failures++;
  console.error("FAIL [TS cleanDevanagariLyrics]:", JSON.stringify(cleaned));
}

// Verify 100% byte-for-byte parity with Python bandish_files/pipeline/transliterate.py
const pyScript = `
import json, sys, importlib.util
sys.path.insert(0, ${JSON.stringify(PY_DIR)})
import transliterate as tr

spec = importlib.util.spec_from_file_location("standalone_tr", ${JSON.stringify(path.join(STANDALONE_PY_DIR, "transliterate.py"))})
standalone_tr = importlib.util.module_from_spec(spec)
spec.loader.exec_module(standalone_tr)

payload = json.loads(sys.stdin.read())
out = {
    "lines": [tr.transliterate_devanagari(s) for s in payload["lines"]],
    "titles": [tr.derive_title_from_devanagari(s) for s in payload["titles"]],
    "standaloneLines": [standalone_tr.transliterate_devanagari(s) for s in payload["lines"]],
    "standaloneTitles": [standalone_tr.derive_title_from_devanagari(s) for s in payload["titles"]],
    "raags": [tr.standardize_raag(r) for r in ["अडाणा", "अड़ाना", "दरबारी कान्हड़ा", "गौड़ मल्हार", "पहाड़ी", "यमन"]],
    "taals": [tr.standardize_taal(t) for t in ["त्रिताल", "एकताल", "आड़ाचौताल", "झपताल"]],
}
sys.stdout.write(json.dumps(out, ensure_ascii=False))
`;

const pyCmd = process.platform === "win32" ? "python" : "python3";
const pyRes = spawnSync(pyCmd, ["-X", "utf8", "-c", pyScript], {
  input: JSON.stringify({
    lines: WORD_AND_LINE_CASES.map((c) => c.input),
    titles: TITLE_CASES.map((c) => c.input),
  }),
  encoding: "utf8",
});

if (pyRes.status !== 0) {
  failures++;
  console.error("FAIL [Python execution]:", pyRes.stderr || pyRes.error);
} else {
  const pyOut = JSON.parse(pyRes.stdout);
  for (let i = 0; i < WORD_AND_LINE_CASES.length; i++) {
    const tc = WORD_AND_LINE_CASES[i];
    const tsVal = transliterateDevanagari(tc.input);
    const pyVal = pyOut.lines[i];
    const standaloneVal = pyOut.standaloneLines[i];
    if (pyVal !== tsVal || standaloneVal !== tsVal) {
      failures++;
      console.error(`FAIL [PY/TS parity line] ${tc.label}`);
      console.error(`  TS:         ${JSON.stringify(tsVal)}`);
      console.error(`  PY pipe:    ${JSON.stringify(pyVal)}`);
      console.error(`  PY scripts: ${JSON.stringify(standaloneVal)}`);
    }
  }
  for (let i = 0; i < TITLE_CASES.length; i++) {
    const tc = TITLE_CASES[i];
    const tsVal = deriveTitleFromDevanagari(tc.input);
    const pyVal = pyOut.titles[i];
    const standaloneVal = pyOut.standaloneTitles[i];
    if (pyVal !== tsVal || standaloneVal !== tsVal) {
      failures++;
      console.error(`FAIL [PY/TS parity title] ${tc.label}`);
      console.error(`  TS:         ${JSON.stringify(tsVal)}`);
      console.error(`  PY pipe:    ${JSON.stringify(pyVal)}`);
      console.error(`  PY scripts: ${JSON.stringify(standaloneVal)}`);
    }
  }

  const expectedRaags = ["Adana", "Adana", "Darbaari Kanada", "Gaud Malhar", "Pahadi", "Yaman"];
  const expectedTaals = ["Tintaal", "Ektaal", "Ada Chautaal", "Jhaptaal"];
  if (JSON.stringify(pyOut.raags) !== JSON.stringify(expectedRaags)) {
    failures++;
    console.error("FAIL [PY standardize_raag]:", pyOut.raags, "expected:", expectedRaags);
  }
  if (JSON.stringify(pyOut.taals) !== JSON.stringify(expectedTaals)) {
    failures++;
    console.error("FAIL [PY standardize_taal]:", pyOut.taals, "expected:", expectedTaals);
  }
}

// Verify Fuse.js archive search matches retroflex-capitalized lyrics from lowercase user queries
const fuseDocs = [
  { id: "1", english: transliterateDevanagari("बन बन ढूंढन जाऊं, कितहुँ छुप गये कृष्ण मुरारी।") },
  { id: "2", english: transliterateDevanagari("झुक आई बदरिया सावनकी। सावनमें छाँड चले परदेस॥") },
  { id: "3", english: transliterateDevanagari("मीठी मीठी बतिया करो ना, ठाढ़े रहियो") },
];
const fuse = new Fuse(fuseDocs, { keys: ["english"], threshold: 0.4, ignoreLocation: true });
for (const [q, expectedId] of [
  ["krishna", "1"],
  ["dhoondhan", "1"],
  ["badariyaa", "2"],
  ["chhaand", "2"],
  ["meethee", "3"],
  ["thaarhe", "3"],
]) {
  const hits = fuse.search(q);
  if (!hits.some((h) => h.item.id === expectedId)) {
    failures++;
    console.error(`FAIL [Fuse case-insensitive search] query=${JSON.stringify(q)} did not match id=${expectedId}`);
  }
}

if (failures > 0) {
  console.error(`\n${failures} test failure(s).`);
  process.exit(1);
}

console.log(
  `PASS: ${WORD_AND_LINE_CASES.length} transliteration cases + ${TITLE_CASES.length} title cases + Fuse.js search + 100% TS<->Python parity + raag/taal standardization.`
);
