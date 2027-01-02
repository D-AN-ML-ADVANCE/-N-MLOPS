#!/usr/bin/env node
/**
 * a11y_v81_token_proof.mjs — chứng minh lớp token semantic trong app/globals.css.
 *
 * Đọc thật:
 *   - app/globals.css (hoặc path truyền vào qua argv[2], dùng cho control âm)
 *   - node_modules/tailwindcss/theme.css (giá trị oklch đã cài)
 *
 * Kiểm:
 *   1. Đúng 16 slot (14 lõi + alias info/success), không thiếu/không thừa/không trùng.
 *   2. Hex khai báo == chuyển đổi sRGB từ swatch Tailwind v4 tương ứng (sai số 0).
 *   3. Contrast thật của các cặp bắt buộc (đo bằng sRGB hex khai báo):
 *      chữ >= 4.5:1, focus ring >= 3:1. Đếm số cặp dưới ngưỡng.
 *   4. Không có class nào trong app/components/lib đã dùng tên token mới
 *      (nên việc khai báo token không đổi màu bất kỳ element đang render).
 *
 * Exit 0 khi mọi assertion PASS.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND = path.resolve(HERE, "../frontend");
const CSS_PATH = process.argv[2] ? path.resolve(process.argv[2]) : path.join(FRONTEND, "app/globals.css");
const THEME = path.join(FRONTEND, "node_modules/tailwindcss/theme.css");

const results = [];
const assert = (name, ok, detail = "") => results.push({ name, ok, detail });

/* ---------------- colour math (same as v79) ---------------- */
function hexToRgb(h) {
  let s = h.slice(1);
  if (s.length === 3) s = s.split("").map((c) => c + c).join("");
  return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16));
}
function parseColor(v) {
  if (v.startsWith("#")) return hexToRgb(v);
  const ok = v.match(/oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+(none|[\d.]+)/);
  if (ok) {
    const L = ok[2] === "%" ? Number(ok[1]) / 100 : Number(ok[1]);
    return oklchToRgb(L, Number(ok[3]), ok[4] === "none" ? 0 : Number(ok[4]));
  }
  throw new Error("unparsed colour: " + v);
}
function oklchToRgb(L, C, Hdeg) {
  const h = (Hdeg * Math.PI) / 180;
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ ** 3, m = m_ ** 3, s = s_ ** 3;
  const lin = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return lin.map((c) => {
    const cl = Math.min(1, Math.max(0, c));
    const srgb = cl <= 0.0031308 ? 12.92 * cl : 1.055 * cl ** (1 / 2.4) - 0.055;
    return Math.round(srgb * 255);
  });
}
const toHex = (rgb) => "#" + rgb.map((x) => x.toString(16).padStart(2, "0")).join("");
function luminance(rgb) {
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const L1 = luminance(a), L2 = luminance(b);
  const hi = Math.max(L1, L2), lo = Math.min(L1, L2);
  return (hi + 0.05) / (lo + 0.05);
}

/* ---------------- expected slots ---------------- */
// value = Tailwind v4 swatch the slot must be numerically identical to.
const EXPECTED = {
  canvas: "slate-50",
  surface: "white",
  "surface-muted": "slate-100",
  border: "slate-200",
  "border-strong": "slate-300",
  ink: "slate-900",
  "ink-muted": "slate-600",
  "ink-subtle": "slate-500",
  primary: "emerald-700",
  "primary-hover": "emerald-800",
  "on-primary": "white",
  focus: "blue-600",
  danger: "rose-700",
  warning: "amber-800",
  info: "blue-700",
  success: "emerald-700",
};
const REQUIRED_THRESHOLD = {
  ink: 4.5, "ink-muted": 4.5, "ink-subtle": 4.5,
  primary: 4.5, danger: 4.5, warning: 4.5, info: 4.5, success: 4.5,
  focus: 3,
};

/* ---------------- read declared tokens from globals.css ---------------- */
const css = fs.readFileSync(CSS_PATH, "utf8");
// only the @theme block that declares --color-<slot>: #hex; (our layer)
const declared = new Map();
for (const m of css.matchAll(/--color-([a-z-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
  if (!(m[1] in EXPECTED)) continue; // ignore legacy --color-background etc.
  if (declared.has(m[1])) declared.set(m[1], "DUP");
  else declared.set(m[1], m[2].toLowerCase());
}

const keys = [...declared.keys()].sort();
const expKeys = Object.keys(EXPECTED).sort();
assert("16 token slots declared (14 core + info/success aliases)",
  keys.length === 16 && JSON.stringify(keys) === JSON.stringify(expKeys),
  `count=${keys.length} missing=${expKeys.filter((k) => !declared.has(k)).join(",") || "-"} extra=${keys.filter((k) => !(k in EXPECTED)).join(",") || "-"}`);
assert("no duplicate slot declarations", [...declared.values()].every((v) => v !== "DUP"));

/* ---------------- compare hex to installed Tailwind v4 swatches ---------------- */
const theme = fs.readFileSync(THEME, "utf8");
const themeHex = (swatch) => {
  const m = theme.match(new RegExp(`--color-${swatch}:\\s*([^;]+);`));
  if (!m) return null;
  return toHex(parseColor(m[1].trim()));
};
let hexBad = 0;
const rows = [];
for (const [slot, swatch] of Object.entries(EXPECTED)) {
  const want = themeHex(swatch);
  const got = declared.get(slot);
  if (!want || got !== want) hexBad++;
  rows.push({ slot, swatch, want, got });
}
assert("every hex == installed Tailwind v4 swatch sRGB value", hexBad === 0, `mismatch=${hexBad}/16`);

/* ---------------- contrast (computed from declared hex) ---------------- */
const rgb = (slot) => (declared.has(slot) ? hexToRgb(declared.get(slot)) : null);
const cr = (fg, bg) => {
  const a = rgb(fg), b = rgb(bg);
  return a && b ? contrast(a, b) : NaN;
};
const checkPairs = [];
const PAIRS = [
  ["ink", "surface", 4.5], ["ink", "canvas", 4.5],
  ["ink-muted", "surface", 4.5], ["ink-muted", "canvas", 4.5],
  ["ink-subtle", "surface", 4.5], ["ink-subtle", "canvas", 4.5],
  ["on-primary", "primary", 4.5], ["on-primary", "primary-hover", 4.5],
  ["focus", "surface", 3], ["focus", "canvas", 3],
  ["danger", "surface", 4.5], ["danger", "canvas", 4.5],
  ["warning", "surface", 4.5], ["warning", "canvas", 4.5],
  ["info", "surface", 4.5], ["info", "canvas", 4.5],
  ["success", "surface", 4.5], ["success", "canvas", 4.5],
  ["primary", "surface", 4.5], ["primary", "canvas", 4.5],
];
let below = 0;
for (const [fg, bg, min] of PAIRS) {
  const r = cr(fg, bg);
  const ok = Number.isFinite(r) && r >= min;
  if (!ok) below++;
  checkPairs.push({ fg, bg, ratio: r, min, ok });
}
assert("0 required contrast pairs below threshold", below === 0, `below=${below}/${PAIRS.length}`);

/* ---------------- no lane already uses a token utility name ---------------- */
function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(tsx?|jsx?|css)$/.test(e.name)) out.push(p);
  }
  return out;
}
if (!expKeys.every((slot) => /^[a-z][a-z0-9-]*$/.test(slot))) throw new Error("Invalid CSS token name");
const slotRe = expKeys.join("|");
const useRe = new RegExp(`(?:^|[\\s"'\`])(?:hover:|focus:|focus-visible:|sm:|md:|lg:|disabled:)*(?:bg|text|border|ring|outline|from|via|to|fill|stroke|divide|placeholder|accent|caret|shadow)-(${slotRe})(?![\\w-])`, "g");
let existingUse = 0;
for (const f of ["app", "components", "lib"].flatMap((d) => walk(path.join(FRONTEND, d)))) {
  // strip comments so a doc mention like "(bg-canvas, text-ink)" is not a use
  const src = fs.readFileSync(f, "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:])\/\/.*$/gm, "$1");
  for (const m of src.matchAll(useRe)) {
    existingUse++;
  }
}
assert("0 existing class uses a new token name (declaring tokens cannot recolour anything)", existingUse === 0, `hits=${existingUse}`);

/* ---------------- output ---------------- */
console.log(`CSS: ${path.relative(FRONTEND, CSS_PATH)}`);
console.log(`\n| slot | Tailwind v4 | hex | slot-on-canvas | slot-on-surface | threshold |`);
console.log(`|---|---|---|---:|---:|---|`);
for (const r of rows) {
  const c1 = cr(r.slot, "canvas"), c2 = cr(r.slot, "surface");
  const onCanvas = Number.isFinite(c1) ? c1.toFixed(2) : "missing";
  const onSurface = Number.isFinite(c2) ? c2.toFixed(2) : "missing";
  const th = REQUIRED_THRESHOLD[r.slot] ? `>= ${REQUIRED_THRESHOLD[r.slot]}:1` : "n/a (bg/border)";
  console.log(`| ${r.slot} | ${r.swatch} | ${r.got} | ${onCanvas}:1 | ${onSurface}:1 | ${th} |`);
}
console.log(`\n## Required pairs`);
for (const p of checkPairs) {
  console.log(`${p.ok ? "PASS" : "FAIL"}  ${p.fg} on ${p.bg}: ${Number.isFinite(p.ratio) ? p.ratio.toFixed(2) + ":1" : "missing token"} (min ${p.min}:1)`);
}
// informational: actual body background is custom #f6f9fc (not a token, unchanged)
const bodyBg = "#f6f9fc";
console.log(`\nINFO  ink-subtle on actual body --background ${bodyBg}: ${contrast(rgb("ink-subtle"), hexToRgb(bodyBg)).toFixed(2)}:1 (body colour unchanged, separate from canvas token)`);

let bad = 0;
console.log("");
for (const r of results) {
  if (!r.ok) bad++;
  console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name}${r.detail ? "  " + r.detail : ""}`);
}
console.log(`\nEXIT:${bad ? 1 : 0}  failures=${bad}  assertions=${results.length}`);
process.exit(bad ? 1 : 0);
