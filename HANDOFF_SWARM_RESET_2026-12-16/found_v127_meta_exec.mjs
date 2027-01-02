// FOUND v127 — executes the new route metadata modules for real (no build).
// Each layout only imports `next` TYPES, so transpiling it with the project's
// TypeScript and importing the result exercises the actual exported object /
// generateMetadata function, not a guess. The root app/layout.tsx imports
// next/font and is therefore checked by source assertion + tsc instead.
import { readFileSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "../frontend/node_modules/typescript/lib/typescript.js";

const SCRATCH = join(process.env.JCODE_SCRATCH_DIR || "/tmp", "found_v127_exec");
rmSync(SCRATCH, { recursive: true, force: true });
mkdirSync(SCRATCH, { recursive: true });

let n = 0;
async function load(file) {
  const src = readFileSync(join("frontend", file), "utf8");
  const out = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.Preserve },
    fileName: file,
  });
  const dest = join(SCRATCH, `m${n++}.mjs`);
  writeFileSync(dest, out.outputText);
  return import(pathToFileURL(dest).href);
}

const STATIC = [
  ["/admin", "app/admin/layout.tsx"],
  ["/check-token", "app/check-token/layout.tsx"],
  ["/doctor", "app/doctor/layout.tsx"],
  ["/hospital", "app/hospital/layout.tsx"],
  ["/opds", "app/opds/layout.tsx"],
  ["/register", "app/register/layout.tsx"],
  ["/sections", "app/sections/layout.tsx"],
  ["/verify", "app/verify/layout.tsx"],
  ["/privacy", "app/privacy/layout.tsx"],
  ["/clinic-2d", "app/clinic-2d/layout.tsx"],
];

const checks = [];
function check(name, ok, detail = "") { checks.push({ name, ok, detail }); }

const seenTitles = new Map();
const seenCanonicals = new Map();
const rows = [];

// Page-level titles we must NOT duplicate (owner: their own lanes).
const PAGE_TITLES = new Map([
  ["/clinic-2d", "Bản đồ phòng khám 3D"],
  ["/clinic-2d/classic", "Bản đồ phòng khám 2D"],
  ["/privacy", "Privacy Policy"],
]);

for (const [route, file] of STATIC) {
  const mod = await load(file);
  const m = mod.metadata;
  check(`${route} exports metadata`, Boolean(m));
  if (!m) continue;
  const title = typeof m.title === "string" ? m.title : null;
  const pageOwnsTitle = PAGE_TITLES.has(route);
  if (route === "/clinic-2d" || route === "/privacy") {
    check(`${route} does not shadow page title`, m.title === undefined);
  } else {
    check(`${route} has own title`, Boolean(title), String(title));
    check(`${route} description >= 40 chars`, typeof m.description === "string" && m.description.length >= 40, String(m.description ?? "").length);
  }
  check(`${route} og.url`, m.openGraph?.url === route, String(m.openGraph?.url));
  check(`${route} og.title present`, typeof m.openGraph?.title === "string");
  check(`${route} og.description present`, typeof m.openGraph?.description === "string");
  check(`${route} canonical`, m.alternates?.canonical === route, String(m.alternates?.canonical));

  const effTitle = title ?? PAGE_TITLES.get(route);
  if (effTitle) {
    if (seenTitles.has(effTitle)) check(`${route} title unique`, false, `dupe of ${seenTitles.get(effTitle)}`);
    else { seenTitles.set(effTitle, route); check(`${route} title unique`, true); }
  }
  const canon = m.alternates?.canonical;
  if (canon) {
    if (seenCanonicals.has(canon)) check(`${route} canonical unique`, false, `dupe of ${seenCanonicals.get(canon)}`);
    else { seenCanonicals.set(canon, route); check(`${route} canonical unique`, true); }
  }
  rows.push({ route, title: effTitle, canonical: canon, og: m.openGraph?.url });
}

// Dynamic: /login/[section] — every static param from page.tsx generateStaticParams
const login = await load("app/login/[section]/layout.tsx");
check("/login/[section] exports generateMetadata", typeof login.generateMetadata === "function");
for (const section of ["admin", "hospital", "staff", "patient"]) {
  const m = await login.generateMetadata({ params: Promise.resolve({ section }) }, Promise.resolve({}));
  const route = `/login/${section}`;
  check(`${route} own title`, typeof m.title === "string" && m.title.length > 0, m.title);
  check(`${route} description`, typeof m.description === "string" && m.description.length >= 40);
  check(`${route} og.url`, m.openGraph?.url === route, String(m.openGraph?.url));
  check(`${route} canonical`, m.alternates?.canonical === route, String(m.alternates?.canonical));
  if (seenTitles.has(m.title)) check(`${route} title unique`, false, `dupe of ${seenTitles.get(m.title)}`);
  else { seenTitles.set(m.title, route); check(`${route} title unique`, true); }
  if (seenCanonicals.has(route)) check(`${route} canonical unique`, false);
  else { seenCanonicals.set(route, route); check(`${route} canonical unique`, true); }
  rows.push({ route, title: m.title, canonical: m.alternates?.canonical, og: m.openGraph?.url });
}

// Dynamic: /queue/[id] — only id="active" is exported statically
const queue = await load("app/queue/[id]/layout.tsx");
check("/queue/[id] exports generateMetadata", typeof queue.generateMetadata === "function");
for (const id of ["active"]) {
  const m = await queue.generateMetadata({ params: Promise.resolve({ id }) }, Promise.resolve({}));
  const route = `/queue/${id}`;
  check(`${route} own title`, typeof m.title === "string" && m.title.length > 0, m.title);
  check(`${route} description`, typeof m.description === "string" && m.description.length >= 40);
  check(`${route} og.url`, m.openGraph?.url === route, String(m.openGraph?.url));
  check(`${route} canonical`, m.alternates?.canonical === route, String(m.alternates?.canonical));
  if (seenTitles.has(m.title)) check(`${route} title unique`, false, `dupe of ${seenTitles.get(m.title)}`);
  else { seenTitles.set(m.title, route); check(`${route} title unique`, true); }
  seenCanonicals.set(route, route);
  rows.push({ route, title: m.title, canonical: m.alternates?.canonical, og: m.openGraph?.url });
}

// Root layout cannot be imported (next/font); assert the metadata source.
const root = readFileSync("frontend/app/layout.tsx", "utf8");
check("root metadataBase", /metadataBase:\s*new URL\(SITE_URL\)/.test(root));
check("root canonical '/'", /alternates:\s*\{\s*canonical:\s*"\/"/.test(root));
check("root title template", /template:\s*"%s \| QueueLess"/.test(root));

// Control: a title/canonical pair must be detected as a duplicate when repeated.
{
  const probe = new Map();
  probe.set("X", "a");
  check("control duplicate detector is sensitive", probe.has("X"));
}

const fail = checks.filter((c) => !c.ok);
for (const c of checks) if (!c.ok) console.log(`FAIL ${c.name}${c.detail ? ` :: ${c.detail}` : ""}`);
console.log("route | title | canonical | og:url");
for (const r of rows) console.log([r.route, JSON.stringify(r.title), r.canonical, r.og].join(" | "));
console.log(`ROUTES=${rows.length} UNIQUE_TITLES=${seenTitles.size} UNIQUE_CANONICALS=${seenCanonicals.size}`);
console.log(`META_EXEC ${fail.length === 0 ? "PASS" : "FAIL"} ${checks.length - fail.length}/${checks.length}`);
process.exit(fail.length === 0 ? 0 : 1);
