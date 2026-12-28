/**
 * Syncs English transliterations and derived titles on DRAFT bandishes ONLY:
 *   1. `public.bandishes` where `is_published = false` (including draft `lyric_versions`)
 *   2. `public.staging_bandishes` where `status IN ('pending', 'needs_review', 'duplicate')`
 *
 * Published bandishes (`is_published = true` or `IS NULL`) are NEVER modified.
 *
 * Usage:
 *   node scripts/sync-draft-transliterations.mjs --dry-run
 *   node scripts/sync-draft-transliterations.mjs --apply [--backup <path>]
 *   node scripts/sync-draft-transliterations.mjs --dry-run --include-public-lyrics
 *   node scripts/sync-draft-transliterations.mjs --apply --include-public-lyrics [--backup <path>]
 */

import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { createClient } from "@supabase/supabase-js";

const ROOT = process.cwd();
const args = process.argv.slice(2);
const APPLY = args.includes("--apply");
const INCLUDE_PUBLIC_LYRICS = args.includes("--include-public-lyrics");
const backupFlagIdx = args.indexOf("--backup");
const BACKUP_PATH = backupFlagIdx >= 0 ? args[backupFlagIdx + 1] : null;

// Load .env.local without external dotenv dependency
function loadEnvLocal() {
  const envPath = path.join(ROOT, ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const rawLine of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}

loadEnvLocal();

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local");
  process.exit(1);
}

// Compile live TS transliterator in-memory so DB sync uses the exact app algorithm
const tsSource = fs.readFileSync(
  path.join(ROOT, "src", "utils", "devanagariTransliterator.ts"),
  "utf8"
);
const compiled = ts.transpileModule(tsSource, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
const trMod = { exports: {} };
new Function("exports", "require", "module", compiled)(
  trMod.exports,
  () => {
    throw new Error("Unexpected require");
  },
  trMod
);
const { transliterateDevanagari, deriveTitleFromDevanagari } = trMod.exports;

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function fetchAllPaginated(queryBuilder) {
  const pageSize = 1000;
  const all = [];
  let from = 0;
  while (true) {
    const { data, error } = await queryBuilder(from, from + pageSize - 1);
    if (error) throw error;
    if (!data || data.length === 0) break;
    all.push(...data);
    if (data.length < pageSize) break;
    from += pageSize;
  }
  return all;
}

async function runPool(items, concurrency, worker) {
  let idx = 0;
  let done = 0;
  const errors = [];
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (true) {
      const current = idx++;
      if (current >= items.length) break;
      try {
        await worker(items[current]);
      } catch (err) {
        errors.push({ id: items[current].id, error: err?.message || String(err) });
      }
      done++;
      if (done % 500 === 0 || done === items.length) {
        console.log(`  progress: ${done}/${items.length}`);
      }
    }
  });
  await Promise.all(runners);
  return errors;
}

async function main() {
  console.log(`Mode: ${APPLY ? "APPLY (writing to Supabase)" : "DRY-RUN (no writes)"}`);

  // 1. Fetch ONLY unpublished draft bandishes (`is_published = false`)
  const draftBandishes = await fetchAllPaginated((from, to) =>
    supabase
      .from("bandishes")
      .select("id, title, is_published, lyrics, lyric_versions")
      .eq("is_published", false)
      .order("id", { ascending: true })
      .range(from, to)
  );

  // Guardrail assertion: never allow any published row into the update plan
  const leakedPublic = draftBandishes.filter((r) => r.is_published !== false);
  if (leakedPublic.length > 0) {
    throw new Error(`Safety abort: found ${leakedPublic.length} non-draft rows in bandishes query!`);
  }

  const bandishUpdates = [];
  for (const row of draftBandishes) {
    const dev = (row.lyrics?.devanagari || "").trim();
    const curEng = row.lyrics?.english || "";
    const curTitle = row.title || "";

    let nextEng = curEng;
    let nextTitle = curTitle;
    if (dev) {
      nextEng = transliterateDevanagari(dev);
      const derived = deriveTitleFromDevanagari(dev, 5);
      if (derived) nextTitle = derived;
    }

    let versionsChanged = false;
    let nextVersions = row.lyric_versions;
    if (Array.isArray(row.lyric_versions) && row.lyric_versions.length > 0) {
      nextVersions = row.lyric_versions.map((ver) => {
        if (!ver || typeof ver !== "object") return ver;
        const vDev = typeof ver.devanagari === "string" ? ver.devanagari.trim() : "";
        if (!vDev) return ver;
        const vNextEng = transliterateDevanagari(vDev);
        if (vNextEng !== (ver.english || "")) {
          versionsChanged = true;
          return { ...ver, english: vNextEng };
        }
        return ver;
      });
    }

    if (nextTitle !== curTitle || nextEng !== curEng || versionsChanged) {
      bandishUpdates.push({
        id: row.id,
        before: { title: curTitle, english: curEng },
        payload: {
          title: nextTitle,
          lyrics: { ...(row.lyrics || {}), english: nextEng },
          ...(versionsChanged ? { lyric_versions: nextVersions } : {}),
        },
        versionsChanged,
      });
    }
  }

  // 2. Fetch ONLY unapproved staging drafts (`status IN ('pending', 'needs_review', 'duplicate')`)
  const stagingDrafts = await fetchAllPaginated((from, to) =>
    supabase
      .from("staging_bandishes")
      .select("id, status, title, lyrics")
      .in("status", ["pending", "needs_review", "duplicate"])
      .order("id", { ascending: true })
      .range(from, to)
  );

  const stagingUpdates = [];
  for (const row of stagingDrafts) {
    const dev = (row.lyrics?.devanagari || "").trim();
    if (!dev) continue;
    const curEng = row.lyrics?.english || "";
    const curTitle = row.title || "";
    const nextEng = transliterateDevanagari(dev);
    const derived = deriveTitleFromDevanagari(dev, 5);
    const nextTitle = derived || curTitle;

    if (nextTitle !== curTitle || nextEng !== curEng) {
      stagingUpdates.push({
        id: row.id,
        before: { title: curTitle, english: curEng },
        payload: {
          title: nextTitle,
          lyrics: { ...(row.lyrics || {}), english: nextEng },
        },
      });
    }
  }

  // 3. Optionally sync ONLY `lyrics.english` (and `lyric_versions[].english`) on published bandishes — NEVER touch `title`!
  let publicBandishes = [];
  const publicUpdates = [];
  if (INCLUDE_PUBLIC_LYRICS) {
    publicBandishes = await fetchAllPaginated((from, to) =>
      supabase
        .from("bandishes")
        .select("id, title, is_published, lyrics, lyric_versions")
        .neq("is_published", false)
        .order("id", { ascending: true })
        .range(from, to)
    );

    for (const row of publicBandishes) {
      const dev = (row.lyrics?.devanagari || "").trim();
      const curEng = row.lyrics?.english || "";
      const nextEng = dev ? transliterateDevanagari(dev) : curEng;

      let versionsChanged = false;
      let nextVersions = row.lyric_versions;
      if (Array.isArray(row.lyric_versions) && row.lyric_versions.length > 0) {
        nextVersions = row.lyric_versions.map((ver) => {
          if (!ver || typeof ver !== "object") return ver;
          const vDev = typeof ver.devanagari === "string" ? ver.devanagari.trim() : "";
          if (!vDev) return ver;
          const vNextEng = transliterateDevanagari(vDev);
          if (vNextEng !== (ver.english || "")) {
            versionsChanged = true;
            return { ...ver, english: vNextEng };
          }
          return ver;
        });
      }

      if (nextEng !== curEng || versionsChanged) {
        // Strictly omit `title` so published bandish titles are NEVER modified
        publicUpdates.push({
          id: row.id,
          title: row.title || "",
          before: { english: curEng, lyric_versions: row.lyric_versions },
          payload: {
            lyrics: { ...(row.lyrics || {}), english: nextEng },
            ...(versionsChanged ? { lyric_versions: nextVersions } : {}),
          },
          versionsChanged,
        });
      }
    }
  }

  console.log(`\nSummary:`);
  console.log(`  bandishes (is_published=false): ${draftBandishes.length} scanned -> ${bandishUpdates.length} to update (${bandishUpdates.filter((u) => u.versionsChanged).length} with lyric_versions)`);
  console.log(`  staging_bandishes (pending/needs_review/duplicate): ${stagingDrafts.length} scanned -> ${stagingUpdates.length} to update`);
  if (INCLUDE_PUBLIC_LYRICS) {
    console.log(`  bandishes (PUBLIC, lyrics ONLY, titles unchanged): ${publicBandishes.length} scanned -> ${publicUpdates.length} to update (${publicUpdates.filter((u) => u.versionsChanged).length} with lyric_versions)`);
  }

  console.log(`\nSample draft bandishes changes (first 5):`);
  for (const u of bandishUpdates.slice(0, 5)) {
    console.log(`  [${u.id}]`);
    console.log(`    title: ${JSON.stringify(u.before.title)} -> ${JSON.stringify(u.payload.title)}`);
    console.log(`    line1: ${JSON.stringify((u.before.english || "").split("\n")[0])} -> ${JSON.stringify((u.payload.lyrics.english || "").split("\n")[0])}`);
  }

  console.log(`\nSample staging_bandishes changes (first 3):`);
  for (const u of stagingUpdates.slice(0, 3)) {
    console.log(`  [${u.id}]`);
    console.log(`    title: ${JSON.stringify(u.before.title)} -> ${JSON.stringify(u.payload.title)}`);
    console.log(`    line1: ${JSON.stringify((u.before.english || "").split("\n")[0])} -> ${JSON.stringify((u.payload.lyrics.english || "").split("\n")[0])}`);
  }

  if (INCLUDE_PUBLIC_LYRICS) {
    console.log(`\nSample PUBLIC bandishes lyrics-only changes (first 5):`);
    for (const u of publicUpdates.slice(0, 5)) {
      console.log(`  [${u.id}] title (unchanged): ${JSON.stringify(u.title)}`);
      console.log(`    line1: ${JSON.stringify((u.before.english || "").split("\n")[0])} -> ${JSON.stringify((u.payload.lyrics.english || "").split("\n")[0])}`);
    }
  }

  if (!APPLY) {
    console.log("\nDry-run complete. Pass --apply to execute updates.");
    return;
  }

  if (BACKUP_PATH) {
    fs.mkdirSync(path.dirname(BACKUP_PATH), { recursive: true });
    fs.writeFileSync(
      BACKUP_PATH,
      JSON.stringify(
        {
          createdAt: new Date().toISOString(),
          bandishes: bandishUpdates.map((u) => ({ id: u.id, ...u.before })),
          staging_bandishes: stagingUpdates.map((u) => ({ id: u.id, ...u.before })),
          public_bandishes: publicUpdates.map((u) => ({ id: u.id, title: u.title, ...u.before })),
        },
        null,
        2
      ),
      "utf8"
    );
    console.log(`\nSaved pre-sync backup snapshot to ${BACKUP_PATH}`);
  }

  console.log(`\nApplying ${bandishUpdates.length} updates to public.bandishes (is_published = false)...`);
  const bandishErrors = await runPool(bandishUpdates, 25, async (u) => {
    const { error } = await supabase
      .from("bandishes")
      .update(u.payload)
      .eq("id", u.id)
      .eq("is_published", false);
    if (error) throw error;
  });

  console.log(`\nApplying ${stagingUpdates.length} updates to public.staging_bandishes...`);
  const stagingErrors = await runPool(stagingUpdates, 25, async (u) => {
    const { error } = await supabase
      .from("staging_bandishes")
      .update(u.payload)
      .eq("id", u.id)
      .in("status", ["pending", "needs_review", "duplicate"]);
    if (error) throw error;
  });

  let publicErrors = [];
  if (INCLUDE_PUBLIC_LYRICS && publicUpdates.length > 0) {
    console.log(`\nApplying ${publicUpdates.length} lyrics-only updates to PUBLIC bandishes (titles untouched)...`);
    publicErrors = await runPool(publicUpdates, 25, async (u) => {
      const { error } = await supabase
        .from("bandishes")
        .update(u.payload)
        .eq("id", u.id)
        .neq("is_published", false);
      if (error) throw error;
    });
  }

  console.log(`\nSync finished:`);
  console.log(`  bandishes (drafts) updated: ${bandishUpdates.length - bandishErrors.length}/${bandishUpdates.length} (errors: ${bandishErrors.length})`);
  console.log(`  staging_bandishes updated: ${stagingUpdates.length - stagingErrors.length}/${stagingUpdates.length} (errors: ${stagingErrors.length})`);
  if (INCLUDE_PUBLIC_LYRICS) {
    console.log(`  bandishes (public lyrics-only) updated: ${publicUpdates.length - publicErrors.length}/${publicUpdates.length} (errors: ${publicErrors.length})`);
  }

  if (bandishErrors.length > 0 || stagingErrors.length > 0 || publicErrors.length > 0) {
    console.error("Errors:", JSON.stringify({ bandishErrors: bandishErrors.slice(0, 10), stagingErrors: stagingErrors.slice(0, 10), publicErrors: publicErrors.slice(0, 10) }, null, 2));
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Sync failed:", err);
  process.exit(1);
});
