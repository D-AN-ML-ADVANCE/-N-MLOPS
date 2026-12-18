// A11y vòng 75 — ARIA state semantics audit (read-only).
// Enumerates every element carrying aria-pressed / expanded / selected / checked /
// current / controls / owns / activedescendant / haspopup and classifies it:
//   OK | MISSING-TARGET | HARDCODED | ROLE-MISMATCH
// plus a static-state note for legitimate constants such as aria-current="step".
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const FILES = [];
function walk(dir) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.tsx?$/.test(n)) FILES.push(p);
  }
}
walk("app");
walk("components");

const ATTRS = ["aria-pressed", "aria-expanded", "aria-selected", "aria-checked", "aria-current",
  "aria-controls", "aria-owns", "aria-activedescendant", "aria-haspopup"];
const STATE_ATTR = new Set(["aria-pressed", "aria-expanded", "aria-selected", "aria-checked"]);
const REF_ATTR = new Set(["aria-controls", "aria-owns", "aria-activedescendant"]);

function tokenize(src) {
  const items = []; let i = 0, line = 1;
  while (i < src.length) {
    const c = src[i];
    if (c === "\n") { line++; i++; continue; }
    if (src.startsWith("{/*", i)) { const e = src.indexOf("*/}", i); if (e < 0) break; for (let k = i; k < e; k++) if (src[k] === "\n") line++; i = e + 3; continue; }
    if (c !== "<") { i++; continue; }
    const startLine = line;
    let j = i + 1, closing = false;
    if (src[j] === "/") { closing = true; j++; }
    let name = ""; while (j < src.length && /[\w.:$-]/.test(src[j])) name += src[j++];
    let text = "", depth = 0, quote = null, ended = false;
    for (; j < src.length; j++) {
      const ch = src[j];
      if (ch === "\n") { line++; text += ch; continue; }
      if (quote) { if (ch === "\\") { text += ch + (src[j + 1] ?? ""); j++; continue; } if (ch === quote) quote = null; text += ch; continue; }
      if (ch === '"' || ch === "'" || ch === "`") { quote = ch; text += ch; continue; }
      if (ch === "{") { depth++; text += ch; continue; }
      if (ch === "}") { depth--; text += ch; continue; }
      if (ch === ">" && depth === 0) { ended = true; break; }
      text += ch;
    }
    if (!ended) break;
    items.push({ line: startLine, name: name || "#frag", closing, text: text.trim().replace(/\s+/g, " ") });
    i = j + 1;
  }
  return items;
}

function attrValue(tagText, attr) {
  const re = new RegExp(`${attr}\\s*=\\s*(\\{[^}]*\\}|"[^"]*"|'[^']*')`);
  const m = re.exec(tagText);
  if (!m) return null;
  const raw = m[1];
  if (raw.startsWith("{")) return { kind: "expr", value: raw.slice(1, -1).trim() };
  return { kind: "literal", value: raw.slice(1, -1) };
}

const ids = (src) => new Set([
  ...[...src.matchAll(/\bid\s*=\s*"([^"]+)"/g)].map((m) => m[1].trim()),
  ...[...src.matchAll(/\bid\s*=\s*'([^']+)'/g)].map((m) => m[1].trim()),
]);

const isDeclaredState = (src, ident) =>
  new RegExp(`const\\s*\\[\\s*${ident}\\b`).test(src) ||
  new RegExp(`\\b${ident}\\s*[,:}=]`).test(src); // props/params/const in scope

const ROLE_OK = {
  "aria-pressed": (tag, hasRoleButton) => tag === "button" || hasRoleButton,
  "aria-expanded": (tag, hasRoleButton) => ["button", "a", "input"].includes(tag) || hasRoleButton,
  "aria-selected": (tag, hasRole) => ["option", "tr", "td", "th"].includes(tag) || /tab|option|row|gridcell|treeitem/.test(hasRole),
  "aria-checked": (tag, hasRole) => (tag === "input" ) || /checkbox|radio|switch|menuitemcheckbox|menuitemradio|option|treeitem/.test(hasRole),
};

const groups = { OK: 0, "OK-static": 0, "MISSING-TARGET": 0, HARDCODED: 0, "ROLE-MISMATCH": 0, UNVERIFIABLE: 0 };
const detail = { "MISSING-TARGET": [], HARDCODED: [], "ROLE-MISMATCH": [] };

// Per-attribute tag extraction: robust against JSX comments/backticks that can
// desynchronise a whole-file tokenizer (the v1 pass missed one aria-current).
function tagAt(src, at) {
  const start = src.lastIndexOf("<", at);
  if (start < 0) return null;
  let j = start + 1, closing = false;
  if (src[j] === "/") { closing = true; j++; }
  let name = ""; while (j < src.length && /[\w.:$-]/.test(src[j])) name += src[j++];
  let text = "", depth = 0, quote = null, ended = false;
  for (; j < src.length; j++) {
    const ch = src[j];
    // JSX permits // and /* */ comments inside an opening tag; apostrophes in
    // them must not start a string. Skip comments before quote handling.
    if (!quote && ch === "/" && src[j + 1] === "/") { while (j < src.length && src[j] !== "\n") j++; continue; }
    if (!quote && ch === "/" && src[j + 1] === "*") { const e = src.indexOf("*/", j + 2); j = e < 0 ? src.length : e + 1; continue; }
    if (quote) { if (ch === "\\") { text += ch + (src[j + 1] ?? ""); j++; continue; } if (ch === quote) quote = null; text += ch; continue; }
    if (ch === '"' || ch === "'" || ch === "`") { quote = ch; text += ch; continue; }
    if (ch === "{") { depth++; text += ch; continue; }
    if (ch === "}") { depth--; text += ch; continue; }
    if (ch === ">" && depth === 0) { ended = true; break; }
    text += ch;
  }
  if (!ended) return null;
  return { line: src.slice(0, start).split("\n").length, name: name || "#frag", closing, text: text.trim().replace(/\s+/g, " ") };
}

console.log("=== ARIA STATE SEMANTICS (vòng75) ===");
for (const file of FILES) {
  const src = readFileSync(file, "utf8");
  const fileIds = ids(src);
  const seenTags = new Set();
  for (const attr of ATTRS) {
    for (const m of src.matchAll(new RegExp(`\\b${attr}\\s*=`, "g"))) {
      const tag = tagAt(src, m.index);
      if (!tag || tag.closing) continue;
      const key = `${tag.line}:${tag.text.slice(0, 40)}`;
      if (seenTags.has(key)) continue;
      seenTags.add(key);
      const found = ATTRS.filter((a) => new RegExp(`\\b${a}\\s*=`).test(tag.text));
      const role = /role\s*=\s*["']([^"']+)["']/.exec(tag.text)?.[1] ?? "";
      const hasRoleButton = /^(button|switch)$/.test(role) || /role=\{?[^}]*button/.test(tag.text);
      const parts = [];
      for (const a of found) {
        const val = attrValue(tag.text, a);
        if (!val) continue;
        let cls = "OK";
        let note = "";
        if (REF_ATTR.has(a)) {
          if (val.kind === "literal") {
            const missing = val.value.split(/\s+/).filter(Boolean).filter((id) => !fileIds.has(id));
            if (missing.length) { cls = "MISSING-TARGET"; note = `missing id: ${missing.join(",")}`; }
          } else note = `target expr {${val.value}}`;
        } else if (a === "aria-current") {
          if (val.kind === "literal") { cls = "OK-static"; note = `static "${val.value}"`; }
          else note = `expr {${val.value}}`;
        } else if (STATE_ATTR.has(a)) {
          if (val.kind === "literal") { cls = "HARDCODED"; note = `literal "${val.value}"`; }
          else {
            const ident = /^([A-Za-z_$][\w$]*)/.exec(val.value)?.[1];
            note = `expr {${val.value}}${ident && isDeclaredState(src, ident) ? ` (${ident} in scope)` : ""}`;
          }
          if (ROLE_OK[a] && !ROLE_OK[a](tag.name, hasRoleButton)) {
            cls = "ROLE-MISMATCH"; note += ` on <${tag.name}> role="${role || "none"}"`;
          }
        } else {
          note = val.kind === "literal" ? `"${val.value}"` : `{${val.value}}`;
        }
        groups[cls]++;
        parts.push(`${a}=${val.kind === "literal" ? `"${val.value}"` : `{${val.value}}`} -> ${cls}${note ? " · " + note : ""}`);
        if (detail[cls]) detail[cls].push(`${file}:${tag.line} <${tag.name}> ${a} ${note}`);
      }
      if (!parts.length) continue;
      console.log(`\n${file}:${tag.line} <${tag.name}>${role ? ` role="${role}"` : ""}`);
      for (const p of parts) console.log(`  ${p}`);
    }
  }
}

console.log("\n=== GROUPS ===");
for (const [k, v] of Object.entries(groups)) console.log(`${k.padEnd(14)} ${v}`);
for (const [k, list] of Object.entries(detail)) {
  if (!list.length) continue;
  console.log(`\n${k}:`);
  for (const line of list) console.log(`  ${line}`);
}
console.log(`\nTOTAL ATTRIBUTE OCCURRENCES: ${Object.values(groups).reduce((a, b) => a + b, 0)}`);
process.exit(groups["MISSING-TARGET"] + groups.HARDCODED + groups["ROLE-MISMATCH"] > 0 ? 1 : 0);
