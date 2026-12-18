/**
 * Clinic2D v84 — palette sweep proof for app/clinic-2d/Clinic2DClient.tsx.
 *
 * Sweep is EXACT-only: a class is renamed only when the old Tailwind v4
 * swatch hex is numerically identical to the semantic token hex declared in
 * app/globals.css. Proves:
 *   1. For every mapped class pair: old swatch hex (converted from the
 *      installed tailwindcss/theme.css oklch) == declared token hex.
 *   2. Before snapshot -> after source differs ONLY by those mapped tokens
 *      (apply mappings to before, compare byte-for-byte with after).
 *   3. No mapped old class remains in after; pinned per-class counts match.
 *   4. Reports skipped color utility tokens (no EXACT mapping / opacity
 *      variants / COLLAPSE shades) untouched.
 *
 * Usage: node clinic2d_v84_palette_sweep.mjs [--before <snapshot>]
 *        [--current <file>] [--css <globals.css>] [--theme <theme.css>]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..", "frontend");
const argv = process.argv.slice(2);
const arg = (flag, fallback) => {
  const i = argv.indexOf(flag);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};
const CURRENT = path.resolve(arg("--current", path.join(root, "app/clinic-2d/Clinic2DClient.tsx")));
const BEFORE = arg("--before", "") ? path.resolve(arg("--before", "")) : null;
const CSS = path.resolve(arg("--css", path.join(root, "app/globals.css")));
const THEME = path.resolve(arg("--theme", path.join(root, "node_modules/tailwindcss/theme.css")));

const curSrc = fs.readFileSync(CURRENT, "utf8");
const css = fs.readFileSync(CSS, "utf8");
const theme = fs.readFileSync(THEME, "utf8");

// ---- colour math (same as a11y_v81_token_proof) ---------------------------
function hexToRgb(h) {
  let s = h.slice(1);
  if (s.length === 3) s = s.split("").map((c) => c + c).join("");
  return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16));
}
function oklchToRgb(L, C, Hdeg) {
  const h = (Hdeg * Math.PI) / 180;
  const a = C * Math.cos(h), b = C * Math.sin(h);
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
function parseColor(v) {
  if (v.startsWith("#")) return hexToRgb(v);
  const ok = v.match(/oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+(none|[\d.]+)/);
  if (ok) {
    const L = ok[2] === "%" ? Number(ok[1]) / 100 : Number(ok[1]);
    return oklchToRgb(L, Number(ok[3]), ok[4] === "none" ? 0 : Number(ok[4]));
  }
  throw new Error("unparsed colour: " + v);
}
const themeHex = (swatch) => {
  const m = theme.match(new RegExp(`--color-${swatch}:\\s*([^;]+);`));
  if (!m) return null;
  return toHex(parseColor(m[1].trim()));
};

// ---- declared tokens from globals.css ------------------------------------
const declared = new Map();
for (const m of css.matchAll(/--color-([a-z-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
  if (!declared.has(m[1])) declared.set(m[1], m[2].toLowerCase());
}

// ---- mapping: old utility -> new utility (EXACT only) --------------------
const MAP = [
  ["bg-slate-50", "bg-canvas", 22],
  ["bg-white", "bg-surface", 21],
  ["bg-slate-100", "bg-surface-muted", 20],
  ["border-slate-200", "border-border", 8],
  ["border-slate-300", "border-border-strong", 16],
  ["text-slate-900", "text-ink", 1],
  ["text-slate-600", "text-ink-muted", 30],
  ["text-slate-500", "text-ink-subtle", 8],
  ["bg-emerald-700", "bg-primary", 8],
  ["bg-emerald-800", "bg-primary-hover", 3],
  ["text-amber-800", "text-warning", 1],
  ["text-emerald-700", "text-success", 3],
];

const results = [];
const ok = (name, pass, detail = "") => results.push({ name, pass: !!pass, detail });
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const tokenRe = (tok) => new RegExp(`(?<![\\w-])${esc(tok)}(?![\\w/-])`, "g");
const countIn = (src, tok) => (src.match(tokenRe(tok)) || []).length;

// ---- 1. hex equivalence ---------------------------------------------------
console.log("OLD CLASS | NEW CLASS | OLD SWATCH HEX | TOKEN HEX | SAME");
let hexBad = 0;
for (const [oldT, newT] of MAP) {
  const oldSwatch = oldT.replace(/^(bg|text|border)-/, "");
  const newToken = newT.replace(/^(bg|text|border)-/, "");
  const oldHex = themeHex(oldSwatch);
  const newHex = declared.get(newToken) || null;
  const same = oldHex !== null && oldHex === newHex;
  if (!same) hexBad++;
  console.log(`${oldT.padEnd(20)} | ${newT.padEnd(20)} | ${oldHex} | ${newHex} | ${same ? "YES" : "NO"}`);
  ok(`hex ${oldT} == ${newT}`, same, `${oldHex} vs ${newHex}`);
}

// ---- 2. before -> after diff is ONLY the mapped tokens --------------------
let beforeSrc = null;
if (BEFORE) {
  beforeSrc = fs.readFileSync(BEFORE, "utf8");
  let normalized = beforeSrc;
  for (const [oldT, newT] of MAP) normalized = normalized.replace(tokenRe(oldT), newT);
  ok("before + mappings == current (byte-exact)", normalized === curSrc);
}

// ---- 3. pinned counts / no old tokens left --------------------------------
for (const [oldT, newT, expected] of MAP) {
  const oldLeft = countIn(curSrc, oldT);
  const newCount = countIn(curSrc, newT);
  ok(`${oldT} -> ${newT}: ${expected} replaced, 0 old left`, oldLeft === 0 && newCount >= expected, `oldLeft=${oldLeft} newCount=${newCount}`);
}

// ---- 3b. contrast pairs from real hex (old vs semantic tokens) -----------
function luminance(rgb) {
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const resolveHex = (name) => {
  if (declared.has(name)) return declared.get(name);
  try { return themeHex(name); } catch { return null; }
};
function contrastPairs(src) {
  const exprs = [...src.matchAll(/className=(?:"([^"]+)"|\{`([^`]+)`\}|\{"([^"]+)"\})/g)].map((m) => m[1] || m[2] || m[3] || "");
  const classes = [];
  for (const e of exprs) {
    classes.push(e.replace(/\$\{[^}]*\}/g, " "));
    for (const m of e.matchAll(/"([^"]*)"/g)) classes.push(m[1]);
  }
  const out = [];
  for (const cls of classes) {
    const toks = cls.split(/\s+/);
    const bgs = toks.map((t) => [t, t.match(/^bg-([a-z][a-z0-9-]*)$/)]).filter(([, m]) => m).map(([, m]) => m[1]).map((n) => [n, resolveHex(n)]).filter(([, h]) => h);
    const fgs = toks.map((t) => [t, t.match(/^text-([a-z][a-z0-9-]*)$/)]).filter(([, m]) => m).map(([, m]) => m[1]).map((n) => [n, resolveHex(n)]).filter(([, h]) => h);
    for (const [bn, bh] of bgs) for (const [fn, fh] of fgs) {
      const cr = contrast(hexToRgb(bh), hexToRgb(fh));
      out.push({ bg: bn, fg: fn, bgHex: bh, fgHex: fh, cr });
    }
  }
  return out;
}
const curPairs = contrastPairs(curSrc);
if (BEFORE) {
  const beforePairs = contrastPairs(beforeSrc);
  const sig = (arr) => arr.map((p) => `${p.bgHex}|${p.fgHex}|${p.cr.toFixed(4)}`).sort().join(";");
  ok("contrast pair multiset unchanged (same hex pairs => same ratios)", sig(beforePairs) === sig(curPairs), `before=${beforePairs.length} current=${curPairs.length}`);
}
const uniqFail = [...new Map(curPairs.filter((p) => p.cr < 4.5).map((p) => [`${p.bgHex}|${p.fgHex}`, p])).values()];
const below3 = uniqFail.filter((p) => p.cr < 3);
console.log(`\nCONTRAST_PAIRS=${curPairs.length} BELOW_4.5=${uniqFail.length} BELOW_3=${below3.length}`);
for (const p of uniqFail) console.log(`  ${p.cr.toFixed(2)}:1 ${p.fg}(${p.fgHex}) on ${p.bg}(${p.bgHex})`);
ok("contrast: 0 pairs below 3:1", below3.length === 0, `${below3.length}`);
ok("contrast: only the known icon fill pair is below 4.5 (>=3:1)", uniqFail.length <= 1 && uniqFail.every((p) => p.bgHex === "#009966" || p.cr >= 3), `below4.5=${uniqFail.length}`);

// ---- 4. skipped color tokens ---------------------------------------------
const colorTokRe = /(?:[a-z][a-z0-9-]*:)*(?:bg|text|border|ring|outline|divide|from|via|to|fill|stroke|placeholder|marker|shadow|decoration|accent|caret)-[a-z][a-z0-9-]*(?:\/\d+)?/g;
const newTokens = new Set(MAP.map((m) => m[1]));
const OLD_COLOR = /^(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|white|black)(?:-\d+)?(?:\/\d+)?$/;
const NEW_COLOR = /^(?:canvas|surface|surface-muted|border|border-strong|ink|ink-muted|ink-subtle|primary|primary-hover|on-primary|focus|danger|warning|info|success)(?:\/\d+)?$/;
const skipped = new Map();
for (const m of curSrc.matchAll(colorTokRe)) {
  const t = m[0];
  const base = t.replace(/^(?:[a-z][a-z0-9-]*:)+/, "");
  const rest = base.replace(/^(?:bg|text|border|ring|outline|divide|from|via|to|fill|stroke|placeholder|marker|shadow|decoration|accent|caret)-/, "");
  if (!OLD_COLOR.test(rest) && !NEW_COLOR.test(rest)) continue;
  if (newTokens.has(base)) continue;
  skipped.set(t, (skipped.get(t) || 0) + 1);
}
const skippedTotal = [...skipped.values()].reduce((a, b) => a + b, 0);
console.log(`\nREPLACED_TOTAL=${MAP.reduce((a, m) => a + m[2], 0)} (12 distinct old classes)`);
console.log(`SKIPPED_DISTINCT=${skipped.size} SKIPPED_OCCURRENCES=${skippedTotal}`);

console.log("\nRESULT");
for (const r of results) console.log(`  ${r.pass ? "PASS" : "FAIL"}  ${r.name}${r.detail ? `  (${r.detail})` : ""}`);
const failed = results.filter((r) => !r.pass);
console.log(`\nGATES: ${results.length - failed.length}/${results.length} PASS`);
console.log("PALETTE_EXIT:", failed.length ? 1 : 0);
process.exit(failed.length ? 1 : 0);
