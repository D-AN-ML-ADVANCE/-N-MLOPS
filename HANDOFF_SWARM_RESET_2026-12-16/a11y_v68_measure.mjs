// A11y vòng 68 — adoption re-measure (read-only).
// Same definitions as vòng 67 (so deltas are comparable), rewritten as a
// table-driven scanner. Baseline vòng 67 per area = [uncoveredRegions,
// uncoveredControls] measured 2026-12-17 07:36Z.
//
//   1. async status regions lacking aria-live / role=status|alert
//   2. <button>/<a> without an explicit focus-visible utility in the tag
//
// Prints current vs baseline per area + delta, then the full uncovered list.
import { readFileSync } from "node:fs";

const BASELINE = {
  home: [0, 0],
  sections: [0, 0],
  login: [0, 0],
  queue: [3, 8],
  register: [4, 2],
  opds: [4, 5],
  verify: [1, 4],
  "check-token": [1, 1],
  privacy: [0, 0],
  admin: [6, 3],
  doctor: [4, 12],
  hospital: [2, 12],
  "clinic-2d": [0, 0],
};
const FILES = {
  home: "app/page.tsx",
  sections: "app/sections/page.tsx",
  login: "app/login/[section]/SectionLoginClient.tsx",
  queue: "app/queue/[id]/QueueClient.tsx",
  register: "app/register/page.tsx",
  opds: "app/opds/page.tsx",
  verify: "app/verify/page.tsx",
  "check-token": "app/check-token/page.tsx",
  privacy: "app/privacy/page.tsx",
  admin: "app/admin/page.tsx",
  doctor: "app/doctor/page.tsx",
  hospital: "app/hospital/page.tsx",
  "clinic-2d": "app/clinic-2d/Clinic2DClient.tsx",
};

const STATE_ALT = "loading|isLoading|fetching|submitting|isSubmitting|actionLoading|error|errors\\.[A-Za-z_$][\\w$]*|serverError|actionError|message(?:\\.text)?|msg|success|err";
const COND = new RegExp(`(?<!=)\\{\\s*!?\\s*(?:${STATE_ALT})\\s*(?:&&|\\?|\\})`);
const GUARD = new RegExp(`^\\s*if\\s*\\(\\s*!?\\s*(?:loading|isLoading|fetching|submitting|isSubmitting|actionLoading|error|serverError|actionError|err|!patient)\\b`);
const GUARD_RENDER = /return\s*\(?\s*</;
const LIVE = /aria-live|role\s*=\s*["'](?:status|alert)["']/;

const kindOf = (line) => {
  if (/errors\.[A-Za-z_$]/.test(line)) return "field";
  return /error|err|msg|message|success|actionError|serverError/i.test(line) ? "banner" : "loading";
};

function scan(area) {
  const src = readFileSync(FILES[area], "utf8");
  const L = src.split("\n");
  const regions = [];
  for (let i = 0; i < L.length; i++) {
    const isCond = COND.test(L[i]);
    const isGuard = GUARD.test(L[i]);
    if (!isCond && !isGuard) continue;
    if (isGuard) {
      const ahead = L.slice(i, i + 4).join("\n");
      if (!GUARD_RENDER.test(ahead) && !/return\s*\(/.test(L.slice(i, i + 2).join("\n"))) continue;
    }
    const covered = LIVE.test(L.slice(i, i + 9).join("\n"));
    regions.push({ line: i + 1, kind: kindOf(L[i]), covered, text: L[i].trim().slice(0, 105) });
  }
  const merged = [];
  for (const r of regions) {
    const prev = merged[merged.length - 1];
    if (prev && r.line - prev.line <= 6) {
      if (r.covered) prev.covered = true;
      continue;
    }
    merged.push({ ...r });
  }

  const controls = [];
  for (let i = 0; i < L.length; i++) {
    if (!/<button\b|<a\b/.test(L[i])) continue;
    let tag = "";
    let depth = 0;
    outer: for (let j = i; j < Math.min(L.length, i + 30); j++) {
      for (const ch of L[j]) {
        if (ch === "{") depth++;
        else if (ch === "}") depth--;
        else if (ch === ">" && depth === 0) { tag += ch; break outer; }
        tag += ch;
      }
      tag += "\n";
    }
    controls.push({ line: i + 1, covered: /focus-visible:/.test(tag), text: L[i].trim().slice(0, 105) });
  }
  return { regions: merged, controls };
}

const pad = (s, n) => String(s).padEnd(n);

let curR = 0, curC = 0, baseR = 0, baseC = 0;
const uncoveredReg = [], uncoveredCtl = [];
const rows = [];
for (const area of Object.keys(FILES)) {
  let r;
  try { r = scan(area); } catch { rows.push({ area, missing: true }); continue; }
  const ur = r.regions.filter((x) => !x.covered);
  const uc = r.controls.filter((x) => !x.covered);
  curR += ur.length; curC += uc.length;
  baseR += BASELINE[area][0]; baseC += BASELINE[area][1];
  rows.push({ area, totalR: r.regions.length, ur, totalC: r.controls.length, uc });
  for (const x of ur) uncoveredReg.push(`${pad(area, 12)} ${FILES[area]}:${x.line} [${x.kind}] ${x.text}`);
  for (const x of uc) uncoveredCtl.push(`${pad(area, 12)} ${FILES[area]}:${x.line} ${x.text}`);
}

console.log("=== ADOPTION vs vòng67 baseline (uncovered regions / uncovered controls) ===");
console.log(`${pad("area", 12)} ${pad("regions now", 12)} ${pad("base", 5)} ${pad("d", 4)} ${pad("controls now", 13)} ${pad("base", 5)} d`);
for (const row of rows) {
  if (row.missing) { console.log(`${pad(row.area, 12)} MISSING`); continue; }
  const br = BASELINE[row.area][0];
  const bc = BASELINE[row.area][1];
  const dr = row.ur.length - br;
  const dc = row.uc.length - bc;
  console.log(
    `${pad(row.area, 12)} ${pad(`${row.ur.length}/${row.totalR}`, 12)} ${pad(br, 5)} ${pad(dr > 0 ? "+" + dr : dr, 4)} ` +
    `${pad(`${row.uc.length}/${row.totalC}`, 13)} ${pad(bc, 5)} ${dc > 0 ? "+" + dc : dc}`
  );
}
console.log(`${pad("TOTAL", 12)} ${pad(`${curR}`, 12)} ${pad(baseR, 5)} ${pad(curR - baseR > 0 ? "+" + (curR - baseR) : curR - baseR, 4)} ` +
  `${pad(`${curC}`, 13)} ${pad(baseC, 5)} ${curC - baseC > 0 ? "+" + (curC - baseC) : curC - baseC}`);
const kinds = { banner: 0, loading: 0, field: 0 };
for (const row of rows) if (!row.missing) for (const x of row.ur) kinds[x.kind]++;
console.log(`uncovered by kind: banner=${kinds.banner} loading=${kinds.loading} field=${kinds.field}`);

console.log("\n=== ALL UNCOVERED REGIONS ===");
for (const line of uncoveredReg) console.log(line);
console.log("\n=== ALL UNCOVERED CONTROLS ===");
for (const line of uncoveredCtl) console.log(line);
