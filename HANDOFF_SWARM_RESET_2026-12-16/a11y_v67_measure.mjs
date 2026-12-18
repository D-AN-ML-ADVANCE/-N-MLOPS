// A11y loop 67 — READ-ONLY measurement of the merged tree.
// Measures, per UI area:
//   (1) async status regions (loading / error / success / message) that render
//       without aria-live / role="status" / role="alert"
//   (2) interactive controls (<button>, <a>) without an explicit focus-visible ring
// Heuristics are line-based and deliberately narrow; every hit is printed with
// file:line so the number can be checked by hand. Nothing is modified.
import { readFileSync } from "node:fs";

const AREAS = [
  ["home", "app/page.tsx"],
  ["sections", "app/sections/page.tsx"],
  ["login", "app/login/[section]/SectionLoginClient.tsx"],
  ["queue", "app/queue/[id]/QueueClient.tsx"],
  ["register", "app/register/page.tsx"],
  ["opds", "app/opds/page.tsx"],
  ["verify", "app/verify/page.tsx"],
  ["check-token", "app/check-token/page.tsx"],
  ["privacy", "app/privacy/page.tsx"],
  ["admin", "app/admin/page.tsx"],
  ["doctor", "app/doctor/page.tsx"],
  ["hospital", "app/hospital/page.tsx"],
  ["clinic-2d", "app/clinic-2d/Clinic2DClient.tsx"],
];

const STATE = String.raw`(?:loading|isLoading|fetching|submitting|isSubmitting|actionLoading|error|errors(?:\.[A-Za-z_$][\w$]*)?|serverError|actionError|message(?:\.text)?|msg|success|err)`;

// {cond && ( ... )}  |  {cond ? ... }  |  {cond}
const condRe = new RegExp(String.raw`\{\s*${STATE}\s*(?:&&|\?|\})`, "g");
// early-return guards: if (loading) { / if (!loading) ...
const guardRe = new RegExp(String.raw`^\s*if\s*\(\s*!?\s*${STATE}\s*(?:\)|\|\||&&)`);
const LIVE = /aria-live|role\s*=\s*["'](?:status|alert)["']/;

function scanFile(area, rel) {
  let src;
  try {
    src = readFileSync(rel, "utf8");
  } catch {
    return { area, rel, missing: true };
  }
  const lines = src.split("\n");

  // ---------- (1) async status regions ----------
  const regions = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const cond = /(?<!=)\{\s*(!?)\s*(loading|isLoading|fetching|submitting|isSubmitting|actionLoading|error|errors\.([A-Za-z_$][\w$]*)|serverError|actionError|message(?:\.text)?|msg|success|err)\s*(?:&&|\?|\})/.exec(line);
    const guard = /^\s*if\s*\(\s*!?\s*(loading|isLoading|fetching|submitting|isSubmitting|actionLoading|error|serverError|actionError|err|!patient)\b/.exec(line);
    if (!cond && !guard) continue;

    // handler guards like `if (isSubmitting) return;` are not rendering paths:
    // a render guard is followed by `return (` / `return <` in the next 3 lines.
    if (guard) {
      const ahead = lines.slice(i, i + 4).join("\n");
      if (!/return\s*\(?\s*</.test(ahead) && !/return\s*\(\s*$/.test(lines.slice(i, i + 2).join("\n"))) continue;
    }

    const name = (cond ? cond[2] : guard[1]) || "";
    const kind = name.startsWith("errors.") ? "field"
      : /error|err|msg|message|serverError|actionError/.test(name) ? "banner"
      : "loading";

    const windowText = lines.slice(i, i + 9).join("\n");
    const covered = LIVE.test(windowText);
    regions.push({ line: i + 1, kind, covered, text: line.trim().slice(0, 100) });
  }
  // dedupe lines that belong to the same conditional block
  const deduped = [];
  for (const r of regions) {
    if (deduped.length && r.line - deduped[deduped.length - 1].line <= 6) {
      if (r.covered) deduped[deduped.length - 1].covered = true;
      continue;
    }
    deduped.push({ ...r });
  }

  // ---------- (2) controls without focus-visible ----------
  const controls = [];
  for (let i = 0; i < lines.length; i++) {
    const m = /<button\b|<a\b/.exec(lines[i]);
    if (!m) continue;
    // brace-aware tag scan up to 30 lines / 4000 chars
    let tag = "";
    let depth = 0;
    let done = false;
    for (let j = i; j < Math.min(lines.length, i + 30) && !done; j++) {
      const l = lines[j];
      for (let k = 0; k < l.length; k++) {
        const c = l[k];
        if (c === "{") depth++;
        else if (c === "}") depth--;
        else if (c === ">" && depth === 0) {
          tag += c;
          done = true;
          break;
        }
        tag += c;
      }
      tag += "\n";
    }
    const hasFocusVisible = /focus-visible:/.test(tag);
    const hasFocusClass = /(?:^|[\s"'`])focus:/.test(tag);
    controls.push({
      line: i + 1,
      hasFocusVisible,
      hasFocusClass,
      text: lines[i].trim().slice(0, 100),
    });
  }

  return { area, rel, regions: deduped, controls };
}

const rows = [];
let totalRegions = 0, uncoveredRegions = 0;
const kindTotals = { banner: [0,0], loading: [0,0], field: [0,0] };
let totalControls = 0, uncoveredControls = 0;
for (const [area, rel] of AREAS) {
  const r = scanFile(area, rel);
  if (r.missing) { rows.push({ area, rel, missing: true }); continue; }
  const unReg = r.regions.filter((x) => !x.covered);
  const unCtl = r.controls.filter((x) => !x.hasFocusVisible);
  totalRegions += r.regions.length;
  uncoveredRegions += unReg.length;
  for (const k of ["banner","loading","field"]) {
    kindTotals[k][0] += r.regions.filter(x=>x.kind===k).length;
    kindTotals[k][1] += unReg.filter(x=>x.kind===k).length;
  }
  totalControls += r.controls.length;
  uncoveredControls += unCtl.length;
  rows.push({ area, rel, regions: r.regions, uncoveredRegions: unReg, controls: r.controls.length, uncoveredControls: unCtl });
}

console.log("=== (1) ASYNC STATUS REGIONS WITHOUT aria-live / role=status|alert ===");
for (const row of rows) {
  if (row.missing) { console.log(`${row.area}: MISSING ${row.rel}`); continue; }
  const k = ["banner","loading","field"].map(x=>`${x[0]}:${row.uncoveredRegions.filter(y=>y.kind===x).length}/${row.regions.filter(y=>y.kind===x).length}`).join(" ");
  console.log(`${row.area.padEnd(12)} uncovered ${String(row.uncoveredRegions.length).padStart(2)}/${String(row.regions.length).padStart(2)}  ${k}   ${row.rel}`);
}
console.log(`TOTAL regions=${totalRegions} uncovered=${uncoveredRegions}`);
console.log(`BY KIND  banner ${kindTotals.banner[1]}/${kindTotals.banner[0]} uncovered | loading ${kindTotals.loading[1]}/${kindTotals.loading[0]} | field ${kindTotals.field[1]}/${kindTotals.field[0]}`);

console.log("\n=== (2) CONTROLS WITHOUT focus-visible RING ===");
for (const row of rows) {
  if (row.missing) continue;
  console.log(`${row.area.padEnd(12)} controls=${String(row.controls).padStart(3)}  uncovered=${String(row.uncoveredControls.length).padStart(3)}   ${row.rel}`);
}
console.log(`TOTAL controls=${totalControls} uncovered=${uncoveredControls}`);

console.log("\n=== ALL UNCOVERED (region kind / control) ===");
const regionExamples = [];
const controlExamples = [];
for (const row of rows) {
  if (row.missing) continue;
  for (const r of row.uncoveredRegions) regionExamples.push(`REGION   ${row.rel}:${r.line}  [${r.kind}] ${r.text}`);
  for (const c of row.uncoveredControls) controlExamples.push(`CONTROL ${row.rel}:${c.line}  ${c.text}`);
}
for (const line of regionExamples) console.log(line);
for (const line of controlExamples) console.log(line);
