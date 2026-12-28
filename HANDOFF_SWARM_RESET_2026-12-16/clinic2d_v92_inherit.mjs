/**
 * Clinic2D v92 — verify the inherited v92 work (NO source edits by this harness).
 *
 * Proves, against the real sources and the real EN/HI dictionaries:
 *   (a) both roomStatusText call sites pass `simulationNote: true` AND `t`
 *   (b) the 3 sortLabel/labelKey places resolve through the dictionary
 *   (c) the 46 unique P3 keys exist in both dictionaries and 2D applied its
 *       18 P3 keys (27 batch3 2D keys total, with the documented dedup:
 *       headerMeta2dShort -> headerMetaShort)
 *   (d) every t("clinic.*") key used by 2D exists in EN and HI
 *   - placeholder parity for every call site with vars
 *   - behavioural identity: roomStatusText without t == legacy Vietnamese for
 *     48/48 rooms; with t == real EN dict 48/48 (and HI 48/48)
 *   - sortLabel without t == 5/5 legacy VI labels; with t == dict EN/HI 5/5
 *   - 8 illustrative ("minh họa") marker labels remain (weighted key usage)
 *   - remaining Vietnamese literals in 2D are data/signage only (25 records,
 *     chain chrome literals = 0)
 *
 * Usage: node clinic2d_v92_inherit.mjs [--client p] [--shared p] [--data p] [--i18n p]
 * Negative controls point the flags at mutated copies in scratch.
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
const SHARED = path.resolve(arg("--shared", path.join(root, "lib/clinic-shared.ts")));
const DATA = path.resolve(arg("--data", path.join(root, "lib/clinic2d-data.ts")));
const I18N = path.resolve(arg("--i18n", path.join(root, "lib/i18n.tsx")));

const clientSrc = fs.readFileSync(CLIENT, "utf8");
const sharedSrc = fs.readFileSync(SHARED, "utf8");
const i18nSrc = fs.readFileSync(I18N, "utf8");

// ---- dictionaries ---------------------------------------------------------
const enBlock = i18nSrc.slice(i18nSrc.indexOf("const en = {"), i18nSrc.indexOf("export type TranslationKey"));
const hiBlock = i18nSrc.slice(i18nSrc.indexOf("const hi: Record<TranslationKey, string> = {"), i18nSrc.indexOf("const dictionaries"));
const parseDict = (block) => {
  const map = new Map();
  for (const m of block.matchAll(/^\s*"([^"]+)":\s*"((?:[^"\\]|\\.)*)"/gm)) map.set(m[1], JSON.parse(`"${m[2]}"`));
  return map;
};
const en = parseDict(enBlock), hi = parseDict(hiBlock);
const enKeys = [...en.keys()], hiKeys = [...hi.keys()];
const enClinic = new Map([...en].filter(([k]) => k.startsWith("clinic.")));
const hiClinic = new Map([...hi].filter(([k]) => k.startsWith("clinic.")));

const results = [];
const ok = (name, pass, detail = "") => results.push({ name, pass: !!pass, detail });
const say = (s) => console.log(s);

const VI = /[\u00C0-\u1EF9]/;
const placeholders = (s) => [...new Set([...s.matchAll(/\{([A-Za-z0-9_]+)\}/g)].map((m) => m[1]))].sort();
const sortedEq = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

// ---- extract t("clinic.*") sites with vars from 2D client -----------------
const sf = ts.createSourceFile(CLIENT, clientSrc, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TSX);
const lineOf = (n) => sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1;
const sites = [];
const roomStatusCalls = [];
const sortLabelCalls = [];
const visit = (node) => {
  if (ts.isCallExpression(node)) {
    const callee = node.expression.getText(sf);
    const a0 = node.arguments[0];
    if (callee === "t" && a0 && (ts.isStringLiteral(a0) || ts.isNoSubstitutionTemplateLiteral(a0))) {
      const key = a0.text;
      if (key.startsWith("clinic.")) {
        let vars = null;
        const a1 = node.arguments[1];
        if (a1 && ts.isObjectLiteralExpression(a1)) {
          vars = a1.properties.map((p) => (ts.isPropertyAssignment(p) || ts.isShorthandPropertyAssignment(p) ? p.name.getText(sf).replace(/^["']|["']$/g, "") : "?"));
        }
        sites.push({ line: lineOf(node), key, vars });
      }
    }
    if (callee === "roomStatusText") {
      const txt = node.getText(sf);
      const a1 = node.arguments[1];
      const optText = a1 ? a1.getText(sf) : "";
      roomStatusCalls.push({
        line: lineOf(node),
        hasT: /\bt\b/.test(optText),
        simulationTrue: /simulationNote:\s*true/.test(optText),
        argCount: node.arguments.length,
        snippet: txt.slice(0, 140),
      });
    }
    if (callee === "sortLabel") {
      const a1 = node.arguments[1];
      sortLabelCalls.push({
        line: lineOf(node),
        passesT: !!a1 && a1.getText(sf) === "t",
        snippet: node.getText(sf).slice(0, 100),
      });
    }
  }
  ts.forEachChild(node, visit);
};
visit(sf);

const counts = {};
for (const s of sites) counts[s.key] = (counts[s.key] || 0) + 1;
const distinct = Object.keys(counts).sort();

// ---- load shared + data modules (transpiled) ------------------------------
function loadModule(file) {
  const js = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    fileName: file,
  }).outputText;
  const mod = { exports: {} };
  const dir = path.dirname(file);
  const localRequire = (spec) => {
    if (spec.startsWith(".")) {
      const p = path.resolve(dir, spec);
      for (const cand of [p + ".ts", p + ".tsx", p]) if (fs.existsSync(cand)) return loadModule(cand);
    }
    return require(spec);
  };
  new Function("module", "exports", "require", js)(mod, mod.exports, localRequire);
  return mod.exports;
}
const D = loadModule(DATA);
const S = loadModule(SHARED);
const rooms = D.CLINIC_ROOMS;

// ---- 0. dictionary parity --------------------------------------------------
say(`DICT EN=${enKeys.length} HI=${hiKeys.length} clinic=${enClinic.size}/${hiClinic.size}`);
ok("dict parity EN == HI", enKeys.length === hiKeys.length && enKeys.length === 674, `${enKeys.length}/${hiKeys.length}`);
ok("dict clinic.* 190 in both", enClinic.size === 190 && hiClinic.size === 190, `${enClinic.size}/${hiClinic.size}`);

// ---- 1. site/key census ---------------------------------------------------
say(`\n2D_SITES=${sites.length} DISTINCT_KEYS=${distinct.length}`);
ok("2D sites == 137", sites.length === 137, String(sites.length));
ok("2D distinct keys == 118", distinct.length === 118, String(distinct.length));

// ---- (d) no unknown key ---------------------------------------------------
const missingEn = distinct.filter((k) => !enClinic.has(k));
const missingHi = distinct.filter((k) => !hiClinic.has(k));
say(`missing EN=${missingEn.length} HI=${missingHi.length}`);
ok("(d) every 2D key exists in EN dict", missingEn.length === 0, missingEn.join(","));
ok("(d) every 2D key exists in HI dict", missingHi.length === 0, missingHi.join(","));

// translation sanity on applied keys
let same = 0, enHasVi = 0, hiNoDev = 0;
for (const k of distinct) {
  const e = enClinic.get(k), h = hiClinic.get(k);
  if (e === h) same++;
  if (VI.test(e)) enHasVi++;
  if (!/[\u0900-\u097F]/.test(h)) hiNoDev++;
}
ok("EN != HI for every applied key", same === 0, String(same));
ok("EN has no Vietnamese diacritics", enHasVi === 0, String(enHasVi));
ok("HI has Devanagari", hiNoDev === 0, String(hiNoDev));

// ---- placeholder parity ---------------------------------------------------
{
  let mismatch = 0, varsMissing = 0, extraVars = 0; const bad = [];
  for (const s of sites) {
    const pe = placeholders(enClinic.get(s.key) || "");
    const ph = placeholders(hiClinic.get(s.key) || "");
    if (!sortedEq(pe, ph)) { mismatch++; bad.push(`${s.key} EN/HI ${pe}/${ph}`); continue; }
    if (s.vars === null) {
      if (pe.length) { varsMissing++; bad.push(`${s.line} ${s.key} no vars, needs ${pe}`); }
    } else {
      if (!sortedEq([...s.vars].sort(), pe)) { extraVars++; bad.push(`${s.line} ${s.key} vars ${s.vars} != ${pe}`); }
    }
  }
  ok("placeholder parity EN/HI + call vars match", mismatch === 0 && varsMissing === 0 && extraVars === 0, bad.slice(0, 4).join(" | "));
}

// ---- (a) roomStatusText call sites ----------------------------------------
say("\nroomStatusText calls:");
for (const c of roomStatusCalls) say(`  line ${c.line}: t=${c.hasT} simulationNote:true=${c.simulationTrue} args=${c.argCount} | ${c.snippet}`);
ok("(a) exactly 2 roomStatusText call sites", roomStatusCalls.length === 2, String(roomStatusCalls.length));
ok("(a) both pass t and simulationNote: true", roomStatusCalls.every((c) => c.hasT && c.simulationTrue && c.argCount === 2), JSON.stringify(roomStatusCalls));

// shared helper accepts optional t (identity fallback preserved)
ok("shared roomStatusText accepts simulationNote + t", /simulationNote\?: boolean/.test(sharedSrc) && /t\?: ClinicTranslator/.test(sharedSrc));
ok("shared roomStatusText uses t(simulationNote ? statusOpenWaitingSim : statusOpenWaiting", /simulationNote\s*\?\s*"clinic\.statusOpenWaitingSim"\s*:\s*"clinic\.statusOpenWaiting"/.test(sharedSrc));

// ---- (b) sortLabel / labelKey places --------------------------------------
say("\nsortLabel calls in 2D:");
for (const c of sortLabelCalls) say(`  line ${c.line}: passes t=${c.passesT} | ${c.snippet}`);
const labelKeys = [...sharedSrc.matchAll(/labelKey:\s*"(clinic\.[^"]+)"/g)].map((m) => m[1]);
const sortByValue = {
  relevance: "clinic.sortOptionRelevance",
  code: "clinic.sortOptionCode",
  waitAsc: "clinic.sortOptionWaitAsc",
  waitDesc: "clinic.sortOptionWaitDesc",
  queueDesc: "clinic.sortOptionQueueDesc",
};
let keyMapMis = 0;
for (const o of S.LIST_SORTS) if (o.labelKey !== sortByValue[o.value]) keyMapMis++;
ok("(b) exactly 2 sortLabel(..., t) call sites in 2D", sortLabelCalls.length === 2 && sortLabelCalls.every((c) => c.passesT), JSON.stringify(sortLabelCalls.map((c) => c.line)));
ok("(b) shared LIST_SORTS 5/5 labelKey valid in EN+HI dict", S.LIST_SORTS.length === 5 && keyMapMis === 0 && labelKeys.length === 5 && labelKeys.every((k) => enClinic.has(k) && hiClinic.has(k)), `labelKeys=${labelKeys.length} mis=${keyMapMis}`);
ok("(b) 3rd place: sortLabel resolves t(entry.labelKey)", /return t \? t\(entry\.labelKey\) : entry\.label/.test(sharedSrc));

// ---- (c) batch3 / P3 application ------------------------------------------
const P3_46 = [
  "filterQuery", "openOnlySr", "kbHelp2d", "map2dDesc", "pointsAria", "journeySectionAria",
  "journeyProgress", "journeyPrevAria", "journeyNextAria", "nearestRoomsAria", "relatedRoomsAria",
  "viewRelatedAria", "routeStepsAria", "filterZoneActive", "filterCategoryActive", "announceWalkMode",
  "announceOverviewMode", "announceRoute", "announceSelected", "announceJourneyStart", "journeyNavAria",
  "journeyStepsAria", "journeyStepAria", "viewportAria", "modeAriaWalk", "modeAriaOverview",
  "sceneDesc3d", "kbHelpWalk", "kbHelpOverview", "pickerPrevAria", "pickerPrevTitle", "pickerCurrentAria",
  "pickerNextAria", "pickerNextTitle", "pickerFlyTitle", "pickerHint", "waitAria", "roomAriaBusy",
  "roomAriaWait", "roomAriaNoQueue", "filterOptionSr", "viewNearestAria", "announceViewing",
  "pickerFlyAria", "waitAriaBusySuffix", "waitAriaNoQueueSuffix",
].map((k) => "clinic." + k);
const p3MissingDict = P3_46.filter((k) => !enClinic.has(k) || !hiClinic.has(k));
ok("(c) 46 unique P3 keys all in EN+HI dict", P3_46.length === 46 && p3MissingDict.length === 0, p3MissingDict.join(","));

const P3_2D = [
  "clinic.filterQuery", "clinic.openOnlySr", "clinic.kbHelp2d", "clinic.map2dDesc", "clinic.pointsAria",
  "clinic.journeySectionAria", "clinic.journeyProgress", "clinic.journeyPrevAria", "clinic.journeyNextAria",
  "clinic.nearestRoomsAria", "clinic.relatedRoomsAria", "clinic.viewRelatedAria", "clinic.routeStepsAria",
  "clinic.roomAriaBusy", "clinic.roomAriaWait", "clinic.roomAriaNoQueue", "clinic.filterOptionSr",
  "clinic.viewNearestAria",
];
ok("(c) 2D applies its 18 P3 keys", P3_2D.length === 18 && P3_2D.every((k) => distinct.includes(k)), P3_2D.filter((k) => !distinct.includes(k)).join(","));

// All 27 batch3 2D keys (P1 6 + P2 3 + P3 18), headerMeta2dShort deduped to headerMetaShort.
const BATCH3_2D = [
  "clinic.headerMetaShort", "clinic.2dWaitingInline", "clinic.walkDistance", "clinic.routeSummary",
  "clinic.viewing", "clinic.allLabel", "clinic.allZones", "clinic.allCategories", "clinic.waitInline",
  ...P3_2D,
];
const missingB3 = BATCH3_2D.filter((k) => !distinct.includes(k));
ok("(c) all 27 batch3 2D keys applied (dedup headerMetaShort)", BATCH3_2D.length === 27 && missingB3.length === 0, missingB3.join(","));
ok("(c) dedup aliases absent from dict", !enClinic.has("clinic.headerMeta2dShort") && !enClinic.has("clinic.filterOpenOnly") && !enClinic.has("clinic.filterChipAria"));

// ---- runtime: translator from real dict -----------------------------------
const makeT = (dict) => (key, vars) => {
  const template = dict.get(key);
  if (template === undefined) throw new Error("missing key " + key);
  let out = template;
  if (vars) for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v));
  if (/\{[A-Za-z0-9_]+\}/.test(out)) throw new Error(`unsubstituted placeholder in ${key}: ${out}`);
  return out;
};
const tEn = makeT(enClinic), tHi = makeT(hiClinic);

// ---- (a) behavioural: roomStatusText 48/48 identity + dict ----------------
{
  const legacyRef = (r, sim) => {
    if (!r.open) return "Ngưng tiếp nhận";
    if (r.queueNow > 0) return `Hiện mở cửa · ~${r.queueNow} đang chờ${sim ? " (minh họa)" : ""}`;
    return "Đang mở cửa · không có người chờ";
  };
  let idMis = 0, enMis = 0, hiMis = 0, enNoSimMis = 0;
  for (const r of rooms) {
    if (S.roomStatusText(r, { simulationNote: true }) !== legacyRef(r, true)) idMis++;
    if (S.roomStatusText(r, { simulationNote: false }) !== legacyRef(r, false)) idMis++;
    const key = !r.open ? "clinic.closed" : r.queueNow > 0 ? "clinic.statusOpenWaitingSim" : "clinic.statusOpenEmpty";
    const vars = r.open && r.queueNow > 0 ? { n: r.queueNow } : undefined;
    if (S.roomStatusText(r, { simulationNote: true, t: tEn }) !== tEn(key, vars)) enMis++;
    if (S.roomStatusText(r, { simulationNote: true, t: tHi }) !== tHi(key, vars)) hiMis++;
    const key2 = !r.open ? "clinic.closed" : r.queueNow > 0 ? "clinic.statusOpenWaiting" : "clinic.statusOpenEmpty";
    if (S.roomStatusText(r, { simulationNote: false, t: tEn }) !== tEn(key2, vars)) enNoSimMis++;
  }
  say(`\nroomStatusText: rooms=${rooms.length} identityMis=${idMis} ENmis=${enMis} HImis=${hiMis} ENnoSimMis=${enNoSimMis}`);
  ok("(a) roomStatusText without t == 48/48 legacy VI (identity)", rooms.length === 48 && idMis === 0, String(idMis));
  ok("(a) roomStatusText with t == 48/48 real dict EN", enMis === 0, String(enMis));
  ok("(a) roomStatusText with t == 48/48 real dict HI", hiMis === 0, String(hiMis));
  ok("(a) roomStatusText simulationNote:false with t == 48/48 EN", enNoSimMis === 0, String(enNoSimMis));
}

// ---- (b) behavioural: sortLabel 5/5 identity + dict ----------------------
{
  const legacy = ["Liên quan nhất", "Mã phòng A-Z", "Chờ ít nhất trước", "Chờ lâu nhất trước", "Đông người chờ nhất"];
  const gotLegacy = S.LIST_SORTS.map((o) => S.sortLabel(o.value));
  const gotEn = S.LIST_SORTS.map((o) => S.sortLabel(o.value, tEn));
  const gotHi = S.LIST_SORTS.map((o) => S.sortLabel(o.value, tHi));
  const expEn = S.LIST_SORTS.map((o) => enClinic.get(o.labelKey));
  const expHi = S.LIST_SORTS.map((o) => hiClinic.get(o.labelKey));
  say(`sortLabel legacy=${JSON.stringify(gotLegacy)}`);
  say(`sortLabel EN=${JSON.stringify(gotEn)}`);
  ok("(b) sortLabel without t == 5/5 legacy VI identity", JSON.stringify(gotLegacy) === JSON.stringify(legacy), JSON.stringify(gotLegacy));
  ok("(b) sortLabel with t == 5/5 real dict EN", JSON.stringify(gotEn) === JSON.stringify(expEn), JSON.stringify(gotEn));
  ok("(b) sortLabel with t == 5/5 real dict HI", JSON.stringify(gotHi) === JSON.stringify(expHi), JSON.stringify(gotHi));
}

// ---- 8 illustrative markers ----------------------------------------------
{
  const weighted = [
    ["clinic.waitingSim", 1],
    ["clinic.waitBusyBadge", 1],
    ["clinic.waitCardLine", 1],
    ["clinic.footerNote", 2], // VI text carries both "mô phỏng" and "minh họa"
    ["clinic.2dWaitingInline", 1],
    ["clinic.roomAriaBusy", 1],
    ["clinic.roomAriaWait", 1],
  ];
  let markerCount = 0;
  for (const [k, w] of weighted) markerCount += w * (counts[k] || 0);
  const literalClient = (clientSrc.match(/minh họa|mô phỏng/g) || []).length;
  const literalShared = (sharedSrc.match(/minh họa|mô phỏng/g) || []).length;
  const enHasMarker = weighted.every(([k]) => /illustrative|simulat/i.test(enClinic.get(k) || ""));
  say(`\nmarkers: weighted key usage=${markerCount} | literal client=${literalClient} shared=${literalShared} | EN values carry illustrative=${enHasMarker}`);
  ok("8 illustrative marker labels remain (weighted usage)", markerCount === 8, String(markerCount));
  ok("0 illustrative chrome literal left in 2D client", literalClient === 0, String(literalClient));
  ok("shared legacy VI fallback keeps 1 marker (identity only, not rendered: t always passed)", literalShared === 1 && roomStatusCalls.every((c) => c.hasT), String(literalShared));
  ok("all marker keys EN values state illustrative", enHasMarker);
}

// ---- remaining VI literals = data/signage only ---------------------------
{
  const recs = [];
  const collect = (node) => {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      if (VI.test(node.text)) {
        const p = node.parent;
        const isT = ts.isCallExpression(p) && p.expression.getText(sf) === "t" && p.arguments[0] === node;
        if (!isT) recs.push(node.text);
      }
    } else if (ts.isTemplateExpression(node)) {
      let s = node.head.text;
      for (const sp of node.templateSpans) s += "${…}" + sp.literal.text;
      if (VI.test(s)) {
        const p = node.parent;
        const isT = ts.isCallExpression(p) && p.expression.getText(sf) === "t" && p.arguments[0] === node;
        if (!isT) recs.push(s);
      }
    } else if (ts.isJsxText(node)) {
      const t = node.text.replace(/\s+/g, " ").trim();
      if (t && VI.test(t)) recs.push(t);
    }
    ts.forEachChild(node, collect);
  };
  collect(sf);
  say(`remaining VI literal records=${recs.length}: ${recs.map((x) => x.slice(0, 28)).join(" | ")}`);
  // 30 AST literal records = 25 doc data concepts; duplicates are the
  // label/srLabel pair in the zone/category filter tuples. Chrome = 0.
  ok("remaining VI literals == 30 data/signage records (chrome=0)", recs.length === 30, String(recs.length));
  ok("no chrome-ish literal remains (minh họa/Chờ/Đang/Phòng/Cửa/Đóng/Mở)", !recs.some((x) => /minh họa|Đang mở cửa|Ngưng tiếp nhận|Chỉ phòng|Chờ ~|phòng đang mở/i.test(x)));
}

// ---- summary --------------------------------------------------------------
console.log("\nRESULT");
for (const r of results) console.log(`  ${r.pass ? "PASS" : "FAIL"}  ${r.name}${r.detail ? `  (${r.detail})` : ""}`);
const failed = results.filter((r) => !r.pass);
console.log(`\nGATES: ${results.length - failed.length}/${results.length} PASS`);
console.log("V92_INHERIT_EXIT:", failed.length ? 1 : 0);
process.exit(failed.length ? 1 : 0);
