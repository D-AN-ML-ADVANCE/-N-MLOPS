/**
 * Clinic2D v79 — DEAD-CODE evidence (read-only).
 *
 * Answers, with counts and file:line evidence:
 *  (a) does anything import Clinic2DClient? how many import Clinic3DClient?
 *  (b) what would Clinic2DClient need to be a route of its own?
 *  (c) which DOM ids would collide if 2D and 3D ever rendered together?
 *
 * Static analysis only. No browser, no build, no source writes.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..", "frontend");
const SCAN_DIRS = ["app", "components", "lib", "tests"];
const EXTS = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"]);
const SKIP = new Set(["node_modules", ".next", ".git"]);

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (EXTS.has(path.extname(e.name))) out.push(p);
  }
  return out;
}

const files = [...SCAN_DIRS.flatMap((d) => walk(path.join(root, d)))];
for (const f of ["e2e.config.ts", "next.config.ts"]) {
  const p = path.join(root, f);
  if (fs.existsSync(p)) files.push(p);
}

const rel = (p) => path.relative(root, p);
const importRe = /(?:import\s+(?:type\s+)?[^;]*?from\s*|import\s*\(\s*|require\s*\(\s*)["']([^"']+)["']/g;

function importers(target) {
  const hits = [];
  for (const f of files) {
    const src = fs.readFileSync(f, "utf8");
    for (const m of src.matchAll(importRe)) {
      if (m[1].includes(target)) {
        const line = src.slice(0, m.index).split("\n").length;
        hits.push(`${rel(f)}:${line}  specifier=${m[1]}`);
      }
    }
  }
  return hits;
}

const c2d = importers("Clinic2DClient");
const c3d = importers("Clinic3DClient");

console.log("SCANNED_FILES:", files.length);
console.log(`IMPORTS_OF_Clinic2DClient: ${c2d.length}`);
c2d.forEach((h) => console.log("  " + h));
console.log(`IMPORTS_OF_Clinic3DClient: ${c3d.length}`);
c3d.forEach((h) => console.log("  " + h));

// comment mentions are not imports; list them separately so the 0 is not confused
const mentions = files.filter((f) => fs.readFileSync(f, "utf8").includes("Clinic2DClient")).map(rel);
console.log("FILES_MENTIONING_Clinic2DClient (incl. comments):", mentions.length, mentions.join(", "));

// ---- (b) requirements to render as its own route ------------------------
const clientPath = path.join(root, "app/clinic-2d/Clinic2DClient.tsx");
const src = fs.readFileSync(clientPath, "utf8");
const importBlock = src.split("\n").filter((l) => /^import\b/.test(l) || /^\s+[A-Za-z].*,$/.test(l) && false);
const imports = [];
for (const m of src.matchAll(/^import\s+([^;]+?)\s+from\s+"([^"]+)";/gms)) {
  imports.push({ from: m[2], names: m[1].replace(/\s+/g, " ").trim() });
}
console.log("\nIMPORTS_Clinic2DClient:");
for (const i of imports) console.log(`  ${i.from}  <- ${i.names}`);

console.log("DEFAULT_EXPORT_PROPS:",
  /export default function Clinic2DClient\(\)/.test(src) ? "none (no props)" : "CHECK");
console.log("METADATA_EXPORT:", /export const metadata/.test(src) ? "yes" : "no (page must supply it)");
console.log("INLINE_STYLE_BLOCK:", /<style>\{`/.test(src) ? "yes (custom .skip-link/.svg-room/media rules)" : "no");
console.log("CUSTOM_CLASSES:", [...new Set([...src.matchAll(/\.([a-z0-9-]+)\s*[{:]/g)].map((m) => m[1]))].filter((c) => /^(skip-link|svg-room|clinic-|route-)/.test(c)).join(", ") || "none");
console.log("NEXT_LINK_USAGE:", (src.match(/<Link\b/g) || []).length, "sites");
console.log("I18N_IMPORT:", /from "@\/lib\/i18n/.test(src) ? "yes" : "no (Vietnamese literals)");
console.log("DATA_IMPORT:", imports.some((i) => i.from === "@/lib/clinic2d-data") ? "yes" : "no");
console.log("SHARED_IMPORT:", imports.some((i) => i.from === "@/lib/clinic-shared") ? "yes" : "no");
console.log("ASSET_REFS:", (src.match(/\/[A-Za-z0-9_-]+\.(png|jpg|svg|webp|mp3|glb)/g) || []).length);

// ---- ids ---------------------------------------------------------------
const idsOf = (file) => [...new Set([...fs.readFileSync(file, "utf8").matchAll(/\bid="([^"{}]+)"/g)].map((m) => m[1]))].sort();
const ids2d = idsOf(clientPath);
const ids3d = idsOf(path.join(root, "app/clinic-2d/Clinic3DClient.tsx"));
const sharedIds = ids2d.filter((i) => ids3d.includes(i));
console.log("\nIDS_2D:", ids2d.length, ids2d.join(", "));
console.log("IDS_3D:", ids3d.length, ids3d.join(", "));
console.log("ID_OVERLAP:", sharedIds.length, sharedIds.join(", "));

// ---- route table evidence in current build output (read-only) ----------
const routeManifest = path.join(root, ".next", "app-path-routes-manifest.json");
if (fs.existsSync(routeManifest)) {
  const m = JSON.parse(fs.readFileSync(routeManifest, "utf8"));
  const keys = Object.keys(m).filter((k) => k.includes("clinic"));
  console.log("\nNEXT_ROUTES_clinic:", keys.length, keys.join(", "));
  const pageFile = m["/clinic-2d/page"];
  console.log("NEXT_ROUTE_/clinic-2d ->", pageFile);
} else {
  console.log("\nNEXT_ROUTES: manifest not present (no build output)");
}

console.log("\nDEADCODE_EXIT: 0");
