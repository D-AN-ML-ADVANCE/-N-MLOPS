// A11y vòng 73 — audit: does the screen-reader announcement chain go through i18n?
// Read-only. Finds every element that is sr-only or a live region
// (role=status|alert|log, aria-live != off) and reports the text it announces:
//   KEY      -> t("key") / translate("key")
//   LITERAL  -> JSX text (language detected: en / vi / other)
//   DYNAMIC  -> {expr}; the setter assignments are traced for literals/keys
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const FILES = [];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.tsx?$/.test(name)) FILES.push(p);
  }
}
walk("app");
walk("components");

const LIVE = /(aria-live\s*=\s*["'](polite|assertive)["'])|(role\s*=\s*["'](status|alert|log)["'])/;
const isLiveTag = (text) => LIVE.test(text) || /(^|[\s"'`])sr-only([\s"'`]|$)/.test(text) || /className=\{`[^`]*sr-only/.test(text);
const VI = /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i;

function tokenize(src) {
  const items = []; let i = 0, line = 1;
  while (i < src.length) {
    const c = src[i];
    if (c === "\n") { line++; i++; continue; }
    if (src.startsWith("{/*", i)) { const e = src.indexOf("*/}", i); if (e < 0) break; for (let k = i; k < e; k++) if (src[k] === "\n") line++; i = e + 3; continue; }
    if (c !== "<") { i++; continue; }
    const startLine = line, start = i;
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
    items.push({ idx: items.length, startLine, start, openEnd: j + 1, name: name || "#frag", closing, selfClose: /\/\s*$/.test(text), live: !closing && isLiveTag(text), text: text.trim().replace(/\s+/g, " ") });
    i = j + 1;
  }
  // match closing tags
  const stack = [];
  for (let k = 0; k < items.length; k++) {
    const t = items[k];
    if (t.closing) {
      for (let q = stack.length - 1; q >= 0; q--) {
        if (items[stack[q]].name === t.name || t.name === "#frag") { items[stack[q]].closeStart = t.start; stack.length = q; break; }
      }
    } else if (!t.selfClose) stack.push(k);
  }
  for (const k of stack) items[k].closeStart = src.length;
  return items;
}

function stripInner(inner) {
  // remove nested tags and brace expressions (keep literal JSX text)
  let out = "", depth = 0, quote = null, inTag = false;
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (inTag) { if (ch === ">") inTag = false; continue; }
    if (quote) { if (ch === "\\") { i++; continue; } if (ch === quote) quote = null; continue; }
    if (ch === "<") { inTag = true; continue; }
    if (ch === '"' || ch === "'" || ch === "`") { quote = ch; continue; }
    if (ch === "{") { depth++; continue; }
    if (ch === "}") { depth--; continue; }
    if (depth === 0) out += ch;
  }
  return out.replace(/\s+/g, " ").trim();
}

function detect(s) {
  if (!/[A-Za-zÀ-ỹ]/.test(s)) return null;
  return VI.test(s) ? "vi" : "en";
}

function traceSetter(src, varName) {
  const setter = "set" + varName[0].toUpperCase() + varName.slice(1);
  const out = [];
  for (const m of src.matchAll(new RegExp(`\\b${setter}\\s*\\(`, "g"))) {
    let depth = 0, j = m.index + m[0].length - 1, body = "";
    for (; j < src.length; j++) {
      const ch = src[j];
      if (ch === "(") depth++;
      if (ch === ")") { depth--; if (depth === 0) break; }
      body += ch;
    }
    const line = src.slice(0, m.index).split("\n").length;
    const t = /\bt\(\s*"([^"]+)"/.exec(body);
    const tv = /\bt\(\s*[A-Za-z_$][\w$]*\s*\)/.exec(body);
    const str = /^\s*\(?\s*["'`]([^"'`]+)["'`]/.exec(body);
    const tmpl = /^\s*\(?\s*`([^`]+)`/.exec(body);
    if (t) out.push({ line, kind: "KEY", text: t[1] });
    else if (tv) out.push({ line, kind: "KEY(var)", text: tv[0].trim() });
    else if (str) out.push({ line, kind: "LITERAL", text: str[1], lang: detect(str[1]) ?? "?" });
    else if (tmpl) out.push({ line, kind: "LITERAL", text: tmpl[1], lang: detect(tmpl[1]) ?? "?" });
    else out.push({ line, kind: "DYNAMIC", text: body.trim().replace(/\s+/g, " ").slice(0, 80) });
  }
  return out;
}

console.log("=== LIVE / SR-ONLY ANNOUNCEMENT AUDIT (vòng73) ===");
for (const file of FILES) {
  const src = readFileSync(file, "utf8");
  const tags = tokenize(src);
  const live = tags.filter((t) => !t.closing && t.live);
  if (!live.length) continue;
  console.log(`\n# ${file}`);
  for (const t of live) {
    const inner = src.slice(t.openEnd, t.closeStart ?? src.length);
    const keys = [...inner.matchAll(/\bt\(\s*"([^"]+)"/g)].map((m) => m[1]);
    const keysVar = [...inner.matchAll(/\bt\(\s*([A-Za-z_$][\w$]*)\s*[,)]/g)].map((m) => m[1]);
    const dyn = [...inner.matchAll(/\{\s*([A-Za-z_$][\w$.]*)\s*\}/g)].map((m) => m[1]);
    const literal = stripInner(inner);
    const lang = detect(literal);
    const label = t.text.slice(0, 70);
    console.log(`  @${t.startLine} <${t.name}> ${label}`);
    if (literal && lang) console.log(`    LITERAL [${lang}] "${literal.slice(0, 160)}"`);
    for (const k of new Set(keys)) console.log(`    KEY t("${k}")`);
    for (const k of new Set(keysVar)) console.log(`    KEY(t var) ${k}`);
    for (const d of new Set(dyn)) {
      if (/^(resendIn|loading|error|message|announcement|callAnnouncement|selected|matches|openCount|zoneCounts|categoryCounts|devCode|phone)$/.test(d)) {
        const traced = traceSetter(src, d);
        if (traced.length) {
          for (const x of traced) console.log(`    DYNAMIC {${d}} <- ${x.kind}${x.lang ? "[" + x.lang + "]" : ""} "${x.text}" (setter@${x.line})`);
          continue;
        }
      }
      console.log(`    DYNAMIC {${d}} (no literal setter found)`);
    }
  }
}
