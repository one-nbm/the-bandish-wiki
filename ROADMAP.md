# The Bandish Wiki — Dynamic Roadmap (`beta-5.3` → `rc-1` → `v1.0.0` + \$300 OCR Sprint)

> Run `npm run roadmap:sync` anytime to refresh live database counts, countdowns, and auto-verified checkboxes. Manual tasks (`[ ]` without an `<!-- auto:... -->` tag) are preserved across syncs.

<!-- BEGIN:LIVE_STATUS -->
## Live Status _(auto-synced 2026-12-15 06:41 UTC)_

- **Overall Progress:** `██░░░░░░░░░░░░░░░░░░ 11% (6/54)`
- **Latest Git Tag:** `beta-5.3.17` · **Hardcoded `vercel.app` refs left:** `47`
- **$300 GCP Free Credit Cutoff (Jan 31, 2027):** **48 days remaining**
- **Live Domain:** `bandish.wiki` ⏳ Not live yet · `vercel.app → bandish.wiki` 301 ⏳ Pending

| Archive Metric | Live Count |
|---|---:|
| Public Bandishes | **217** (148 with recordings · **68%**) |
| Total Bandishes in DB | **3,460** (3,243 private archival) |
| Raag Pages | **146** (58 with public bandishes · 88 empty) |
| Open OCR Staging Queue | **2,446** |
| Books Indexed (Total DB Rows) | Kalpadruma: **1,891** · Kramik: **1,168** · Raag Sarita: **159** · Bhatkhande Shastra: **0** · Sangeetanjali: **75** |
<!-- END:LIVE_STATUS -->

---

## Dual-Track Overview

- **Track A (Product, Legal, `bandish.wiki` Migration & `v1.0.0`):** Freeze features, add legal/about pages, centralize site URL, clean up sitemap, cut over to `bandish.wiki` with zero-drop 301s, redesign Welcome Screen, ship `rc-1`, run 2-week real-user trial, launch `v1.0.0`.
- **Track B (\$300 Free GCP API Credit Digitization Sprint — Hard Cutoff: Jan 31, 2027):** Digitize all high-value public-domain treatises (*Kramik Pustak Malika* Vols 3/4/6, *Bhatkhande Sangeet Shastra* Vols 1–4, *Sangita Raga-Kalpadruma* Vols 1–3, *Sangeetanjali* privately) before the credit expires, stopping batch runs by **Jan 29, 2027**.

---

## Strategic Guardrails

- ***Raag Sarita* Boundary:** Keep ~25 lyrics-only public entries with **zero** swarlipi PNG scans shown and prominent Sanskar Prakashan purchase links; optionally request formal educational acknowledgment via your guru (direct *shishya* of Pt. C. R. Vyas) once `bandish.wiki` is live.
- **Two-Tier Archival Publication Model:** Never dump 2,000+ unrecorded OCR bandishes unfiltered onto `/`. Keep **Tier 1 (Performance / Audio-Backed Repertoire)** front-and-center, and surface **Tier 2 (Public-Domain Archival Text Corpus)** on `/book/[slug]`, `/raag/[slug]` archival sections, and via a `"With Recordings"` filter pill + *"Know a YouTube recording? Add it"* CTA.

---

## Week 1: Dec 3 – Dec 9, 2026 — Feature Freeze, Legal Foundations & Domain Acquisition

### Track A — Product, Legal & Domain Prep
- [ ] Declare feature freeze on new UI gadgets (`beta-5.3` is feature-complete for RC)
- [ ] Buy `bandish.wiki` (check standard vs. premium renewal pricing, enable auto-renew + WHOIS privacy + registrar lock)
- [ ] Configure `contact@bandish.wiki` email forwarding
- [ ] Create `/about` page (`src/app/about/page.tsx`) <!-- auto:page_about -->
- [ ] Create `/privacy` page (`src/app/privacy/page.tsx`) disclosing Supabase Auth, GA4, Speed Insights, & deletion requests <!-- auto:page_privacy -->
- [ ] Create `/terms` page (`src/app/terms/page.tsx`) with CC BY-SA 4.0 contributor license & copyright/takedown contact <!-- auto:page_terms -->
- [ ] Add scoped `"Beta"` badges on public submission & role application modals only (`PublicBandishSubmitModal.tsx`, `RoleApplicationModal.tsx`) <!-- auto:scoped_beta_badges -->
- [ ] Draft guru outreach note regarding *Raag Sarita* acknowledgment once `bandish.wiki` is live

### Track B — \$300 API Credit Prep
- [x] Verify exact GCP free-trial credit balance & set Billing Budget Alerts at **\$200**, **\$250**, and **\$285**
- [ ] Download public-domain PDFs for **Kramik Pustak Malika Vols 3, 4, 6** (`bandish_files/Kramik Pustak Malika/p3.pdf`, `p4.pdf`, `p6.pdf`) <!-- auto:pdf_kramik_346 -->
- [ ] Download public-domain PDFs for **Sangita Raga-Kalpadruma Vols 2 & 3** (`bandish_files/Kalpadruma/`) <!-- auto:pdf_kalpadruma_23 -->
- [ ] Run 10-page cost dry-run on `bandish_files/Bhatkande Sangeet Shastra/1.pdf`

---

## Week 2: Dec 10 – Dec 16, 2026 — SEO Hardening, Single Site URL & Monitoring

### Track A — Infrastructure & SEO Hygiene
- [ ] Centralize all `bandish-wiki.vercel.app` references into `NEXT_PUBLIC_SITE_URL` (`0` hardcoded references remaining in `src/` & `scripts/`) <!-- auto:zero_hardcoded_vercel -->
- [ ] Exclude empty raag pages (`0` public bandishes) from `src/app/sitemap.ts` and mark them `noindex, follow` on `/raag/[slug]` <!-- auto:sitemap_excludes_empty_raags -->
- [ ] Add dynamic Open Graph image (`src/app/opengraph-image.tsx` or `src/app/bandish/[id]/opengraph-image.tsx`) <!-- auto:opengraph_image -->
- [ ] Install production error monitoring (`@sentry/nextjs`) <!-- auto:sentry_installed -->
- [ ] Add GitHub Actions CI workflow (`.github/workflows/ci.yml` running `tsc`, `lint`, `build`) <!-- auto:ci_workflow -->

### Track B — \$300 API Credit Sprint (Batch 1)
- [x] Run overnight OCR on **Kramik Pustak Malika Vols 3 & 4** (`>= 800` total Kramik rows in DB) <!-- auto:db_kramik_batch1 -->
- [ ] Run newline repair + Pass-2 mudra normalization + missing raag seeding on new Kramik rows

---

## Week 3: Dec 17 – Dec 23, 2026 — `bandish.wiki` Cutover & Welcome Screen Redesign

### Track A — Zero-Drop Domain Migration (`bandish-wiki.vercel.app` → `bandish.wiki`)
- [ ] Add `bandish.wiki` (primary) & `www.bandish.wiki` in Vercel Project Domains and verify SSL
- [ ] Update Supabase Auth Site URL & Redirect URLs + Google Cloud OAuth Authorized Origins/URIs for `https://bandish.wiki`
- [ ] Set `NEXT_PUBLIC_SITE_URL=https://bandish.wiki` in Vercel Production env vars
- [ ] Configure permanent `301` redirect in `proxy.ts` from `bandish-wiki.vercel.app` → `https://bandish.wiki` (excluding verification files) and verify live <!-- auto:live_301_redirect -->
- [ ] Verify `https://bandish.wiki` responds HTTP 200 live <!-- auto:live_bandish_wiki -->
- [ ] Submit **Change of Address** in Google Search Console (old `vercel.app` property → `bandish.wiki`) + submit new sitemap
- [ ] Submit **Site Move** in Bing Webmaster Tools + host IndexNow key on `bandish.wiki` & run `npm run indexnow`
- [ ] Add `https://bandish.wiki` to GA4 web stream (`G-XELFB1P2TX`) and smoke-test sign-in, search, scans, & preferences

### Track A (Part 2) — Welcome Screen Redesign (`WelcomeScreen.tsx`)
- [x] Run `/impeccable critique src/components/WelcomeScreen.tsx` baseline
- [x] Remove inaccurate `"notated, translated"` tagline and AI purple blur gradient from `WelcomeScreen.tsx` <!-- auto:welcome_tagline_fixed -->
- [x] Showcase real sample bandish excerpt (Devanagari + transliteration), audio count, source book links, & Contribute CTA

### Track B — \$300 API Credit Sprint (Batch 2)
- [ ] Complete OCR on **Kramik Pustak Malika Vol 6** (`>= 1,200` total Kramik rows in DB) <!-- auto:db_kramik_complete -->
- [ ] Run overnight OCR on **Bhatkhande Sangeet Shastra Vols 1–4** (`>= 200` Bhatkhande Shastra rows in DB) <!-- auto:db_bhatkhande_shastra -->

---

## Week 4: Dec 24 – Dec 30, 2026 — Tag `rc-1` & Two-Tier Archival UX

### Track A — Release Candidate 1
- [x] Add `"With Recordings"` filter toggle chip on `/` (`src/app/page.tsx`) <!-- auto:with_recordings_filter -->
- [ ] Add *"No reference recording linked yet — Suggest one"* CTA card on `/bandish/[id]` when `youtube_renditions` is empty
- [ ] Separate **Verified / Recorded** vs. **Archival Book Corpus** sections on `/raag/[slug]`
- [ ] Run `/impeccable audit` across `/`, `/bandish/[id]`, `/raag/[slug]`, `/book/[slug]`, `/editor`
- [ ] Tag `rc-1` in git on `https://bandish.wiki` <!-- auto:git_tag_rc1 -->

### Track B — \$300 API Credit Sprint (Batch 3 — *Kalpadruma*)
- [ ] Complete remaining pages of **Sangita Raga-Kalpadruma Vol 1** & **Vol 2** (`>= 3,000` total Kalpadruma rows in DB) <!-- auto:db_kalpadruma_v2 -->
- [ ] Run stanza-break repair & Pass-2 mudra normalization on new Kalpadruma rows

---

## Weeks 5–6: Dec 31, 2026 – Jan 13, 2027 — Real-User RC Trial & Final Major Book Scans

### Track A — RC Trial (Bug Fixes Only)
- [ ] Recruit 5–10 real testers (guru, students, outside vocalists) to search, switch scripts/themes, and submit ≥1 bandish or rendition each
- [ ] Monitor Sentry (`0` unhandled errors for 7 straight days) and GSC redirect/index reports
- [ ] Ship `rc-2` (bug fixes only, no new features)

### Track B — \$300 API Credit Sprint (Batch 4)
- [ ] Complete OCR on **Sangita Raga-Kalpadruma Vol 3** (`>= 4,500` total Kalpadruma rows in DB) <!-- auto:db_kalpadruma_v3 -->
- [ ] Scan **Sangeetanjali Vols 1–6** into private archival staging (`is_published = false`) + any additional public-domain treatises

---

## Week 7: Jan 14 – Jan 20, 2027 — `v1.0.0` Launch & Public-Domain Rollout

### Track A — Official Launch
- [ ] Tag `v1.0.0` in git on `https://bandish.wiki` <!-- auto:git_tag_v1 -->
- [ ] Publish Curated Wave 1 of verified public-domain *Kramik* bandishes across top 20–30 raags (`>= 300` public bandishes in DB) <!-- auto:db_public_300 -->
- [ ] Re-run `npm run indexnow` and soft-announce `bandish.wiki` in Hindustani classical music communities

### Track B — Automated YouTube Matching (Free Quota)
- [ ] Run YouTube Data API free-quota matcher to queue candidate reference recordings into `/editor` for 1-click approval
- [ ] Run Pass-2 mudra normalization + transliteration resync across all newly ingested rows

---

## Week 8: Jan 21 – Jan 31, 2027 — Final \$300 Credit Sweep & Billing Cutoff

### Track B — Hard Cutoff (By Jan 29, 2027)
- [ ] Spend remaining \$20–\$45 credit on blurry-page re-OCR / final missing chapters
- [ ] Stop all Vertex/Gemini batch scripts by **Jan 29, 2027** and lock GCP billing/quotas so no paid charge triggers on Feb 1
- [ ] Export full local JSON/SQL archival backup of `bandishes`, `raags`, and `staging_bandishes`

### Track A — Post-Migration Check
- [ ] Verify 4-week post-migration GSC & Bing recovery on `bandish.wiki`
- [ ] Re-run `/impeccable critique` on `WelcomeScreen.tsx` & `PreferencesProvider.tsx` (target: `32+/36`)
