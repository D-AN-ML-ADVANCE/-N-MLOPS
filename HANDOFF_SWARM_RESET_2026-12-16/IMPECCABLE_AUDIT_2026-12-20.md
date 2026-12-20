---
target: .
p3_count: 5
total_score: 12
max_score: 20
p0_count: 0
p1_count: 3
p2_count: 7
target_identity: "file:/mnt/d/Hospital-Management-main/Hospital-Management-main"
timestamp: 2026-12-20T17-09-28Z
slug: project
---
# Impeccable Audit — QueueLess Frontend

Target: whole project (`/` landing, public route set, 7 staff consoles, `/clinic-2d`, `/clinic-2d/classic`), build `BIpTESI5wOZIeJPGEMUXW`, Chromium 1260 (Playwright), viewports 320×568 / 390×844 / 1280×900 (rendered checks) plus mobile 390×844 for detector URL scans. No fixes applied.

## Audit Health Score

| # | Dimension | Score | Key Finding |
|---|-----------|-------|-------------|
| 1 | Accessibility | 2 | WCAG AA contrast failures on `/admin`, `/hospital`, closed-room rows in clinic lists (2.7:1–3.6:1), 33 touch targets <24px on `/hospital`, 47 on `/clinic-2d/classic`@320, Recharts charts focusable but unnamed on `/admin` |
| 2 | Performance | 3 | 3D route ships 488KB JS / 593KB total (2.0s load on 4G); every route preloads 74KB fonts including unused Geist_Mono; classic map renders 4169 DOM nodes |
| 3 | Theming | 2 | 18 CSS tokens and 1073 token class uses, but 850 raw hex literals in TSX, mixed Tailwind palette, and zero dark-mode support |
| 4 | Responsive Design | 2 | 0 horizontal overflow in all 50 route×viewport checks, but touch targets <44px on 50/50 combos and <24px on 10 routes; 112-char prose lines on `/privacy` desktop |
| 5 | Implementation Integrity | 3 | Coherent product-specific system (843-key EN/HI i18n, deterministic 3D map, zero TODO/placeholder copy); detector warnings mostly craft/style drift |
| **Total** | | **12/20** | **Acceptable (significant work needed)** |

**Rating bands**: 18-20 Excellent · 14-17 Good · 10-13 Acceptable · 6-9 Poor · 0-5 Critical.

## Implementation Integrity Verdict

**PASS** — the implementation expresses a coherent, product-specific system rather than interchangeable template output:
- Domain-true surfaces: patient OTP flow, live OPD board, reception dispatch, doctor console, doctor-room console, hospital setup, admin analytics, 3D/2D clinic maps, coordination twin, patient journey — all tied to hospital queue semantics.
- Full bilingual copy: `lib/i18n.tsx` hash `6ac75579`, 843 EN = 843 HI keys, 1117 literal `t()` call sites resolve, 0 missing keys, 0 `[PERSON_NAME]`/`[HOSPITAL_NAME]` placeholders.
- Verified rendered consistency: every one of 24 routes has exactly one `<main>`, one `<h1>`, no skipped heading levels, no duplicate IDs, unique `<title>`, non-empty meta description, `lang="en"`; 0 page errors in 50 rendered page loads; 0 `window.confirm` calls.
- Detector: source scan returns 1 warning (`ai-color-palette`: `text-indigo-600` stat at `app/admin/page.tsx:626`); URL scans return quality/craft warnings (undersized text, nested cards, kicker pattern, text occlusion) which were spot-verified and classified below. Several heuristics are false positives: `first-viewport-column-overflow` on `/clinic-2d` (first viewport genuinely contains map + selected-room detail) and `dark-glow` on `/opds` (intentional blue shadow on the dark CTA card).

## Executive Summary

- Audit Health Score: **12/20 (Acceptable)**
- Issues: **P0 = 0 · P1 = 3 · P2 = 7 · P3 = 5** (15 total)
- Top issues:
  1. Contrast failures below WCAG AA in `/admin` (4), `/hospital` (3), closed-room rows in both clinic lists, and Recharts legend text colored by series fills (2.54:1–3.68:1).
  2. Touch targets below the 24px WCAG 2.5.8 floor: `/hospital` add buttons 16–20px tall (33 controls), `/clinic-2d/classic` SVG room targets shrink below 24px at 320px (47), console header links 16px tall.
  3. `/admin` charts expose 4 focusable `svg`/`g` elements (Recharts accessibility layer) without accessible names or a data-table alternative.
  4. 281 instances of functional text below 11px (10px labels across `/opds` cards, `/admin` KPIs, `/clinic-2d` chips, `/reception/twin`).
  5. 13 SVG map labels on `/clinic-2d/classic` (1280) are 33–100% covered by the legend and A/B pill overlays (P701–P703, P006, parking labels, "CỔNG CHÍNH").
- Next steps: fix contrast/tokens and touch targets first (`colorize`, `adapt`), add chart accessible names (`harden`), then typography, overlay layout, motion, and perf (`typeset`, `layout`, `animate`, `optimize`), finishing with `polish`.

## Detailed Findings by Severity

### P1 — Major (fix before release)

**[P1] Text contrast below WCAG AA on staff consoles, chart legends and closed-room rows**
- **Location**: `app/admin/page.tsx:626` (indigo stat), `:614` (`text-blue-600`), `:636` (`text-emerald-600`), `:708` (`bg-amber-600 text-white` "Manage OPD →"), `:895-901` (Recharts legend inherits `#3b82f6`/`#10b981` series fills); `app/hospital/page.tsx:475` (`text-ink-subtle` #62748e on `bg-surface-muted` #f1f5f9, 4.35:1), `:640` (`bg-amber-50 text-amber-600`, 3.09:1), `:593` (`text-amber-600` on canvas, 3.06:1); `app/clinic-2d/Clinic3DClient.tsx:1234` + `app/clinic-2d/Clinic2DClient.tsx:2344` (`opacity-70` on closed rows → `#7d8898` 3.6:1 and `#919eb0` 2.7:1).
- **Category**: Accessibility
- **Impact**: Low-vision users and users on bright hospital screens lose labels/legends; admin chart legend colors and closed-room metadata are the worst (2.54–3.68:1).
- **WCAG/Standard**: WCAG 2.2 SC 1.4.3 Contrast (Minimum) AA — 4.5:1 normal text.
- **Recommendation**: use token colors meeting 4.5:1 on white/50-tint backgrounds (e.g. `text-ink-muted` or darker amber/blue/emerald 700–800 steps), set Recharts legend text via `formatter`/`wrapperStyle` to `var(--color-ink-muted)`, and replace `opacity-70` on closed rows with an explicit muted token that still passes 4.5:1.
- **Suggested command**: `$impeccable colorize`

**[P1] Touch targets below 24×24px (WCAG 2.5.8)**
- **Location**: `app/hospital/page.tsx:346` (`+ Add department` 129×20; `+ Add doctor` 82×16 × dept rows, 33 targets <24 at 390 and 1280), `app/hospital/page.tsx:658/675` (`px-3 py-1 text-[11px]` action buttons), `app/clinic-2d/Clinic2DClient.tsx` (SVG room `g[role=button][tabindex=0]`: 47 targets <24px at 320px, 31×25 at 390), `app/opds/page.tsx` footer/nav links (35×16 to 104×16), console header links `Sign out` 50×16 / `Public View ↗` 83×16 / `Coordination map ↗` 127×16 / `Reception desk ↗` 115×16, `app/admin/rooms` toggle 16×16, `LanguageSwitcher` pills 60–63×24.
- **Category**: Responsive / Accessibility
- **Impact**: On phones and touch kiosks these are hard to hit without zooming; hospital staff use tablets at reception/rooms.
- **WCAG/Standard**: WCAG 2.2 SC 2.5.8 Target Size (Minimum) AA — 24×24 CSS px (or spacing exception); best practice 44×44.
- **Recommendation**: give explicit `min-h-11`/`min-w-11` (or `p-2.5`) to add/edit/toggle buttons and header links; keep them in flow; for the 2D SVG map add a zoomed hit padding (invisible larger rect per room or minimum on-screen size at 320) or expose the room list as the primary target set; fix `admin/rooms` toggle.
- **Suggested command**: `$impeccable adapt`

**[P1] Admin charts are focusable but have no accessible name or alternative**
- **Location**: `app/admin/page.tsx:755-902` and `:1070` (four ResponsiveContainer/Recharts charts: hourly trend, load donut/breakdown, department workload bars, weekly bars). Rendered audit found 4 focusable `svg`/`g` elements (`tabindex="0"`) with empty accessible names at both 1280 and 390.
- **Category**: Accessibility
- **Impact**: Keyboard/screen-reader users tab into charts and hear nothing identifying the metric, period or values; no data table fallback exists.
- **WCAG/Standard**: WCAG 2.2 SC 1.1.1 Non-text Content and SC 4.1.2 Name, Role, Value (A).
- **Recommendation**: wrap each chart with `role="img"` + `aria-label` summarizing metric/period/totals (or `aria-labelledby`), or add `<figure><figcaption>` plus a visually-hidden data table; ensure Recharts accessibility layer inherits that name.
- **Suggested command**: `$impeccable harden`

### P2 — Minor (fix in next pass)

**[P2] 281 instances of functional text below 11px**
- **Location**: `/opds` 121 instances (all `text-[10px]` labels: "Attending Specialist", "In Queue", "Est. Wait", "Now Serving", "OPD Hours" in `OpdCard`, `app/opds/page.tsx:104-160`), `/admin` 40 (`text-[10px]` KPI labels), `/clinic-2d` 30, `/reception/twin` 25, `/` 1 ("Smart Hospital Flow" 10px at `app/page.tsx`).
- **Category**: Accessibility / Typography
- **Impact**: 10px uppercase labels become unreadable on phones and at 100% zoom on 1080p hospital monitors.
- **Recommendation**: raise functional labels to ≥11px (card labels ≥12px ideal), keep tracking but reduce letter-spacing where needed; audit `text-[10px]` occurrences repo-wide.
- **Suggested command**: `$impeccable typeset`

**[P2] 2D classic overlay legend and A/B pill occlude SVG map labels (13 occlusions at 1280)**
- **Location**: `app/clinic-2d/Clinic2DClient.tsx` map overlays `div.m-3…sm:absolute sm:bottom-3 sm:left-3` (legend, added `sm:max-w-[44%]`) and `div.absolute.bottom-3.right-3…` (A/B pill); inside the SVG they cover `text` labels: "★ CỔNG CHÍNH — SẢNH P404" (80% covered), "⇥ Lối thoát hiểm Đông" (100%), "Bãi xe phía trước · Xe m…" (78%), "BÃI XE Ô TÔ" (100%), P701 (100%), P702 (100%), P703 (33%), P006 (100%), "Tổng đài"/"& Hỗ trợ" (100%), "máu" (100%), "⇤ Lối thoát hiểm Tây" (86%), "BÃI XE MÁY" (50%).
- **Category**: Responsive / Layout
- **Impact**: Map labels for lower rooms, parking and exits are hidden behind controls at desktop width; hospital visitors lose spatial cues.
- **Recommendation**: reserve bottom inset in the map viewBox (pad SVG viewBox or scale map box) so overlays sit on empty margin, place legend/pill in flow below the map on `sm+`, or move them to a collapsible chip.
- **Suggested command**: `$impeccable layout`

**[P2] Motion: pulse/ping animations have no reduced-motion alternative**
- **Location**: `app/opds/page.tsx:361,387,479,562`, `app/doctor/page.tsx:590,772`, `app/admin/page.tsx:473`, `app/queue/[id]/QueueClient.tsx:691` (`animate-pulse`/`animate-ping` without `motion-reduce:animate-none`); 172 `transition` utility uses vs 39 `motion-reduce:transition-none`; no global `prefers-reduced-motion` rule in `app/globals.css`.
- **Category**: Accessibility / Motion
- **Impact**: Blinking status dots, pulsing skeleton cards and a ping halo continue for motion-sensitive users; vestibular/attention discomfort on queued boards that stay open all day.
- **WCAG/Standard**: WCAG 2.3.3 Animation from Interactions (AAA advisory) / reduced-motion best practice (SC 2.2.2 cautious).
- **Recommendation**: add `motion-reduce:animate-none` to all animated status dots/skeletons (or a CSS media query turning them into static marks), keep functional state via text color/fill; 3D/2D already honor reduced motion via JS.
- **Suggested command**: `$impeccable animate`

**[P2] Performance: unused font preload + 3D payload + classic DOM size**
- **Location**: `app/layout.tsx:2-14` loads `Geist` and `Geist_Mono`; `font-mono` is used 0 times in `app`/`components`, yet every route preloads 74KB of font files (`link` transfer). `/clinic-2d` 488KB JS + 25KB CSS (593KB total, load 2.0s on 4G desktop, FCP 912ms); `/clinic-2d/classic` renders 4169 DOM nodes (FCP 820ms local, 1008ms 4G); baseline script on every route 168–200KB. Measured cold local FCP: `/` 200ms, `/opds` 256ms, `/clinic-2d` 588ms, `/clinic-2d/classic` 820ms, `/verify` 204ms, `/login/staff` 328ms (Chromium 1260, 4G = 1.6Mbps/150ms RTT).
- **Category**: Performance
- **Impact**: First paint on hospital 4G sits ~0.9–1.0s FCP and ~1.7–2.2s load; every page pays for a font weight nobody uses. Classic map on low-end phones is render-heavy.
- **Recommendation**: remove Geist_Mono (or scope to the single page that needs it), subset/limit Geist weights, verify 3D chunk split (dynamic import `@react-three/drei` GLTF loader only when needed), virtualize/collapse the 48-room list DOM, lazy-load `/clinic-2d/classic` SVG heavy layers.
- **Suggested command**: `$impeccable optimize`

**[P2] Theming: hardcoded hex palette, mixed token systems, no dark mode**
- **Location**: 850 hex literals across `app/**` + `components/**` (top: `#ffffff`×98, `#334155`×65, `#64748b`×60, `#38bdf8`×36, `#94a3b8`×32) alongside 1073 token class usages; 24 arbitrary `bg-[#hex]` utility classes (`bg-[#f8fafc]`×10, `bg-[#f6f9fc]`×8, `bg-[#dbeafe]`×3, etc.); `dark:`/`prefers-color-scheme` usage = 0 files; `app/globals.css` defines 18 tokens under `@theme` (no dark variants).
- **Category**: Theming
- **Impact**: Palette drift (detector flagged `text-indigo-600` at `app/admin/page.tsx:626` against the emerald/blue system), no dark mode for overnight staff consoles, and recoloring requires hunting hex values in SVG/clinic scenes.
- **Recommendation**: migrate inline hex and arbitrary Tailwind colors onto semantic tokens (add amber/danger-subtle/room palettes in `@theme`), consolidate chart colors into tokens, decide whether dark mode is in scope (if yes use `@media (prefers-color-scheme)`/theme class tokens; if not document intentionally).
- **Suggested command**: `$impeccable colorize`

**[P2] Visual density/slop: nested cards, dark glow, pulsing dots**
- **Location**: detector URL findings: `nested-cards` 54 total (`/opds` 24, `/clinic-2d` 1–2, rest on admin/doctor cards), `pulsing-dot` 6, `dark-glow` 2 (`/opds` colored blue glow shadow on dark CTA card), `kicker-above-heading` 18 routes; source `rounded-2xl` repeated 16× in `app/opds/page.tsx`.
- **Category**: Implementation Integrity / Craft advisory
- **Impact**: On `/opds` cards sit inside card inside card (outer 2xl card > inner rounded-xl doctor panel > 2-col stat cards > serving strip), flattening hierarchy and inflating chrome; glow/pulse accents compete with live data.
- **Recommendation**: keep one card elevation per hierarchy level on `/opds` (use dividers/sections for inner groups), replace pulsing status dots with static colored dots + label, tone glow shadows to standard elevation.
- **Suggested command**: `$impeccable quieter`

**[P2] `/privacy` prose runs 107–115 characters per line on desktop**
- **Location**: `/privacy` policy sections (detector `line-length`: 7 paragraphs at ~107–115 chars on 2–3 rendered lines), rendered at 1280 without inner `max-w`/prose measure.
- **Category**: Responsive / Typography
- **Impact**: Long policy lines are tiring to track; harder for low-vision readers.
- **Recommendation**: constrain prose column to ~65–75ch (`max-w-[68ch]` or `max-w-3xl` inner wrapper) while keeping cards full width.
- **Suggested command**: `$impeccable typeset`

### P3 — Polish (nice to fix)

- **[P3] Kicker-above-heading pattern on 18 routes** — every page opens with an uppercase eyebrow (`PORTAL ACCESS`, `LIVE OPD WAIT-TIME TRANSPARENCY`, `PATIENT JOURNEY · UC07`…). **Suggested**: `$impeccable polish`.
- **[P3] Straggler last-word lines** — 2–4 per public page (`/` "see.", "queue.", "analytics."; `/opds` 3–4; clinic pages 4). **Suggested**: `$impeccable polish` (add `text-wrap: pretty` or reword).
- **[P3] Flat type hierarchy on `/clinic-2d`** — detector: h3 14px vs body 16px vs h1 18px (largest adjacent step 1.14:1; target 1.25:1). **Suggested**: `$impeccable typeset`.
- **[P3] Em-dash overuse** — 22 em-dashes in `/clinic-2d` body copy (4 page-level findings across routes). **Suggested**: `$impeccable clarify`.
- **[P3] Overused font choice (Geist)** — detector warns primary font Geist covers ~100% of text on all routes; acceptable but indistinguishable. **Suggested**: `$impeccable typeset` (optional brand decision).

## Patterns & Systemic Issues

1. **Contrast lives outside the token set**: tokens in `globals.css` are sound, but components pick Tailwind palette steps (`amber-600` on `amber-50`, `slate-400`/`blue-500`/`emerald-500`, `opacity-70` on closed rows) and chart libraries inherit raw fills as text colors — 9 verified contrast failures across 3 surfaces (admin, hospital, clinic closed rows).
2. **Touch-target discipline is inconsistent**: reachable controls were upgraded to `min-h-[44px]` in many places (filters, chips, nav buttons), but secondary text buttons (`+ Add doctor` 82×16, `px-3 py-1 text-[11px]`, header links) and SVG room buttons still shrink below the 24px AA floor — 33 targets on `/hospital`, 47 on `/clinic-2d/classic`@320.
3. **10px label style is systemic**: `text-[10px]` uppercase micro-labels appear 281 times across cards/KPIs/chips — the single largest detector cluster and the main legibility complaint on small screens.
4. **Overlay composition on the 2D map**: moving legend/pill into the map box fixed the "4600px below map" bug but placed them over SVG labels (13 occlusions) — needs reserved margin, not more overlays.
5. **Motion only partially respects reduced motion**: 3D/2D maps implement JS reduced-motion, but CSS pulse/ping dots and most transitions have no alternative.
6. **Perf budget**: engineering is disciplined in 3D (demand frameloop, 63–103 draw calls, 19–21k tris, small GLBs), yet every route preloads an unused mono font and `/clinic-2d` ships 488KB JS.

## Positive Findings

- **Zero horizontal overflow** in all 50 rendered route×viewport checks (24 routes × 320/390/1280) including long unbroken department/doctor names (recently hardened).
- **Structural a11y baseline is clean**: exactly 1 `<main>` + 1 `<h1>` on every route, no heading-level jumps, no duplicate IDs, unique titles and meta descriptions, `lang="en"` everywhere, 0 unnamed form controls, 0 page errors across audit runs.
- **Focus/keyboard care in core flows**: explicit `focus-visible` rings on almost all controls, skip links, keyboard room picker + WASD/Esc/Home on 3D, inline confirms with focus return (no `window.confirm` anywhere).
- **Internationalization is complete and consistent**: 843 keys × 2 locales at parity, 1117 call sites resolve, numbers via cached `Intl` formatters.
- **3D scene engineering**: soft shadow rig, vertex-baked AO, demand frameloop with 63–103 draw calls and 19–21k triangles, WebGL context-loss recovery verified (restored frame identical), `prefers-reduced-motion` honored.
- **Lean assets**: `public/` is 168KB total (no raster images, 10 GLB furniture/tree models ≤32KB), fonts self-hosted via `next/font`.
- **Deterministic quality gates**: layout/text/hospital-retry/queue/verify/doctor-room gates and the regression suite (`verify3d`, deep25c–30, loop52) all exist and exit 0 on the current build.

## Recommended Actions

1. **[P1] `$impeccable colorize`**: fix the 9 verified contrast color pairs (admin stat/legend/Manage OPD, hospital amber/code chip, `opacity-70` closed rows) and normalize hardcoded hex onto semantic tokens (850 hex literals, no dark mode).
2. **[P1] `$impeccable adapt`**: bring all interactive targets to ≥24px AA (ideally 44px): `/hospital` add/edit/toggle buttons (33 <24px), `/clinic-2d/classic` SVG room targets at 320 (47 <24px), console/header/footer links, `admin/rooms` toggle.
3. **[P1] `$impeccable harden`**: give the 4 `/admin` Recharts charts accessible names and/or a data-table fallback.
4. **[P2] `$impeccable typeset`**: raise 281 sub-11px functional labels to ≥11–12px, constrain `/privacy` prose to ~68ch, flatten `clinic-2d` 14px h3 hierarchy.
5. **[P2] `$impeccable layout`**: stop the 2D map legend/A-B pill from covering 13 SVG labels (reserve bottom inset or move overlays out of the SVG), reduce 54 nested-card occurrences (24 on `/opds`).
6. **[P2] `$impeccable animate`**: add `motion-reduce:animate-none` for pulse/ping and align 172 transitions with reduced-motion handling.
7. **[P2] `$impeccable optimize`**: drop unused Geist_Mono preload (0 `font-mono` uses / 74KB per route), trim `/clinic-2d` 488KB JS and `/clinic-2d/classic` 4169-node SVG.
8. **[P2] `$impeccable quieter`**: tone down dark-glow/pulsing-dot decor and repeated kicker eyebrows where they don't carry meaning.
9. **[P3] `$impeccable clarify`**: reduce em-dash usage (22 in clinic copy) and reword straggler lines.
10. **[P2/P3] `$impeccable polish`**: final pass over the above.

You can ask me to run these one at a time, all at once, or in any order you prefer.

Re-run `$impeccable audit` after fixes to see your score improve.
