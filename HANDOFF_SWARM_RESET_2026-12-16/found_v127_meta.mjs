// FOUND v127 — metadata parity audit (no build, no browser).
// Resolves each route the way Next 16 does: metadata chain root layout ->
// nested layouts -> page, where `alternates`/`openGraph` are REPLACED by the
// deepest segment that defines them and `title` is templated by the nearest
// title.template. Dynamic segments are exercised by TRANSPILING the layout and
// calling its real generateMetadata for every param in the page's
// generateStaticParams (the same thing `next build` would do for export).
//
// Usage: node found_v127_meta.mjs <label>
import { readdirSync, readFileSync, statSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "../frontend/node_modules/typescript/lib/typescript.js";

const APP = process.env.FOUND_APP_DIR || "frontend/app";
const ROOT = `${APP}/layout.tsx`;
const label = process.argv[2] || "run";

function walk(dir, out = []) {
  for (const ent of readdirSync(dir)) {
    const p = join(dir, ent);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}
const files = walk(APP).filter((f) => /\.(tsx|ts)$/.test(f));
const src = new Map(files.map((f) => [f, readFileSync(f, "utf8")]));

const SCRATCH = join(process.env.JCODE_SCRATCH_DIR || "/tmp", "found_v127_audit");
rmSync(SCRATCH, { recursive: true, force: true });
mkdirSync(SCRATCH, { recursive: true });
let modN = 0;
async function loadModule(file) {
  const out = ts.transpileModule(src.get(file), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    fileName: file,
  });
  const dest = join(SCRATCH, `a${modN++}.mjs`);
  writeFileSync(dest, out.outputText);
  return import(pathToFileURL(dest).href);
}

function hasMeta(s) {
  return /export\s+const\s+metadata\b/.test(s) || /export\s+(async\s+)?function\s+generateMetadata\b/.test(s);
}

function block(bodySrc, key) {
  const re = new RegExp(`\\b${key}\\s*:\\s*\\{`, "g");
  const m = re.exec(bodySrc);
  if (!m) return null;
  const open = bodySrc.indexOf("{", m.index);
  let depth = 0;
  for (let i = open; i < bodySrc.length; i++) {
    if (bodySrc[i] === "{") depth++;
    else if (bodySrc[i] === "}") { depth--; if (depth === 0) return { body: bodySrc.slice(open + 1, i), start: m.index, end: i }; }
  }
  return null;
}
function str(bodySrc, key) {
  const m = bodySrc.match(new RegExp(`\\b${key}\\s*:\\s*("([^"]*)"|'([^']*)')`));
  return m ? (m[2] ?? m[3]).replace(/\s+/g, " ").trim() : null;
}

function readStaticSegment(file) {
  const s = src.get(file);
  const out = { file, kind: "none", title: null, titleDefault: null, template: null, desc: null, og: null, canonical: null };
  if (!hasMeta(s)) return out;
  out.kind = /export\s+const\s+metadata\b/.test(s) ? "const" : "generate";
  if (out.kind === "generate") return out;

  const metaSrc = s.slice(s.indexOf("export const metadata"));
  const tb = block(metaSrc, "title");
  if (tb) { out.titleDefault = str(tb.body, "default"); out.template = str(tb.body, "template"); }

  const ogB = block(metaSrc, "openGraph");
  const twB = block(metaSrc, "twitter");
  let flat = metaSrc;
  for (const b of [ogB, twB]) if (b) flat = flat.slice(0, b.start) + " ".repeat(b.end - b.start + 1) + flat.slice(b.end + 1);
  out.desc = str(flat, "description");
  out.title = str(flat, "title");
  if (ogB) out.og = str(ogB.body, "url");
  const alB = block(metaSrc, "alternates");
  if (alB) out.canonical = str(alB.body, "canonical") ?? "<canonical-object>";
  return out;
}

// Params for a dynamic segment, read from the page's own generateStaticParams.
function staticParams(pageFile, key) {
  const s = src.get(pageFile);
  const re = new RegExp(`\\b${key}\\s*:\\s*"([^"]+)"`, "g");
  const vals = [];
  let m;
  while ((m = re.exec(s))) vals.push(m[1]);
  return vals;
}

const DEFAULT_TITLE = "QueueLess — Smart Hospital Queue & OPD Flow";
const pages = files.filter((f) => /\/page\.tsx?$/.test(f)).sort();
const rows = [];

for (const page of pages) {
  const pagePath = page.replace(/\/page\.tsx?$/, "").replace(APP, "") || "/";
  const parts = page.replace(/\/page\.tsx?$/, "").split("/").slice(2);
  const segLayouts = [];
  let acc = APP;
  for (const part of parts) {
    acc += "/" + part;
    for (const ext of ["tsx", "ts"]) if (src.has(`${acc}/layout.${ext}`)) { segLayouts.push(`${acc}/layout.${ext}`); break; }
  }
  const segs = [ROOT, ...segLayouts, page].filter((f) => src.has(f));
  const staticSegs = segs.map(readStaticSegment).filter((x) => x.kind === "const");

  let title = null, titleDefault = null, template = null, desc = null, og = null, canonical = null;
  let ownTitle = false, ownDesc = false;
  let titleFile = null;
  for (const seg of staticSegs) {
    if (seg.titleDefault !== null) titleDefault = seg.titleDefault;
    if (seg.template !== null) template = seg.template;
    if (seg.title !== null) { title = seg.title; titleFile = seg.file; ownTitle = seg.file !== ROOT; }
    if (seg.desc !== null) { desc = seg.desc; ownDesc = seg.file !== ROOT; }
    if (seg.og !== null) og = seg.og;
    if (seg.canonical !== null) canonical = seg.canonical;
  }

  // Dynamic: the deepest layout with generateMetadata decides.
  const dynLayout = [...segLayouts].reverse().find((f) => readStaticSegment(f).kind === "generate");
  const dynKey = dynLayout ? (dynLayout.match(/\/\[([^\]]+)\]/) || [])[1] : null;

  const variants = dynKey ? staticParams(page, dynKey).map((v) => ({ [dynKey]: v })) : [{}];
  for (const params of variants) {
    let vTitle = title, vDesc = desc, vOg = og, vCanon = canonical, vOwn = ownTitle, vDescOwn = ownDesc, vFile = titleFile;
    if (dynLayout) {
      const mod = await loadModule(dynLayout);
      const md = await mod.generateMetadata({ params: Promise.resolve(params) }, Promise.resolve({}));
      vTitle = md.title; vDesc = md.description; vOg = md.openGraph?.url; vCanon = md.alternates?.canonical;
      vOwn = true; vDescOwn = Boolean(md.description); vFile = dynLayout;
    }
    const route = dynKey
      ? pagePath.replace(`[${dynKey}]`, params[dynKey])
      : pagePath;
    const finalTitle = vTitle !== null ? (template ? template.replace("%s", vTitle) : vTitle) : (titleDefault ?? DEFAULT_TITLE);
    rows.push({
      route,
      ownTitle: vOwn,
      finalTitle,
      ownDesc: vDescOwn,
      og: vOg,
      canonical: vCanon,
      titleFile: vFile ? relative(APP, vFile) : "-",
    });
  }
}

rows.sort((a, b) => a.route.localeCompare(b.route));
console.log(`META_AUDIT label=${label} renderedRoutes=${rows.length}`);
console.log("route | titleSource | effectiveTitle | desc | og:url | canonical | titleFile");
for (const r of rows) {
  console.log([r.route, r.ownTitle ? "OWN" : "DEFAULT", JSON.stringify(r.finalTitle), r.ownDesc ? "OWN" : "DEFAULT", r.og ?? "-", r.canonical ?? "-", r.titleFile].join(" | "));
}
const t = rows.map((r) => r.finalTitle);
const dup = [...new Set(t.filter((x, i) => t.indexOf(x) !== i))];
console.log(`OWN_TITLE=${rows.filter((r) => r.ownTitle).length}/${rows.length} OWN_DESC=${rows.filter((r) => r.ownDesc).length} CANONICAL=${rows.filter((r) => r.canonical).length} OG_URL_OWN=${rows.filter((r) => r.og && r.og !== "/").length} DUPLICATE_TITLES=${dup.length ? JSON.stringify(dup) : "none"}`);
