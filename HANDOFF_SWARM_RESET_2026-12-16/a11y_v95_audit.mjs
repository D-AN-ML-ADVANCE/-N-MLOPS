#!/usr/bin/env node
// A11y vòng 95 — read-only i18n hygiene audit on current dict (after v94 = 674). No dict changes.
// Gates read counts from the dict itself (no hardcoded 609/674).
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
const OLD_LEFTOVER = ["common.you", "verify.errorSend"];
const OFFSET_A = new Set(OLD_LEFTOVER.filter((k) => dead.includes(k)));
const a = dead.filter((k) => OFFSET_A.has(k));
const b = dead.filter((k) => !OFFSET_A.has(k));
const bOps = b.filter((k) => k.startsWith("admin.") || k.startsWith("doctor.") || ["common.publicView","common.retrying","common.loadingEllipsis","common.department"].includes(k));
const bClinic = b.filter((k) => k.startsWith("clinic."));
const bOther = b.filter((k) => !bOps.includes(k) && !bClinic.includes(k));
const enEqHi = keys.filter((k) => en.get(k) === hi.get(k));
const enV = en, hiV = hi;
const ph = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((x) => x[1]).sort().join(",");
let phBad = 0;
for (const k of keys) if (ph(enV.get(k) ?? "") !== ph(hiV.get(k) ?? "")) phBad++;

console.log(`keys=${keys.length} EN=${en.size} HI=${hi.size} dup=${keys.length - new Set(keys).size}`);
console.log(`files scanned=${files.length} usedLiteral=${used.size} dynamic(not dead)=${dyn.size} dead=${dead.length}`);
console.log(`(a) old leftovers=${a.length}: ${a.join(", ")}`);
console.log(`(b) newly added not yet applied=${b.length} (Ops=${bOps.length}, clinic=${bClinic.length}, other=${bOther.length})`);
console.log(`    admin dead (${bOps.filter(k=>k.startsWith("admin.")).length}): ${bOps.filter(k=>k.startsWith("admin.")).join(", ")}`);
console.log(`    doctor dead (${bOps.filter(k=>k.startsWith("doctor.")).length}): ${bOps.filter(k=>k.startsWith("doctor.")).join(", ")}`);
console.log(`    common dead: ${bOps.filter(k=>k.startsWith("common.")).join(", ")}`);
console.log(`    clinic dead (${bClinic.length}): ${bClinic.join(", ")}`);
if (bOther.length) console.log(`    other: ${bOther.join(", ")}`);
console.log(`(c) dynamic map/template=${dyn.size}: ${[...dyn].join(", ")}`);
console.log(`    dynPrefixes=${JSON.stringify(dynPrefixes)} mapRefs=${mapRefs.size}`);
console.log(`\nEN==HI count=${enEqHi.length}: ${enEqHi.join(", ")}`);
console.log(`clinic.* keys=${keys.filter(k=>k.startsWith("clinic.")).length}, placeholder keys=${keys.filter(k=>/\{\w+\}/.test(enV.get(k)??"")).length}, placeholder parity mismatch=${phBad}`);

const checks = [
  ["EN=HI parity (read from dict)", en.size === hi.size && en.size === keys.length && keys.length >= 600],
  ["duplicate keys 0/0", keys.length === new Set(keys).size && hi.size === keys.length],
  ["no enOnly/hiOnly", keys.every((k) => hiV.has(k)) && [...hiV.keys()].every((k) => enV.has(k))],
  ["used + dynamic + dead = keys", used.size + dyn.size + dead.length === keys.length],
  ["dead = a + b (b = Ops + clinic + other)", dead.length === a.length + b.length && b.length === bOps.length + bClinic.length + bOther.length],
  ["(a) approved dead keys state valid: 2 before delete / 0 after delete (no other dead key in (a))", a.length === 0 || (a.length === 2 && OLD_LEFTOVER.every((k) => OFFSET_A.has(k)))],
  ["(c) dynamic exactly 9 (6 status.* + 3 login.role.*)", dyn.size === 9 && [...dyn].filter((k) => k.startsWith("status.")).length === 6 && [...dyn].filter((k) => k.startsWith("login.role.")).length === 3],
  ["placeholder EN/HI parity mismatch 0", phBad === 0],
];
let bad = 0;
for (const [n, ok] of checks) { if (!ok) bad++; console.log(`${ok ? "PASS" : "FAIL"}  ${n}`); }
console.log(`\nEXIT:${bad ? 1 : 0}  failures=${bad}`);
process.exit(bad ? 1 : 0);
