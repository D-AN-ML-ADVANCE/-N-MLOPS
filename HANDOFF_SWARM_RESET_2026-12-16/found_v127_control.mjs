// Negative control for found_v127_meta.mjs: same logic must report DIFFERENT
// rows for a fixture route that defines metadata vs one that inherits.
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";

const dir = join(process.env.JCODE_SCRATCH_DIR || "/tmp", "found_v127_fixture");
rmSync(dir, { recursive: true, force: true });
mkdirSync(join(dir, "own"), { recursive: true });
mkdirSync(join(dir, "inh"), { recursive: true });

writeFileSync(join(dir, "layout.tsx"), `import type { Metadata } from "next";
export const metadata: Metadata = {
  title: { default: "Root Default", template: "%s | Brand" },
  description: "root description",
  openGraph: { url: "/", title: "Root Default" },
};
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
`);
writeFileSync(join(dir, "own", "page.tsx"), `import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "Own Page",
  description: "own description",
  openGraph: { url: "/own" },
  alternates: { canonical: "/own" },
};
export default function Page() { return null; }
`);
writeFileSync(join(dir, "inh", "page.tsx"), `export default function Page() { return null; }
`);

const out = execFileSync(process.execPath, [join(process.cwd(), "HANDOFF_SWARM_RESET_2026-12-16/found_v127_meta.mjs"), "FIXTURE"], {
  env: { ...process.env, FOUND_APP_DIR: dir },
  encoding: "utf8",
});
console.log(out.trim());

const checks = [
  ["own route title", out.includes("/own | OWN | \"Own Page | Brand\"")],
  ["own route canonical", out.includes("/own | OWN | \"Own Page | Brand\" | OWN | /own | /own")],
  ["inherited route title", out.includes("/inh | DEFAULT | \"Root Default\"")],
  ["inherited route no canonical", /\/inh \| DEFAULT \|[^\n]*\| - \| -$/m.test(out)],
  ["counters", out.includes("OWN_TITLE=1/2 OWN_DESC=1 CANONICAL=1 OG_URL=1")],
];
let fail = 0;
for (const [name, ok] of checks) { if (!ok) fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name}`); }
console.log(`CONTROL ${fail === 0 ? "PASS" : "FAIL"} ${checks.length - fail}/${checks.length}`);
process.exit(fail === 0 ? 0 : 1);
