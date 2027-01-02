#!/usr/bin/env node
/**
 * a11y_v79_token_proposal.mjs — READ-ONLY.
 *
 * Builds a named 14-slot palette on top of the Tailwind v4 palette that is
 * actually installed in this repo (node_modules/tailwindcss/theme.css), so every
 * contrast number below is computed from real values, not from memory.
 *
 * Outputs:
 *   1. contrast audit of the pairs the proposed tokens are meant to serve
 *   2. old-token -> new-token mapping per role group, with measured frequency
 *   3. every main pair that lands below its WCAG threshold, old and new
 *
 * No file is written.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND = path.resolve(HERE, "../frontend");
const THEME = path.join(FRONTEND, "node_modules/tailwindcss/theme.css");

/* ---------------- palette from the installed package ---------------- */
const css = fs.readFileSync(THEME, "utf8");
const palette = new Map(); // "slate-600" -> [r,g,b] 0..255
for (const m of css.matchAll(/--color-([a-z]+)-(\d{2,3}):\s*([^;]+);/g)) {
  const [, hue, shade, value] = m;
  palette.set(`${hue}-${shade}`, parseColor(value.trim()));
}
for (const m of css.matchAll(/--color-(white|black):\s*([^;]+);/g)) {
  palette.set(m[1], parseColor(m[2].trim()));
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
function hexToRgb(h) {
  let s = h.slice(1);
  if (s.length === 3) s = s.split("").map((c) => c + c).join("");
  return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16));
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
function pair(aToken, bToken) {
  const resolve = (t) => (t && t.startsWith("#") ? hexToRgb(t) : palette.get(t));
  const a = resolve(aToken), b = resolve(bToken);
  if (!a || !b) throw new Error(`missing palette entry ${aToken} / ${bToken}`);
  return contrast(a, b);
}
const hex = (t) => {
  const c = t && t.startsWith("#") ? hexToRgb(t) : palette.get(t);
  return c ? "#" + c.map((x) => x.toString(16).padStart(2, "0")).join("") : "?";
};

/* ---------------- proposed palette: 14 named slots ---------------- */
// Each slot is one semantic decision. Status slots own a text/shade triad.
const TOKENS = [
  { slot: "canvas",        value: "slate-50",    role: "page background",              cssVar: "--color-canvas" },
  { slot: "surface",       value: "white",       role: "card / panel / input",         cssVar: "--color-surface" },
  { slot: "surface-muted", value: "slate-100",   role: "table head, muted chip, hover", cssVar: "--color-surface-muted" },
  { slot: "border",        value: "slate-200",   role: "card + input border",          cssVar: "--color-border" },
  { slot: "border-strong", value: "slate-300",   role: "focused/selected border",      cssVar: "--color-border-strong" },
  { slot: "ink",           value: "slate-900",   role: "primary text",                 cssVar: "--color-ink" },
  { slot: "ink-muted",     value: "slate-600",   role: "secondary text",               cssVar: "--color-ink-muted" },
  { slot: "ink-subtle",    value: "slate-500",   role: "tertiary text (>=4.5 on surface)", cssVar: "--color-ink-subtle" },
  { slot: "primary",       value: "emerald-700", role: "primary CTA / success badge",  cssVar: "--color-primary" },
  { slot: "primary-hover", value: "emerald-800", role: "primary CTA hover/active",     cssVar: "--color-primary-hover" },
  { slot: "on-primary",    value: "white",       role: "text/icon on primary",         cssVar: "--color-on-primary" },
  { slot: "focus",         value: "blue-600",    role: "focus ring (>=3:1)",           cssVar: "--color-focus" },
  { slot: "danger",        value: "rose-700",    role: "error text (surface rose-50, border rose-200)", cssVar: "--color-danger" },
  { slot: "warning",       value: "amber-800",   role: "warning text (surface amber-50, border amber-200)", cssVar: "--color-warning" },
];
// info = link, reuses focus hue family; success = primary, reuses emerald.
const DERIVED = [
  { slot: "info / link", value: "blue-700",    role: "inline links, info text (surface blue-50, border blue-200)" },
  { slot: "success",     value: "emerald-700", role: "success text (surface emerald-50, border emerald-200)" },
];

/* ---------------- measured old-token frequency ---------------- */
const FAMILIES = ["bg", "text", "ring", "border", "from", "to", "fill", "stroke", "outline", "divide", "shadow"];
const HUES = ["slate","gray","zinc","neutral","stone","red","orange","amber","yellow","lime","green","emerald","teal","cyan","sky","blue","indigo","violet","purple","fuchsia","pink","rose","white","black","current","transparent","inherit"];
const PREFIX = String.raw`(?:(?:[A-Za-z0-9_-]+(?:\[[^\]]*\])?):)*`;
const RE = new RegExp(String.raw`(?<![\w:/\[-])(${PREFIX})(${FAMILIES.join("|")})-(${HUES.join("|")})(?:-(\d{2,3}))?(?:\/(\d{1,3}))?(?![\w-])`, "g");

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(tsx?)$/.test(e.name)) out.push(p);
  }
  return out;
}
const counts = new Map();
let total = 0;
for (const f of ["app", "components", "lib"].flatMap((d) => walk(path.join(FRONTEND, d)))) {
  for (const line of fs.readFileSync(f, "utf8").split("\n")) {
    RE.lastIndex = 0;
    let m;
    while ((m = RE.exec(line)) !== null) {
      const token = `${m[2]}-${m[3]}${m[4] ? "-" + m[4] : ""}`;
      counts.set(token, (counts.get(token) || 0) + 1);
      total += 1;
    }
  }
}
const n = (t) => counts.get(t) || 0;

// The census also scans .css files, where a class selector such as
// `.text-slate-400 {…}` is a real declaration, not a JSX utility. Count those
// separately so the two totals reconcile exactly.
let cssSelectorMatches = 0;
for (const f of ["app", "components", "lib"].flatMap((d) => walkCss(path.join(FRONTEND, d)))) {
  for (const line of fs.readFileSync(f, "utf8").split("\n")) {
    // same rule as the census: a colour token inside a comment is not a use
    const code = line.replace(/\/\*.*?\*\//g, "");
    RE.lastIndex = 0;
    let m;
    while ((m = RE.exec(code)) !== null) cssSelectorMatches += 1;
  }
}
function walkCss(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walkCss(p, out);
    else if (e.name.endsWith(".css")) out.push(p);
  }
  return out;
}

/* ---------------- mapping old -> new ---------------- */
const MAP = [
  ["canvas", "bg-slate-50", ["bg-slate-50"]],
  ["surface", "bg-white", ["bg-white"]],
  ["surface-muted", "bg-slate-100", ["bg-slate-100", "bg-slate-200"]],
  ["border", "border-slate-200", ["border-slate-200", "border-slate-100", "border-blue-100", "border-blue-200"]],
  ["border-strong", "border-slate-300", ["border-slate-300", "border-slate-700"]],
  ["ink", "text-slate-900", ["text-slate-900", "text-slate-950", "text-slate-800", "text-slate-700"]],
  ["ink-muted", "text-slate-600", ["text-slate-600", "text-slate-500"]],
  ["ink-subtle", "text-slate-500", ["text-slate-400"]],
  ["primary", "bg-emerald-700", ["bg-emerald-700", "bg-emerald-600", "bg-emerald-500", "bg-green-500"]],
  ["primary-hover", "bg-emerald-800", ["bg-emerald-800", "hover:bg-emerald-800", "hover:bg-emerald-700"]],
  ["focus", "ring-blue-500", ["ring-blue-500", "ring-blue-100", "ring-emerald-500", "ring-emerald-600", "ring-emerald-700", "outline-blue-600"]],
  ["danger", "text-rose-700", ["text-rose-700", "text-rose-800", "text-rose-600", "text-red-700", "text-red-800", "text-red-600", "text-red-500", "text-red-900", "text-pink-700"]],
  ["danger-surface", "bg-rose-50", ["bg-rose-50", "bg-red-50", "bg-red-100", "bg-pink-50"]],
  ["danger-border", "border-rose-200", ["border-rose-200", "border-rose-100", "border-red-200", "border-red-300", "border-red-400", "border-pink-200"]],
  ["warning", "text-amber-800", ["text-amber-800", "text-amber-900", "text-amber-700", "text-amber-600"]],
  ["warning-surface", "bg-amber-50", ["bg-amber-50", "bg-amber-100"]],
  ["warning-border", "border-amber-200", ["border-amber-200", "border-amber-300"]],
  ["success", "text-emerald-700", ["text-emerald-700", "text-emerald-800", "text-emerald-900", "text-emerald-600", "text-emerald-500", "text-green-800"]],
  ["success-surface", "bg-emerald-50", ["bg-emerald-50", "bg-emerald-100", "bg-green-100"]],
  ["success-border", "border-emerald-200", ["border-emerald-200", "border-emerald-100", "border-emerald-600"]],
  ["info / link", "text-blue-700", ["text-blue-700", "text-blue-600", "text-blue-800", "text-blue-400", "text-indigo-600"]],
  ["info-surface", "bg-blue-50", ["bg-blue-50", "bg-blue-100", "bg-blue-200"]],
  ["info-border", "border-blue-200", ["border-blue-200", "border-blue-300", "border-blue-500", "border-blue-600"]],
  ["accent", "text-violet-700", ["text-violet-700", "text-violet-900", "text-violet-500"]],
  ["accent-surface", "bg-violet-50", ["bg-violet-50", "bg-violet-100"]],
  ["accent-border", "border-violet-200", ["border-violet-200", "border-violet-300"]],
];

/* ---------------- main contrast pairs ---------------- */
const CHECKS = [
  // [description, fg token, bg token, required ratio]
  // ratio 0 = informational only (decorative border, no 1.4.11 duty)
  ["ink on surface", "slate-900", "white", 4.5],
  ["ink on canvas", "slate-900", "slate-50", 4.5],
  ["ink-muted on surface", "slate-600", "white", 4.5],
  ["ink-muted on canvas", "slate-600", "slate-50", 4.5],
  ["ink-subtle on surface", "slate-500", "white", 4.5],
  ["ink-subtle on canvas", "slate-500", "slate-50", 4.5],
  ["on-primary on primary", "white", "emerald-700", 4.5],
  ["on-primary on primary-hover", "white", "emerald-800", 4.5],
  ["focus ring on surface", "blue-600", "white", 3],
  ["focus ring on canvas", "blue-600", "slate-50", 3],
  ["danger on surface", "rose-700", "white", 4.5],
  ["danger on danger-surface", "rose-700", "rose-50", 4.5],
  ["danger-border on surface (decorative, informational)", "rose-200", "white", 0],
  ["warning on warning-surface", "amber-800", "amber-50", 4.5],
  ["warning on surface", "amber-800", "white", 4.5],
  ["success on success-surface", "emerald-700", "emerald-50", 4.5],
  ["success on surface", "emerald-700", "white", 4.5],
  ["info/link on surface", "blue-700", "white", 4.5],
  ["info/link on info-surface", "blue-700", "blue-50", 4.5],
  ["accent on accent-surface", "violet-700", "violet-50", 4.5],
  // pairs currently in the tree that the census flagged
  ["OLD white on emerald-600", "white", "emerald-600", 4.5],
  ["OLD white on emerald-500", "white", "emerald-500", 4.5],
  ["OLD white on green-500", "white", "green-500", 4.5],
  ["OLD white on blue-600", "white", "blue-600", 4.5],
  ["OLD amber-700 on amber-50", "amber-700", "amber-50", 4.5],
  ["OLD emerald-600 on emerald-50", "emerald-600", "emerald-50", 4.5],
  ["OLD emerald-500 on white", "emerald-500", "white", 4.5],
  ["OLD rose-600 on white", "rose-600", "white", 4.5],
  ["OLD red-600 on white", "red-600", "white", 4.5],
  ["OLD slate-400 on white (no override)", "slate-400", "white", 4.5],
  ["GLOBAL OVERRIDE #64748b on white", "#64748b", "white", 4.5],
  ["OLD emerald-600 on white", "emerald-600", "white", 4.5],
  ["OLD green-800 on green-100", "green-800", "green-100", 4.5],
  ["OLD red-500 on white", "red-500", "white", 4.5],
  ["OLD blue-400 on white", "blue-400", "white", 4.5],
  ["OLD blue-100 on blue-600", "blue-100", "blue-600", 4.5],
  ["OLD amber-600 on white", "amber-600", "white", 4.5],
  ["OLD violet-500 on white", "violet-500", "white", 4.5],
  ["OLD pink-700 on pink-50", "pink-700", "pink-50", 4.5],
  ["OLD rose-800 on rose-50", "rose-800", "rose-50", 4.5],
  ["OLD slate-200 on white (muted/disabled use)", "slate-200", "white", 4.5],
  ["OLD emerald-800 on emerald-50", "emerald-800", "emerald-50", 4.5],
];

const out = [];
const say = (s = "") => out.push(s);

say("# A11Y v79 — TOKEN PROPOSAL (read-only)");
say("");
say(`palette source : node_modules/tailwindcss/theme.css (${palette.size} swatches parsed)`);
say(`occurrence scan: ${total} utilities in .ts/.tsx + ${cssSelectorMatches} CSS selector match(es) = ${total + cssSelectorMatches} (must equal the census run in the same snapshot)`);
say("");
say("Counting rule: the palette has **14 named slots**. A status slot is one decision that owns a");
say("text shade plus a surface and a border shade (e.g. `danger` = text / `danger-surface` / `danger-border`).");
say("`info` and `success` are declared as derived aliases of the blue and emerald families.");
say("");
say("## 14 slots");
say("");
say("| # | slot | value | hex | role |");
say("|---:|---|---|---|---|");
TOKENS.forEach((t, i) => say(`| ${i + 1} | \`${t.slot}\` | \`${t.value}\` | ${hex(t.value)} | ${t.role} |`));
for (const d of DERIVED) say(`| + | \`${d.slot}\` | \`${d.value}\` | ${hex(d.value)} | ${d.role} |`);
say("");
say("## Mapping old → new (frequency measured in frontend/app|components|lib)");
say("");
say("| new slot | new value | old tokens absorbed | uses |");
say("|---|---|---|---:|");
let absorbedUses = 0;
const absorbedTokens = new Set();
for (const [slot, value, olds] of MAP) {
  const bare = (t) => t.replace(/^(?:hover|focus|focus-visible|active|group-hover):/, "");
  const uses = olds.reduce((sum, t) => sum + n(bare(t)), 0);
  absorbedUses += uses;
  for (const t of olds) if (counts.has(bare(t))) absorbedTokens.add(bare(t));
  say(`| \`${slot}\` | \`${value}\` | ${olds.map((t) => "`" + t + "`").join(", ")} | ${uses} |`);
}
say("");
say(`Consolidation: ${absorbedTokens.size} of ${counts.size} distinct colour tokens and ${absorbedUses} of ${total} uses are covered by these 26 mapping rows.`);
say("Tokens outside the mapping are ring-*/shadow-*/neutral mid surfaces and white/black borders; they stay as-is.");
say("");
say("## Contrast, computed from the installed palette");
say("");
say("| pair | ratio | required | verdict |");
say("|---|---:|---:|---|");
const failures = [];
for (const [label, fg, bg, need] of CHECKS) {
  const r = pair(fg, bg);
  const informational = need === 0;
  const ok = informational || r >= need;
  if (!ok) failures.push({ label, r, need });
  const verdict = informational ? "n/a (decorative)" : ok ? "PASS" : "**FAIL**";
  say(`| ${label} | ${r.toFixed(2)}:1 | ${informational ? "—" : need + ":1"} | ${verdict} |`);
}
say("");
say("## Pairs below threshold");
say("");
if (failures.length === 0) say("(none)");
else for (const f of failures) say(`- ${f.label} — ${f.r.toFixed(2)}:1 < ${f.need}:1`);
say("");

/* where the failing old tokens actually live, so the coordinator can route them */
say("## File:line for the failing old tokens");
say("");
const srcLines = [];
for (const f of ["app", "components", "lib"].flatMap((d) => walk(path.join(FRONTEND, d)))) {
  const rel = path.relative(FRONTEND, f).replaceAll("\\", "/");
  fs.readFileSync(f, "utf8").split("\n").forEach((line, i) => srcLines.push({ rel, line: i + 1, text: line }));
}
const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const utilRe = (family, token) =>
  new RegExp(String.raw`(?:^|[\s"'\`])(?:hover:|focus:|focus-visible:|active:|group-hover:)*${family}-${esc(token)}(?![\w-])`);

for (const f of failures) {
  if (f.label.startsWith("GLOBAL OVERRIDE")) continue;
  const m = f.label.match(/^OLD (\S+) on (\S+?)(?:\s|$)/);
  if (!m) continue;
  const [, fg, bg] = m;
  const fgRe = utilRe("text", fg);
  const bgRe = bg === "unknown" ? null : utilRe(bg === "white" ? "bg" : "bg", bg);
  const both = bgRe ? srcLines.filter((s) => fgRe.test(s.text) && bgRe.test(s.text)) : [];
  const fgOnly = srcLines.filter((s) => fgRe.test(s.text));
  say(`### ${f.label}`);
  say(`- co-occurring \`text-${fg}\` + \`bg-${bg}\` on one line: ${both.length}` +
    (both.length ? " — " + both.slice(0, 6).map((h) => `${h.rel}:${h.line}`).join(", ") : ""));
  if (both.length === 0) {
    say(`- \`text-${fg}\` anywhere × ${fgOnly.length}` +
      (fgOnly.length ? ": " + fgOnly.slice(0, 6).map((h) => `${h.rel}:${h.line}`).join(", ") + (fgOnly.length > 6 ? `, … ${fgOnly.length - 6} more` : "") : ""));
  }
  say("");
}
say("");
say("TOKEN_SUMMARY " + JSON.stringify({
  paletteSwatches: palette.size,
  occurrences: total,
  slots: TOKENS.length,
  derived: DERIVED.length,
  mappingRows: MAP.length,
  pairsChecked: CHECKS.length,
  failing: failures.map((f) => ({ pair: f.label, ratio: Number(f.r.toFixed(2)), need: f.need })),
}));

console.log(out.join("\n"));
process.exit(0);
