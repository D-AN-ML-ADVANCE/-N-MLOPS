#!/usr/bin/env node
/**
 * a11y_v84_palette_sweep.mjs — prove EXACT-only palette sweep on A11Y-owned components.
 *
 * Checks 12 colour utilities across SkipLink.tsx + LanguageSwitcher.tsx:
 *   - 4 replaced by semantic tokens (hex identical), 8 skipped (unmapped / COLLAPSE).
 *   - Every replaced old class is gone and the token class is present; skipped ones intact.
 *   - Contrast pairs before == after (computed from real hex).
 * Args: [skipLinkPath] [switcherPath] (defaults to frontend/components/...).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND = path.resolve(HERE, "../frontend");
const SKIP = process.argv[2] ? path.resolve(process.argv[2]) : path.join(FRONTEND, "components/SkipLink.tsx");
const SW = process.argv[3] ? path.resolve(process.argv[3]) : path.join(FRONTEND, "components/LanguageSwitcher.tsx");

const results = [];
const assert = (name, ok, detail = "") => results.push({ name, ok, detail });

/* ---------- hex resolution ---------- */
const globals = fs.readFileSync(path.join(FRONTEND, "app/globals.css"), "utf8");
const tokens = new Map();
for (const m of globals.matchAll(/--color-([a-z-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) tokens.set(m[1], m[2].toLowerCase());

const theme = fs.readFileSync(path.join(FRONTEND, "node_modules/tailwindcss/theme.css"), "utf8");
function hexToRgb(h) { let s = h.slice(1); if (s.length === 3) s = s.split("").map((c) => c + c).join(""); return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16)); }
function oklchToRgb(L, C, Hdeg) {
  const h = (Hdeg * Math.PI) / 180, a = C * Math.cos(h), b = C * Math.sin(h);
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b, m_ = L - 0.1055613458 * a - 0.0638541728 * b, s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ ** 3, m = m_ ** 3, s = s_ ** 3;
  const lin = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  return lin.map((c) => { const cl = Math.min(1, Math.max(0, c)); const srgb = cl <= 0.0031308 ? 12.92 * cl : 1.055 * cl ** (1 / 2.4) - 0.055; return Math.round(srgb * 255); });
}
function swatchHex(sw) {
  const m = theme.match(new RegExp(`--color-${sw}:\\s*([^;]+);`));
  if (!m) return null;
  const v = m[1].trim();
  let rgb;
  if (v.startsWith("#")) { let s = v.slice(1); if (s.length === 3) s = s.split("").map((c) => c + c).join(""); rgb = hexToRgb("#" + s); }
  else { const o = v.match(/oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+(none|[\d.]+)/); const L = o[2] === "%" ? Number(o[1]) / 100 : Number(o[1]); rgb = oklchToRgb(L, Number(o[3]), o[4] === "none" ? 0 : Number(o[4])); }
  return "#" + rgb.map((x) => x.toString(16).padStart(2, "0")).join("");
}
function classHex(cls) {
  const base = cls.split(":").pop();
  const m = base.match(/^(?:bg|text|border|ring|outline|fill|stroke|divide|shadow)-(.+)$/);
  if (!m) return null;
  const suffix = m[1];
  if (tokens.has(suffix)) return tokens.get(suffix);
  if (suffix === "white" || suffix === "black") return swatchHex(suffix);
  return swatchHex(suffix);
}
function lum(hex) {
  const c = hexToRgb(hex).map((x) => { const s = x / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function ratio(a, b) { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); }

/* ---------- 12 colour utilities: before -> after ---------- */
// after: token class if EXACT replacement; null if skipped.
const ENTRIES = [
  { file: "skip", before: "bg-blue-600", after: null, why: "unmapped (no primary token for blue-600)" },
  { file: "skip", before: "text-white", after: null, why: "unmapped (text-white kept)" },
  { file: "skip", before: "hover:bg-blue-700", after: null, why: "unmapped state variant" },
  { file: "skip", before: "focus-visible:ring-blue-500", after: null, why: "COLLAPSE (blue-500 != focus blue-600)" },
  { file: "sw", before: "border-slate-200", after: "border-border", why: "EXACT" },
  { file: "sw", before: "bg-white", after: "bg-surface", why: "EXACT" },
  { file: "sw", before: "focus-visible:outline-blue-600", after: "focus-visible:outline-focus", why: "EXACT" },
  { file: "sw", before: "bg-blue-600", after: null, why: "unmapped" },
  { file: "sw", before: "text-white", after: null, why: "unmapped" },
  { file: "sw", before: "text-slate-500", after: "text-ink-subtle", why: "EXACT" },
  { file: "sw", before: "hover:text-blue-600", after: null, why: "COLLAPSE (blue-600 != info blue-700)" },
  { file: "sw", before: "focus-visible:text-blue-600", after: null, why: "COLLAPSE (blue-600 != info blue-700)" },
];
const src = { skip: fs.readFileSync(SKIP, "utf8"), sw: fs.readFileSync(SW, "utf8") };

assert("12 colour utilities accounted across 2 files", ENTRIES.length === 12, `entries=${ENTRIES.length}`);
const replaced = ENTRIES.filter((e) => e.after);
const skipped = ENTRIES.filter((e) => !e.after);
assert("sweep counts: 4 replaced / 8 skipped", replaced.length === 4 && skipped.length === 8, `replaced=${replaced.length} skipped=${skipped.length}`);

// Each entry: presence, hex equality, contrast pair.
let presenceBad = 0, hexBad = 0;
const rows = [];
for (const e of ENTRIES) {
  const text = src[e.file];
  const beforeHex = classHex(e.before);
  const afterHex = e.after ? classHex(e.after) : beforeHex;
  const oldCount = text.split(e.before).length - 1;
  if (!e.after) {
    if (oldCount < 1) presenceBad++;
  } else {
    const newCount = text.split(e.after).length - 1;
    if (oldCount !== 0 || newCount < 1) presenceBad++;
  }
  if (!beforeHex || !afterHex || beforeHex !== afterHex) hexBad++;
  rows.push({ ...e, beforeHex, afterHex, ok: beforeHex === afterHex });
}

for (const [label, oldFg, oldBg, newFg, newBg, min] of [
  ["switcher body text vs surface", "text-slate-500", "bg-white", "text-ink-subtle", "bg-surface", 4.5],
  ["switcher focus outline vs surface", "focus-visible:outline-blue-600", "bg-white", "focus-visible:outline-focus", "bg-surface", 3],
  ["switcher border vs surface (informational)", "border-slate-200", "bg-white", "border-border", "bg-surface", 0],
]) {
  const b = ratio(classHex(oldFg), classHex(oldBg));
  const a = ratio(classHex(newFg), classHex(newBg));
  rows.push({ contrastLabel: label, beforeRatio: b, afterRatio: a, min });
  if (Math.abs(a - b) > 1e-12 || (min && a < min)) hexBad++;
}

assert("presence: replaced old gone/new present; skipped intact", presenceBad === 0, `bad=${presenceBad}/12`);
assert("hex identical before==after for 12/12 (and contrast pairs equal)", hexBad === 0, `hexOrContrastBad=${hexBad}`);

/* ---------- output ---------- */
console.log("| # | file | before | after | beforeHex | afterHex | equal | note |");
console.log("|---:|---|---|---|---|---|---|---|");
let i = 0;
for (const r of rows) {
  if (!r.contrastLabel) {
    i++;
    console.log(`| ${i} | ${r.file === "skip" ? "SkipLink" : "LanguageSwitcher"} | \`${r.before}\` | ${r.after ? "`" + r.after + "`" : "skip"} | ${r.beforeHex} | ${r.afterHex} | ${r.ok ? "YES" : "NO"} | ${r.why} |`);
  }
}
console.log("\nContrast before == after:");
for (const r of rows.filter((x) => x.contrastLabel)) {
  console.log(`- ${r.contrastLabel}: ${r.beforeRatio.toFixed(2)}:1 -> ${r.afterRatio.toFixed(2)}:1 (equal=${r.beforeRatio === r.afterRatio}${r.min ? `, min ${r.min}:1` : ", n/a"})`);
}

let bad = 0;
console.log("");
for (const r of results) { if (!r.ok) bad++; console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name}${r.detail ? "  " + r.detail : ""}`); }
console.log(`\nEXIT:${bad ? 1 : 0}  failures=${bad}  assertions=${results.length}`);
process.exit(bad ? 1 : 0);
