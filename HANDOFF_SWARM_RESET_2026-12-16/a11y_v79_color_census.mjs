#!/usr/bin/env node
/**
 * a11y_v79_color_census.mjs — READ-ONLY.
 *
 * Measures the colour surface of frontend/{app,components,lib}:
 *   1. every Tailwind colour utility token (bg-*, text-*, ring-*, border-*,
 *      from-*, via-*, to-*, fill-*, stroke-*, outline-*, divide-*,
 *      decoration-*, accent-*, caret-*, placeholder-*, shadow-*)
 *   2. frequency per token, per family, per distinct shade
 *   3. role grouping (page surface / card / primary button / secondary /
 *      main text / secondary text / error / warning / success / link / ring)
 *   4. same-role-different-shade candidates with file:line evidence
 *
 * No file is written. Nothing is imported from the app.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND = path.resolve(HERE, "../frontend");
const ROOTS = ["app", "components", "lib"].map((d) => path.join(FRONTEND, d));

const FAMILIES = [
  "bg", "text", "ring", "border", "from", "via", "to", "fill", "stroke",
  "outline", "decoration", "divide", "accent", "caret", "placeholder", "shadow",
];
const HUES = [
  "slate", "gray", "zinc", "neutral", "stone", "red", "orange", "amber",
  "yellow", "lime", "green", "emerald", "teal", "cyan", "sky", "blue",
  "indigo", "violet", "purple", "fuchsia", "pink", "rose", "white", "black",
  "current", "transparent", "inherit",
];
const HUE_ALT = HUES.join("|");
// Variant prefixes (hover:, sm:, focus-visible:, dark:, aria-[…]:, group-hover: …)
// must be part of the match, otherwise every state utility would be invisible.
const PREFIX = String.raw`(?:(?:[A-Za-z0-9_-]+(?:\[[^\]]*\])?):)*`;
const RE = new RegExp(
  String.raw`(?<![\w:/\[-])(${PREFIX})(${FAMILIES.join("|")})-(${HUE_ALT})(?:-(\d{2,3}))?(?:\/(\d{1,3}))?(?![\w-])`,
  "g",
);

function walk(dir, out = []) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(tsx?|mjs|cjs|css)$/.test(e.name)) out.push(p);
  }
  return out;
}

const files = ROOTS.flatMap((r) => walk(r)).sort();
const occ = []; // {file, rel, line, family, hue, shade, token, dark, text}
const cssHex = [];

const REL_FAMILY = {
  bg: "background",
  text: "foreground",
  ring: "focus-ring",
  outline: "focus-ring",
  border: "border",
  divide: "divider",
  from: "gradient",
  via: "gradient",
  to: "gradient",
  fill: "icon",
  stroke: "icon",
  decoration: "decoration",
  accent: "control-accent",
  caret: "caret",
  placeholder: "placeholder",
  shadow: "elevation",
};

for (const f of files) {
  const rel = path.relative(FRONTEND, f).replaceAll("\\", "/");
  const src = fs.readFileSync(f, "utf8");
  const lines = src.split("\n");
  lines.forEach((lineText, i) => {
    // strip block comments crudely so commented-out classes do not count
    let t = lineText;
    t = t.replace(/\/\*.*?\*\//g, "");
    if (f.endsWith(".css")) {
      const hexes = t.match(/#[0-9a-fA-F]{3,8}\b/g);
      if (hexes) for (const h of hexes) cssHex.push({ rel, line: i + 1, hex: h });
    }
    RE.lastIndex = 0;
    let m;
    while ((m = RE.exec(t)) !== null) {
      const [, prefix, family, hue, shadeToken, opacity] = m;
      occ.push({
        rel,
        line: i + 1,
        prefix,
        family,
        hue,
        shade: shadeToken ? Number(shadeToken) : null,
        token: `${family}-${hue}${shadeToken ? "-" + shadeToken : ""}`,
        opacity: opacity ? Number(opacity) : null,
        dark: /(?:^|:)dark:/.test(prefix),
        state: stateOf(prefix),
        stateful: stateOf(prefix) !== "base",
        snippet: t.trim().slice(0, 120),
      });
    }
  });
}

/**
 * `sm:`/`md:`/`lg:` are layout breakpoints — the colour role is identical, so
 * they count as `base`. Only genuine interaction states are separated, because
 * a hover shade legitimately differs from the resting shade.
 */
function stateOf(prefix) {
  const p = prefix.replace(/(?:^|:)(?:sm|md|lg|xl|2xl|dark|print|portrait|landscape):/g, ":");
  if (/(?:^|:)(?:hover|group-hover|peer-hover):/.test(p)) return "hover";
  if (/(?:^|:)(?:active|group-active):/.test(p)) return "active";
  if (/(?:^|:)(?:focus|focus-visible|focus-within|group-focus|peer-focus):/.test(p)) return "focus";
  if (/(?:^|:)(?:disabled|aria-[\w-]*|data-[\w-]*):/.test(p)) return "disabled/aria";
  if (/(?:^|:)(?:placeholder|file|selection|before|after):/.test(p)) return "pseudo";
  if (p === ":") return "base";
  return p ? "other-state" : "base";
}

// ---------- aggregation ----------
const byToken = new Map();
const byFamily = new Map();
const byFamilyHue = new Map();
const byRoleGroup = new Map();
const baseByRoleGroup = new Map();
const byState = new Map();

function shadeKey(o) {
  return o.shade === null ? `${o.hue}` : `${o.hue}-${o.shade}`;
}

/** Role grouping: judgement derived from family+hue+shade, documented inline. */
function roleOf(o) {
  const { family, hue, shade } = o;
  if (family === "ring" || family === "outline") return "focus ring / focus outline";
  if (family === "divide") return "divider";
  if (family === "shadow" || family === "decoration" || family === "caret" || family === "placeholder")
    return REL_FAMILY[family];
  if (family === "from" || family === "via" || family === "to") return "gradient";
  if (family === "fill" || family === "stroke") return "icon";

  if (hue === "white" || hue === "black" || hue === "transparent" || hue === "current" || hue === "inherit") {
    if (family === "text") return "text on coloured surface";
    if (family === "bg") return "surface (white/black)";
    if (family === "border") return "border (white/black)";
    return "neutral utility";
  }

  const darkText = shade !== null && shade >= 700;
  const midText = shade !== null && shade >= 500 && shade < 700;
  const pale = shade !== null && shade <= 100;

  if (hue === "slate" || hue === "gray" || hue === "zinc" || hue === "neutral" || hue === "stone") {
    if (family === "bg") {
      if (shade !== null && shade <= 100) return "page/card surface";
      if (shade !== null && shade >= 800) return "inverse surface (dark)";
      return "neutral surface (mid)";
    }
    if (family === "text") {
      if (darkText) return "text main";
      if (midText) return "text secondary";
      return "text muted/disabled";
    }
    if (family === "border") {
      if (pale) return "border subtle";
      if (darkText) return "border strong/inverse";
      return "border default";
    }
  }

  if (hue === "emerald" || hue === "green" || hue === "teal" || hue === "lime") {
    if (family === "text") return darkText ? "success text" : "success text (light shade)";
    if (family === "bg") {
      if (shade !== null && shade >= 500) return "success/primary filled action";
      return "success surface";
    }
    if (family === "border") return "success border";
  }

  if (hue === "red" || hue === "rose" || hue === "pink" || hue === "fuchsia") {
    if (family === "text") return darkText ? "error text" : "error text (light shade)";
    if (family === "bg") return shade !== null && shade >= 500 ? "error filled action" : "error surface";
    if (family === "border") return "error border";
  }

  if (hue === "amber" || hue === "yellow" || hue === "orange") {
    if (family === "text") return "warning text";
    if (family === "bg") return shade !== null && shade >= 500 ? "warning filled action" : "warning surface";
    if (family === "border") return "warning border";
  }

  if (hue === "blue" || hue === "sky" || hue === "cyan" || hue === "indigo") {
    if (family === "text") return darkText ? "link/primary text" : "link text (light shade)";
    if (family === "bg") return shade !== null && shade >= 500 ? "primary filled action" : "info/link surface";
    if (family === "border") return "info/link border";
  }

  if (hue === "violet" || hue === "purple") {
    if (family === "text") return "accent text";
    if (family === "bg") return shade !== null && shade >= 500 ? "accent filled action" : "accent surface";
    if (family === "border") return "accent border";
  }

  return REL_FAMILY[family] || "other";
}

for (const o of occ) {
  byToken.set(o.token, (byToken.get(o.token) || 0) + 1);
  byFamily.set(o.family, (byFamily.get(o.family) || 0) + 1);
  const fh = `${o.family}:${o.hue}`;
  byFamilyHue.set(fh, (byFamilyHue.get(fh) || 0) + 1);
  const role = roleOf(o);
  o.role = role;
  if (!byRoleGroup.has(role)) byRoleGroup.set(role, new Map());
  const g = byRoleGroup.get(role);
  const key = o.token;
  if (!g.has(key)) g.set(key, []);
  g.get(key).push(o);
  byState.set(o.state, (byState.get(o.state) || 0) + 1);
  if (o.state === "base") {
    if (!baseByRoleGroup.has(role)) baseByRoleGroup.set(role, new Map());
    const bg = baseByRoleGroup.get(role);
    if (!bg.has(key)) bg.set(key, []);
    bg.get(key).push(o);
  }
}

const distinctTokens = [...byToken.keys()];
const distinctByFamily = {};
for (const f of FAMILIES) distinctByFamily[f] = new Set(occ.filter((o) => o.family === f).map((o) => o.token)).size;
const distinctHues = new Set(occ.map((o) => o.hue)).size;
const distinctShadesOfHue = {};
for (const h of new Set(occ.map((o) => o.hue))) {
  distinctShadesOfHue[h] = new Set(occ.filter((o) => o.hue === h).map((o) => o.shade)).size;
}

const out = [];
const say = (s = "") => out.push(s);

say("# A11Y v79 — COLOUR CENSUS (read-only)");
say("");
say(`files scanned        : ${files.length}`);
say(`colour occurrences   : ${occ.length}`);
say(`distinct tokens      : ${distinctTokens.length}`);
say(`distinct hues        : ${distinctHues}`);
say(`distinct bg tokens   : ${distinctByFamily.bg}`);
say(`distinct text tokens : ${distinctByFamily.text}`);
say(`distinct ring tokens : ${distinctByFamily.ring}`);
say(`distinct border tok. : ${distinctByFamily.border}`);
say(`dark: prefixed       : ${occ.filter((o) => o.dark).length}`);
say(`base-state utilities : ${byState.get("base") || 0}`);
say(`interactive states   : ${[...byState.entries()].filter(([s]) => s !== "base").map(([s, n]) => `${s}=${n}`).join(" ")}`);
say("");
say("## Per-family distinct tokens / occurrences");
say("");
say("| family | distinct | occurrences |");
say("|---|---:|---:|");
for (const f of FAMILIES) say(`| ${f} | ${distinctByFamily[f]} | ${byFamily.get(f) || 0} |`);
say("");
say("## Top 40 tokens");
say("");
say("| token | count | role |");
say("|---|---:|---|");
for (const [tok, n] of [...byToken.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 40)) {
  const sample = occ.find((o) => o.token === tok);
  say(`| \`${tok}\` | ${n} | ${sample ? sample.role : ""} |`);
}
say("");

say("## Role groups (base-state variants first, all-state totals in brackets)");
say("");
say("| role | base variants | all states |");
say("|---|---|");
for (const [role, g] of [...byRoleGroup.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
  const base = baseByRoleGroup.get(role) || new Map();
  const baseVariants = [...base.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  const allVariants = [...g.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  say(`| ${role} | ${baseVariants.map(([t, l]) => `\`${t}\`=${l.length}`).join(" · ") || "—"} | ${allVariants.length} variants / ${allVariants.reduce((n, [, l]) => n + l.length, 0)} uses |`);
}
say("");

// ---------- inconsistency candidates ----------
// A role with >1 variant is a *candidate*. We rank by spread and print
// file:line for each variant so the reader can judge.
say("## Same-role / different-shade candidates");
say("");
const candidates = [...baseByRoleGroup.entries()]
  .map(([role, g]) => ({ role, g, variants: [...g.entries()] }))
  .filter((c) => c.variants.length > 1)
  .sort((a, b) => b.variants.length - a.variants.length);

let printed = 0;
for (const c of candidates) {
  printed += 1;
  say(`### C${printed}. role: ${c.role} — ${c.variants.length} variants`);
  say("");
  for (const [tok, list] of c.variants.sort((a, b) => b[1].length - a[1].length)) {
    const ident = list.filter((o) => o.hue !== "white" && o.hue !== "black");
    const uniqFiles = [...new Set(ident.map((o) => o.rel))];
    say(`- \`${tok}\` × ${list.length} in ${uniqFiles.length} file(s)`);
    const shown = ident.slice(0, 4);
    for (const o of shown) say(`    - ${o.rel}:${o.line}`);
    if (ident.length > shown.length) say(`    - … ${ident.length - shown.length} more`);
  }
  say("");
  if (printed >= 12) {
    const rest = candidates.length - printed;
    if (rest > 0) say(`… ${rest} further multi-variant role groups omitted (see table above).\n`);
    break;
  }
}

say("## Hard-coded colours in CSS");
say("");
if (cssHex.length === 0) say("(none)");
else {
  say("| file:line | value |");
  say("|---|---|");
  for (const c of cssHex) say(`| ${c.rel}:${c.line} | \`${c.hex}\` |`);
}
say("");

// ---------- per-file concentration (routing aid) ----------
const byFile = new Map();
for (const o of occ) {
  if (!byFile.has(o.rel)) byFile.set(o.rel, { tokens: new Set(), uses: 0 });
  const f = byFile.get(o.rel);
  f.tokens.add(o.token);
  f.uses += 1;
}
say("## Per-file concentration (top 15 by distinct tokens)");
say("");
say("| file | distinct tokens | uses |");
say("|---|---:|---:|");
for (const [rel, f] of [...byFile.entries()]
  .sort((a, b) => b[1].tokens.size - a[1].tokens.size || b[1].uses - a[1].uses)
  .slice(0, 15)) {
  say(`| ${rel} | ${f.tokens.size} | ${f.uses} |`);
}
say("");

// ---------- machine summary ----------
say("CENSUS_SUMMARY " +
  JSON.stringify({
    files: files.length,
    occurrences: occ.length,
    distinctTokens: distinctTokens.length,
    distinctHues,
    distinct: distinctByFamily,
    darkPrefixed: occ.filter((o) => o.dark).length,
    multiVariantRoles: candidates.length,
    cssHexes: cssHex.length,
  }));

console.log(out.join("\n"));
process.exit(0);
