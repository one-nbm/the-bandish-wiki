---
target: src/app/editor/verify/page.tsx
total_score: 19
max_score: 40
na_heuristics: 
p0_count: 1
p1_count: 3
target_identity: "file:C:\\Users\\neill\\bandish-wiki\\src\\app\\editor\\verify\\page.tsx"
target_fingerprint: "sha256:6167af84d71d56887d0f1d1ba00d0f1ec3ca2ef734233953ed7bac24a9acc903"
target_path: "C:\\Users\\neill\\bandish-wiki\\src\\app\\editor\\verify\\page.tsx"
timestamp: 2026-12-02T04-24-43Z
slug: src-app-editor-verify-page-tsx
---
Method: dual-agent (A: a6405f79-236a-4fb2-aa89-e3aa50f3cdb0 · B: 3897e37c-a1b1-4a63-971c-b96636046e5e)

### Design Health Score

| # | Heuristic | Score | Key Issue |
|---|-----------|-------|-----------|
| 1 | Visibility of System Status | 2/4 | No loading spinner/label on single-item actions (`isBusy` only dims buttons); no unsaved-changes ("dirty") indicator; clicking diff chips gives zero feedback; top-of-page toast is scrolled out of sight at the form footer. |
| 2 | Match System / Real World | 2/4 | Strong Hindustani taxonomy, but undermined by pipeline jargon (`Admin Staging Gate`, `Staging Row`, `Dual-OCR Cross-Check`), CLI command leaked into empty state (`L934`), `font-mono` lyrics (`L1314`), and 3 conflicting status vocabularies across header, filters, and card badges. |
| 3 | User Control and Freedom | 2/4 | No Undo after Approve/Reject/Duplicate/Bulk actions; no dirty-state guard when switching items or pressing `Alt+←/→` (silently wipes edits); `Esc` doesn't close open bulk drawers; no one-click clear-filters control. |
| 4 | Consistency and Standards | 2/4 | Flat no-shadow rule respected, but 3 conflicting confirmation models (zero confirm on live overwrite, native `window.confirm` on delete, inline drawers on bulk), duplicate `Mark Duplicate`/`Duplicate` buttons, and 5 conflicting border-radius scales (`rounded-lg/xl/2xl/full/[2rem]`). |
| 5 | Error Prevention | 1/4 | Bulk defaults (`Private Drafts`, duplicate exclusion) are smart, but single-item publish has zero client validation for empty required fields or `[?]` markers, zero confirmation before overwriting a live published bandish (`L1473`), global `Ctrl+Enter` fires while typing inside textareas even with a duplicate warning active, and edits vanish silently on item switch. |
| 6 | Recognition Rather Than Recall | 2/4 | Side-by-side scan + editor helps, but 3 shifting status labels, unexplained queue `%` badges, unlabeled icon-only toolbar controls (`contrast`, `invert_colors`, `open_in_new`), non-auto-scrolling queue strip, and diff chips that don't show which pass is active create friction. |
| 7 | Flexibility and Efficiency | 3/4 | Good power shortcuts (`Ctrl+Enter`, `Alt+←/→`), one-click `Sync English`/`Sync Title`, `Use Pass A/B`, and bulk actions; held back by missing `Ctrl+S`, missing `data-lenis-prevent` on zoomed scan & queue scrollboxes, and non-collapsible per-book metadata. |
| 8 | Aesthetic and Minimalist Design | 2/4 | ~350–450px of stacked top chrome (header + 3 stats + 7 filter pills + persistent bulk bar) pushes the scan halfway down the screen; sticky left column exceeds 100vh and clips; 7/8 cognitive load checklist failures. |
| 9 | Error Recovery | 1/4 | Top-of-page error toast is invisible when triggered from the bottom action bar; `handleReplaceDiffWord` silently no-ops on `∅`, appends omitted words to the end of the entire song, replaces only the first occurrence of repeated mukhra words, and overwrites manual English edits without warning. |
| 10 | Help and Documentation | 2/4 | Footer shortcut legend and bulk disclaimer copy are clear, but `[?]` uncertainty markers, the `97%` threshold, and what `Overwrite Existing Published Bandish` preserves (e.g., YouTube renditions) are unexplained. |
| **Total** | | **19/40** | **Poor (47.5%) — works on the happy path, but safety gaps, broken diff-click mechanics, accessibility failures, and chrome overload hurt sustained archival work** |

---

### Design Specificity Verdict

**LLM assessment:** Functional Hindustani domain logic wrapped in a generic Tailwind CRUD shell (~40% faithful to Bandish Wiki's *"The Melodic Archive"* identity in `DESIGN.md`). The domain nouns (`Raag`, `Taal`, `Lay`, `Gharana`, 300 DPI book citations, Devanagari-first source of truth) are genuinely tailored, and `AGENTS.md`'s flat no-shadow & `z-index` strata rules are strictly honored. However, `DESIGN.md`'s tactile pill language (`rounded-full` buttons, `rounded-[2.5rem]` cards, `cubic-bezier(0.34,1.56,0.64,1)` spring physics, tonal `m3-secondary` / `m3-tertiary` accents) is replaced by boxy `rounded-lg`/`rounded-xl` admin controls, raw Tailwind `amber-*`/`emerald-*`/`gray-*` utility colors, `font-mono` lyrics styled like terminal logs, and developer CLI copy in the empty state.

**Deterministic scan:**
- **`impeccable detect --json src/app/editor/verify`:** Exited `0` with `[]` (`0` mechanical detector findings across `page.tsx` and `VerifyQueueClient.tsx`; `0` false positives; `0` `shadow-*` violations).
- **Supplemental mechanical audit (`eslint` + static HTML/a11y/CSS scan):** Caught **1 ESLint error** (`react-hooks/set-state-in-effect` at `VerifyQueueClient.tsx:199` — 10 synchronous `setState` calls inside `useEffect` on `activeItem?.id`), **2 ESLint warnings** (`react-hooks/exhaustive-deps` at `:209`, `@next/next/no-img-element` at `:1025`), plus concrete accessibility and responsive defects: 10 unassociated/misapplied `<label>` elements, 20 `material-symbols-rounded` spans missing `aria-hidden="true"` (exposing raw ligature strings like `"chevron_left"`, `"contrast"`, `"lock_open_right"` to assistive tech), 5 unlabeled icon-only buttons, missing `aria-pressed`/`aria-expanded`/`aria-live`, low-contrast dark-mode focus borders (`#6750A4` on `#141218` ≈ 2.3:1), WCAG AA text contrast failures (`text-gray-400` at 2.54:1 light, `text-gray-500` at 3.55:1 dark), missing route `<title>` in `page.tsx`, and mobile overflow on non-wrapping flex rows (`Scope:`, `Visibility:`, scan toolbar, search bar). Confirmed `active:scale-98` compiles cleanly in Tailwind v4 (not a compiler error, though off-spec from `DESIGN.md`'s `active:scale-95`).
- **Visual overlays:** Skipped — no native browser automation / mutable DOM injection tool is exposed in this harness, and `/editor/verify` is admin-gated behind Supabase auth (`307` redirect for unauthenticated requests). No browser overlay was injected.

---

### Overall Impression
The core idea — pairing a 300 DPI book scan with Devanagari-first proofreading, dual-OCR cross-checking, and thoughtful bulk defaults — is strong and clearly built for real musicological work. What drags it down is **operational fragility and chrome bloat**: ~400px of stacked admin bars crush the proofreading workspace, clicking diff chips can silently corrupt lyrics, and high-stakes actions (live overwrite, `Ctrl+Enter`, switching items with unsaved edits) lack basic safety nets. Tightening the shell into a true viewport-locked proofreading cockpit with rock-solid safety rails and real accessibility will easily jump this from 19/40 into the low-to-mid 30s.

---

### What's Working
1. **300 DPI Scan Viewer with Dark-Mode Reading Aids (`VerifyQueueClient.tsx:945–1047`):** Pairing the cropped header scan with `High Contrast` and `Invert Scan Colors` (`invert(1) hue-rotate(180deg)`) shows genuine care for reading vintage Indian print in dark mode.
2. **Devanagari-First Source-of-Truth Flow (`:1270–1317`):** Leading the editor with large Devanagari lyrics and one-click `Sync English` / `Sync Title` matches how an archivist actually verifies printed bandishes.
3. **Conservative Bulk Safeguards (`:818–918`):** Automatically skipping matched duplicates, defaulting bulk acceptance to `Private Drafts`, displaying exact scoped counts, and surfacing the `"Scanned using OCR · May not be accurate"` reminder prevents accidental mass-publishing disasters.

---

### Priority Issues

1. **[P0] Unprotected High-Stakes Actions, Silent Edit Loss & React State-in-Effect Error**
   - **What:** Navigating via Queue Strip, `Alt+←/→`, filters, or search silently destroys unsaved edits (`:197–209`, which also triggers ESLint's `react-hooks/set-state-in-effect` error); `Overwrite Existing Published Bandish` (`:1473`) executes in one click with zero confirmation; global `Ctrl+Enter` (`:562`) fires while typing inside inputs/textareas and publishes live even when `matchedExisting` flags a duplicate or `[?]` / blank required fields exist; approving from the `Duplicates` filter omits `"duplicates"` from auto-advance (`:400`), snapping the user back to index 0.
   - **Why it matters:** Across a 160-bandish *Raag Sarita* session, one stray keypress or click wipes painstaking Devanagari edits or corrupts a live, bookmarked community bandish.
   - **Fix:** Key the form editor by `activeItem.id` (eliminating the `useEffect` state cascade), track `isDirty` with a save/discard guard before item switch, guard global shortcuts when focused inside text controls or when a bulk panel/duplicate warning is open, block live publish on empty required fields or unresolved `[?]` markers, replace `window.confirm` + instant overwrite with a unified flat M3 inline confirmation showing a field diff, include `"duplicates"` in auto-advance, and move the toast to a fixed bottom-right `z-70` `aria-live` container with a 6-second Undo option.
   - **Suggested command:** `/impeccable harden`

2. **[P1] Broken Dual-OCR Diff Click Mechanics & Silent Clobbering of Manual English Edits**
   - **What:** `handleReplaceDiffWord` (`:287–298`) calls `setEnglish` inside `setDevanagari`'s updater, silently no-ops when clicking `A: ∅` / `B: ∅`, appends missing words to the end of the entire song (`${prev} ${newToken}`), replaces only the *first* matching substring in the document (corrupting earlier repeated mukhra words), unconditionally wipes manual English phonetic tweaks, and never marks a clicked diff chip resolved. Diff buttons (`:1105–1121`) are also ~18–20px tall (below WCAG 2.5.8 24×24px minimum target size).
   - **Why it matters:** Dual-OCR diff triage is the core differentiator of this screen; silent no-ops and wrong-line replacements destroy trust in the tool.
   - **Fix:** Reconstruct replacements by exact token index/offset instead of `String.prototype.replace`, support deletion when clicking `∅`, decouple English re-sync behind an opt-in "Auto-sync English" toggle (or explicit button), mark resolved diff chunks with a muted checkmark state, and increase chip hit targets to at least `min-h-7 px-2.5`.
   - **Suggested command:** `/impeccable harden`

3. **[P1] Above-the-Fold Chrome Overload, Sticky Column Clipping & Mobile Overflow**
   - **What:** ~350–450px of top chrome (header + 3 summary cards + 10-control filter bar with 7 status pills + persistent Bulk Actions bar) pushes the scan halfway down the viewport; the `lg:sticky lg:top-24` left column (`:945`) stacks scan + diff + queue (~105–120vh) and clips at the bottom; inner scroll boxes (`:1023`, `:1139`) omit `data-lenis-prevent` and `.m3-scrollbar` so root Lenis hijacks scrolling; non-wrapping flex rows (`Scope:`, `Visibility:`, 7-button scan toolbar, search container missing `min-w-0`, bottom secondary actions) overflow horizontally on mobile (`<440px`).
   - **Why it matters:** Forces awkward double-scrolling on laptops and breaks layout on narrow screens during long proofreading sessions.
   - **Fix:** Merge header counts + filters into one compact workspace bar with ≤4 top-level buckets (`Needs Review`, `Ready`, `Duplicates`, `More ▾`), tuck `Bulk Actions` behind a single toolbar trigger button, make the desktop split-view a viewport-locked shell (`lg:h-[calc(100vh-8.5rem)]`) with `data-lenis-prevent` + `m3-scrollbar` on both panes, move the Queue Strip into a collapsible rail/popover, collapse secondary per-book metadata (`Composer`, `Tradition`, `Book Source`, `Reviewer Notes`) behind a clean disclosure, and add `flex-wrap` + `min-w-0` on all toolbar/bulk/search rows.
   - **Suggested command:** `/impeccable distill` (and `/impeccable layout`)

4. **[P1] Pervasive Accessibility Failures (Labels, Ligatures, Focus Contrast, Landmarks)**
   - **What:** 9 unassociated `<label>` elements (`:1273–1439`), `<label>` misused on the Lay button group (`:1394`), unlabeled Book `<select>` (`:658`) and search `<input>` (`:710`), 20 `material-symbols-rounded` spans missing `aria-hidden="true"`, 5 icon-only buttons without `aria-label`, missing `aria-pressed`/`aria-expanded`/`aria-current`/`aria-live`, dark-mode input focus borders failing 3:1 (`#6750A4` on `#141218` ≈ 2.3:1), text contrast failures (`text-gray-400` at 2.54:1 light; `text-gray-500` at 3.55:1 dark), and missing route `<title>` metadata in `page.tsx`.
   - **Why it matters:** Keyboard-only and screen-reader admins cannot reliably identify inputs, icon buttons, toggle states, or validation errors.
   - **Fix:** Add explicit `id`/`htmlFor` pairs (`<fieldset><legend>` for Lay), `aria-hidden="true"` on every icon span, `aria-label` + `aria-pressed`/`aria-expanded`/`aria-current` across all toggles/controls, visible `focus-visible:outline-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark focus-visible:outline-offset-2`, WCAG-compliant hint text (`text-gray-600 dark:text-gray-400`), `export const metadata` on `page.tsx`, and safe `alt` fallback when page numbers are null.
   - **Suggested command:** `/impeccable audit`

5. **[P2] Fragmented Disposition Actions, Shifting Terminology & Design System Drift**
   - **What:** Up to 8 competing disposition buttons on screen (including duplicated `Mark Duplicate` + `Duplicate`), 3 different vocabularies for the same statuses (`Needs Review` / `Diff Flagged` / `needs review`; `High-Confidence` / `Clean Match` / `pending`), `font-mono` lyrics (`:1314`), CLI developer commands in the empty state (`:934`), and boxy `rounded-lg`/`rounded-xl` buttons with zero spring motion instead of `DESIGN.md`'s pill (`rounded-full`) tactile language and tonal `m3-secondary`/`m3-tertiary` tokens.
   - **Why it matters:** Increases decision fatigue on every bandish and makes the verification cockpit feel bolted on rather than native to Bandish Wiki.
   - **Fix:** Unify on one status vocabulary everywhere; simplify the sticky footer to 1 primary (`Approve & Publish` or `Overwrite Existing`), 1 secondary (`Save Private`), and a `More ▾` pill menu (`Save Progress`, `Mark Duplicate`, `Reject`, `Delete`); adopt `rounded-full` buttons with `active:scale-95` + spring bezier; render English lyrics in `font-sans leading-relaxed`; replace developer CLI copy with clean archival guidance.
   - **Suggested command:** `/impeccable clarify` (and `/impeccable polish`)

---

### Persona Red Flags

- **Alex (Impatient Power User):** `Alt+→` silently wipes unsaved edits; no `Ctrl+S` save or `Esc` to close bulk panels; zooming to `150%` fights Lenis scroll because `data-lenis-prevent` is missing; resolving an item under `Duplicates` snaps back to item #1.
- **Sam (Accessibility-Dependent User):** All 10 form inputs announce without labels; screen reader speaks raw ligatures (`"arrow_back Editor Dashboard"`, `"layers_clear"`, `"lock_open_right"`); `focus:outline-none` leaves invisible 2.3:1 dark focus borders; non-`aria-live` toast vanishes after 4.5s off-screen.
- **Riley (Deliberate Stress Tester):** Clicking `A: ∅` / `B: ∅` diff tokens silently fails or appends to the end of the song; hitting `Ctrl+Enter` inside a textarea publishes empty or `[?]`-marked records live with zero validation; one click on `Overwrite Existing Published Bandish` mutates live production data without confirmation.
- **Meera (Bandish Wiki Archivist & Vocalist):** Clicking a single Devanagari diff word unconditionally overwrites her careful manual phonetic English tweaks; duplicate lyrics live inside a collapsed `<details>` block instead of side-by-side comparison; `font-mono` lyrics + 400px of top chrome + permanently expanded `Book Source`/`Tradition`/`Composer` fields create severe fatigue across a 160-bandish session.

---

### Minor Observations
- Add `rel="noopener noreferrer"` to `<Link target="_blank">` at `VerifyQueueClient.tsx:1199, 1250`.
- Guard `img alt` at `:1027` so null page numbers don't render `"… page undefined"`, and add an explicit min-height container to avoid CLS when switching scans.
- Auto-scroll the active item into view inside the Queue Strip (`scrollIntoView({ block: "nearest" })`) when navigating via keyboard.
- Hide or simplify the Book `<select>` (`:658`) when only one book exists in staging.
- Use `@alerix/m3-loading-indicator` (already in `package.json`) for single-item `isBusy` states.
- Check `body.overflow-x-hidden` in `src/app/layout.tsx:73` — switching to `overflow-x-clip` guarantees `lg:sticky` never breaks across browsers.

---

### Questions to Consider
1. Why is an archivist verifying 160 *Raag Sarita* bandishes scrolling past ~400px of summary cards, 7 filter pills, and bulk bars — plus 5 constant per-book metadata fields — on every single song instead of keeping the scan + Devanagari lyrics in 85% of the viewport?
2. Aren't your safety rails inverted when `Delete Staging Row` triggers a confirmation dialog while `Overwrite Existing Published Bandish` mutates a live, bookmarked bandish in a single click?
3. What if Pass A/B disagreements were highlighted or synced directly against the Devanagari editor (with resolved checkmarks and an opt-in English auto-sync) instead of a disconnected box under the scan?
