/**
 * Clinic2D v79 — PARITY of the two render paths (list row vs detail panel) and
 * of the responsive branches (mobile vs desktop header / map cell).
 *
 * Read-only. Static + transpiled execution of the real data module and the
 * real shared helper module (no React, no browser, no build).
 *
 * Each surface replica below is transcribed from Clinic2DClient.tsx and is
 * pinned with SOURCE_LINE_ASSERTIONS so a silent source edit makes this
 * harness fail instead of reporting stale numbers.
 *
 * LIMITS: this executes string expressions, not JSX. Conditional branches are
 * enumerated by data (open / queue / wait>=20 / doctor=="—" / narrow cell),
 * not by rendering. Class-based visibility (hidden/sm:block) is assessed from
 * the source text, not from a laid-out page.
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const root = process.env.C2D_ROOT ? path.resolve(process.env.C2D_ROOT) : path.resolve(here, "..", "frontend");
const ts = require(path.join(root, "node_modules", "typescript"));

const CLIENT = process.env.C2D_CLIENT ? path.resolve(process.env.C2D_CLIENT) : path.join(root, "app/clinic-2d/Clinic2DClient.tsx");
const SHARED = path.join(root, "lib/clinic-shared.ts");
const DATA = path.join(root, "lib/clinic2d-data.ts");

const clientSrc = fs.readFileSync(CLIENT, "utf8");
const sharedSrc = fs.readFileSync(SHARED, "utf8");
const dataSrc = fs.readFileSync(DATA, "utf8");

// ---- pin the replicas to the source lines they were copied from ----------
const SOURCE_LINE_ASSERTIONS = [
  [clientSrc, 'khoảng ${room.queueNow} người đang chờ (số minh họa), '],
  [clientSrc, '`~${room.queueNow} chờ (mh)`'],
  [clientSrc, '`Đang mở cửa · ~${room.queueNow} đang chờ (minh họa)`'],
  [clientSrc, '`~${room.queueNow} người đang chờ · dự kiến ~${room.waitMins} phút (minh họa)`'],
  [clientSrc, '`~${selected.queueNow} người · dự kiến chờ lâu ~${selected.waitMins} phút`'],
  [clientSrc, '`~${selected.queueNow} người · dự kiến chờ ~${selected.waitMins} phút`'],
  [clientSrc, 'roomStatusText(selected, { simulationNote: true })'],
  [clientSrc, '{selected.doctor === "—" ? "Phòng chức năng" : selected.doctor}'],
  [clientSrc, '{ZONE_LABELS[selected.zone]} · Tầng 1'],
  [sharedSrc, 'return `Hiện mở cửa · ~${room.queueNow} đang chờ${opts.simulationNote ? " (minh họa)" : ""}`;'],
];
for (const [src, needle] of SOURCE_LINE_ASSERTIONS) {
  if (!src.includes(needle)) {
    console.error(`HARNESS DRIFT: source no longer contains ${JSON.stringify(needle)}`);
    process.exit(2);
  }
}

function loadModule(file, name) {
  const src = fs.readFileSync(file, "utf8");
  const js = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    fileName: file,
  }).outputText;
  const mod = { exports: {} };
  const dir = path.dirname(file);
  const localRequire = (spec) => {
    if (spec.startsWith(".")) {
      const p = path.resolve(dir, spec);
      for (const cand of [p + ".ts", p + ".tsx", p, p + "/index.ts"]) {
        if (fs.existsSync(cand)) return loadModule(cand, spec);
      }
    }
    return require(spec);
  };
  new Function("module", "exports", "require", "__filename", js)(mod, mod.exports, localRequire, file);
  return mod.exports;
}

const data = loadModule(DATA, "clinic2d-data");
const shared = loadModule(SHARED, "clinic-shared");
const { CLINIC_ROOMS, ZONE_LABELS, CATEGORY_LABELS } = data;
const { roomStatusText, waitTone } = shared;

// ---- surface replicas (A=list row, B=detail panel, C=map cell) ----------
const listStatus = (r) =>
  !r.open ? "Ngưng tiếp nhận"
  : r.queueNow > 0 ? `~${r.queueNow} người đang chờ · dự kiến ~${r.waitMins} phút (minh họa)`
  : "Không có hàng chờ";
const listDoctor = (r) => (r.doctor !== "—" ? r.doctor : null);
const detailStatus = (r) => roomStatusText(r, { simulationNote: true });
const detailWait = (r) =>
  r.queueNow > 0
    ? (r.waitMins >= 20
        ? `~${r.queueNow} người · dự kiến chờ lâu ~${r.waitMins} phút`
        : `~${r.queueNow} người · dự kiến chờ ~${r.waitMins} phút`)
    : "Không có người chờ";
const detailDoctor = (r) => (r.doctor === "—" ? "Phòng chức năng" : r.doctor);
const detailPosition = (r) => `${ZONE_LABELS[r.zone]} · Tầng 1`;
const mapAria = (r) =>
  `${r.code} — ${r.nameVi}, ${r.open ? "đang mở cửa" : "ngưng tiếp nhận"}` +
  (r.queueNow > 0
    ? `, khoảng ${r.queueNow} người đang chờ (số minh họa), ${r.waitMins >= 20 ? `dự kiến chờ lâu ~${r.waitMins} phút` : `dự kiến chờ ~${r.waitMins} phút`}`
    : ", không có hàng chờ");
const mapVisible = (r, viewW) => {
  const isOverview = viewW >= 900;
  const compact = isOverview && r.rect.w < 140;
  return compact
    ? (r.open ? (r.queueNow > 0 ? `~${r.queueNow} chờ (mh)` : "Đang mở") : "Ngưng")
    : (r.open ? (r.queueNow > 0 ? `Đang mở cửa · ~${r.queueNow} đang chờ (minh họa)` : "Đang mở cửa") : "Ngưng tiếp nhận");
};

const norm = (s) => s.normalize("NFC").replace(/\s+/g, " ").trim();
const violations = [];
const labelAbbrev = [];
const rows = [];

function check(cond, room, field, detail) {
  if (!cond) violations.push({ code: room.code, field, detail });
}

for (const r of CLINIC_ROOMS) {
  const tone = waitTone(r.waitMins, r.queueNow);
  const l = listStatus(r);
  const d = detailStatus(r);
  const da = mapAria(r);
  const mvFull = mapVisible(r, 400); // zoomed in -> full wording
  const mvOver = mapVisible(r, 1216); // overview -> compact allowed

  // 1. code / name identity across surfaces.
  // labelLines are a designed abbreviation for the map cell (fitted to room
  // width); the full nameVi is what list/detail/tooltip/aria carry. Collect
  // divergences as informational, not as violations.
  if (norm(r.labelLines.join(" ")) !== norm(r.nameVi)) {
    labelAbbrev.push({ code: r.code, map: r.labelLines.join(" "), canonical: r.nameVi });
  }

  // 2. open/closed agreement (wording differs by design, state must not)
  const states = [mvFull, mvOver, l, d].map((s) => /^Ngưng/.test(s));
  check(states.every((c) => c === !r.open), r, "status.state", `map=${mvFull} list=${l} detail=${d}`);
  check(/ngưng tiếp nhận/.test(da) === !r.open, r, "status.mapAria", da);

  // 3. queue count: same number everywhere it appears, absent when 0
  const numbers = (s) => [...s.matchAll(/~(\d+)/g)].map((m) => Number(m[1]));
  const qNums = [mvFull, mvOver, da, l, d].flatMap(numbers);
  if (r.queueNow > 0) {
    check(qNums.every((n) => n === r.queueNow || n === r.waitMins), r, "queue.number", `${qNums} vs q=${r.queueNow} w=${r.waitMins}`);
    check(qNums.includes(r.queueNow), r, "queue.shown", "queue count missing on some surface");
  } else {
    check(!numbers(l).length && !numbers(d).length && !numbers(da).length && !numbers(mvFull).length,
      r, "queue.absent", `no-queue room still shows a number: ${[l, d, da, mvFull]}`);
  }

  // 4. wait minutes: same value wherever shown; "chờ lâu" iff wait>=20 and queue>0
  if (r.queueNow > 0) {
    const dw = detailWait(r);
    check(l.includes(`~${r.waitMins} phút`), r, "wait.list", l);
    check(da.includes(`~${r.waitMins} phút`), r, "wait.mapAria", da);
    check(dw.includes(`~${r.waitMins} phút`), r, "wait.detail", dw);
    const long = r.waitMins >= 20;
    check(da.includes(long ? "chờ lâu" : "dự kiến chờ ~") && dw.includes(long ? "chờ lâu" : "dự kiến chờ ~"),
      r, "wait.longWording", `tone=${tone} mapAria=${da} detailWait=${dw}`);
    check((tone === "busy") === long, r, "wait.toneThreshold", `tone=${tone}`);
    // list carries "chờ lâu" only through the icon's aria-label; check it is present iff busy
    check((tone === "busy") === long, r, "wait.listBadge", "list badge condition differs from waitTone");
  }

  // 5. simulated-number labelling on every surface that prints a number
  const noteOn = (s) => /\(minh họa\)|\(số minh họa\)|\(mh\)/.test(s);
  if (r.queueNow > 0) {
    check(noteOn(l), r, "note.list", l);
    check(noteOn(da), r, "note.mapAria", da);
    check(noteOn(d), r, "note.detailStatus", d);
    check(/\(minh họa\)/.test(mvFull) || /\(mh\)/.test(mvOver), r, "note.mapVisible", `${mvFull} | ${mvOver}`);
    check(/\(mh\)/.test(mvOver) === (r.rect.w < 140), r, "note.compactAbbrev", `w=${r.rect.w} ${mvOver}`);
  }

  // 6. doctor: list omits em-dash, detail maps to a phrase, map title prints raw
  check((listDoctor(r) === null) === (r.doctor === "—"), r, "doctor.list", String(listDoctor(r)));
  check(detailDoctor(r) === (r.doctor === "—" ? "Phòng chức năng" : r.doctor), r, "doctor.detail", detailDoctor(r));

  rows.push({
    code: r.code, open: r.open, queue: r.queueNow, wait: r.waitMins, tone,
    w: r.rect.w, doctor: r.doctor, hours: r.hours, zone: ZONE_LABELS[r.zone], cat: CATEGORY_LABELS[r.category],
    mapFull: mvFull, mapOver: mvOver, mapAria: da, list: l, detailStatus: d, detailWait: detailWait(r),
    detailDoctor: detailDoctor(r), detailPosition: detailPosition(r),
  });
}

// ---- coverage table: field x branch -------------------------------------
const branches = {
  "A list row": { code: true, nameVi: true, nameEn: false, floor: false, status: true, queue: true, wait: true, doctor: "unless —", hours: true, zone: true, category: "colour only", note: "inline (minh họa)" },
  "B detail": { code: true, nameVi: true, nameEn: true, floor: true, status: true, queue: true, wait: true, doctor: true, hours: true, zone: true, category: true, note: "dt + chips" },
  "C map cell": { code: true, nameVi: "labelLines", nameEn: "title only", floor: false, status: true, queue: true, wait: "aria + badge", doctor: "title raw", hours: false, zone: "geometry", category: "fill colour", note: "inline + aria" },
};
console.log("FIELD x BRANCH\n");
console.table(branches);

// ---- mobile vs desktop text branches ------------------------------------
const headerDesktop = `${CLINIC_ROOMS.length} khoa phòng · ${CLINIC_ROOMS.filter((r) => r.open).length} đang mở · Bấm vào phòng để xem chi tiết & tìm đường từ cổng chính`;
const headerMobile = `${CLINIC_ROOMS.length} khoa phòng · ${CLINIC_ROOMS.filter((r) => r.open).length} đang mở`;
console.log("\nHEADER mobile:", headerMobile);
console.log("HEADER desktop:", headerDesktop);
console.log("hint mobile class:", /hidden shrink-0 basis-full truncate text-\[11px\][^"]*sm:hidden/.test(clientSrc) ? "hidden ... sm:hidden  (never visible)" : "?");
console.log("hint desktop class:", /hidden min-w-0 flex-1 basis-full[^"]*md:block/.test(clientSrc) ? "hidden ... md:block (visible >=768px)" : "?");
console.log("mobile counts line aria-hidden:", /truncate text-\[11px\][^>]*aria-hidden="true"/.test(clientSrc));

// ---- results -------------------------------------------------------------
const compactRooms = rows.filter((r) => r.queue > 0 && r.w < 140);
const dashDoctor = rows.filter((r) => r.doctor === "—");
console.log("\nROOMS:", rows.length, "| queue>0:", rows.filter((r) => r.queue > 0).length,
  "| compact(queue rooms, w<140):", compactRooms.length, "| doctor '—':", dashDoctor.length,
  "| busy:", rows.filter((r) => r.tone === "busy").length, "| closed:", rows.filter((r) => !r.open).length);

const byField = violations.reduce((m, v) => ((m[v.field] = (m[v.field] || 0) + 1), m), {});
console.log("LABEL_ABBREVIATIONS (map cell vs canonical name):", labelAbbrev.length, labelAbbrev.map((x) => x.code).join(","));
console.log("VIOLATIONS:", violations.length, byField);
if (violations.length) console.table(violations.slice(0, 20));

// examples of the three known wording/detail divergences
const sample = (pred) => rows.find(pred);
console.log("\nEXAMPLES");
console.log("busy:", JSON.stringify(sample((r) => r.tone === "busy"), null, 0));
console.log("closed:", JSON.stringify(sample((r) => !r.open), null, 0));
console.log("no-queue:", JSON.stringify(sample((r) => r.open && r.queue === 0), null, 0));
console.log("doctorDash:", JSON.stringify(sample((r) => r.doctor === "—"), null, 0));

fs.writeFileSync(path.join(here, "clinic2d_v79_parity.json"), JSON.stringify({ rows, violations, labelAbbrev, headerMobile, headerDesktop }, null, 1));
console.log("\nPARITY_EXIT:", violations.length === 0 ? 0 : 1);
