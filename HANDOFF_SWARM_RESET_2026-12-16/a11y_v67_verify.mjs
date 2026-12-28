// A11y loop 67 — verification after the owned-file edit.
// 1. parity + placeholder parity + hostile keys + vars contract, by EXECUTION
//    (i18n.tsx transpiled with the local typescript and run against a stubbed react)
// 2. owned-control focus census before/after (class counts)
// Read-only w.r.t. app code; no network, no browser.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(process.cwd() + "/package.json");
const ts = require("typescript");

const src = readFileSync("lib/i18n.tsx", "utf8");

// ---- transpile and execute with a minimal react stub -----------------------
const js = ts.transpileModule(src, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.React },
}).outputText;

const reactStub = {
  createContext: (v) => ({ _v: v, Provider: (p) => p.children, Consumer: () => null }),
  useCallback: (f) => f,
  useContext: () => null,
  useEffect: () => {},
  useMemo: (f) => f(),
  useSyncExternalStore: (_s, get) => get(),
};
const moduleObj = { exports: {} };
new Function("require", "module", "exports", js)(
  (name) => (name === "react" ? reactStub : require(name)),
  moduleObj,
  moduleObj.exports
);
const { translate, LOCALES } = moduleObj.exports;

let fail = 0;
const check = (ok, label, detail = "") => {
  if (!ok) fail++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? "  " + detail : ""}`);
};

// ---- dictionary census from source (dictionaries are not exported) --------
function dictBlock(name) {
  const start = src.indexOf(`const ${name}`);
  const end = src.indexOf("\n}", src.indexOf("{", start)) + 2;
  return src.slice(start, end);
}
function dictKeys(name) {
  const block = dictBlock(name);
  return [...block.matchAll(/^\s*"([^"]+)":/gm)].map((m) => m[1]);
}
const enKeys = dictKeys("en");
const hiKeys = dictKeys("hi");
const enOnly = enKeys.filter((k) => !hiKeys.includes(k));
const hiOnly = hiKeys.filter((k) => !enKeys.includes(k));
const dupEn = enKeys.length - new Set(enKeys).size;
const dupHi = hiKeys.length - new Set(hiKeys).size;
check(enKeys.length === 309 && hiKeys.length === 309, `parity EN=${enKeys.length} HI=${hiKeys.length}`);
check(enOnly.length === 0 && hiOnly.length === 0 && dupEn === 0 && dupHi === 0,
  "no enOnly / hiOnly / duplicate keys", `enOnly=${enOnly.length} hiOnly=${hiOnly.length} dup=${dupEn}/${dupHi}`);

// ---- placeholder parity ---------------------------------------------------
function placeholders(dictName) {
  const block = dictBlock(dictName);
  const map = new Map();
  // key, then one or more adjacent string literals (values wrap onto the next line)
  const re = /"([^"]+)":\s*((?:"(?:[^"\\]|\\.)*"\s*)+)/g;
  let m;
  while ((m = re.exec(block))) {
    const value = [...m[2].matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((x) => x[1]).join("");
    const ph = [...value.matchAll(/\{(\w+)\}/g)].map((x) => x[1]).sort().join(",");
    map.set(m[1], ph);
  }
  return map;
}
const enPh = placeholders("en");
const hiPh = placeholders("hi");
let mismatch = 0;
for (const [k, v] of enPh) if ((hiPh.get(k) ?? "") !== v) mismatch++;
check(mismatch === 0, "placeholder parity", `mismatch=${mismatch}`);

// ---- hostile keys: string contract, never a prototype member --------------
const hostile = ["toString", "constructor", "__proto__", "valueOf", "hasOwnProperty", "nav.nope"];
let hostileOk = 0;
for (const locale of LOCALES) {
  for (const key of hostile) {
    const out = translate(locale, key);
    if (typeof out === "string" && out === key) hostileOk++;
    else console.log(`  HOSTILE FAIL ${locale} ${key} -> ${typeof out}`);
  }
}
check(hostileOk === hostile.length * LOCALES.length, `hostile keys string===key ${hostileOk}/${hostile.length * LOCALES.length}`);

// ---- vars contract (function replacer, own-property, no second pass) ------
const cases = [
  ["keeps unknown single-brace token", "language.switchTo", { language: "{language}" }, /Switch language to \{language\}$/],
  ["keeps double brace", "language.switchTo", { language: "{{x}}" }, /Switch language to \{\{x\}\}$/],
  ["literal $& survives", "language.switchTo", { language: "$&" }, /Switch language to \$&$/],
  ["literal $1 survives", "language.switchTo", { language: "$1" }, /Switch language to \$1$/],
  ["null becomes empty", "language.switchTo", { language: null }, /Switch language to $/],
  ["undefined becomes empty", "language.switchTo", { language: undefined }, /Switch language to $/],
  ["no vars keeps raw template", "language.switchTo", undefined, /\{language\}$/],
];
let varsOk = 0;
for (const [label, key, vars, re] of cases) {
  const out = vars === undefined ? translate("en", key) : translate("en", key, vars);
  const ok = re.test(out);
  if (ok) varsOk++; else console.log(`  VARS FAIL ${label}: ${JSON.stringify(out)}`);
}
check(varsOk === cases.length, `vars contract ${varsOk}/${cases.length}`);
const validHi = translate("hi", "language.switchTo", { language: "English" });
check(validHi.includes("English") && !validHi.includes("{language}"), "valid interpolation hi", JSON.stringify(validHi));

// ---- owned control / focus census ----------------------------------------
function count(hay, needle) {
  return hay.split(needle).length - 1;
}
const switcher = readFileSync("components/LanguageSwitcher.tsx", "utf8");
const focusUtils = (switcher.match(/focus-visible:/g) || []).length;
const buttons = (switcher.match(/<button\b/g) || []).length;
const links = (switcher.match(/<a\b|<Link\b/g) || []).length;
const motionReduce = count(switcher, "motion-reduce:transition-none");
check(focusUtils >= 4 && buttons === 1 && links === 0,
  `owned controls focus-visible: buttons=${buttons} links=${links} utilities=${focusUtils}`);
check(motionReduce === 1, `motion-reduce:transition-none present=${motionReduce}`);
const htmlLang = /document\.documentElement\.lang = locale/.test(src);
check(htmlLang, "document lang follows locale");

console.log(`\nEXIT:${fail === 0 ? 0 : 1}  failures=${fail}`);
process.exit(fail === 0 ? 0 : 1);
