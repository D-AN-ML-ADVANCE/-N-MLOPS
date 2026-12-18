/**
 * Clinic2D v82 — i18n adoption proof (static AST + real dictionaries).
 *
 * Reads the real lib/i18n.tsx dictionaries (EN + HI) and the real
 * app/clinic-2d/Clinic2DClient.tsx source. For every `t("clinic.*")` call in
 * the 2D client it prints line -> key -> EN -> HI, and asserts:
 *   - the component actually wires useI18n() (const { t } = useI18n())
 *   - exactly 16 existing clinic.* keys / 18 call sites are applied (pinned map)
 *     + batch2 P1 (16 keys / 24 sites) + batch2 P2 first 40 keys present in dict
 *     (33 keys / 35 sites in 2D; the other 7 of the 40 are 3D-only)
 *     + batch2 P2 remaining 45 keys live in i18n v88 (26 keys / 28 sites here;
 *     the other 19 have no 2D site)
 *   - each key exists in BOTH dictionaries, EN != HI, EN has no Vietnamese
 *     diacritics, HI contains Devanagari
 *   - dictionary parity itself: EN count == HI count, 0 enOnly / 0 hiOnly
 *   - no unknown `clinic.*` key is called from the 2D client
 *
 * Usage: node clinic2d_v82_i18n.mjs [--client <path>] [--i18n <path>]
 * Negative controls point --client / --i18n at mutated copies in /tmp.
 *
 * LIMITS: static. No React render, no browser. It proves the wiring and the
 * dictionary values, not the laid-out text.
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..", "frontend");
const ts = require(path.join(root, "node_modules", "typescript"));

const argv = process.argv.slice(2);
const arg = (flag, fallback) => {
  const i = argv.indexOf(flag);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};
const CLIENT = path.resolve(arg("--client", path.join(root, "app/clinic-2d/Clinic2DClient.tsx")));
const I18N = path.resolve(arg("--i18n", path.join(root, "lib/i18n.tsx")));

const clientSrc = fs.readFileSync(CLIENT, "utf8");
const i18nSrc = fs.readFileSync(I18N, "utf8");

// ---- parse dictionaries (same key extraction as clinic2d_v79_regress) ----
const enBlock = i18nSrc.slice(i18nSrc.indexOf("const en = {"), i18nSrc.indexOf("export type TranslationKey"));
const hiBlock = i18nSrc.slice(i18nSrc.indexOf("const hi: Record<TranslationKey, string> = {"), i18nSrc.indexOf("const dictionaries"));
const allKeys = (s) => [...s.matchAll(/^\s*"([^"]+)":/gm)].map((m) => m[1]);
const enKeys = allKeys(enBlock), hiKeys = allKeys(hiBlock);
const enOnly = enKeys.filter((k) => !hiKeys.includes(k));
const hiOnly = hiKeys.filter((k) => !enKeys.includes(k));

function clinicMap(block) {
  const map = new Map();
  for (const m of block.matchAll(/^\s*"(clinic\.[^"]+)":\s*"((?:[^"\\]|\\.)*)"/gm)) {
    map.set(m[1], JSON.parse(`"${m[2]}"`));
  }
  return map;
}
const enClinic = clinicMap(enBlock), hiClinic = clinicMap(hiBlock);

// ---- extract t("clinic.*") call sites from the 2D client ------------------
const VI = /[\u00C0-\u1EF9]/;
const sf = ts.createSourceFile(CLIENT, clientSrc, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TSX);
const lineOf = (n) => sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1;
const sites = [];
function visit(node) {
  if (ts.isCallExpression(node)) {
    const callee = node.expression.getText(sf);
    const a0 = node.arguments[0];
    if (callee === "t" && a0 && (ts.isStringLiteral(a0) || ts.isNoSubstitutionTemplateLiteral(a0))) {
      const key = a0.text;
      if (key.startsWith("clinic.")) sites.push({ line: lineOf(node), key });
    }
  }
  ts.forEachChild(node, visit);
}
visit(sf);

const EXPECTED_COUNTS = {
  "clinic.searchLabel": 1,
  "clinic.searchPlaceholder": 1,
  "clinic.clearSearch": 1,
  "clinic.clearFilters": 2,
  "clinic.filterZone": 1,
  "clinic.filterCategory": 1,
  "clinic.filterOpen": 1,
  "clinic.onlyOpen": 3,
  "clinic.detailDoctor": 1,
  "clinic.detailHours": 1,
  "clinic.detailOffHours": 1,
  "clinic.detailLocation": 1,
  "clinic.detailServices": 1,
  "clinic.listSort": 1,
  "clinic.listEmpty": 1,
  "clinic.showAllRooms": 1,
};
// Batch2 P1 (round 86): pinned exact counts, checked as one aggregate gate so
// the v82 gate count stays at 30.
const P1_COUNTS = {
  "clinic.skipRoomList": 1,
  "clinic.home": 1,
  "clinic.pageTitle2d": 1,
  "clinic.zoneLabel": 2,
  "clinic.categoryLabel": 2,
  "clinic.openNow": 5,
  "clinic.closed": 4,
  "clinic.zoomIn": 1,
  "clinic.zoomOut": 1,
  "clinic.homeView": 1,
  "clinic.fullscreenEnter": 1,
  "clinic.hint2d": 1,
  "clinic.legendTitle": 1,
  "clinic.resultsCount": 1,
  "clinic.opdQueue": 2,
  "clinic.registerNow": 1,
};
// Batch2 P2 (round 88): 40 P2 keys exist in the dictionary; 7 of them have
// no 2D site (3D-only: modeGroup, map3dLabel, pickerPrev, pickerSelect,
// pickerGroup, pickerCurrent, dragToWalk), so 33 keys / 35 sites are pinned
// here with exact counts. Folded into the same aggregate gate so the v82
// gate count stays at 30 and the criteria are not loosened.
const P2_COUNTS = {
  "clinic.searchShortcutTitle": 1,
  "clinic.fullscreenExit": 2,
  "clinic.fullscreenExitTitle": 2,
  "clinic.fullscreenEnterTitle": 1,
  "clinic.homeViewTitle": 1,
  "clinic.zoomInTitle": 1,
  "clinic.zoomOutTitle": 1,
  "clinic.zoomAtMax": 1,
  "clinic.zoomAtMin": 1,
  "clinic.zoomControls": 1,
  "clinic.map2dLabel": 1,
  "clinic.detailPanelLabel": 1,
  "clinic.roomFunction": 1,
  "clinic.waitingSim": 1,
  "clinic.noWaitingPerson": 1,
  "clinic.noQueue": 1,
  "clinic.queueBusy": 1,
  "clinic.journeyNextTitle": 1,
  "clinic.journeyFirstStep": 1,
  "clinic.journeyLastStep": 1,
  "clinic.journeyFirstStepLabel": 1,
  "clinic.journeyLastStepLabel": 1,
  "clinic.journeyPrevLabel": 1,
  "clinic.journeyNextLabel": 1,
  "clinic.nearestRooms": 1,
  "clinic.relatedRooms": 1,
  "clinic.bookAhead": 1,
  "clinic.routeFromGate": 1,
  "clinic.routeFromAmbulance": 1,
  "clinic.hideRoute": 1,
  "clinic.copyLink": 1,
  "clinic.linkCopied": 1,
  "clinic.viewAll": 1,
};
// Round 89: the remaining 45 P2 keys are live in lib/i18n.tsx (parity 527).
// 26 of them have a 2D site (28 sites: filterNoneTitle x2, listCount x2).
// No 2D site for: 2dWaitSimLower (not added; use clinic.waitingSim) and
// waitBadge / shortWait (3D-only), plus 16 other 3D-only keys.
const P2B_COUNTS = {
  "clinic.roomListTitle": 1,
  "clinic.sortRelevance": 1,
  "clinic.sortMapOrder": 1,
  "clinic.emptyOpen": 1,
  "clinic.emptySearch": 1,
  "clinic.filterNoneTitle": 2,
  "clinic.hintTouchShort": 1,
  "clinic.footerNote": 1,
  "clinic.registerTitle": 1,
  "clinic.bookAheadTitle": 1,
  "clinic.copyLinkTitle": 1,
  "clinic.sortStatus": 1,
  "clinic.listCount": 2,
  "clinic.headerMeta2d": 1,
  "clinic.waitBusyBadge": 1,
  "clinic.waitCardLine": 1,
  "clinic.waitPanelLine": 1,
  "clinic.2dNoOnline": 1,
  "clinic.2dReceptionTitle": 1,
  "clinic.2dReceptionNote": 1,
  "clinic.2dBookingNotice": 1,
  "clinic.2dClosedNotice": 1,
  "clinic.2dBadgeOpenShort": 1,
  "clinic.2dBadgeClosedShort": 1,
  "clinic.2dWaitShort": 1,
  "clinic.longWait": 1,
};
// Batch3 (round 92): 27 batch3 2D keys applied (P1 6 + P2 3 + P3 18).
// headerMeta2dShort was deduped to clinic.headerMetaShort (v93), so the
// 2D client now calls headerMetaShort. Folded into the aggregate gate so
// the v82 gate count stays at 30 and criteria are not loosened.
const P3_COUNTS = {
  "clinic.headerMetaShort": 1,
  "clinic.2dWaitingInline": 1,
  "clinic.walkDistance": 1,
  "clinic.routeSummary": 1,
  "clinic.viewing": 1,
  "clinic.allLabel": 2,
  "clinic.allZones": 1,
  "clinic.allCategories": 1,
  "clinic.waitInline": 1,
  "clinic.filterQuery": 1,
  "clinic.openOnlySr": 1,
  "clinic.kbHelp2d": 1,
  "clinic.map2dDesc": 1,
  "clinic.pointsAria": 1,
  "clinic.journeySectionAria": 1,
  "clinic.journeyProgress": 1,
  "clinic.journeyPrevAria": 1,
  "clinic.journeyNextAria": 1,
  "clinic.nearestRoomsAria": 1,
  "clinic.relatedRoomsAria": 1,
  "clinic.viewRelatedAria": 1,
  "clinic.routeStepsAria": 1,
  "clinic.roomAriaBusy": 1,
  "clinic.roomAriaWait": 1,
  "clinic.roomAriaNoQueue": 1,
  "clinic.filterOptionSr": 2,
  "clinic.viewNearestAria": 1,
};
const ALL_EXPECTED = { ...EXPECTED_COUNTS, ...P1_COUNTS, ...P2_COUNTS, ...P2B_COUNTS, ...P3_COUNTS };
const EXPECTED_SITES = Object.values(ALL_EXPECTED).reduce((a, b) => a + b, 0);

const counts = {};
for (const s of sites) counts[s.key] = (counts[s.key] || 0) + 1;

const results = [];
const ok = (name, pass, detail = "") => results.push({ name, pass: !!pass, detail });

// wiring
ok("useI18n imported", /import\s*\{\s*useI18n\s*\}\s*from\s*"@\/lib\/i18n"/.test(clientSrc));
ok("const { t } = useI18n() present", /const\s*\{\s*t\s*\}\s*=\s*useI18n\(\)/.test(clientSrc));
ok("exactly one useI18n() hook call", (clientSrc.match(/=\s*useI18n\(\)/g) || []).length === 1, `${(clientSrc.match(/=\s*useI18n\(\)/g) || []).length} hook call(s)`);

// pinned sites/keys
ok(`sites == ${EXPECTED_SITES}`, sites.length === EXPECTED_SITES, String(sites.length));
ok("keys applied == 32 + P1 + 33 P2 + 26 P2b + 27 P3 exact counts (no stray key)", Object.keys(counts).length === Object.keys(ALL_EXPECTED).length && sites.every((s) => ALL_EXPECTED[s.key] !== undefined) && Object.entries(ALL_EXPECTED).every(([k, v]) => counts[k] === v), JSON.stringify({ ...Object.fromEntries(Object.keys(P1_COUNTS).map((k) => [k, counts[k] ?? 0])), ...Object.fromEntries(Object.keys(P2_COUNTS).map((k) => [k, counts[k] ?? 0])), ...Object.fromEntries(Object.keys(P2B_COUNTS).map((k) => [k, counts[k] ?? 0])), ...Object.fromEntries(Object.keys(P3_COUNTS).map((k) => [k, counts[k] ?? 0])) }));
for (const [key, exp] of Object.entries(EXPECTED_COUNTS)) {
  ok(`${key} x${exp}`, counts[key] === exp, String(counts[key] || 0));
}

// dictionaries
ok("dict parity EN == HI", enKeys.length === hiKeys.length, `${enKeys.length}/${hiKeys.length}`);
ok("dict enOnly == 0", enOnly.length === 0, enOnly.join(","));
ok("dict hiOnly == 0", hiOnly.length === 0, hiOnly.join(","));
ok("dict parity == EN==HI (>=330)", enKeys.length === hiKeys.length && enKeys.length >= 330, `${enKeys.length}/${hiKeys.length}`);

// every called key resolves in both dicts and is translated
const rows = [];
let missingEn = 0, missingHi = 0, same = 0, enHasVi = 0, hiNoDev = 0;
for (const s of sites) {
  const en = enClinic.get(s.key);
  const hi = hiClinic.get(s.key);
  if (en === undefined) missingEn++;
  if (hi === undefined) missingHi++;
  if (en !== undefined && hi !== undefined) {
    if (en === hi) same++;
    if (VI.test(en)) enHasVi++;
    if (!/[\u0900-\u097F]/.test(hi)) hiNoDev++;
  }
  rows.push({ line: s.line, key: s.key, en: en ?? "<MISSING>", hi: hi ?? "<MISSING>" });
}
const resultsCountOk = /t\("clinic\.resultsCount",\s*\{\s*n:\s*matches\.length\s*\}\)/.test(clientSrc) && /\{n\}/.test(enClinic.get("clinic.resultsCount") || "") && /\{n\}/.test(hiClinic.get("clinic.resultsCount") || "");
ok("no unknown clinic.* key (missing EN) + resultsCount {n} vars", missingEn === 0 && resultsCountOk, `${missingEn} resultsCountOk=${resultsCountOk}`);
ok("no unknown clinic.* key (missing HI)", missingHi === 0, String(missingHi));
ok("EN != HI for every applied key", same === 0, String(same));
ok("EN values contain no Vietnamese diacritics", enHasVi === 0, String(enHasVi));
ok("HI values contain Devanagari", hiNoDev === 0, String(hiNoDev));

// ---- print table ---------------------------------------------------------
console.log(`CLIENT=${path.relative(root, CLIENT)} I18N=${path.relative(root, I18N)}`);
console.log(`APPLIED_SITES=${sites.length} DISTINCT_KEYS=${Object.keys(counts).length}`);
console.log("\nLINE | KEY | EN | HI");
for (const r of rows.sort((a, b) => a.line - b.line)) {
  console.log(`${String(r.line).padStart(4)} | ${r.key.padEnd(24)} | ${r.en} | ${r.hi}`);
}
console.log("\nRESULT");
for (const r of results) console.log(`  ${r.pass ? "PASS" : "FAIL"}  ${r.name}  ${r.detail ? `(${r.detail})` : ""}`);
const failed = results.filter((r) => !r.pass);
console.log(`\nGATES: ${results.length - failed.length}/${results.length} PASS`);
console.log("I18N_2D_EXIT:", failed.length ? 1 : 0);
process.exit(failed.length ? 1 : 0);
