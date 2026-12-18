// A11y vòng 74 — ARIA conflict scan after the 310-key baseline change.
// (a)(b)(b2)(c)(d) unchanged; NEW (e) role=status + static aria-busy="false";
// NEW (f) aria-describedby target carries aria-hidden="true".
// Detects, per file:
//  (a) same element with role="alert|status|log" AND aria-live="off"
//  (b) live region nested inside another live region (double announcement)
//  (c) aria-describedby token with no matching id in the same file
//  (d) duplicate literal id in the same file
// Approximation: JSX token stream with a tag stack; strings/comments skipped.
// Nested live check reports the opening line and the live ancestor's line.
import { readFileSync } from "node:fs";
import { join } from "node:path";

const FILES = [
  "app/page.tsx",
  "app/sections/page.tsx",
  "app/login/[section]/SectionLoginClient.tsx",
  "app/queue/[id]/QueueClient.tsx",
  "app/register/page.tsx",
  "app/opds/page.tsx",
  "app/verify/page.tsx",
  "app/check-token/page.tsx",
  "app/privacy/page.tsx",
  "app/admin/page.tsx",
  "app/doctor/page.tsx",
  "app/hospital/page.tsx",
  "app/clinic-2d/Clinic2DClient.tsx",
  "app/clinic-2d/Clinic3DClient.tsx",
  "app/not-found.tsx",
  "app/layout.tsx",
];

const LIVE_ATTR = /aria-live\s*=\s*["'](polite|assertive)["']/;
const LIVE_ROLE = /role\s*=\s*["'](status|alert|log)["']/;
const LIVE_ROLE_EXPR = /role\s*=\s*\{[^}]*\b(alert|status|log)\b[^}]*\}/;
const isLive = (tagText) => LIVE_ATTR.test(tagText) || LIVE_ROLE.test(tagText) || LIVE_ROLE_EXPR.test(tagText);

// full tag text is kept so (e)/(f) can inspect aria-hidden/aria-busy
function tokenize(src) {
  const items = [];
  let i = 0, line = 1;
  while (i < src.length) {
    const c = src[i];
    if (c === "\n") { line++; i++; continue; }
    if (src.startsWith("{/*", i)) {
      const end = src.indexOf("*/}", i);
      if (end < 0) break;
      for (let k = i; k < end; k++) if (src[k] === "\n") line++;
      i = end + 3;
      continue;
    }
    if (c !== "<") { i++; continue; }
    const startLine = line;
    let j = i + 1, closing = false;
    if (src[j] === "/") { closing = true; j++; }
    let name = "";
    while (j < src.length && /[\w.:$-]/.test(src[j])) name += src[j++];
    if (!closing && name === "" && src[j] === ">") {
      items.push({ line: startLine, name: "#frag", closing: false, selfClose: false, live: false, text: "<>" });
      i = j + 1;
      continue;
    }
    if (closing && name === "" && src[j] === ">") {
      items.push({ line: startLine, name: "#frag", closing: true, selfClose: false, live: false, text: "</>" });
      i = j + 1;
      continue;
    }
    let text = "", depth = 0, quote = null, ended = false;
    for (; j < src.length; j++) {
      const ch = src[j];
      if (ch === "\n") { line++; text += ch; continue; }
      if (quote) {
        if (ch === "\\") { text += ch + (src[j + 1] ?? ""); j++; continue; }
        if (ch === quote) quote = null;
        text += ch;
        continue;
      }
      if (ch === '"' || ch === "'" || ch === "`") { quote = ch; text += ch; continue; }
      if (ch === "{") { depth++; text += ch; continue; }
      if (ch === "}") { depth--; text += ch; continue; }
      if (ch === ">" && depth === 0) { ended = true; break; }
      text += ch;
    }
    if (!ended) break;
    items.push({ line: startLine, name: name || "#frag", closing, selfClose: /\/\s*$/.test(text), live: !closing && isLive(text), text: text.trim().replace(/\s+/g, " ") });
    i = j + 1;
  }
  return items;
}

function scanFile(file, source) {
  const src = source ?? readFileSync(file, "utf8");
  const tags = tokenize(src);
  const out = { a: [], b: [], b2: [], c: [], d: [], e: [], f: [] };

  // (a) role + aria-live="off" on the same element, (b) nested live
  const stack = [];
  for (const t of tags) {
    if (t.closing) {
      for (let k = stack.length - 1; k >= 0; k--) {
        if (stack[k].name === t.name || t.name === "#frag") { stack.length = k; break; }
      }
      continue;
    }
    const hasRole = /role\s*=\s*["'](alert|status|log)["']/.test(t.text);
    if (/role\s*=\s*["']status["']/.test(t.text) && /aria-busy\s*=\s*["']false["']/.test(t.text)) {
      out.e.push({ line: t.line, text: t.text.slice(0, 140) });
    }
    if (hasRole && /aria-live\s*=\s*["']off["']/.test(t.text)) {
      out.a.push({ line: t.line, text: t.text });
    }
    if (/aria-live\s*=\s*["']off["']/.test(t.text)) {
      const offAncestor = [...stack].reverse().find((s) => s.live);
      if (offAncestor) out.b2.push({ line: t.line, ancestor: offAncestor.line, text: t.text });
    }
    if (t.live) {
      const ancestor = [...stack].reverse().find((s) => s.live);
      if (ancestor) out.b.push({ line: t.line, ancestor: ancestor.line, text: t.text });
      stack.push({ name: t.name, live: true, line: t.line });
      if (!t.selfClose) continue;
      stack.pop();
    } else if (!t.selfClose) {
      stack.push({ name: t.name, live: false, line: t.line });
    }
  }

  // (c) aria-describedby -> id defined in this file
  const ids = new Set();
  for (const m of src.matchAll(/\bid\s*=\s*"([^"]+)"/g)) ids.add(m[1].trim());
  for (const m of src.matchAll(/\bid\s*=\s*'([^']+)'/g)) ids.add(m[1].trim());
  for (const m of src.matchAll(/aria-describedby\s*=\s*(\{[^}]*\}|"[^"]*"|'[^']*')/g)) {
    const value = m[1];
    const tokens = [...value.matchAll(/"([^"]+)"|'([^']+)'/g)]
      .map((x) => x[1] ?? x[2]).join(" ").split(/\s+/).filter(Boolean);
    for (const token of tokens) {
      const line = src.slice(0, m.index).split("\n").length;
      if (!ids.has(token)) { out.c.push({ line, token, text: value.slice(0, 120) }); continue; }
      const target = tags.find((t) => !t.closing && new RegExp(`\\bid\\s*=\\s*["']${token}["']`).test(t.text));
      if (target && /aria-hidden\s*=\s*["']true["']/.test(target.text)) {
        out.f.push({ line, token, targetLine: target.line, text: value.slice(0, 120) });
      }
    }
  }

  // (d) duplicate literal ids in the same file
  const seen = new Map();
  for (const m of src.matchAll(/\bid\s*=\s*"([^"]+)"/g)) {
    const id = m[1].trim();
    const line = src.slice(0, m.index).split("\n").length;
    if (!seen.has(id)) seen.set(id, []);
    seen.get(id).push(line);
  }
  for (const [id, lines] of seen) if (lines.length > 1) out.d.push({ id, lines });

  return out;
}

// --- self-test: prove the detector fires on a known-bad fixture ---
const FIXTURE = `
<div role="alert" aria-live="off">bad</div>
<div role="status" aria-live="polite">
  <p role="alert">nested</p>
</div>
<input aria-describedby="ghost-id" />
<span id="dup"></span><span id="dup"></span>
<div role="status"><span aria-live="off">quiet</span></div>
<div role="status" aria-busy="false">static busy</div>
<span id="hidden-note" aria-hidden="true">x</span>
<input aria-describedby="hidden-note" />
`;
const fix = scanFile("self-test", FIXTURE);
const selfOk = fix.a.length === 1 && fix.b.length === 1 && fix.b2.length === 1 && fix.c.length === 1 && fix.d.length === 1 && fix.e.length === 1 && fix.f.length === 1;
console.log(`SELF-TEST (a)=${fix.a.length} (b)=${fix.b.length} (b2)=${fix.b2.length} (c)=${fix.c.length} (d)=${fix.d.length} (e)=${fix.e.length} (f)=${fix.f.length} -> ${selfOk ? "PASS" : "FAIL"}`);

const totals = { a: 0, b: 0, b2: 0, c: 0, d: 0, e: 0, f: 0 };
let liveCount = 0;
console.log("\n=== ARIA CONFLICT SCAN (vòng74) ===");
for (const file of FILES) {
  let r;
  try { r = scanFile(file); } catch { console.log(`${file}: MISSING`); continue; }
  liveCount += tokenize(readFileSync(file, "utf8")).filter((t) => t.live).length;
  const n = r.a.length + r.b.length + r.b2.length + r.c.length + r.d.length + r.e.length + r.f.length;
  if (!n) continue;
  console.log(`\n${file}`);
  for (const x of r.a) { totals.a++; console.log(`  (a) role+aria-live=off  :${x.line}  ${x.text}`); }
  for (const x of r.b) { totals.b++; console.log(`  (b) nested live         :${x.line} inside live @:${x.ancestor}  ${x.text}`); }
  for (const x of r.b2) { totals.b2++; console.log(`  (b2) aria-live=off inside live :${x.line} (live @:${x.ancestor})  ${x.text}`); }
  for (const x of r.c) { totals.c++; console.log(`  (c) describedby missing :${x.line}  "${x.token}"  ${x.text}`); }
  for (const x of r.d) { totals.d++; console.log(`  (d) duplicate id        :${x.lines.join(",")}  "${x.id}"`); }
  for (const x of r.e) { totals.e++; console.log(`  (e) status+busy=false   :${x.line}  ${x.text}`); }
  for (const x of r.f) { totals.f++; console.log(`  (f) describedby hidden  :${x.line} "${x.token}" -> aria-hidden @:${x.targetLine}`); }
}
console.log(`\nLIVE ELEMENTS SEEN: ${liveCount}`);
console.log(`TOTAL  (a)=${totals.a}  (b)=${totals.b}  (b2)=${totals.b2} (v69=6)  (c)=${totals.c}  (d)=${totals.d}  (e)=${totals.e}  (f)=${totals.f}`);
process.exit(selfOk && totals.a + totals.b + totals.b2 + totals.c + totals.d + totals.e + totals.f > 0 ? 1 : (selfOk ? 0 : 2));
