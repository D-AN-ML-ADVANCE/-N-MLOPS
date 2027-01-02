// Negative control for found_v127_meta_exec.mjs: two targeted mutations on a
// copy of the layout tree must turn that harness red. If both mutations still
// pass, the harness is not measuring anything.
import { mkdirSync, copyFileSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

const base = join(process.env.JCODE_SCRATCH_DIR || "/tmp", "found_v127_ctrl");
const tree = join(base, "tree");
const FILES = [
  "app/layout.tsx",
  "app/admin/layout.tsx",
  "app/check-token/layout.tsx",
  "app/clinic-2d/layout.tsx",
  "app/doctor/layout.tsx",
  "app/hospital/layout.tsx",
  "app/login/[section]/layout.tsx",
  "app/opds/layout.tsx",
  "app/privacy/layout.tsx",
  "app/queue/[id]/layout.tsx",
  "app/register/layout.tsx",
  "app/sections/layout.tsx",
  "app/verify/layout.tsx",
];
const SRC = join(process.cwd(), "frontend");
const HARNESS = join(process.cwd(), "HANDOFF_SWARM_RESET_2026-12-16/found_v127_meta_exec.mjs");

function fresh() {
  rmSync(base, { recursive: true, force: true });
  for (const f of FILES) {
    const dest = join(tree, "frontend", f);
    mkdirSync(join(dest, ".."), { recursive: true });
    copyFileSync(join(SRC, f), dest);
  }
}

function run() {
  try {
    const out = execFileSync(process.execPath, [HARNESS], { cwd: tree, encoding: "utf8" });
    return { code: 0, out };
  } catch (e) {
    return { code: e.status ?? 1, out: String(e.stdout || "") + String(e.stderr || "") };
  }
}

const results = [];
function expect(name, ok) { results.push([name, ok]); }

fresh();
const clean = run();
expect("clean copy passes", clean.code === 0 && /META_EXEC PASS/.test(clean.out));

// M1: duplicate title (doctor claims the admin title)
fresh();
{
  const p = join(tree, "frontend/app/doctor/layout.tsx");
  const s = readFileSync(p, "utf8").replace(/"Doctor Console"/g, '"Admin Dashboard"');
  writeFileSync(p, s);
}
const m1 = run();
expect("M1 duplicate title fails", m1.code === 1 && /\/doctor title unique :: dupe of \/admin/.test(m1.out));

// M2: missing canonical on verify
fresh();
{
  const p = join(tree, "frontend/app/verify/layout.tsx");
  const s = readFileSync(p, "utf8").replace(/\n  alternates: \{\n    canonical: "\/verify",\n  \},/, "");
  writeFileSync(p, s);
}
const m2 = run();
expect("M2 missing canonical fails", m2.code === 1 && /\/verify canonical/.test(m2.out));

// M3: og:url not the route
fresh();
{
  const p = join(tree, "frontend/app/opds/layout.tsx");
  const s = readFileSync(p, "utf8").replace(/url: "\/opds"/, 'url: "/"');
  writeFileSync(p, s);
}
const m3 = run();
expect("M3 wrong og:url fails", m3.code === 1 && /\/opds og\.url/.test(m3.out));

for (const [name, ok] of results) console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
if (results.some(([, ok]) => !ok)) {
  console.log("--- last harness output ---");
  console.log(m3.out);
}
const fail = results.filter(([, ok]) => !ok).length;
console.log(`EXEC_CONTROL ${fail === 0 ? "PASS" : "FAIL"} ${results.length - fail}/${results.length}`);
process.exit(fail === 0 ? 0 : 1);
