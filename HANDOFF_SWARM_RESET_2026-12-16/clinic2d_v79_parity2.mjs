/**
 * Clinic2D v79 — PARITY of the render paths, v2 (source-extracted).
 *
 * v1 transcribed the JSX expressions by hand; a negative control changed a
 * branch string in the source and v1 still passed, so v1 measured its own
 * replica. v2 extracts the real expressions from the TSX AST and executes
 * them with the real data + shared modules. A source change now moves the
 * measurement (control at the bottom of the report).
 *
 * Surfaces compared, per room:
 *   A list row status      (JSX conditional in the <ul>)
 *   B detail status chip   (roomStatusText call)
 *   B detail wait <dd>     (JSX conditional)
 *   C map cell aria-label  (template literal attribute)
 *   C map cell visible     (const statusText = ...)
 *
 * LIMITS: expressions execute, JSX does not render. Visibility classes
 * (hidden/sm:block) are read as text, not measured in a viewport.
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const root = process.env.C2D_ROOT ? path.resolve(process.env.C2D_ROOT) : path.resolve(here, "..", "frontend");
const CLIENT = process.env.C2D_CLIENT ? path.resolve(process.env.C2D_CLIENT) : path.join(root, "app/clinic-2d/Clinic2DClient.tsx");
const DATA = path.join(root, "lib/clinic2d-data.ts");
const SHARED = path.join(root, "lib/clinic-shared.ts");
const ts = require(path.join(root, "node_modules", "typescript"));

const clientSrc = fs.readFileSync(CLIENT, "utf8");
const sf = ts.createSourceFile(CLIENT, clientSrc, ts.ScriptTarget.ES2023, true, ts.ScriptKind.TSX);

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
const { CLINIC_ROOMS, ZONE_LABELS, CATEGORY_LABELS } = D;
const { roomStatusText, waitTone } = S;

function walk(node, fn) {
  fn(node);
  ts.forEachChild(node, (c) => walk(c, fn));
}

const lineOf = (node) => sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;

/** smallest JSXExpression whose text contains `marker` and satisfies pred */
function findJsxExpression(marker, pred = () => true) {
  let best = null;
  walk(sf, (n) => {
    if (!ts.isJsxExpression(n)) return;
    const text = n.getText(sf);
    if (!text.includes(marker) || !pred(n)) return;
    if (!best || text.length < best.getText(sf).length) best = n;
  });
  if (!best) throw new Error("JSX expression not found: " + marker);
  return best;
}
const exprText = (n) => {
  const t = n.getText(sf);
  return t.startsWith("{") ? t.slice(1, -1) : t;
};

const T_VI = { "clinic.openNow": "Đang mở cửa", "clinic.closed": "Ngưng tiếp nhận" };

function fnFrom(expressionText, params, scope = {}) {
  const keys = Object.keys(scope);
  const vals = keys.map((k) => scope[k]);
  const f = new Function(...params, ...keys, `return (${expressionText});`);
  return (...args) => f(...args, ...vals);
}

// --- A: list row status (conditional) --------------------------------------
const listExprNode = findJsxExpression("người đang chờ · dự kiến", (n) =>
  /\?/.test(n.getText(sf)) && !/room\.code/.test(n.getText(sf)));
const listStatus = fnFrom(exprText(listExprNode).replace(/<span[\s\S]*$/, ""), ["room"], { t: (k) => T_VI[k] ?? k });

// --- B1: detail status chip (call) -----------------------------------------
const detailStatusNode = findJsxExpression("roomStatusText(selected");
const detailStatus = fnFrom(exprText(detailStatusNode), ["selected"], { roomStatusText, t: (k) => T_VI[k] ?? k });

// --- B2: detail wait <dd> (conditional) ------------------------------------
const detailWaitNode = findJsxExpression('"Không có người chờ"');
const detailWaitRaw = fnFrom(exprText(detailWaitNode), ["selected"], { t: (k) => T_VI[k] ?? k });

// --- C1: map cell aria-label (template attribute) -------------------------
let mapAriaNode = null;
walk(sf, (n) => {
  if (!ts.isJsxAttribute(n) || n.name.getText(sf) !== "aria-label") return;
  const t = n.getText(sf);
  if (!t.includes("(số minh họa)")) return;
  if (!mapAriaNode || t.length < mapAriaNode.getText(sf).length) mapAriaNode = n;
});
if (!mapAriaNode) throw new Error("map aria-label not found");
const mapAriaExpr = mapAriaNode.initializer.expression.getText(sf);
const mapAria = fnFrom(mapAriaExpr, ["room"], { t: (k) => T_VI[k] ?? k });

// --- C2: map cell visible status (const statusText = ...) ------------------
let statusTextInit = null, statusTextLine = 0;
walk(sf, (n) => {
  if (ts.isVariableDeclaration(n) && n.name.getText(sf) === "statusText" && n.initializer) {
    statusTextInit = n.initializer; statusTextLine = lineOf(n);
  }
});
if (!statusTextInit) throw new Error("const statusText not found");
const statusTextSrc = statusTextInit.getText(sf);
// The extracted initializer references `compact` and `room`; those are the
// only two scope vars it needs. viewW drives `compact` exactly as in the JSX
// (isOverview = view.w >= 900, then rect width < 140).
const mapVisibleStrict = (room, viewW) => {
  const compact = viewW >= 900 && room.rect.w < 140;
  return new Function("room", "compact", "t", `return (${statusTextSrc});`)(room, compact, (k) => T_VI[k] ?? k);
};

const norm = (s) => s.normalize("NFC").replace(/\s+/g, " ").trim();
const violations = [];
const labelAbbrev = [];
const rows = [];
const check = (cond, room, field, detail) => { if (!cond) violations.push({ code: room.code, field, detail }); };

console.log(`EXTRACTED from ${path.relative(root, CLIENT)}:`);
console.log(`  A list status      line ${lineOf(listExprNode)}`);
console.log(`  B detail status    line ${lineOf(detailStatusNode)}`);
console.log(`  B detail wait      line ${lineOf(detailWaitNode)}`);
console.log(`  C map aria-label   line ${lineOf(mapAriaNode)}`);
console.log(`  C map visible      line ${statusTextLine}`);

for (const r of CLINIC_ROOMS) {
  const tone = waitTone(r.waitMins, r.queueNow);
  const l = listStatus(r);
  const d = detailStatus(r);
  const dw = detailWaitRaw(r);
  const da = mapAria(r);
  const mvFull = mapVisibleStrict(r, 400);
  const mvOver = mapVisibleStrict(r, 1216);

  if (norm(r.labelLines.join(" ")) !== norm(r.nameVi)) {
    labelAbbrev.push({ code: r.code, map: r.labelLines.join(" "), canonical: r.nameVi });
  }

  // state consistency
  const states = [mvFull, mvOver, l, d].map((s) => /^Ngưng|^Đóng/.test(s));
  check(states.every((c) => c === !r.open), r, "status.state", `map=${mvFull} list=${l} detail=${d}`);
  check(/ngưng tiếp nhận/.test(da) === !r.open, r, "status.mapAria", da);

  // queue + wait numbers
  const numbers = (s) => [...s.matchAll(/~(\d+)/g)].map((m) => Number(m[1]));
  const all = [mvFull, mvOver, da, l, d, dw].flatMap(numbers);
  if (r.queueNow > 0) {
    check(all.every((n) => n === r.queueNow || n === r.waitMins), r, "number.domain", `${all} q=${r.queueNow} w=${r.waitMins}`);
    check(all.includes(r.queueNow), r, "queue.shown", "queue count missing");
    check(l.includes(`~${r.waitMins} phút`) && da.includes(`~${r.waitMins} phút`) && dw.includes(`~${r.waitMins} phút`), r, "wait.value", `l=${l} da=${da} dw=${dw}`);
    const long = r.waitMins >= 20;
    check(da.includes(long ? "chờ lâu" : "dự kiến chờ ~") && dw.includes(long ? "chờ lâu" : "dự kiến chờ ~"), r, "wait.long", `da=${da} dw=${dw}`);
    check((tone === "busy") === long, r, "wait.tone", tone);
  } else {
    check(!numbers(l).length && !numbers(dw).length && !numbers(da).length && !numbers(mvFull).length, r, "queue.absent", `${l} | ${dw} | ${da} | ${mvFull}`);
  }

  // simulated-number labelling
  const note = (s) => /\(minh họa\)|\(số minh họa\)|\(mh\)/.test(s);
  if (r.queueNow > 0) {
    check(note(l) && note(da) && note(d), r, "note.exists", `l=${l} da=${da} d=${d}`);
    check(note(mvFull) || note(mvOver), r, "note.map", `${mvFull} | ${mvOver}`);
  }

  rows.push({ code: r.code, open: r.open, queue: r.queueNow, wait: r.waitMins, tone, w: r.rect.w, doctor: r.doctor, hours: r.hours, zone: ZONE_LABELS[r.zone], cat: CATEGORY_LABELS[r.category], mapFull: mvFull, mapOver: mvOver, mapAria: da, list: l, detailStatus: d, detailWait: dw });
}

// ---- structural field-presence table (source text, not evaluated) --------
const has = (re) => re.test(clientSrc);
const branches = {
  "A list row": {
    code: has(/room\.code\}<\/span>/), nameVi: has(/room\.nameVi\}<\/span>/), nameEn: false, floor: false,
    status: true, queue: true, wait: true, doctor: has(/room\.doctor !== "—"/), hours: has(/\{room\.hours\}/),
    zone: has(/ZONE_LABELS\[room\.zone\]/), category: "colour strip only", note: "inline (minh họa)",
  },
  "B detail": {
    code: true, nameVi: true, nameEn: has(/selected\.nameEn/), floor: has(/· Tầng 1/), status: true, queue: true, wait: true,
    doctor: has(/selected\.doctor === "—"/), hours: has(/selected\.hours/), zone: true, category: has(/CATEGORY_LABELS\[selected\.category\]/), note: "dt + chips",
  },
  "C map cell": {
    code: true, nameVi: "labelLines", nameEn: "title only", floor: false, status: true, queue: true, wait: "aria + badge",
    doctor: "title raw", hours: false, zone: "geometry", category: "fill colour", note: "inline + aria",
  },
};
console.log("\nFIELD x BRANCH");
console.table(branches);

const headerMobile = `${CLINIC_ROOMS.length} khoa phòng · ${CLINIC_ROOMS.filter((r) => r.open).length} đang mở`;
const headerDesktop = `${headerMobile} · Bấm vào phòng để xem chi tiết & tìm đường từ cổng chính`;
console.log("\nHEADER mobile:", headerMobile);
console.log("HEADER desktop:", headerDesktop);
console.log("mobile counts line aria-hidden:", /truncate text-\[11px\][^>]*aria-hidden="true"/.test(clientSrc));
console.log("hint mobile classes:", (/type="button"|hidden/), (clientSrc.match(/className="hidden shrink-0 basis-full truncate text-\[11px\][^"]*"/) || ["none"])[0]);
console.log("hint desktop classes:", (clientSrc.match(/className="hidden min-w-0 flex-1 basis-full[^"]*"/) || ["none"])[0]);

console.log("\nROOMS:", rows.length, "| queue>0:", rows.filter((r) => r.queue > 0).length,
  "| compact(w<140 and queue):", rows.filter((r) => r.queue > 0 && r.w < 140).length,
  "| doctor '—':", rows.filter((r) => r.doctor === "—").length,
  "| busy:", rows.filter((r) => r.tone === "busy").length, "| closed:", rows.filter((r) => !r.open).length);
console.log("LABEL_ABBREVIATIONS (map vs canonical):", labelAbbrev.length, labelAbbrev.map((x) => x.code).join(","));
const byField = violations.reduce((m, v) => ((m[v.field] = (m[v.field] || 0) + 1), m), {});
console.log("VIOLATIONS:", violations.length, byField);
if (violations.length) console.table(violations.slice(0, 12));

const sample = (pred) => rows.find(pred);
for (const [label, pred] of [["busy", (r) => r.tone === "busy"], ["closed", (r) => !r.open], ["no-queue", (r) => r.open && r.queue === 0], ["doctorDash", (r) => r.doctor === "—"]]) {
  console.log(`${label}:`, JSON.stringify(sample(pred)));
}

fs.writeFileSync(path.join(here, "clinic2d_v79_parity2.json"), JSON.stringify({ rows, violations, labelAbbrev, headerMobile, headerDesktop }, null, 1));
console.log("PARITY_EXIT:", violations.length === 0 ? 0 : 1);
process.exit(violations.length === 0 ? 0 : 1);
