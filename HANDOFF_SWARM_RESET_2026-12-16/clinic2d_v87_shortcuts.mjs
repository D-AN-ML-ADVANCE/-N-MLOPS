/**
 * Clinic2D v87 — "aria-keyshortcuts honesty" audit harness (extended).
 *
 * Reads the real app/clinic-2d/Clinic2DClient.tsx and lib/i18n.tsx, extracts
 * every keyboard/pointer promise (aria-keyshortcuts, title, aria-label, sr-only
 * kb help, JSX text, i18n `clinic.hint2d`), extracts the actual keydown
 * handlers with the TypeScript AST, transpiles them, and EXECUTES them against
 * fake events to prove every promised key has a working path:
 *   - window handler `onKey` ("/", Ctrl/Cmd+K) with typing guard (input,
 *     textarea, select, contentEditable)
 *   - SVG handler `handleSvgKeyDown` (arrows, +/=, -/_, 0/Home, f/F, Enter)
 *     and its room-focus guard for f/F/Home/Enter
 *   - room handler `handleRoomKeyDown` (Enter/Space)
 *   - double-click zoom handler `onDoubleClick` (executed) + touch double-tap
 *     / pinch / wheel wiring (static AST/source assertions)
 *
 * Honesty gate: every promise token parsed out of the declarations above must
 * be covered by at least one PASSING proof tagged with that token. A promise
 * with no handler/proof fails the run.
 *
 * Scope facts asserted: map keys are bound on the <svg> only (not global);
 * search keys are global but suppressed while typing; Esc is browser-native
 * fullscreen exit (no JS handler, documented in title).
 *
 * Usage: node clinic2d_v87_shortcuts.mjs [--client <path>] [--i18n <path>]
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
const src = fs.readFileSync(CLIENT, "utf8");
const i18nSrc = fs.existsSync(I18N) ? fs.readFileSync(I18N, "utf8") : "";
const sf = ts.createSourceFile(CLIENT, src, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TSX);

const results = [];
/** @param {string[]} tags proof tokens this check establishes */
const ok = (name, pass, detail = "", tags = []) => results.push({ name, pass: !!pass, detail, tags });
const has = (needle) => src.includes(needle);

// ---- AST string/text collection (comments excluded by construction) ------
function collectTexts(node, out) {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    out.push(node.text);
  } else if (ts.isTemplateExpression(node)) {
    let s = node.head.text;
    for (const span of node.templateSpans) s += "…" + span.literal.text;
    out.push(s);
  } else if (ts.isJsxText(node)) {
    const t = node.text.replace(/\s+/g, " ").trim();
    if (t) out.push(t);
  }
  ts.forEachChild(node, (c) => collectTexts(c, out));
}
const sourceTexts = [];
collectTexts(sf, sourceTexts);

// i18n hint2d (en + hi) — read-only, outside this lane's ownership, rendered by 2D.
const i18nHint2d = [...i18nSrc.matchAll(/"clinic\.hint2d":\s*"((?:[^"\\]|\\.)*)"/g)].map((m) => JSON.parse(`"${m[1]}"`));
// EN/HI dictionary values for t("clinic.*") keys used by the 2D client (v88):
// promises that moved from literals into the dictionary must stay in the
// honesty pool and in the title assertions.
const i18nEnBlock = i18nSrc.slice(i18nSrc.indexOf("const en = {"), i18nSrc.indexOf("const hi:"));
const i18nHiBlock = i18nSrc.slice(i18nSrc.indexOf("const hi:"));
const parseDict = (block) => new Map([...block.matchAll(/^\s*"(clinic\.[^"]+)":\s*"((?:[^"\\]|\\.)*)"/gm)].map((m) => [m[1], JSON.parse(`"${m[2]}"`)]));
const i18nEn = parseDict(i18nEnBlock);
const i18nHi = parseDict(i18nHiBlock);
const usedClinicKeys = [...new Set([...src.matchAll(/t\(\s*"(clinic\.[A-Za-z0-9]+)"/g)].map((m) => m[1]))];
const i18nUsedTexts = usedClinicKeys.flatMap((k) => [i18nEn.get(k), i18nHi.get(k)]).filter(Boolean);

// ---- promise token classifier (vi / en / hi) ------------------------------
const TOKEN_RES = [
  ["arrows", /mũi tên|arrow keys?|तीर/i],
  ["zoomplus", /\(\+\)|cộng trừ|phím \+|plus\/minus|\bplus\b/i],
  ["zoomminus", /\(-\)|cộng trừ|phím -|minus/i],
  ["home", /0 hoặc Home|\(0\)|phím 0|0 or Home/],
  ["fullscreen", /phím f|\(f[,)]|f for fullscreen/i],
  ["esc", /\bEsc\b/],
  ["search", /Ctrl\+K|Cmd\+K|phím \/|Nhấn \/|Press \/|press \//i],
  ["enter", /\bEnter\b/],
  ["space", /phím cách|\bSpace\b/i],
  ["doublepointer", /nhấp đúp|chạm hai lần|double[- ]?click|double[- ]?tap/i],
  ["pinch", /hai ngón|pinch|उँगलियों/i],
  ["wheel", /cuộn chuột|scroll|स्क्रॉल/i],
  ["roomtap", /chạm phòng|tap a room|टैप/i],
  ["tab", /\bTab\b/],
  ["listkeyboard", /danh sách phòng bên dưới|room list below/i],
  ["mapfocus", /chọn bản đồ|map is focused|focus the map/i],
];
const tokensOf = (text) => TOKEN_RES.filter(([, re]) => re.test(text)).map(([t]) => t);

// ---- extract a const arrow function by name and execute it -----------------
function extractArrow(name) {
  let decl = null, stmtText = null;
  const walk = (n) => {
    if (ts.isVariableDeclaration(n) && n.name.getText(sf) === name && n.initializer) {
      decl = n;
      let p = n.parent;
      while (p && !ts.isVariableStatement(p)) p = p.parent;
      if (p) stmtText = p.getText(sf);
    }
    ts.forEachChild(n, walk);
  };
  walk(sf);
  if (!decl || !stmtText) throw new Error("handler not found: " + name);
  const js = ts.transpileModule(stmtText, {
    compilerOptions: { target: ts.ScriptTarget.ES2020 },
  }).outputText;
  return { js, name };
}
function makeFn(name, argNames, argVals) {
  const { js } = extractArrow(name);
  const factory = new Function(...argNames, `${js}; return ${name};`);
  return factory(...argVals);
}
const ev = (key, opts = {}) => ({
  key,
  ctrlKey: !!opts.ctrlKey,
  metaKey: !!opts.metaKey,
  target: { tagName: opts.tagName || "BODY", isContentEditable: !!opts.editable },
  defaultPrevented: false,
  preventDefault() { this.defaultPrevented = true; },
});

// ---- 1. window handler: / and Ctrl/Cmd+K, typing guard -------------------
{
  const calls = { focus: 0, select: 0 };
  const searchRef = { current: { focus() { calls.focus++; }, select() { calls.select++; } } };
  const onKey = makeFn("onKey", ["searchRef"], [searchRef]);
  const reset = () => { calls.focus = 0; calls.select = 0; };

  reset(); let e = ev("/"); onKey(e);
  ok("window '/': body -> focus+select+preventDefault", calls.focus === 1 && calls.select === 1 && e.defaultPrevented, "", ["search"]);
  reset(); e = ev("/", { tagName: "INPUT" }); onKey(e);
  ok("window '/': input -> ignored (typing guard)", calls.focus === 0 && !e.defaultPrevented, "", ["search"]);
  reset(); e = ev("/", { tagName: "TEXTAREA" }); onKey(e);
  ok("window '/': textarea -> ignored", calls.focus === 0 && !e.defaultPrevented, "", ["search"]);
  reset(); e = ev("/", { tagName: "SELECT" }); onKey(e);
  ok("window '/': select -> ignored", calls.focus === 0 && !e.defaultPrevented, "", ["search"]);
  reset(); e = ev("/", { tagName: "DIV", editable: true }); onKey(e);
  ok("window '/': contentEditable -> ignored", calls.focus === 0 && !e.defaultPrevented, "", ["search"]);
  reset(); e = ev("k", { ctrlKey: true }); onKey(e);
  ok("window Ctrl+K: body -> focus+select+preventDefault", calls.focus === 1 && calls.select === 1 && e.defaultPrevented, "", ["search"]);
  reset(); e = ev("k", { metaKey: true, tagName: "svg" }); onKey(e);
  ok("window Cmd+K: svg -> focus+select+preventDefault", calls.focus === 1 && calls.select === 1 && e.defaultPrevented, "", ["search"]);
  reset(); e = ev("K", { ctrlKey: true }); onKey(e);
  ok("window Ctrl+Shift+K (key K) -> works (toLowerCase)", calls.focus === 1 && e.defaultPrevented, "", ["search"]);
  reset(); e = ev("k", { ctrlKey: true, tagName: "INPUT" }); onKey(e);
  ok("window Ctrl+K: input -> ignored", calls.focus === 0 && !e.defaultPrevented, "", ["search"]);
  reset(); e = ev("f"); onKey(e);
  ok("window does NOT handle map keys (f) -> map-scoped only", calls.focus === 0 && !e.defaultPrevented, "", ["fullscreen"]);
  reset(); e = ev("+"); onKey(e);
  ok("window does NOT handle '+' -> map-scoped only", calls.focus === 0 && !e.defaultPrevented, "", ["zoomplus"]);
  reset(); e = ev("Enter"); onKey(e);
  ok("window does NOT handle Enter -> map/room-scoped only", calls.focus === 0 && !e.defaultPrevented, "", ["enter"]);
}

// ---- 2. SVG handler: arrows, +/=, -/_, 0/Home, f/F, Enter; room guard -----
{
  const view = { x: 0, y: 0, w: 1000, h: 668 };
  let calls = null;
  const reset = () => { calls = { pan: [], zoom: [], viewSet: [], fullscreen: 0, select: [] }; };
  const panBy = (dx, dy) => calls.pan.push([dx, dy]);
  const zoomCentered = (f) => calls.zoom.push(f);
  const setView = (v) => calls.viewSet.push(v);
  const toggleFullscreen = () => calls.fullscreen++;
  const FULL_VIEW = { x: -8, y: -8, w: 1232, h: 684 };
  const sortedMatches = [{ id: "p205" }, { id: "p201" }];
  const selectRoom = (id, fly) => calls.select.push([id, fly]);
  reset();
  const handler = makeFn(
    "handleSvgKeyDown",
    ["view", "panBy", "zoomCentered", "setView", "toggleFullscreen", "FULL_VIEW", "sortedMatches", "selectRoom"],
    [view, panBy, zoomCentered, setView, toggleFullscreen, FULL_VIEW, sortedMatches, selectRoom]
  );
  const handlerNoMatch = makeFn(
    "handleSvgKeyDown",
    ["view", "panBy", "zoomCentered", "setView", "toggleFullscreen", "FULL_VIEW", "sortedMatches", "selectRoom"],
    [view, panBy, zoomCentered, setView, toggleFullscreen, FULL_VIEW, [], selectRoom]
  );

  for (const [key, exp] of [["ArrowLeft", [-150, 0]], ["ArrowRight", [150, 0]], ["ArrowUp", [0, -100.2]], ["ArrowDown", [0, 100.2]]]) {
    reset(); const e = ev(key, { tagName: "svg" }); handler(e);
    ok(`svg ${key}: pan ${JSON.stringify(exp)} + preventDefault`, e.defaultPrevented && calls.pan.length === 1 && Math.abs(calls.pan[0][0] - exp[0]) < 0.01 && Math.abs(calls.pan[0][1] - exp[1]) < 0.01, JSON.stringify(calls.pan[0]), ["arrows"]);
  }
  for (const key of ["+", "="]) {
    reset(); const e = ev(key, { tagName: "svg" }); handler(e);
    ok(`svg '${key}': zoomCentered(0.75) + preventDefault`, e.defaultPrevented && calls.zoom.length === 1 && calls.zoom[0] === 0.75, "", ["zoomplus"]);
  }
  for (const key of ["-", "_"]) {
    reset(); const e = ev(key, { tagName: "svg" }); handler(e);
    ok(`svg '${key}': zoomCentered(1.33) + preventDefault`, e.defaultPrevented && calls.zoom.length === 1 && calls.zoom[0] === 1.33, "", ["zoomminus"]);
  }
  for (const key of ["0", "Home"]) {
    reset(); const e = ev(key, { tagName: "svg" }); handler(e);
    ok(`svg '${key}': setView(FULL_VIEW) + preventDefault`, e.defaultPrevented && calls.viewSet.length === 1 && calls.viewSet[0] === FULL_VIEW, "", ["home"]);
  }
  for (const key of ["f", "F"]) {
    reset(); const e = ev(key, { tagName: "svg" }); handler(e);
    ok(`svg '${key}': toggleFullscreen + preventDefault`, e.defaultPrevented && calls.fullscreen === 1, "", ["fullscreen"]);
  }
  // Enter on the focused map (v87 fix): selects the top matching room,
  // same convention as Enter in the search field.
  reset(); let e = ev("Enter", { tagName: "svg" }); handler(e);
  ok("svg Enter: selectRoom(top match) + preventDefault", e.defaultPrevented && calls.select.length === 1 && calls.select[0][0] === "p205" && calls.fullscreen === 0 && calls.pan.length === 0, JSON.stringify(calls.select), ["enter", "mapfocus"]);
  reset(); e = ev("Enter", { tagName: "svg" }); handlerNoMatch(e);
  ok("svg Enter: no matching rooms -> no-op", !e.defaultPrevented && calls.select.length === 0, "", ["enter"]);
  // room-focus guard for f/F/Home/Enter (bubbling from <g>)
  for (const key of ["f", "F", "Home", "Enter"]) {
    reset(); const eg = ev(key, { tagName: "g" }); handler(eg);
    ok(`svg '${key}' on room <g>: guard blocks (no fullscreen/home/select)`, !eg.defaultPrevented && calls.fullscreen === 0 && calls.viewSet.length === 0 && calls.select.length === 0, "", key === "Enter" ? ["enter"] : key === "Home" ? ["home"] : ["fullscreen"]);
  }
  // extra keys handled without the guard (documented scope nuance, harmless)
  reset(); e = ev("0", { tagName: "g" }); handler(e);
  ok("svg '0' on room <g>: resets view (0 has no room guard)", e.defaultPrevented && calls.viewSet.length === 1, "", ["home"]);
  reset(); e = ev("x", { tagName: "svg" }); handler(e);
  ok("svg unknown key: no-op", !e.defaultPrevented && calls.pan.length === 0 && calls.zoom.length === 0 && calls.viewSet.length === 0 && calls.fullscreen === 0 && calls.select.length === 0, "", []);
  reset(); e = ev("Escape", { tagName: "svg" }); handler(e);
  ok("svg Escape: no JS handler (browser-native fullscreen exit)", !e.defaultPrevented && calls.fullscreen === 0, "", ["esc"]);
}

// ---- 3. room handler: Enter/Space ----------------------------------------
{
  const selected = [];
  const handleRoomKeyDown = makeFn("handleRoomKeyDown", ["selectRoom"], [(id) => selected.push(id)]);
  let e = ev("Enter"); handleRoomKeyDown(e, "p404");
  ok("room Enter: selectRoom + preventDefault", e.defaultPrevented && selected.length === 1 && selected[0] === "p404", "", ["enter"]);
  e = ev(" "); handleRoomKeyDown(e, "p201");
  ok("room Space: selectRoom + preventDefault", e.defaultPrevented && selected.length === 2 && selected[1] === "p201", "", ["space"]);
  e = ev("a"); handleRoomKeyDown(e, "p201");
  ok("room other key: no-op", !e.defaultPrevented && selected.length === 2, "", []);
}

// ---- 4. double-click zoom handler (executed) ------------------------------
{
  let view = { x: 0, y: 0, w: 1000, h: 668 };
  const zoomCalls = [];
  const setView = (updater) => {
    if (typeof updater === "function") {
      const next = updater(view);
      zoomCalls.push(next);
      view = next;
    } else view = updater;
  };
  const zoomAt = (v, x, y, f) => ({ ...v, w: v.w * f, h: v.h * f, anchor: [x, y, f] });
  const svgPoint = () => ({ x: 123, y: 45 });
  const lastTouchZoomRef = { current: 0 };
  const onDoubleClick = makeFn(
    "onDoubleClick",
    ["svgRef", "performance", "lastTouchZoomRef", "svgPoint", "setView", "zoomAt"],
    [{ current: {} }, { now: () => 5000 }, lastTouchZoomRef, svgPoint, setView, zoomAt]
  );
  onDoubleClick({ clientX: 10, clientY: 20 });
  ok("svg dblclick: zoomAt(0.6) at pointer point", zoomCalls.length === 1 && zoomCalls[0].anchor[0] === 123 && zoomCalls[0].anchor[1] === 45 && zoomCalls[0].anchor[2] === 0.6, JSON.stringify(zoomCalls[0] || null), ["doublepointer"]);
  // compat dblclick right after a touch double-tap must not zoom twice
  view = { x: 0, y: 0, w: 1000, h: 668 };
  zoomCalls.length = 0;
  lastTouchZoomRef.current = 4900; // < 600ms ago
  onDoubleClick({ clientX: 10, clientY: 20 });
  ok("svg dblclick: suppressed within 600ms of touch double-tap", zoomCalls.length === 0, "", ["doublepointer"]);
}

// ---- 5. declarations vs handlers -----------------------------------------
{
  const ks = [...src.matchAll(/aria-keyshortcuts="([^"]+)"/g)].map((m) => m[1]);
  ok("aria-keyshortcuts declares exactly +, -, f, 0", JSON.stringify(ks.sort()) === JSON.stringify(["+", "-", "0", "f"]), JSON.stringify(ks), ["zoomplus", "zoomminus", "fullscreen", "home"]);
  ok("svg has onKeyDown={handleSvgKeyDown} + tabIndex=0", has("onKeyDown={handleSvgKeyDown}") && has("tabIndex={0}"), "", ["mapfocus"]);
  ok("svg focusable group: role=group + aria-describedby help", /role="group"[\s\S]{0,200}?aria-label=\{t\("clinic\.map2dDesc"/.test(src) && has('aria-describedby="clinic2d-kb-help"') && has('t("clinic.kbHelp2d")'), "", ["mapfocus"]);
  // v92: the sr-only help now renders t("clinic.kbHelp2d"); assert the key is
  // wired and the REAL dictionary EN value mentions every promised control.
  const help = i18nEn.get("clinic.kbHelp2d") || "";
  for (const [name, re] of [
    ["arrows", /arrow keys/], ["+/-", /plus\/minus/], ["0/Home", /0 or Home/], ["f", /f for fullscreen/],
    ["/", /\/ or Ctrl\+K/], ["Enter/Space", /Enter or Space/],
    ["double-click/tap", /Double-click or double-tap/],
    ["tab-to-room", /Tab to a room/], ["list keyboard", /room list below can also select rooms/],
    ["map focus", /focus the map/],
  ]) ok(`help mentions ${name}`, re.test(help), help.slice(0, 60), []);
  ok("kbd hint title promises '/' (key + EN value)", has('title={t("clinic.searchShortcutTitle")}') && /Press \/ to search rooms/.test(i18nEn.get("clinic.searchShortcutTitle") || ""), i18nEn.get("clinic.searchShortcutTitle") || "", ["search"]);
  ok(
    "titles promise (+), (-), (0), (f, Esc) (keys + EN values)",
    has('title={atZoomInLimit ? t("clinic.zoomAtMax") : t("clinic.zoomInTitle")}') &&
      has('title={atZoomOutLimit ? t("clinic.zoomAtMin") : t("clinic.zoomOutTitle")}') &&
      has('title={t("clinic.homeViewTitle")}') &&
      has('t("clinic.fullscreenExitTitle") : t("clinic.fullscreenEnterTitle")') &&
      /\(\+\)/.test(i18nEn.get("clinic.zoomInTitle") || "") &&
      /\(-\)/.test(i18nEn.get("clinic.zoomOutTitle") || "") &&
      /\(0\)/.test(i18nEn.get("clinic.homeViewTitle") || "") &&
      /\(f, Esc/.test(i18nEn.get("clinic.fullscreenEnterTitle") || ""),
    "",
    ["zoomplus", "zoomminus", "home", "fullscreen", "esc"]
  );
  ok("fullscreen title documents Esc browser exit (key + EN value)", has('t("clinic.fullscreenExitTitle")') && /\(Esc\)/.test(i18nEn.get("clinic.fullscreenExitTitle") || ""), i18nEn.get("clinic.fullscreenExitTitle") || "", ["esc"]);
  ok("no JS Escape handler in 2D (browser-native)", !/case "Escape"/.test(src) && !has('e.key === "Escape"') && !has('e.key === "Esc"'), "", ["esc"]);
  ok("fullscreen target = map section (Esc exits it natively)", has("mapSectionRef.current?.requestFullscreen?.()") && has("document.exitFullscreen()"), "", ["esc", "fullscreen"]);
  ok("typing guard checks INPUT/TEXTAREA/SELECT/contentEditable", has('tagName === "INPUT"') && has('tagName === "TEXTAREA"') && has('tagName === "SELECT"') && has("target.isContentEditable"), "", ["search"]);
  ok("search input is outside the map svg (React keydown scoping)", src.indexOf('id="clinic-room-search"') < src.indexOf("<svg"), "", ["search"]);
  // pointer promises in help/hint2d
  ok("room cells wired: onClick + role=button + tabIndex (Tab to room)", has("onClick={() => { if (!dragRef.current?.moved) selectRoom(room.id, false); }}") && has('role="button"') && has("tabIndex={dim ? -1 : 0}") && has("onKeyDown={(e) => handleRoomKeyDown(e, room.id)}"), "", ["roomtap", "tab"]);
  ok("room list rows are native <button> (keyboard selectable)", (src.match(/id="clinic-room-list"[\s\S]*?<\/section>/) || [""])[0].includes('type="button" onClick={() => selectRoom(room.id)}'), "", ["listkeyboard"]);
  ok("touch double-tap zoom branch exists in onPointerUp (300ms/40px, zoomAt 0.6)", /pointerType === "touch"[\s\S]*?now - prev\.t < 300[\s\S]*?zoomAt\(v, pt\.x, pt\.y, 0\.6\)/.test(src), "", ["doublepointer"]);
  ok("pinch zoom branch exists in onPointerMove (2 pointers, dist ratio)", /pointersRef\.current\.size === 2 && pinchStartRef\.current[\s\S]*?pinchStartRef\.current\.dist \/ curDist/.test(src), "", ["pinch"]);
  ok("wheel zoom listener exists on svg (non-passive, zoomAt deltaY)", /svg\.addEventListener\("wheel", onWheel, \{ passive: false \}\)/.test(src) && /const onWheel = \(e: WheelEvent\) => \{[\s\S]*?e\.preventDefault\(\)[\s\S]*?zoomAt\(v, pt\.x, pt\.y, e\.deltaY < 0 \? 0\.82 : 1\.22\)/.test(src), "", ["wheel"]);
}

// ---- 6. honesty gate: every promised token must have a passing proof -----
{
  // collect every promise token from: source text/templates/JSX text + i18n hint2d
  const declared = new Map(); // token -> sample declaration text
  for (const t of sourceTexts) for (const tok of tokensOf(t)) if (!declared.has(tok)) declared.set(tok, t.slice(0, 120));
  for (const t of i18nUsedTexts) for (const tok of tokensOf(t)) if (!declared.has(tok)) declared.set(tok, "i18n: " + t.slice(0, 120));
  for (const t of i18nHint2d) for (const tok of tokensOf(t)) if (!declared.has(tok)) declared.set(tok, "i18n hint2d: " + t.slice(0, 100));
  for (const v of [...src.matchAll(/aria-keyshortcuts="([^"]+)"/g)].map((m) => m[1])) {
    const map = { "+": "zoomplus", "-": "zoomminus", f: "fullscreen", "0": "home" };
    const tok = map[v];
    if (tok && !declared.has(tok)) declared.set(tok, `aria-keyshortcuts="${v}"`);
    if (!tok) ok(`unclassified aria-keyshortcuts value "${v}"`, false, "", []);
  }
  const proofByToken = new Map();
  for (const r of results) for (const tag of r.tags) {
    if (!proofByToken.has(tag)) proofByToken.set(tag, []);
    proofByToken.get(tag).push(r);
  }
  const promised = [...declared.keys()].sort();
  for (const tok of promised) {
    const proofs = proofByToken.get(tok) || [];
    const pass = proofs.length > 0 && proofs.every((p) => p.pass);
    ok(`promise "${tok}" has a passing handler/wiring proof`, pass, `${proofs.length} proof(s)`, []);
  }
  globalThis.__declared = promised;
  globalThis.__declaredSamples = declared;
}

// ---- summary --------------------------------------------------------------
console.log("DECLARATION | HANDLER | TYPING CONFLICT | SCOPE");
console.log("/ | window onKey -> searchRef.focus/select | guarded (INPUT/TEXTAREA/SELECT/contentEditable) | global");
console.log("Ctrl/Cmd+K | window onKey -> searchRef.focus/select | guarded | global");
console.log("f | handleSvgKeyDown -> toggleFullscreen | n/a (map focus only; inputs outside svg) | map svg focus");
console.log("+ / = | handleSvgKeyDown -> zoomCentered(0.75) | n/a (map focus only) | map svg focus");
console.log("- / _ | handleSvgKeyDown -> zoomCentered(1.33) | n/a (map focus only) | map svg focus");
console.log("0 / Home | handleSvgKeyDown -> setView(FULL_VIEW) | n/a (map focus only) | map svg focus");
console.log("Arrows | handleSvgKeyDown -> panBy | n/a (map focus only) | map svg focus");
console.log("Enter (map) | handleSvgKeyDown -> selectRoom(top matching room) | n/a (map focus only; room <g> guarded) | map svg focus");
console.log("Enter / Space (room) | handleRoomKeyDown -> selectRoom | n/a (room focus only) | focused room");
console.log("Esc | browser-native fullscreen exit (no JS) | n/a | fullscreen only");
console.log("double-click / double-tap / pinch / wheel | onDoubleClick, onPointerUp, onPointerMove, wheel listener | n/a | map svg");
console.log("Tab to room / room list | room <g role=button tabIndex=0> + list <button> | n/a | native");
console.log("\nPROMISED TOKENS:", (globalThis.__declared || []).join(", "));

console.log("\nRESULT");
for (const r of results) console.log(`  ${r.pass ? "PASS" : "FAIL"}  ${r.name}${r.detail ? `  (${r.detail})` : ""}`);
const failed = results.filter((r) => !r.pass);
console.log(`\nGATES: ${results.length - failed.length}/${results.length} PASS`);
console.log("SHORTCUTS_EXIT:", failed.length ? 1 : 0);
process.exit(failed.length ? 1 : 0);
