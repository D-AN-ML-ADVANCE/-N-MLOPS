#!/usr/bin/env node
// A11y vòng 92 — read-only i18n hygiene audit on 609 keys. No dict changes.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const SRC = readFileSync("lib/i18n.tsx", "utf8");
function block(name) {
  const st = SRC.indexOf(`const ${name}`);
  const op = SRC.indexOf("{", st);
  return SRC.slice(st, SRC.indexOf("\n}", op) + 2);
}
function parseVals(name) {
  const out = new Map();
  for (const m of block(name).matchAll(/"([^"]+)":\s*"((?:[^"\\]|\\.)*)"/g)) {
    out.set(m[1], JSON.parse(`"${m[2]}"`));
  }
  return out;
}
const en = parseVals("en"), hi = parseVals("hi");
const keys = [...en.keys()];

function walk(dir, out = []) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(tsx?|jsx?)$/.test(n)) out.push(p);
  }
  return out;
}
const files = [...walk("app"), ...walk("components"), ...walk("lib")].filter((p) => p !== "lib/i18n.tsx");
const texts = new Map(files.map((p) => [p, readFileSync(p, "utf8")]));
const allText = [...texts.values()].join("\n");

// dynamic template literal calls, e.g. t(`login.role.${role}`)
const dynPrefixes = [];
for (const m of allText.matchAll(/\bt\(\s*`([^`$]*)\$\{/g)) dynPrefixes.push(m[1]);

// keys referenced outside the two dictionary bodies (exported maps in i18n.tsx)
const enBlock = block("en"), hiBlock = block("hi");
const i18nTail = SRC.replace(enBlock, "").replace(hiBlock, "");
const mapRefs = new Set();
for (const k of keys) if (i18nTail.includes(`"${k}"`)) mapRefs.add(k);

const used = new Set(), dyn = new Set(), dead = [];
for (const k of keys) {
  if (allText.includes(`"${k}"`) || allText.includes(`'${k}'`) || allText.includes("`" + k + "`")) { used.add(k); continue; }
  if (mapRefs.has(k) || dynPrefixes.some((p) => k.startsWith(p))) { dyn.add(k); continue; }
  dead.push(k);
}
const OLD_LEFTOVER = new Set(["common.you", "verify.errorSend"]);
const a = dead.filter((k) => OLD_LEFTOVER.has(k));
const b = dead.filter((k) => !OLD_LEFTOVER.has(k));
const bOps = b.filter((k) => k.startsWith("admin.") || k.startsWith("doctor.") || ["common.publicView","common.retrying","common.loadingEllipsis","common.department"].includes(k));
const b3d = b.filter((k) => k.startsWith("clinic."));
const bOther = b.filter((k) => !bOps.includes(k) && !b3d.includes(k));
const enEqHi = keys.filter((k) => en.get(k) === hi.get(k));
const groups = new Map();
for (const k of keys) {
  const v = en.get(k);
  if (!groups.has(v)) groups.set(v, []);
  groups.get(v).push(k);
}
const dups = [...groups.entries()].filter(([, ks]) => ks.length > 1).sort((x, y) => y[1].length - x[1].length);

console.log(`keys=${keys.length} EN=${en.size} HI=${hi.size}`);
console.log(`files scanned=${files.length} usedLiteral=${used.size} dynamic(not dead)=${dyn.size} dead=${dead.length}`);
console.log(`(a) old leftovers=${a.length}: ${a.join(", ")}`);
console.log(`(b) newly added not yet applied=${b.length} (Ops=${bOps.length}, 3D/2D=${b3d.length}, other=${bOther.length})`);
console.log(`    Ops admin/doctor=${bOps.filter(k=>k.startsWith("admin.")).length} admin, ${bOps.filter(k=>k.startsWith("doctor.")).length} doctor, common=${bOps.filter(k=>k.startsWith("common.")).length}`);
console.log(`    3D/2D: ${b3d.join(", ")}`);
if (bOther.length) console.log(`    other: ${bOther.join(", ")}`);
console.log(`    admin dead (${bOps.filter(k=>k.startsWith("admin.")).length}): ${bOps.filter(k=>k.startsWith("admin.")).join(", ")}`);
console.log(`    doctor dead (${bOps.filter(k=>k.startsWith("doctor.")).length}): ${bOps.filter(k=>k.startsWith("doctor.")).join(", ")}`);
console.log(`    common dead: ${bOps.filter(k=>k.startsWith("common.")).join(", ")}`);
console.log(`(c) dynamic map/template=${dyn.size}: ${[...dyn].join(", ")}`);
console.log(`\nEN==HI count=${enEqHi.length}`);
for (const k of enEqHi) console.log(`  ${k} || ${en.get(k)}`);
console.log(`\nduplicate EN value groups=${dups.length} keysInGroups=${dups.reduce((s,[,ks])=>s+ks.length,0)}`);
for (const [v, ks] of dups) console.log(`  ${ks.length}x ${JSON.stringify(v).slice(0,80)} -> ${ks.join(", ")}`);

const checks = [
  ["keys 609 / parity", en.size === 609 && hi.size === 609],
  ["used + dynamic + dead = keys", used.size + dyn.size + dead.length === keys.length],
  ["dead = a + b (b = Ops + 3D + other)", dead.length === a.length + b.length && b.length === bOps.length + b3d.length + bOther.length],
  ["(a) old leftovers exactly 2 (common.you, verify.errorSend)", a.length === 2],
  ["(c) dynamic exactly 9 (6 status.* + 3 login.role.*)", dyn.size === 9],
  ["EN==HI exactly 15 (all known EN-both)", enEqHi.length === 15],
  ["duplicate EN value groups 29", dups.length === 29],
];
let bad = 0;
for (const [n, ok] of checks) { if (!ok) bad++; console.log(`${ok ? "PASS" : "FAIL"}  ${n}`); }
console.log(`\nEXIT:${bad ? 1 : 0}  failures=${bad}`);
process.exit(bad ? 1 : 0);
