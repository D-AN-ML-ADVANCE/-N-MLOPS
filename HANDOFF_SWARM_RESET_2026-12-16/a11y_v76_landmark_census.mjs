// A11y vòng 76 — landmark census per route (read-only).
// Routes come from .next/types/routes.d.ts (13 page routes) + /_not-found.
// Metadata routes (robots/sitemap/opengraph-image/favicon) render no HTML and
// are excluded from the landmark table.
import { readFileSync, existsSync } from "node:fs";

const ROUTES = [
  ["/", ["app/page.tsx"]],
  ["/sections", ["app/sections/page.tsx"]],
  ["/login/[section]", ["app/login/[section]/page.tsx", "app/login/[section]/SectionLoginClient.tsx"]],
  ["/queue/[id]", ["app/queue/[id]/page.tsx", "app/queue/[id]/QueueClient.tsx"]],
  ["/register", ["app/register/page.tsx"]],
  ["/opds", ["app/opds/page.tsx"]],
  ["/verify", ["app/verify/page.tsx"]],
  ["/check-token", ["app/check-token/page.tsx"]],
  ["/privacy", ["app/privacy/page.tsx"]],
  ["/admin", ["app/admin/page.tsx"]],
  ["/doctor", ["app/doctor/page.tsx"]],
  ["/hospital", ["app/hospital/page.tsx"]],
  ["/clinic-2d", ["app/clinic-2d/page.tsx", "app/clinic-2d/Clinic2DClient.tsx", "app/clinic-2d/Clinic3DClient.tsx"]],
  ["/_not-found", ["app/not-found.tsx"]],
];

const SCOPING = new Set(["main", "article", "section", "aside"]);
const LANDMARK = new Set(["main", "nav", "header", "footer", "aside"]);

function tokenize(src) {
  const items = []; let i = 0, line = 1;
  while (i < src.length) {
    const c = src[i];
    if (c === "\n") { line++; i++; continue; }
    if (src.startsWith("{/*", i)) { const e = src.indexOf("*/}", i); if (e < 0) break; for (let k = i; k < e; k++) if (src[k] === "\n") line++; i = e + 3; continue; }
    if (c !== "<") { i++; continue; }
    // Only JSX-ish "<" starts a tag ("<" + letter, "/" or ">"); comparisons
    // like `a < b` / `length < 6` must not desynchronise the tag stack.
    if (!/[A-Za-z/!>]/.test(src[i + 1] ?? "")) { i++; continue; }
    const startLine = line, start = i;
    let j = i + 1, closing = false;
    if (src[j] === "/") { closing = true; j++; }
    let name = ""; while (j < src.length && /[\w.:$-]/.test(src[j])) name += src[j++];
    let text = "", depth = 0, quote = null, ended = false;
    for (; j < src.length; j++) {
      const ch = src[j];
      if (ch === "\n") { line++; text += ch; continue; }
      if (!quote && ch === "/" && src[j + 1] === "/") { while (j < src.length && src[j] !== "\n") j++; continue; }
      if (!quote && ch === "/" && src[j + 1] === "*") { const e = src.indexOf("*/", j + 2); j = e < 0 ? src.length : e + 1; continue; }
      if (quote) { if (ch === "\\") { text += ch + (src[j + 1] ?? ""); j++; continue; } if (ch === quote) quote = null; text += ch; continue; }
      if (ch === '"' || ch === "'" || ch === "`") { quote = ch; text += ch; continue; }
      if (ch === "{") { depth++; text += ch; continue; }
      if (ch === "}") { depth--; text += ch; continue; }
      if (ch === ">" && depth === 0) { ended = true; break; }
      text += ch;
    }
    if (!ended) break;
    items.push({ startLine, start, name: name || "#frag", closing, selfClose: /\/\s*$/.test(text), text: text.trim().replace(/\s+/g, " "), start });
    i = j + 1;
  }
  return items;
}

const labelOf = (text) => {
  const al = /aria-label\s*=\s*"([^"]+)"/.exec(text)?.[1];
  if (al) return `"${al}"`;
  const alt = /aria-label\s*=\s*\{[^}]*\}/.exec(text)?.[0];
  if (alt) return alt;
  const lb = /aria-labelledby\s*=\s*"([^"]+)"/.exec(text)?.[1];
  if (lb) return `labelledby=${lb}`;
  return null;
};

const role = (text, r) => new RegExp(`role\\s*=\\s*["']${r}["']`).test(text);

console.log("=== LANDMARK CENSUS (vòng76, source-level) ===\n");
console.log("route            main(raw/nested) nav(labels)        banner(eff/scoped) contentinfo(eff/scoped) aside  search  skip");
const summary = { multiMain: [], noBanner: [], noContentinfo: [], navUnlabeled: [], skip: [] };

for (const [route, files] of ROUTES) {
  const counts = { main: [], nav: [], header: [], footer: [], aside: [], search: [] };
  let hasSkip = false;
  let mainRaw = 0;
  for (const file of files) {
    if (!existsSync(file)) { console.log(`MISSING FILE ${file}`); continue; }
    const src = readFileSync(file, "utf8");
    // regex count catches <main> inside a JSX attribute expression
    // (e.g. Suspense fallback={<main/>}), which the tag-stack scanner skips.
    mainRaw += (src.match(/<main\b/g) || []).length;
    const tags = tokenize(src);
    const stack = [];
    for (const t of tags) {
      if (t.closing) {
        for (let q = stack.length - 1; q >= 0; q--) { if (stack[q].name === t.name) { stack.length = q; break; } }
        continue;
      }
      const ancestors = stack.map((s) => s.name);
      const lbl = labelOf(t.text);
      const entry = { file, line: t.startLine, label: lbl, tag: t.name, scoped: ancestors.some((a) => SCOPING.has(a)), ancestors };
      if (t.name === "main" || role(t.text, "main")) counts.main.push(entry);
      else if (t.name === "nav" || role(t.text, "navigation")) counts.nav.push(entry);
      else if (t.name === "header" || role(t.text, "banner")) counts.header.push(entry);
      else if (t.name === "footer" || role(t.text, "contentinfo")) counts.footer.push(entry);
      else if (t.name === "aside" || role(t.text, "complementary")) counts.aside.push(entry);
      else if (t.name === "search" || role(t.text, "search")) counts.search.push(entry);
      // skip link: anchor to a fragment with skip/sr-only class or i18n skip key
      if (t.name === "a" && /href\s*=\s*"#/.test(t.text) && /(skip-link|sr-only|a11y\.skipToContent)/.test(t.text)) hasSkip = true;
      if (!t.selfClose) stack.push({ name: t.name });
    }
  }
  const mainsNested = counts.main.filter((m) => m.ancestors.some((a) => ["header", "nav", "footer", "aside"].includes(a)));
  const banners = counts.header.filter((h) => !h.scoped);
  const scopedHeaders = counts.header.length - banners.length;
  const infos = counts.footer.filter((f) => !f.scoped);
  const scopedFooters = counts.footer.length - infos.length;
  const navLabels = counts.nav.map((n) => n.label ?? "NO-LABEL");
  const mainStr = `${Math.max(mainRaw, counts.main.length)}${mainsNested.length ? `/${mainsNested.length}` : "/0"}`;
  const navStr = counts.nav.length ? `${counts.nav.length}(${navLabels.join("|")})` : "0";
  const bannerStr = `${banners.length}/${scopedHeaders}`;
  const infoStr = `${infos.length}/${scopedFooters}`;
  console.log(`${route.padEnd(16)} ${mainStr.padEnd(16)} ${navStr.padEnd(24)} ${bannerStr.padEnd(18)} ${infoStr.padEnd(23)} ${String(counts.aside.length).padEnd(6)} ${String(counts.search.length).padEnd(7)} ${hasSkip ? "yes" : "no"}`);

  if (Math.max(mainRaw, counts.main.length) > 1) summary.multiMain.push(`${route} (${counts.main.map((m) => `${m.file.split("/").pop()}:${m.line}`).join(", ")}${mainRaw > counts.main.length ? " + attr-expr main" : ""})`);
  if (counts.nav.length > 1 && counts.nav.some((n) => !n.label)) summary.navUnlabeled.push(route);
  if (!banners.length) summary.noBanner.push(route);
  if (!infos.length) summary.noContentinfo.push(route);
  if (!hasSkip) summary.skip.push(route);
  if (mainsNested.length) console.log(`  !! main inside landmark: ${mainsNested.map((m) => `${m.file}:${m.line} (ancestors ${m.ancestors.join(">")})`).join("; ")}`);
  for (const n of counts.nav.filter((x) => !x.label)) console.log(`  nav without label: ${n.file}:${n.line}`);
}

console.log("\n=== TỔNG HỢP ===");
console.log(`routes: ${ROUTES.length} (13 page routes + /_not-found; metadata routes excluded)`);
console.log(`>1 <main> in source: ${summary.multiMain.length} -> ${summary.multiMain.join(" | ")}`);
console.log(`nav >1 without label: ${summary.navUnlabeled.length}${summary.navUnlabeled.length ? " -> " + summary.navUnlabeled.join(", ") : ""}`);
console.log(`no banner landmark: ${summary.noBanner.length}/${ROUTES.length}`);
console.log(`no contentinfo landmark: ${summary.noContentinfo.length}/${ROUTES.length}`);
console.log(`no skip link: ${summary.skip.length}/${ROUTES.length}`);
