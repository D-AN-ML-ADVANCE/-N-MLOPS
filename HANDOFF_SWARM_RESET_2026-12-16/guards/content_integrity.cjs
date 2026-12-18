#!/usr/bin/env node
/**
 * content_integrity.cjs — guard against user-visible text corruption.
 *
 * Why this exists: on 2026-12-17 the clinic surfaces shipped the literal
 * strings "[ADDRESS] mở cửa", "Liên [ADDRESS] nhất" and
 * "không [PERSON_NAME] chờ" in `lib/clinic-shared.ts` and
 * `app/clinic-2d/Clinic3DClient.tsx`. Some earlier pass had substituted
 * Vietnamese words with PII placeholders, and a later pass "kept them to match
 * the current file", spreading the corruption into the shared module.
 *
 * Every lane must run this before reporting. Exit 1 = corruption found.
 *
 * Usage:
 *   node HANDOFF_SWARM_RESET_2026-12-16/guards/content_integrity.cjs
 *   node .../content_integrity.cjs <dir>    # default: frontend/app|components|lib
 */
const fs = require("fs");
const path = require("path");

const repo = path.resolve(__dirname, "../..");
const targets = process.argv[2]
  ? [path.resolve(process.argv[2])]
  : ["frontend/app", "frontend/components", "frontend/lib"].map((d) => path.join(repo, d));

// Tokens that must never appear inside a user-visible string literal.
const PLACEHOLDER_TOKENS = [
  "ADDRESS",
  "PERSON_NAME",
  "REDACTED",
  "FULL_NAME",
  "PHONE_NUMBER",
  "EMAIL_ADDRESS",
  "STREET_ADDRESS",
  "CREDIT_CARD",
  "SSN",
  "DOB",
  "PLACEHOLDER",
  "LOREM",
  "IP_ADDRESS",
  "USER_NAME",
  "PATIENT_NAME",
];
// NOTE: "Ã" and "Â" are legitimate Vietnamese letters (BÃI XE, Phạm Ngọc Ân),
// so they must NOT be treated as mojibake. Only real UTF-8-misdecoded sequences
// count: the Latin-1 rendering of Vietnamese 2-byte sequences (áº, á»), the
// Latin-1 rendering of đ/ư (Ä‘, Æ°), the mojibake quote run and U+FFFD.
const MOJIBAKE = ["â€", "ï¿½", "áº", "á»", "Ä‘", "Æ°"];

function walk(dir, out) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === "node_modules" || e.name === ".next" || e.name === ".git") continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(tsx?|jsx?|mdx?)$/.test(e.name)) out.push(p);
  }
  return out;
}

const files = targets.flatMap((t) => walk(t, []));
const findings = [];
let stringLiterals = 0;

for (const file of files) {
  const src = fs.readFileSync(file, "utf8");
  const lines = src.split("\n");

  // Crude but adequate literal extraction: "..." '...' `...` on one line.
  const literalRe = /(["'`])((?:\\.|(?!\1)[^\\])*)\1/g;
  lines.forEach((line, i) => {
    const trimmed = line.trim();
    if (trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("/*")) return;
    let m;
    while ((m = literalRe.exec(line)) !== null) {
      const value = m[2];
      if (!value) continue;
      stringLiterals++;
      for (const tok of PLACEHOLDER_TOKENS) {
        const re = new RegExp(`\\[\\s*${tok}\\s*\\]|\\{\\{\\s*${tok}\\s*\\}\\}|<${tok}>`);
        if (re.test(value)) {
          findings.push({ file, line: i + 1, kind: "PLACEHOLDER", token: tok, text: value.slice(0, 120) });
        }
      }
      for (const mk of MOJIBAKE) {
        if (value.includes(mk)) {
          findings.push({ file, line: i + 1, kind: "MOJIBAKE", token: mk, text: value.slice(0, 120) });
        }
      }
    }
  });
}

const rel = (f) => path.relative(repo, f).split(path.sep).join("/");
console.log(`FILES=${files.length} STRING_LITERALS=${stringLiterals}`);
if (findings.length === 0) {
  console.log("CONTENT_INTEGRITY: OK (0 placeholder tokens, 0 mojibake)");
  process.exit(0);
}
console.log(`CONTENT_INTEGRITY: FAIL ${findings.length} finding(s)`);
for (const f of findings) {
  console.log(`  ${f.kind} ${rel(f.file)}:${f.line} token=${f.token} :: ${f.text}`);
}
process.exit(1);
