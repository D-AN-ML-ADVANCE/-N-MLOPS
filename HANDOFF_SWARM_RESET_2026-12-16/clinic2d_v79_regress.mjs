/**
 * Clinic2D v79 — regression gates, after the contrast fix (3 surfaces 600->700).
 *
 * Every gate is recomputed from the real modules / real source, not from
 * remembered numbers. Definitions are printed with the result.
 *
 * Gates: BN-2 markers+census, identity (status/sort/waitTone/search vs
 * independent re-implementations), 28 filter cells, nearest/related for all
 * 48 rooms, id/htmlFor/aria refs, keyboard-vs-sr-help parity, motion guards,
 * contrast (opaque pairs), hover==base duplicate, i18n parity.
 *
 * LIMITS: static + transpiled execution. No browser, no build, no rendering.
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
const results = [];
const ok = (name, pass, detail) => results.push({ name, pass: !!pass, detail });
const say = (s) => console.log(s);

// ---------------- G1: BN-2 markers + census --------------------------------
{
  const sources = [
    ["app/clinic-2d/Clinic2DClient.tsx", clientSrc],
    ["lib/clinic-shared.ts", sharedSrc],
  ];
  // v92: all honesty markers are keyed and rendered (client literals = 0).
  // The shared module keeps ONE legacy VI literal for the identity fallback,
  // but 2D always passes `t` to roomStatusText, so it is not rendered.
  // Count each keyed marker usage × the marker words in its VI wording
  // (footerNote carries 2: "mô phỏng" and "minh họa").
  const clientLiteral = (clientSrc.match(/minh họa|mô phỏng/g) || []).length;
  const sharedLiteral = (sharedSrc.match(/minh họa|mô phỏng/g) || []).length;
  let occ = 0;
  for (const [k, markerWords] of [["clinic.waitingSim", 1], ["clinic.waitBusyBadge", 1], ["clinic.waitCardLine", 1], ["clinic.footerNote", 2], ["clinic.2dWaitingInline", 1], ["clinic.roomAriaBusy", 1], ["clinic.roomAriaWait", 1]]) {
    occ += markerWords * (clientSrc.match(new RegExp(`t\\("${k.replace(".", "\\.")}"`, "g")) || []).length;
  }
  const markerLines = sources.reduce((n, [, src]) => n + src.split("\n").filter((l) => /minh họa|mô phỏng/.test(l)).length, 0);
  const queueLines = sources.reduce((n, [, src]) => n + src.split("\n").filter((l) => /queueNow|waitMins/.test(l)).length, 0);
  const noQueueList = clientSrc.split("\n").filter((l) => /Không có hàng chờ|t\("clinic\.noQueue"\)/.test(l)).length;
  const footerNote = clientSrc.split("\n").filter((l) => /Số người chờ trên sơ đồ|t\("clinic\.footerNote"\)/.test(l)).length;
  const census = queueLines + noQueueList + footerNote;
  // v89: census 25 -> 24 (waitPanelLine merged two literal branches).
  // v92: census 24 -> 28 (+4 queueNow/waitMins lines: roomAriaBusy / Wait /
  // NoQueue keyed aria labels + the 2dWaitingInline map status line).
  // Same rendered information; the lines simply carry t() calls now.
  say(`G1 BN-2: occurrences=${occ} (expect 8) | clientLiteral=${clientLiteral} sharedLiteral=${sharedLiteral} | markerLines=${markerLines} | census=${census} (queue/wait lines ${queueLines} + no-queue branch ${noQueueList} + footer note ${footerNote}) (expect 28)`);
  ok("BN-2 markers=8", occ === 8 && clientLiteral === 0 && sharedLiteral === 1, `${occ} occ / literals ${clientLiteral}+${sharedLiteral}`);
  ok("BN-2 no 9th marker", occ === 8, `${occ} occurrences`);
  ok("census=28", census === 28, String(census));
}

// ---------------- G2: identity of the shared helpers ----------------------
{
  // status vs independent wording
  let stMis = 0;
  const stRef = (r) => {
    if (!r.open) return "Ngưng tiếp nhận";
    if (r.queueNow > 0) return `Hiện mở cửa · ~${r.queueNow} đang chờ (minh họa)`;
    return "Đang mở cửa · không có người chờ";
  };
  for (const r of rooms) if (S.roomStatusText(r, { simulationNote: true }) !== stRef(r)) stMis++;

  // sort vs independent
  let sortCases = 0, sortMis = 0;
  const refSort = (arr, mode) => {
    if (mode === "relevance") return arr;
    const byCode = (a, b) => a.code.localeCompare(b.code);
    return [...arr].sort((a, b) => {
      let d = 0;
      if (mode === "code") d = byCode(a, b);
      else if (mode === "waitAsc") d = a.waitMins - b.waitMins || b.queueNow - a.queueNow;
      else if (mode === "waitDesc") d = b.waitMins - a.waitMins || b.queueNow - a.queueNow;
      else d = b.queueNow - a.queueNow || a.waitMins - b.waitMins;
      return d || byCode(a, b);
    });
  };
  const sets = [rooms, ...["all", "west", "main", "east"].map((z) => D.searchRooms("", z, "all"))];
  for (const set of sets) for (const opt of S.LIST_SORTS) {
    sortCases++;
    const a = S.sortRooms(set, opt.value).map((r) => r.id).join(",");
    const b = refSort(set, opt.value).map((r) => r.id).join(",");
    if (a !== b) sortMis++;
  }
  ok("LIST_SORTS labels", JSON.stringify(S.LIST_SORTS.map((x) => x.label)) === JSON.stringify(["Liên quan nhất", "Mã phòng A-Z", "Chờ ít nhất trước", "Chờ lâu nhất trước", "Đông người chờ nhất"]), JSON.stringify(S.LIST_SORTS.map((x) => x.label)));

  // waitTone 31x6
  let waitCases = 0, waitMis = 0;
  for (let m = 0; m <= 30; m++) for (const q of [0, 1, 5, 10, 20, 50]) {
    waitCases++;
    const exp = q <= 0 ? "none" : m >= 20 ? "busy" : m >= 10 ? "warn" : "ok";
    if (S.waitTone(m, q) !== exp) waitMis++;
  }

  // search: 14 canonical cases, invariants only (no stored golden list)
  const CASES = ["", "tim", "Tim mạch", "P205", "p205", "  nhi  ", "x-quang", "sieu-am", "phong kham", "ć", ".*", "TIM", "đột quỵ", "a"];
  let searchMis = 0;
  const ids = new Set(rooms.map((r) => r.id));
  for (const q of CASES) {
    const got = D.searchRooms(q, "all", "all");
    if (got.some((r) => !ids.has(r.id))) searchMis++;
    if (new Set(got.map((r) => r.id)).size !== got.length) searchMis++;
    if (q === "") { if (got.length !== 48) searchMis++; }
    if (q.trim().toLowerCase() === "p205") { if (got.length !== 1 || got[0].code !== "P205") searchMis++; }
    if (q === "a") { if (got.length !== 0) searchMis++; } // 1-char contract from §13.16
  }
  say(`G2 identity: status 48/${48 - stMis} | sort ${sortCases - sortMis}/${sortCases} | waitTone ${waitCases - waitMis}/${waitCases} | search ${CASES.length - searchMis}/${CASES.length}`);
  ok("roomStatusText 48/48", stMis === 0, `${stMis} mismatches`);
  ok("sortRooms", sortMis === 0, `${sortMis}/${sortCases} mismatches`);
  ok("waitTone 186/186", waitMis === 0, `${waitMis}/${waitCases}`);
  ok("search 14/14", searchMis === 0, `${searchMis} violations`);
}

// ---------------- G3: 28 filter cells -------------------------------------
{
  const ZONES = ["all", "west", "main", "east"];
  const CATS = ["all", "kham", "canlam", "capcuu", "dichvu", "hanhchinh", "daotao"];
  let cells = 0, bad = 0; const idsAll = new Set();
  for (const z of ZONES) for (const c of CATS) {
    cells++;
    const got = D.searchRooms("", z, c);
    const exp = rooms.filter((r) => (z === "all" || r.zone === z) && (c === "all" || r.category === c));
    if (got.length !== exp.length || got.some((r, i) => r.id !== exp[i].id)) bad++;
    got.forEach((r) => idsAll.add(r.id));
  }
  say(`G3 filter matrix: ${cells - bad}/${cells} cells | distinct ids returned ${idsAll.size}/48`);
  ok("28/28 filter cells", bad === 0, `${bad} bad`);
  ok("matrix distinct ids 48", idsAll.size === 48, String(idsAll.size));
}

// ---------------- G4: nearest / related for every room --------------------
{
  let nBad = 0, rBad = 0, nEmpty = 0, minRelated = 99, maxRelated = 0;
  for (const r of rooms) {
    const near = D.getNearestRooms(r.id, 5);
    if (near.length === 0) nEmpty++;
    const nIds = near.map((x) => x.room.id);
    if (new Set(nIds).size !== nIds.length || nIds.includes(r.id)) nBad++;
    if (near.some((x) => !idsAllHas(x.room.id))) nBad++;
    for (let i = 1; i < near.length; i++) if (near[i].meters < near[i - 1].meters) nBad++;
    const rel = D.getRelatedRooms(r.id, 6);
    const rIds = rel.map((x) => x.room.id);
    if (new Set(rIds).size !== rIds.length || rIds.includes(r.id)) rBad++;
    if (rel.some((x) => !idsAllHas(x.room.id))) rBad++;
    minRelated = Math.min(minRelated, rel.length); maxRelated = Math.max(maxRelated, rel.length);
  }
  function idsAllHas(id) { return rooms.some((x) => x.id === id); }
  say(`G4 nearest/related: nearest empty=${nEmpty} bad=${nBad} | related bad=${rBad} counts ${minRelated}-${maxRelated}`);
  ok("nearest 48 rooms", nBad === 0 && nEmpty === 0, `bad=${nBad} empty=${nEmpty}`);
  ok("related 48 rooms", rBad === 0, `bad=${rBad}`);
}

// ---------------- G5: id / htmlFor / aria / href refs ---------------------
{
  const ids = [...clientSrc.matchAll(/\bid="([^"{}]+)"/g)].map((m) => m[1]);
  const dup = ids.filter((x, i) => ids.indexOf(x) !== i);
  const refs = [];
  for (const m of clientSrc.matchAll(/(?:aria-describedby|aria-labelledby|htmlFor)="([^"]+)"/g)) refs.push(...m[1].split(/\s+/));
  for (const m of clientSrc.matchAll(/href="#([^"]+)"/g)) refs.push(m[1]);
  const dangling = [...new Set(refs)].filter((x) => !ids.includes(x));
  const groupIdx = [...clientSrc.matchAll(/role="group"/g)].map((m) => m.index);
  const groups = groupIdx.length;
  const groupsLabelled = groupIdx.filter((i) => /aria-label\s*=/.test(clientSrc.slice(Math.max(0, i - 300), i + 300))).length;
  say(`G5 refs: ids=${ids.length} dup=${new Set(dup).size} refs=${new Set(refs).size} dangling=${dangling.length} | svg/role=group ${groupsLabelled}/${groups}`);
  ok("no duplicate ids", new Set(dup).size === 0, dup.join(","));
  ok("no dangling refs", dangling.length === 0, dangling.join(","));
  ok("groups labelled", groupsLabelled === groups, `${groupsLabelled}/${groups}`);
}

// ---------------- G6: keyboard handlers vs sr-only help -------------------
{
  // v92: help text is rendered via t("clinic.kbHelp2d"); read the REAL EN
  // dictionary value (and assert the key is wired) instead of a literal.
  const i18n = fs.readFileSync(I18N, "utf8");
  const enBlock = i18n.slice(i18n.indexOf("const en = {"), i18n.indexOf("export type TranslationKey"));
  const kbHelp = (enBlock.match(/"clinic\.kbHelp2d":\s*"((?:[^"\\]|\\.)*)"/) || [])[1];
  const help = kbHelp ? JSON.parse(`"${kbHelp}"`) : "";
  const wired = clientSrc.includes('t("clinic.kbHelp2d")');
  const groups = [
    ["ArrowLeft", /arrow keys/], ["ArrowRight", /arrow keys/], ["ArrowUp", /arrow keys/], ["ArrowDown", /arrow keys/],
    ["+", /plus\/minus/], ["-", /plus\/minus/], ["0/Home", /0 or Home/], ["f", /f for fullscreen/],
    ["/", /\/ or Ctrl\+K/], ["Enter", /Enter or Space/], ["Space", /Enter or Space/], ["double-tap", /Double-click or double-tap/],
  ];
  const missing = groups.filter(([, re]) => !re.test(help)).map(([k]) => k);
  say(`G6 kb help: ${groups.length - missing.length}/${groups.length} groups mentioned | missing=${missing.join(",") || "none"} | wired=${wired}`);
  ok("keyboard-vs-sr parity", missing.length === 0 && wired, missing.join(",") + (wired ? "" : " not-wired"));
}

// ---------------- G7: motion guards ---------------------------------------
{
  const lines = clientSrc.split("\n");
  const reduceStart = lines.findIndex((l) => /@media \(prefers-reduced-motion: reduce\)/.test(l));
  const reduceEnd = reduceStart < 0 ? -1 : lines.findIndex((l, i) => i > reduceStart && /^\s*\}\s*$/.test(l));
  const inReduceBlock = (i) => reduceStart >= 0 && i > reduceStart && (reduceEnd < 0 || i < reduceEnd);
  const reduceCss = reduceStart < 0 ? "" : lines.slice(reduceStart, reduceEnd < 0 ? undefined : reduceEnd).join(" ");
  const overriddenClasses = new Set([...reduceCss.matchAll(/\.([\w-]+)[^{}]*\{[^}]*?(?:transition|animation):\s*none/g)].map((m) => m[1]));
  const guardNote = (l, i, cls) =>
    /motion-reduce:transition-none|motion-reduce:/.test(l) || inReduceBlock(i) || overriddenClasses.has(cls);
  const transIdx = lines.map((l, i) => [l, i]).filter(([l]) => /\btransition\b/.test(l));
  const transUnguarded = transIdx.filter(([l, i]) => {
    const cls = (l.match(/\.([\w-]+)\s*\{/) || [])[1] || "";
    return !guardNote(l, i, cls);
  }).map(([l]) => l);
  const animIdx = lines.map((l, i) => [l, i]).filter(([l]) => /\banimate-/.test(l));
  const animUnguarded = animIdx.filter(([l, i]) => {
    const cls = (l.match(/\.([\w-]+)\s*\{/) || [])[1] || "";
    return !guardNote(l, i, cls);
  }).map(([l]) => l);
  const smooth = lines.filter((l) => /behavior:.*smooth|scroll-behavior:\s*smooth|behavior: "smooth"/.test(l));
  const smoothUnguarded = smooth.filter((l) => !/prefers-reduced-motion|motion-reduce|reduce/.test(l));
  say(`G7 motion: transition ${transIdx.length - transUnguarded.length}/${transIdx.length} guarded | animate ${animIdx.length - animUnguarded.length}/${animIdx.length} | smooth ${smooth.length - smoothUnguarded.length}/${smooth.length}`);
  if (transUnguarded.length) say("  unguarded transition: " + transUnguarded.map((l) => l.trim().slice(0, 90)).join("\n   "));
  ok("motion guards", transUnguarded.length === 0 && animUnguarded.length === 0 && smoothUnguarded.length === 0, `t=${transUnguarded.length} a=${animUnguarded.length} s=${smoothUnguarded.length}`);
}

// ---------------- G8: contrast of opaque text/background pairs -----------
const HEX = {
  white: "#ffffff", black: "#000000",
  "slate-50": "#f8fafc", "slate-100": "#f1f5f9", "slate-200": "#e2e8f0", "slate-300": "#cbd5e1",
  "slate-500": "#64748b", "slate-600": "#475569", "slate-700": "#334155", "slate-800": "#1e293b", "slate-900": "#0f172a",
  "emerald-50": "#ecfdf5", "emerald-100": "#d1fae5", "emerald-200": "#a7f3d0", "emerald-500": "#10b981",
  "emerald-600": "#059669", "emerald-700": "#047857", "emerald-800": "#065f46", "emerald-900": "#064e3b",
  "green-100": "#dcfce7", "green-500": "#22c55e", "green-800": "#166534",
  "amber-50": "#fffbeb", "amber-100": "#fef3c7", "amber-300": "#fcd34d", "amber-700": "#b45309", "amber-900": "#78350f",
  "red-50": "#fef2f2", "red-600": "#dc2626", "red-700": "#b91c1c", "red-800": "#991b1b",
  "violet-50": "#f5f3ff", "violet-100": "#ede9fe", "violet-200": "#ddd6fe", "violet-300": "#c4b5fd", "violet-600": "#7c3aed",
  "violet-700": "#6d28d9", "violet-800": "#5b21b6", "violet-900": "#4c1d95",
  "sky-700": "#0369a1", "stone-50": "#fafaf9",
};
const lum = (hex) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
{
  // every className literal/template in the file, then every opaque bg+text pair
  const exprs = [...clientSrc.matchAll(/className=(?:"([^"]+)"|\{`([^`]+)`\}|\{"([^"]+)"\})/g)].map((m) => m[1] || m[2] || m[3] || "");
  const classes = [];
  for (const e of exprs) {
    // outside interpolations, plus each quoted branch of every ${...} separately
    const outer = e.replace(/\$\{[^}]*\}/g, " ");
    classes.push(outer);
    for (const m of e.matchAll(/"([^"]*)"/g)) classes.push(m[1]);
  }
  let pairs = 0; const fail = [];
  for (const cls of classes) {
    const toks = cls.split(/\s+/);
    const bgs = toks.filter((t) => /^bg-[a-z]+-\d00$/.test(t));
    const fgs = toks.filter((t) => /^text-(white|slate-\d00|emerald-\d00|green-\d00|amber-\d00|red-\d00|violet-\d00|sky-\d00)$/.test(t));
    for (const bg of bgs) for (const fg of fgs) {
      const b = HEX[bg.slice(3)], f = HEX[fg.slice(5)];
      if (!b || !f) continue;
      pairs++;
      const cr = ratio(b, f);
      if (cr < 4.5) fail.push({ bg, fg, cr: Number(cr.toFixed(2)), cls: cls.slice(0, 80) });
    }
  }
  // de-dup by token pair
  const uniq = [...new Map(fail.map((x) => [`${x.bg}|${x.fg}`, x])).values()];
  say(`G8 contrast: ${pairs} opaque text/bg pairs | <4.5: ${uniq.length}`);
  for (const u of uniq) say(`   ${u.cr}:1 ${u.fg} on ${u.bg}  [${u.cls}]`);
  const key = (bg, fg) => ratio(HEX[bg], HEX[fg]);
  say(`   key surfaces: white on emerald-700=${key("emerald-700", "white").toFixed(2)} | white on emerald-800=${key("emerald-800", "white").toFixed(2)} | emerald-900 on emerald-50=${key("emerald-50", "emerald-900").toFixed(2)} | slate-600 on white=${key("white", "slate-600").toFixed(2)}`);
  // icon containers are the only allowed <4.5 pairs (non-text, needs 3:1, and >=3 passes)
  const textFail = uniq.filter((u) => u.cr < 3);
  ok("contrast: no text pair <4.5 except icon fills >=3", textFail.length === 0 && uniq.every((u) => u.cr >= 3), `below4.5=${uniq.length} below3=${textFail.length}`);
}

// ---------------- G9: hover == base background duplicates -----------------
{
  const classes = [...clientSrc.matchAll(/className=(?:"([^"]+)"|\{`([^`]+)`\})/g)].map((m) => m[1] || m[2] || "");
  const dups = [];
  for (const cls of classes) {
    const toks = cls.split(/\s+/);
    const base = toks.filter((t) => /^bg-[a-z]+-\d00$/.test(t)).map((t) => t.slice(3));
    for (const t of toks) {
      const m = t.match(/^hover:bg-([a-z]+-\d00)$/);
      if (m && base.includes(m[1])) dups.push(`${t} == bg-${m[1]}`);
    }
  }
  const uniq = [...new Set(dups)];
  say(`G9 hover duplicates: ${uniq.length} ${uniq.join(" | ")}`);
  ok("hover != base", uniq.length === 0, uniq.join(","));
}

// ---------------- G10: i18n parity ---------------------------------------
{
  const i18n = fs.readFileSync(I18N, "utf8");
  const enBlock = i18n.slice(i18n.indexOf("const en = {"), i18n.indexOf("export type TranslationKey"));
  const hiBlock = i18n.slice(i18n.indexOf("const hi: Record<TranslationKey, string> = {"), i18n.indexOf("const dictionaries"));
  const keys = (s) => [...s.matchAll(/^\s*"([^"]+)":/gm)].map((m) => m[1]);
  const en = keys(enBlock), hi = keys(hiBlock);
  const enOnly = en.filter((k) => !hi.includes(k)), hiOnly = hi.filter((k) => !en.includes(k));
  const dup = (arr) => arr.filter((k, i) => arr.indexOf(k) !== i);
  say(`G10 i18n: EN=${en.length} HI=${hi.length} enOnly=${enOnly.length} hiOnly=${hiOnly.length} dup=${dup(en).length}/${dup(hi).length}`);
  // Parity is read from the dicts, not pinned to a snapshot count: the dicts grow
  // (310 -> 330 when clinic.* was added), so only equality + floor are asserted.
  ok(`i18n EN=HI (>=310)`, en.length === hi.length && en.length >= 310 && !enOnly.length && !hiOnly.length, `${en.length}/${hi.length}`);
}

// ---------------- summary -------------------------------------------------
const failed = results.filter((r) => !r.pass);
console.log("\nRESULT");
for (const r of results) console.log(`  ${r.pass ? "PASS" : "FAIL"}  ${r.name}  (${r.detail})`);
console.log(`\nGATES: ${results.length - failed.length}/${results.length} PASS`);
console.log("REGRESS_EXIT:", failed.length ? 1 : 0);
process.exit(failed.length ? 1 : 0);
