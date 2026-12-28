// A11y vòng 68 — regression by EXECUTION + switcher contract.
// Runs the real i18n.tsx (typescript transpile + stubbed react/window) and the
// real LanguageSwitcher source. Read-only, no browser, no build.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(process.cwd() + "/package.json");
const ts = require("typescript");
const src = readFileSync("lib/i18n.tsx", "utf8");
const switcher = readFileSync("components/LanguageSwitcher.tsx", "utf8");

let fail = 0;
const check = (ok, label, detail = "") => {
  if (!ok) fail++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? "  " + detail : ""}`);
};

// ---------- 1. parity + placeholders from source ----------
function dictBlock(name) {
  const start = src.indexOf(`const ${name}`);
  const open = src.indexOf("{", start);
  const end = src.indexOf("\n}", open) + 2;
  return src.slice(start, end);
}
const keyRe = /^\s*"([^"]+)":/gm;
const enKeys = [...dictBlock("en").matchAll(keyRe)].map((m) => m[1]);
const hiKeys = [...dictBlock("hi").matchAll(keyRe)].map((m) => m[1]);
check(enKeys.length === 309 && hiKeys.length === 309, `parity EN=${enKeys.length} HI=${hiKeys.length}`);
check(enKeys.every((k) => hiKeys.includes(k)) && hiKeys.every((k) => enKeys.includes(k)),
  "no enOnly / hiOnly");

function values(name) {
  const block = dictBlock(name);
  const map = new Map();
  const re = /"([^"]+)":\s*((?:"(?:[^"\\]|\\.)*"\s*)+)/g;
  let m;
  while ((m = re.exec(block))) {
    map.set(m[1], [...m[2].matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((x) => x[1]).join(""));
  }
  return map;
}
const enVals = values("en"), hiVals = values("hi");
const phOf = (v) => [...v.matchAll(/\{(\w+)\}/g)].map((x) => x[1]).sort().join(",");
let phMismatch = 0;
for (const [k, v] of enVals) if (phOf(v) !== phOf(hiVals.get(k) ?? "")) phMismatch++;
check(phMismatch === 0, "placeholder parity", `mismatch=${phMismatch}`);


// top-level keys of an object literal body `{ a: x, b, c: t(`x${y}`) }`
function parseVars(body) {
  const names = [];
  let depth = 0, i = 0, expectKey = false;
  while (i < body.length) {
    const c = body[i];
    if (c === '"' || c === "'" || c === "`") {
      const q = c; i++;
      while (i < body.length) {
        if (body[i] === "\\") { i += 2; continue; }
        if (body[i] === q) { i++; break; }
        i++;
      }
      continue;
    }
    if (c === "{") { depth++; if (depth === 1) expectKey = true; i++; continue; }
    if (c === "}") { depth--; i++; continue; }
    if (c === "," && depth === 1) { expectKey = true; i++; continue; }
    if (expectKey && depth === 1 && /[A-Za-z_$]/.test(c)) {
      let j = i;
      while (j < body.length && /[\w$]/.test(body[j])) j++;
      const name = body.slice(i, j);
      let k = j;
      while (k < body.length && /\s/.test(body[k])) k++;
      if (k >= body.length || body[k] === ":" || body[k] === ",") names.push(name);
      expectKey = false; i = j; continue;
    }
    i++;
  }
  return names;
}

// ---------- 2. placeholder call-site audit ----------
function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (/\.(tsx?|jsx?)$/.test(name)) out.push(p);
  }
  return out;
}
const appFiles = [...walk("app"), ...walk("components")];
const withPh = new Set([...enVals].filter(([, v]) => /\{\w+\}/.test(v)).map(([k]) => k));
let callSites = 0, withVars = 0, missing = 0, extra = 0, unknown = 0;
for (const file of appFiles) {
  if (file.includes("lib/i18n")) continue;
  const text = readFileSync(file, "utf8");
  const re = /\bt\(\s*"([^"]+)"/g;
  let m;
  while ((m = re.exec(text))) {
    const key = m[1];
    if (!withPh.has(key)) continue;
    callSites++;
    // skip whitespace, look for `, {`
    let i = re.lastIndex;
    while (i < text.length && /\s/.test(text[i])) i++;
    if (text[i] !== ",") { missing++; console.log(`  MISSING vars ${file}:${text.slice(0, m.index).split("\n").length} ${key}`); continue; }
    i++;
    while (i < text.length && /\s/.test(text[i])) i++;
    if (text[i] !== "{") { missing++; continue; }
    withVars++;
    let depth = 0, j = i, body = "";
    for (; j < text.length; j++) {
      if (text[j] === "{") depth++;
      if (text[j] === "}") { depth--; if (depth === 0) break; }
      body += text[j];
    }
    const names = parseVars(body);
    const wanted = new Set(phOf(enVals.get(key) ?? "").split(",").filter(Boolean));
    for (const n of names) if (!wanted.has(n)) { extra++; console.log(`  EXTRA var ${n} for ${key} in ${file}`); }
    for (const w of wanted) if (!names.includes(w)) { missing++; console.log(`  MISSING var ${w} for ${key} in ${file}`); }
  }
}
if ([...enVals].some(([k]) => !enKeys.includes(k))) unknown++;
check(withPh.size === 15 && callSites === 20 && missing === 0 && extra === 0 && unknown === 0,
  "placeholder call sites", `keys=${withPh.size} callSites=${callSites} withVars=${withVars} MISSING=${missing} EXTRA=${extra} UNKNOWN=${unknown}`);

// ---------- 3. runtime module (real code, stubbed react/window) ----------
const reacts = {
  createContext: (v) => ({ _v: v }), useCallback: (f) => f, useContext: () => null, createElement: () => null,
  useEffect: () => {}, useMemo: (f) => f(), useSyncExternalStore: (_s, get) => get(),
};
const storage = { value: null, throwOnGet: false, writes: [], dispatch: 0 };
const listeners = { all: [] };
globalThis.window = {
  localStorage: {
    getItem() { if (storage.throwOnGet) throw new Error("blocked"); return storage.value; },
    setItem(k, v) { storage.writes.push([k, v]); },
  },
  addEventListener(type, fn) { listeners.all.push({ type, fn }); },
  removeEventListener(type, fn) { listeners.all = listeners.all.filter((l) => !(l.type === type && l.fn === fn)); },
  dispatchEvent() { storage.dispatch++; },
};
globalThis.document = { documentElement: {} };

let js = ts.transpileModule(src, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.React },
}).outputText;
// setLocale lives inside the provider; lift the real body into module scope.
const bodyStart = src.indexOf("const setLocale = useCallback((next: Locale) => {") + "const setLocale = useCallback((next: Locale) => {".length;
const bodyEnd = src.indexOf("}, [locale]);", bodyStart);
const setLocaleBody = src.slice(bodyStart, bodyEnd).replace(/\(LOCALES as readonly string\[\]\)/g, "exports.LOCALES");
js += `
module.exports.__t = {
  readStoredLocale, subscribeLocale, STORAGE_KEY, LOCALE_CHANGED_EVENT, LOCALES: exports.LOCALES,
  getMemory: () => memoryLocale, setMemory: (v) => { memoryLocale = v; },
  makeSetLocale: (locale) => (next) => {${setLocaleBody}}
};`;
const mod = { exports: {} };
new Function("require", "module", "exports", js)(
  (name) => (name === "react" ? reacts : require(name)), mod, mod.exports
);
const { translate } = mod.exports;
const T = mod.exports.__t;

// ---------- 4. translate contract ----------
const hostile = ["toString", "constructor", "__proto__", "valueOf", "hasOwnProperty", "nav.nope"];
let hostileOk = 0;
for (const loc of T.LOCALES) for (const k of hostile) {
  if (translate(loc, k) === k) hostileOk++;
}
check(hostileOk === 12, `hostile keys string===key ${hostileOk}/12`);

const varsCases = [
  ["no second pass", "language.switchTo", { language: "{language}" }, "Switch language to {language}"],
  ["double brace", "language.switchTo", { language: "{{x}}" }, "Switch language to {{x}}"],
  ["$& literal", "language.switchTo", { language: "$&" }, "Switch language to $&"],
  ["$1 literal", "language.switchTo", { language: "$1" }, "Switch language to $1"],
  ["null empty", "language.switchTo", { language: null }, "Switch language to "],
  ["undefined empty", "language.switchTo", { language: undefined }, "Switch language to "],
  ["no vars", "language.switchTo", undefined, "Switch language to {language}"],
];
let varsOk = 0;
for (const [label, key, vars, want] of varsCases) {
  const got = vars === undefined ? translate("en", key) : translate("en", key, vars);
  if (got === want) varsOk++; else console.log(`  VARS FAIL ${label}: ${JSON.stringify(got)}`);
}
check(varsOk === varsCases.length, `vars contract ${varsOk}/${varsCases.length}`);

// ---------- 5. P1 readStoredLocale: 7 values + throwing getItem ----------
const p1 = [["en", "en"], ["hi", "hi"], ["fr", "hi"], [null, "hi"], ["", "hi"], ["EN", "hi"], ["__proto__", "hi"]];
T.setMemory("hi");
let p1ok = 0;
for (const [stored, want] of p1) {
  storage.value = stored;
  const got = T.readStoredLocale();
  if (got === want) p1ok++; else console.log(`  P1 FAIL stored=${JSON.stringify(stored)} got=${got} want=${want}`);
}
storage.throwOnGet = true;
const thrown = T.readStoredLocale();
storage.throwOnGet = false;
const throwOk = thrown === "hi";
check(p1ok === p1.length && throwOk, `P1 stored values ${p1ok}/${p1.length}, throwing getItem -> ${thrown}`);

// ---------- 6. listener: 2 adds, key filter, cleanup ----------
listeners.all = [];
let cbCount = 0;
const unsubscribe = T.subscribeLocale(() => cbCount++);
const added = listeners.all.length;
const storageFn = listeners.all.find((l) => l.type === "storage")?.fn;
const customFn = listeners.all.find((l) => l.type === T.LOCALE_CHANGED_EVENT)?.fn;
storageFn?.({ key: "other" });
const afterOther = cbCount;
storageFn?.({ key: T.STORAGE_KEY });
const afterOwn = cbCount;
customFn?.();
const afterCustom = cbCount;
unsubscribe();
const left = listeners.all.length;
check(added === 2 && afterOther === 0 && afterOwn === 1 && afterCustom === 2 && left === 0,
  "listener 2 adds / other key 0 / own key 1 / custom 2 / cleanup 0",
  `added=${added} other=${afterOther} own=${afterOwn} custom=${afterCustom} left=${left}`);

// ---------- 7. setLocale A1-A4 ----------
function runSetLocale(current, next) {
  T.setMemory(current);
  storage.writes = [];
  storage.dispatch = 0;
  const fn = T.makeSetLocale(current);
  fn(next);
  return { writes: storage.writes.length, dispatch: storage.dispatch, memory: T.getMemory() };
}
const a1 = runSetLocale("en", "hi");
const a1ok = a1.writes === 1 && a1.dispatch === 1 && a1.memory === "hi" && storage.writes[0]?.[0] === T.STORAGE_KEY;
const a2 = runSetLocale("hi", "hi");
const a2ok = a2.writes === 0 && a2.dispatch === 0 && a2.memory === "hi";
const a3 = runSetLocale("en", "fr");
const a3ok = a3.writes === 0 && a3.dispatch === 0 && a3.memory === "en";
const a4 = runSetLocale("en", "en");
const a4ok = a4.writes === 0 && a4.dispatch === 0 && a4.memory === "en";
check(a1ok && a2ok && a3ok && a4ok, "setLocale A1 change 1/1, A2 idempotent 0/0, A3 foreign 0/0, A4 same 0/0",
  `A1=${a1.writes}/${a1.dispatch}/${a1.memory} A2=${a2.writes}/${a2.dispatch} A3=${a3.writes}/${a3.dispatch}/${a3.memory} A4=${a4.writes}/${a4.dispatch}`);

// ---------- 8. 404 page: 3 t(), 0 hardcoded ----------
const nf = readFileSync("app/not-found.tsx", "utf8");
const nfT = (nf.match(/\bt\(/g) || []).length;
let hardcoded = 0;
for (const line of nf.split("\n")) {
  const m = />([^<>{}]+)</.exec(line);
  if (m && /[A-Za-z]{3,}/.test(m[1])) { hardcoded++; console.log(`  HARDCODED ${line.trim()}`); }
}
check(nfT === 3 && hardcoded === 0, `404 t()=${nfT} hardcoded=${hardcoded}`);

// ---------- 9. switcher 2x2 replica + (a)-(d) ----------
const LABELS = mod.exports.LOCALE_LABELS;
const label = (loc, code) => translate(loc, "language.switchTo", { language: LABELS[code] });
let cells = 0, activeOk = 0, targetOk = 0;
for (const loc of T.LOCALES) {
  const actives = T.LOCALES.filter((code) => code === loc);
  if (actives.length === 1) activeOk++;
  for (const code of T.LOCALES) {
    cells++;
    if (label(loc, code).includes(LABELS[code])) targetOk++;
  }
}
check(cells === 4 && activeOk === 2 && targetOk === 4,
  `2x2 replica: ${cells} cells, one active per locale, aria-label names the TARGET (${targetOk}/4)`);

const motionReduce = (switcher.match(/motion-reduce:transition-none/g) || []).length;
const transitionBase = /className=\{`[^`]*\btransition\b/.test(switcher);
check(motionReduce === 1 && transitionBase, `(a) motion-reduce exactly 1 (${motionReduce}) and base transition kept (${transitionBase})`);
check(/focus-visible:outline-2/.test(switcher) && /focus-visible:outline-offset-2/.test(switcher),
  "(b) ring = outline 2px + offset 2px");
check(/aria-label=\{t\("language\.switchTo",\s*\{\s*language: LOCALE_LABELS\[code\]/.test(switcher.replace(/\n/g, " ")),
  "(c) aria-label uses LOCALE_LABELS[code] (target language)");

// ---------- 10. (d) contrast of the ring color ----------
const lum = (hex) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const ring = /focus-visible:outline-blue-(\d+)/.exec(switcher)?.[1];
const HEX = { 600: "#2563eb", 700: "#1d4ed8" };
const ringHex = HEX[ring];
const cr = ratio(ringHex, "#ffffff");
check(Boolean(ringHex) && cr >= 3, `(d) ring #${ringHex?.slice(1)} vs white = ${cr.toFixed(2)}:1 (>=3)`);

console.log(`\nEXIT:${fail === 0 ? 0 : 1}  failures=${fail}`);
process.exit(fail === 0 ? 0 : 1);
