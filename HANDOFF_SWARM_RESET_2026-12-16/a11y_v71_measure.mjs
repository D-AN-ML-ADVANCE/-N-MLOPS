// A11y vòng 71 — adoption ruler with TRUE MISSING vs FALSE POSITIVE.
// Definitions unchanged; baselines updated to v70 (17 covered / 9 TRUE / 3 FP).
// Same candidate set as vòng67/68 (async state renders lacking a live role),
// but the classifier now evaluates:
//   - literal aria-live / role="status|alert" in the forward window
//   - role={<expression containing alert|status>} (conditional role)
//   - the element's own opening tag above the candidate (interpolation child)
// Anything still uncovered is TRUE MISSING, and printed with file:line.
import { readFileSync } from "node:fs";

const TRUE_V70 = { opds: 4, admin: 5 };
const OWNER = { register: "Queue", opds: "Public", doctor: "Ops", admin: "Ops", queue: "Queue", "check-token": "Public", verify: "Public", hospital: "Ops" };
const BASELINE = { home: [0, 0], sections: [0, 0], login: [0, 0], queue: [3, 8], register: [4, 2], opds: [4, 5], verify: [1, 4], "check-token": [1, 1], privacy: [0, 0], admin: [6, 3], doctor: [4, 12], hospital: [2, 12], "clinic-2d": [0, 0] };
const FILES = {
  home: "app/page.tsx", sections: "app/sections/page.tsx",
  login: "app/login/[section]/SectionLoginClient.tsx", queue: "app/queue/[id]/QueueClient.tsx",
  register: "app/register/page.tsx", opds: "app/opds/page.tsx", verify: "app/verify/page.tsx",
  "check-token": "app/check-token/page.tsx", privacy: "app/privacy/page.tsx",
  admin: "app/admin/page.tsx", doctor: "app/doctor/page.tsx", hospital: "app/hospital/page.tsx",
  "clinic-2d": "app/clinic-2d/Clinic2DClient.tsx",
};
const STATE = "loading|isLoading|fetching|submitting|isSubmitting|actionLoading|error|errors\\.[A-Za-z_$][\\w$]*|serverError|actionError|message(?:\\.text)?|msg|success|err";
const COND = new RegExp(`(?<!=)\\{\\s*!?\\s*(?:${STATE})\\s*(?:&&|\\?|\\})`);
const GUARD = new RegExp(`^\\s*if\\s*\\(\\s*!?\\s*(?:loading|isLoading|fetching|submitting|isSubmitting|actionLoading|error|serverError|actionError|err|!patient)\\b`);
const LIVE_LITERAL = /aria-live\s*=\s*["'](polite|assertive)["']|role\s*=\s*["'](status|alert|log)["']/;
const LIVE_EXPR = /role\s*=\s*\{[^}]*\b(status|alert|log)\b[^}]*\}/;

const kindOf = (line) => (/errors\.[A-Za-z_$]/.test(line) ? "field" : /error|err|msg|message|success|actionError|serverError/i.test(line) ? "banner" : "loading");


// --- minimal JSX tokenizer: element ranges + live flag (same rules as scan) ---
const LIVE_ATTR = /aria-live\s*=\s*["'](polite|assertive)["']/;
const LIVE_ROLE = /role\s*=\s*["'](status|alert|log)["']/;
const LIVE_ROLE_EXPR = /role\s*=\s*\{[^}]*\b(status|alert|log)\b[^}]*\}/;
const isLiveText = (t) => LIVE_ATTR.test(t) || LIVE_ROLE.test(t) || LIVE_ROLE_EXPR.test(t);

function tokenize(src) {
  const items = []; let i = 0, line = 1;
  while (i < src.length) {
    const c = src[i];
    if (c === "\n") { line++; i++; continue; }
    if (src.startsWith("{/*", i)) { const e = src.indexOf("*/}", i); if (e < 0) break; for (let k = i; k < e; k++) if (src[k] === "\n") line++; i = e + 3; continue; }
    if (c !== "<") { i++; continue; }
    const startLine = line; let j = i + 1, closing = false;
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
    items.push({ line: startLine, endLine: line, name: name || "#frag", closing, selfClose: /\/\s*$/.test(text), live: !closing && isLiveText(text) });
    i = j + 1;
  }
  // resolve endLine for each opening element
  const stack = [];
  for (let k = 0; k < items.length; k++) {
    const t = items[k];
    if (t.closing) {
      for (let q = stack.length - 1; q >= 0; q--) if (stack[q].name === t.name || t.name === "#frag") { items[stack[q].idx].endLine = t.line; stack.length = q; break; }
    } else if (!t.selfClose) {
      stack.push({ name: t.name, idx: k });
    } else {
      t.endLine = t.line;
    }
  }
  for (const st of stack) items[st.idx].endLine = Infinity;
  return items;
}

function liveAncestor(tags, line) {
  const inside = tags.filter((t) => !t.closing && t.line <= line && line <= (t.endLine ?? line));
  return inside.some((t) => t.live);
}

function scan(area) {
  const src = readFileSync(FILES[area], "utf8");
  const L = src.split("\n");
  const tags = tokenize(src);
  const rows = [];
  for (let i = 0; i < L.length; i++) {
    const isCond = COND.test(L[i]);
    const isGuard = GUARD.test(L[i]);
    if (!isCond && !isGuard) continue;
    if (isGuard) {
      const ahead = L.slice(i, i + 4).join("\n");
      if (!/return\s*\(?\s*</.test(ahead) && !/return\s*\(/.test(L.slice(i, i + 2).join("\n"))) continue;
    }
    const fwd = L.slice(i, i + 10).join("\n");
    const coveredLiteral = LIVE_LITERAL.test(fwd);
    const coveredExpr = LIVE_EXPR.test(fwd);

    // ancestor: the candidate is a bare interpolation inside an element whose
    // opening tag (up to 20 lines above) already carries the live attribute.
    const ancestorLive = !coveredLiteral && !coveredExpr && liveAncestor(tags, i + 1);
    // A loading block can be announced by a sibling `{loading && <p role="status">…}`
    // within the same section (the pattern Ops adopted for the admin dashboard).
    let siblingLoadingStatus = false;
    if (!coveredLiteral && !coveredExpr && kindOf(L[i]) === "loading") {
      // file-wide: one `{loading && <p role="status">…}</p>` block announces the
      // loading state for the whole view (Ops' admin dashboard pattern).
      siblingLoadingStatus = /\{\s*loading\s*&&[\s\S]{0,200}?role\s*=\s*["']status["']/.test(src);
    }
    const state = coveredLiteral ? "covered"
      : coveredExpr ? "false-positive:conditional-role"
      : ancestorLive ? "false-positive:ancestor-live"
      : siblingLoadingStatus ? "covered:sibling-loading-status"
      : "true-missing";
    const field = /errors\.([A-Za-z_$][\w$]*)/.exec(L[i])?.[1];
    const linked = Boolean(field) && src.includes(`id="${field}-error"`) && new RegExp(`aria-describedby[^}]*"${field}-error"`).test(src);
    rows.push({ line: i + 1, kind: kindOf(L[i]), state, text: L[i].trim().slice(0, 100), linked });
  }
  // collapse duplicates that belong to the same render branch (≤6 lines apart)
  const merged = [];
  for (const r of rows) {
    const prev = merged[merged.length - 1];
    if (prev && r.line - prev.line <= 8) {
      if (r.state.startsWith("covered")) prev.state = "covered";
      else if (prev.state === "true-missing" && r.state.startsWith("false-positive")) prev.state = r.state;
      continue;
    }
    merged.push({ ...r });
  }
  return merged;
}

let covered = 0, trueMissing = 0, falsePos = 0, missingControls = 0, totalControls = 0;
const missing = [], fps = [], controls = [];
console.log("=== ADOPTION vòng71 (TRUE MISSING tách khỏi FALSE POSITIVE) ===");
console.log("area          covered  true  d(v70) fp  | control miss/total   owner   (base R/C)");
for (const area of Object.keys(FILES)) {
  let rows;
  try { rows = scan(area); } catch { console.log(`${area}: MISSING FILE`); continue; }
  const c = rows.filter((r) => r.state.startsWith("covered")).length;
  const t = rows.filter((r) => r.state === "true-missing");
  const f = rows.filter((r) => r.state.startsWith("false-positive"));
  covered += c; trueMissing += t.length; falsePos += f.length;

  const src = readFileSync(FILES[area], "utf8");
  const L = src.split("\n");
  let ctlTotal = 0, ctlMiss = 0;
  for (let i = 0; i < L.length; i++) {
    if (!/<button\b|<a\b/.test(L[i])) continue;
    let tag = "", depth = 0, done = false;
    for (let j = i; j < Math.min(L.length, i + 30) && !done; j++) {
      for (const ch of L[j]) {
        if (ch === "{") depth++;
        else if (ch === "}") depth--;
        else if (ch === ">" && depth === 0) { tag += ch; done = true; break; }
        tag += ch;
      }
      tag += "\n";
    }
    ctlTotal++;
    if (!/focus-visible:/.test(tag)) { ctlMiss++; controls.push(`${area.padEnd(12)} ${FILES[area]}:${i + 1}  ${L[i].trim().slice(0, 80)}`); }
  }
  totalControls += ctlTotal; missingControls += ctlMiss;
  for (const r of t) missing.push(`${area.padEnd(12)} ${FILES[area]}:${r.line} [${r.kind}] ${r.text}${r.linked ? "  (aria-describedby present)" : ""}`);
  for (const r of f) fps.push(`${area.padEnd(12)} ${FILES[area]}:${r.line} ${r.state} ${r.text}`);
  const prev = TRUE_V70[area] ?? 0;
  const d = t.length - prev;
  console.log(`${area.padEnd(13)} ${String(c).padStart(4)}  ${String(t.length).padStart(4)}  ${String(d > 0 ? "+" + d : d).padStart(5)}  ${String(f.length).padStart(2)}  | ${String(ctlMiss).padStart(3)}/${String(ctlTotal).padEnd(3)} ${(OWNER[area] ?? "-").padEnd(6)} (${BASELINE[area][0]}/${BASELINE[area][1]})`);
}
const TRUE_V70_TOTAL = Object.values(TRUE_V70).reduce((a, b) => a + b, 0);
const COVERED_V70 = 17, FP_V70 = 3;
console.log(`\nTOTAL regions: covered=${covered} (v70=${COVERED_V70}) TRUE-MISSING=${trueMissing} (v70=${TRUE_V70_TOTAL}) FALSE-POSITIVE=${falsePos} (v70=${FP_V70})`);
console.log(`TOTAL controls missing: ${missingControls}/${totalControls} (baseline v67=47)`);

console.log("\n=== TRUE MISSING (file:line) ===");
for (const line of missing) console.log(line);
console.log("\n=== FALSE POSITIVES (has live, scanner window missed it) ===");
for (const line of fps) console.log(line);
console.log("\n=== CONTROLS WITHOUT focus-visible ===");
for (const line of controls) console.log(line);
