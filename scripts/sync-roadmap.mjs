#!/usr/bin/env node
/**
 * Dynamic Roadmap Synchronizer for The Bandish Wiki.
 *
 * Inspects local files, git tags, live Supabase archive counts, and live domain
 * redirects, then updates:
 *   1. The <!-- BEGIN:LIVE_STATUS --> ... <!-- END:LIVE_STATUS --> dashboard in ROADMAP.md
 *   2. Any checkbox tagged with <!-- auto:<check_id> --> while preserving all manual [x] items.
 *
 * Zero external dependencies — safe to run offline (network/DB checks degrade gracefully).
 */

import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const ROOT = process.cwd();
const ROADMAP_PATH = path.join(ROOT, "ROADMAP.md");
const CREDIT_EXPIRY_ISO = "2027-01-31T23:59:59Z";

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const out = {};
  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

function walkFiles(dir, exts, results = []) {
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".next" || entry.name === ".git") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, exts, results);
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      results.push(full);
    }
  }
  return results;
}

function countHardcodedVercelRefs() {
  const files = [
    ...walkFiles(path.join(ROOT, "src"), [".ts", ".tsx"]),
    ...walkFiles(path.join(ROOT, "scripts"), [".mjs", ".js", ".ts"]),
  ];
  let count = 0;
  for (const f of files) {
    if (path.basename(f) === "sync-roadmap.mjs") continue;
    const text = fs.readFileSync(f, "utf8");
    const matches = text.match(/bandish-wiki\.vercel\.app/g);
    if (matches) {
      // Ignore the single fallback default inside src/lib/siteUrl.ts
      if (f.replace(/\\/g, "/").endsWith("src/lib/siteUrl.ts") && matches.length === 1) {
        continue;
      }
      count += matches.length;
    }
  }
  return count;
}

function getGitTags() {
  try {
    const out = execSync("git tag", { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    return new Set(out.split(/\r?\n/).map((t) => t.trim()).filter(Boolean));
  } catch {
    return new Set();
  }
}

function getLatestGitTag() {
  try {
    const out = execSync("git tag --sort=-creatordate", {
      cwd: ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    const tag = out.split(/\r?\n/).map((t) => t.trim()).find(Boolean);
    if (tag) return tag;
    const latestSubject = execSync("git log -1 --pretty=%s", {
      cwd: ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    return latestSubject || "untagged";
  } catch {
    return "unknown";
  }
}

function fileExists(relPath) {
  return fs.existsSync(path.join(ROOT, relPath));
}

function fileContains(relPath, regex) {
  const full = path.join(ROOT, relPath);
  if (!fs.existsSync(full)) return false;
  return regex.test(fs.readFileSync(full, "utf8"));
}

async function fetchExactCount(supabaseUrl, apiKey, table, queryParams = "") {
  const url = `${supabaseUrl}/rest/v1/${table}?select=id${queryParams ? `&${queryParams}` : ""}`;
  const res = await fetch(url, {
    method: "HEAD",
    headers: {
      apikey: apiKey,
      Authorization: `Bearer ${apiKey}`,
      Prefer: "count=exact",
    },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return null;
  const range = res.headers.get("content-range") || "";
  const slash = range.indexOf("/");
  if (slash === -1) return null;
  const n = Number(range.slice(slash + 1));
  return Number.isFinite(n) ? n : null;
}

async function fetchAllRows(supabaseUrl, apiKey, table, selectCols, filterParams = "") {
  const PAGE = 1000;
  const rows = [];
  let from = 0;
  while (true) {
    const url = `${supabaseUrl}/rest/v1/${table}?select=${encodeURIComponent(selectCols)}&order=id.asc${
      filterParams ? `&${filterParams}` : ""
    }`;
    const res = await fetch(url, {
      headers: {
        apikey: apiKey,
        Authorization: `Bearer ${apiKey}`,
        Range: `${from}-${from + PAGE - 1}`,
        Prefer: "count=exact",
      },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return null;
    const chunk = await res.json();
    rows.push(...chunk);
    if (chunk.length < PAGE) break;
    from += PAGE;
  }
  return rows;
}

async function fetchSupabaseStats() {
  const env = { ...loadEnvFile(path.join(ROOT, ".env.local")), ...process.env };
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const key = env.SUPABASE_SERVICE_ROLE_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;

  try {
    const [bandishes, raagCount, stagingOpen] = await Promise.all([
      fetchAllRows(url, key, "bandishes", "id,raag,book,is_published,youtube_renditions"),
      fetchExactCount(url, key, "raags"),
      fetchExactCount(url, key, "staging_bandishes", "status=in.(pending,needs_review)"),
    ]);

    if (!bandishes) return null;

    let publicBandishes = 0;
    let publicWithAudio = 0;
    const publicRaagSet = new Set();
    const bookCounts = {
      kalpadruma: 0,
      kramik: 0,
      raagSarita: 0,
      bhatkhandeShastra: 0,
      sangeetanjali: 0,
      other: 0,
    };

    for (const b of bandishes) {
      const isPub = b.is_published !== false;
      if (isPub) {
        publicBandishes += 1;
        if (b.raag) publicRaagSet.add(b.raag.trim().toLowerCase());
        if (Array.isArray(b.youtube_renditions) && b.youtube_renditions.length > 0) {
          publicWithAudio += 1;
        }
      }
      const book = (b.book || "").toLowerCase();
      if (book.includes("kalpadruma")) bookCounts.kalpadruma += 1;
      else if (book.includes("kramik")) bookCounts.kramik += 1;
      else if (book.includes("raag sarita")) bookCounts.raagSarita += 1;
      else if (book.includes("shastra")) bookCounts.bhatkhandeShastra += 1;
      else if (book.includes("sangeetanjali")) bookCounts.sangeetanjali += 1;
      else if (book.trim() && book.trim() !== "n/a") bookCounts.other += 1;
    }

    const totalRaags = raagCount ?? 0;
    const emptyRaags = Math.max(0, totalRaags - publicRaagSet.size);

    return {
      totalBandishes: bandishes.length,
      publicBandishes,
      privateBandishes: bandishes.length - publicBandishes,
      publicWithAudio,
      publicRaags: publicRaagSet.size,
      totalRaags,
      emptyRaags,
      stagingOpen: stagingOpen ?? 0,
      bookCounts,
    };
  } catch {
    return null;
  }
}

async function checkDomainLive() {
  const result = { bandishWikiOk: false, vercel301ToDomain: false };
  try {
    const res = await fetch("https://bandish.wiki", {
      method: "HEAD",
      redirect: "follow",
      signal: AbortSignal.timeout(5000),
    });
    result.bandishWikiOk = res.ok;
  } catch {}

  try {
    const res = await fetch("https://bandish-wiki.vercel.app/books", {
      method: "HEAD",
      redirect: "manual",
      signal: AbortSignal.timeout(5000),
    });
    const loc = res.headers.get("location") || "";
    result.vercel301ToDomain = (res.status === 301 || res.status === 308) && loc.includes("bandish.wiki");
  } catch {}

  return result;
}

function makeProgressBar(done, total, width = 20) {
  const ratio = total > 0 ? done / total : 0;
  const filled = Math.round(ratio * width);
  return `${"█".repeat(filled)}${"░".repeat(width - filled)} ${Math.round(ratio * 100)}% (${done}/${total})`;
}

async function main() {
  if (!fs.existsSync(ROADMAP_PATH)) {
    console.error("ROADMAP.md not found at project root.");
    process.exit(1);
  }

  const [dbStats, domainChecks] = await Promise.all([
    fetchSupabaseStats(),
    checkDomainLive(),
  ]);

  const tags = getGitTags();
  const latestTag = getLatestGitTag();
  const hardcodedVercelCount = countHardcodedVercelRefs();
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  const allDeps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };

  const kalpaDir = path.join(ROOT, "bandish_files", "Kalpadruma");
  const kalpaPdfs = fs.existsSync(kalpaDir)
    ? fs.readdirSync(kalpaDir).filter((f) => f.toLowerCase().endsWith(".pdf"))
    : [];

  // Map of machine-verifiable checks -> boolean (null means offline/skipped, preserve existing state)
  const autoChecks = {
    page_about: fileExists("src/app/about/page.tsx"),
    page_privacy:
      fileExists("src/app/privacy/page.tsx") &&
      !fileContains("src/app/privacy/page.tsx", /ComingSoonPage/),
    page_terms:
      fileExists("src/app/terms/page.tsx") &&
      !fileContains("src/app/terms/page.tsx", /ComingSoonPage/),
    scoped_beta_badges:
      fileContains("src/components/PublicBandishSubmitModal.tsx", /\bBeta\b/) &&
      fileContains("src/components/RoleApplicationModal.tsx", /\bBeta\b/),
    pdf_kramik_346:
      fileExists("bandish_files/Kramik Pustak Malika/p3.pdf") &&
      fileExists("bandish_files/Kramik Pustak Malika/p4.pdf") &&
      fileExists("bandish_files/Kramik Pustak Malika/p6.pdf"),
    pdf_kalpadruma_23: kalpaPdfs.length >= 3,
    zero_hardcoded_vercel: hardcodedVercelCount === 0,
    sitemap_excludes_empty_raags: fileContains("src/app/sitemap.ts", /publicRaag|bandish.*raag|published/i) &&
      fileContains("src/app/raag/[slug]/page.tsx", /index:\s*false|noindex/i),
    opengraph_image:
      fileExists("src/app/opengraph-image.tsx") ||
      fileExists("src/app/bandish/[id]/opengraph-image.tsx"),
    sentry_installed: Boolean(allDeps["@sentry/nextjs"]),
    ci_workflow:
      fileExists(".github/workflows/ci.yml") || fileExists(".github/workflows/ci.yaml"),
    live_301_redirect: domainChecks.vercel301ToDomain,
    live_bandish_wiki: domainChecks.bandishWikiOk,
    welcome_tagline_fixed:
      !fileContains("src/components/WelcomeScreen.tsx", /notated,\s*translated/i) &&
      !fileContains("src/components/WelcomeScreen.tsx", /blur-3xl/),
    with_recordings_filter: fileContains("src/app/page.tsx", /With Recordings|withRecordingsOnly|hasAudioOnly/i),
    git_tag_rc1: Array.from(tags).some((t) => /^v?rc[-.]?1$/i.test(t) || /^1\.0\.0-rc/i.test(t)),
    git_tag_v1: tags.has("v1.0.0") || tags.has("1.0.0"),
    db_kramik_batch1: dbStats ? dbStats.bookCounts.kramik >= 800 : null,
    db_kramik_complete: dbStats ? dbStats.bookCounts.kramik >= 1200 : null,
    db_bhatkhande_shastra: dbStats ? dbStats.bookCounts.bhatkhandeShastra >= 200 : null,
    db_kalpadruma_v2: dbStats ? dbStats.bookCounts.kalpadruma >= 3000 : null,
    db_kalpadruma_v3: dbStats ? dbStats.bookCounts.kalpadruma >= 4500 : null,
    db_public_300: dbStats ? dbStats.publicBandishes >= 300 : null,
  };

  let content = fs.readFileSync(ROADMAP_PATH, "utf8");

  // 1. Update auto-tracked checkboxes while leaving manual checkboxes untouched
  let autoUpdatedCount = 0;
  content = content.replace(
    /^(\s*-\s*\[)([ xX])(\]\s+.*<!--\s*auto:([a-z0-9_]+)\s*-->.*)$/gm,
    (match, prefix, cur, suffix, id) => {
      if (!(id in autoChecks) || autoChecks[id] === null) return match;
      const nextMark = autoChecks[id] ? "x" : " ";
      if (cur.toLowerCase() !== nextMark) autoUpdatedCount += 1;
      return `${prefix}${nextMark}${suffix}`;
    }
  );

  // 2. Tally overall completion across all checkboxes in ROADMAP.md
  const allBoxes = content.match(/^\s*-\s*\[[ xX]\]/gm) || [];
  const doneBoxes = content.match(/^\s*-\s*\[[xX]\]/gm) || [];

  // 3. Days left until $300 GCP credit expiry
  const now = new Date();
  const daysLeft = Math.max(
    0,
    Math.ceil((new Date(CREDIT_EXPIRY_ISO).getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
  );
  const syncedAt = now.toISOString().replace("T", " ").slice(0, 16) + " UTC";

  const audioPct =
    dbStats && dbStats.publicBandishes > 0
      ? Math.round((dbStats.publicWithAudio / dbStats.publicBandishes) * 100)
      : 0;

  const statusBlock = [
    "<!-- BEGIN:LIVE_STATUS -->",
    `## Live Status _(auto-synced ${syncedAt})_`,
    "",
    `- **Overall Progress:** \`${makeProgressBar(doneBoxes.length, allBoxes.length)}\``,
    `- **Latest Git Tag:** \`${latestTag}\` · **Hardcoded \`vercel.app\` refs left:** \`${hardcodedVercelCount}\``,
    `- **\$300 GCP Free Credit Cutoff (Jan 31, 2027):** **${daysLeft} day${daysLeft === 1 ? "" : "s"} remaining**`,
    `- **Live Domain:** \`bandish.wiki\` ${domainChecks.bandishWikiOk ? "✅ HTTP 200" : "⏳ Not live yet"} · \`vercel.app → bandish.wiki\` 301 ${domainChecks.vercel301ToDomain ? "✅ Active" : "⏳ Pending"}`,
    "",
    dbStats
      ? [
          "| Archive Metric | Live Count |",
          "|---|---:|",
          `| Public Bandishes | **${dbStats.publicBandishes.toLocaleString()}** (${dbStats.publicWithAudio.toLocaleString()} with recordings · **${audioPct}%**) |`,
          `| Total Bandishes in DB | **${dbStats.totalBandishes.toLocaleString()}** (${dbStats.privateBandishes.toLocaleString()} private archival) |`,
          `| Raag Pages | **${dbStats.totalRaags}** (${dbStats.publicRaags} with public bandishes · ${dbStats.emptyRaags} empty) |`,
          `| Open OCR Staging Queue | **${dbStats.stagingOpen.toLocaleString()}** |`,
          `| Books Indexed (Total DB Rows) | Kalpadruma: **${dbStats.bookCounts.kalpadruma.toLocaleString()}** · Kramik: **${dbStats.bookCounts.kramik.toLocaleString()}** · Raag Sarita: **${dbStats.bookCounts.raagSarita.toLocaleString()}** · Bhatkhande Shastra: **${dbStats.bookCounts.bhatkhandeShastra.toLocaleString()}** · Sangeetanjali: **${dbStats.bookCounts.sangeetanjali.toLocaleString()}** |`,
        ].join("\n")
      : "_Supabase live metrics skipped (offline or missing `.env.local`)._",
    "<!-- END:LIVE_STATUS -->",
  ].join("\n");

  const statusRegex = /<!-- BEGIN:LIVE_STATUS -->[\s\S]*?<!-- END:LIVE_STATUS -->/;
  if (!statusRegex.test(content)) {
    console.error("Missing LIVE_STATUS markers in ROADMAP.md");
    process.exit(1);
  }
  content = content.replace(statusRegex, statusBlock);

  fs.writeFileSync(ROADMAP_PATH, content, "utf8");
  console.log(
    `ROADMAP.md synced! Progress: ${doneBoxes.length}/${allBoxes.length} (${autoUpdatedCount} auto-check updates, ${daysLeft} days until Jan 31 credit cutoff, ${hardcodedVercelCount} vercel.app refs left).`
  );
}

main().catch((err) => {
  console.error("roadmap:sync failed:", err);
  process.exit(1);
});
