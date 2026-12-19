// A11y vòng 98 — add P1 keys for 5 new routes in 3 batches (24/24/24, total 72) per NEWROUTES_KEYS_PROPOSAL.md.
// Base stays parity 668; after batch N parity = 668 + N. P1_MAX env limits embedded P1 prefix (24/48/72).
// Checks: enOnly/hiOnly/dup 0; exact EN+HI for inserted P1 keys; placeholder counts; matrix N x4 0 violation; switcher (a)-(d).
// Supports I18N_PATH env for the negative control (mutated copy in scratch).
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(process.cwd() + "/package.json");
const ts = require("typescript");
const SRC = readFileSync(process.env.I18N_PATH || "lib/i18n.tsx", "utf8");

const results = [];
const assert = (name, ok, detail = "") => results.push({ name, ok, detail });
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---------- static: dictionaries ----------
function block(name) {
  const start = SRC.indexOf(`const ${name}`);
  const open = SRC.indexOf("{", start);
  return SRC.slice(start, SRC.indexOf("\n}", open) + 2);
}
const keys = (name) => [...block(name).matchAll(/^\s*"([^"]+)":/gm)].map((m) => m[1]);
const en = keys("en"), hi = keys("hi");
const P1_KEYS_ALL = ["rooms.navReception", "rooms.navTwin", "rooms.navDoctorRoom", "rooms.loadingRooms", "rooms.kicker", "rooms.title", "journey.kicker", "journey.title", "journey.signedIn", "journey.showJourney", "journey.errorLoad", "journey.errorVisitId", "journey.atRoom", "journey.noRoom", "journey.tokenHeader", "journey.roomHistory", "reception.kicker", "reception.title", "reception.issued", "reception.errorIssue", "reception.sentTo", "reception.errorAssign", "reception.cancelConfirm", "reception.cancelled", "reception.errorCancel", "reception.transferring", "reception.moved", "reception.errorTransfer", "reception.issueToken", "reception.working", "reception.issueButton", "reception.loadingQueue", "reception.moveHere", "reception.sendHere", "reception.errorRoomQueues", "reception.awaitingTitle", "twin.kicker", "twin.title", "twin.streaming", "twin.polling", "twin.loading", "twin.errorLoad", "twin.accepting", "twin.notAccepting", "roomShifts.errorLoad", "roomShifts.created", "roomShifts.errorCreate", "roomShifts.shiftOpened", "roomShifts.errorOpenShift", "roomShifts.checkedIn", "roomShifts.errorCheckIn", "roomShifts.heading", "roomShifts.createTitle", "roomShifts.openShiftTitle", "roomShifts.createButton", "roomShifts.openButton", "roomShifts.checkInLatest", "doctorRoom.errorLoad", "doctorRoom.stepCreated", "doctorRoom.errorCreateStep", "doctorRoom.stepCompleted", "doctorRoom.errorCompleteStep", "doctorRoom.tokenNow", "doctorRoom.errorUpdate", "doctorRoom.kicker", "doctorRoom.title", "doctorRoom.startConsult", "doctorRoom.completeFree", "doctorRoom.skip", "doctorRoom.completeStep", "doctorRoom.addLabOrder", "doctorRoom.loadingQueue"];
const NEWROUTES_P1_EN = {
 "rooms.navReception": "Reception desk ↗",
 "rooms.navTwin": "Coordination map ↗",
 "rooms.navDoctorRoom": "Doctor room ↗",
 "rooms.loadingRooms": "Loading rooms…",
 "rooms.kicker": "Admin · dispatch setup",
 "rooms.title": "Rooms & shifts",
 "journey.kicker": "Patient journey · UC07",
 "journey.title": "Where is my visit?",
 "journey.signedIn": "Signed in: {who}",
 "journey.showJourney": "Show journey",
 "journey.errorLoad": "Could not load this journey.",
 "journey.errorVisitId": "Enter a positive visit id (printed on your token).",
 "journey.atRoom": "You are at {code}",
 "journey.noRoom": "No room assigned yet",
 "journey.tokenHeader": "Token #{token} · {name}",
 "journey.roomHistory": "Room history",
 "reception.kicker": "Reception dispatch",
 "reception.title": "Reception desk",
 "reception.issued": "Token #{token} issued for {name} — awaiting room assignment.",
 "reception.errorIssue": "Could not issue this token.",
 "reception.sentTo": "Token #{token} sent to {code}.",
 "reception.errorAssign": "Assignment failed.",
 "reception.cancelConfirm": "Cancel token #{token} for {name}?",
 "reception.cancelled": "Token #{token} cancelled.",
 "reception.errorCancel": "Cancel failed.",
 "reception.transferring": "Transferring token #{token} — pick the destination room below.",
 "reception.moved": "Token #{token} moved {from} → {to}.",
 "reception.errorTransfer": "Transfer failed.",
 "reception.issueToken": "Issue a token",
 "reception.working": "Working…",
 "reception.issueButton": "Issue token",
 "reception.loadingQueue": "Loading reception queue…",
 "reception.moveHere": "Move here",
 "reception.sendHere": "Send here",
 "reception.errorRoomQueues": "Could not load room queues.",
 "reception.awaitingTitle": "Awaiting assignment ({n})",
 "twin.kicker": "Coordination twin · UC08",
 "twin.title": "Live room load",
 "twin.streaming": "Streaming",
 "twin.polling": "Polling",
 "twin.loading": "Loading live snapshot…",
 "twin.errorLoad": "Could not load the coordination snapshot.",
 "twin.accepting": "Accepting new visits",
 "twin.notAccepting": "Not accepting new visits right now",
 "roomShifts.errorLoad": "Could not load rooms.",
 "roomShifts.created": "Room {code} created.",
 "roomShifts.errorCreate": "Could not create the room.",
 "roomShifts.shiftOpened": "Shift #{id} opened. Check in to make the room eligible.",
 "roomShifts.errorOpenShift": "Could not open this shift.",
 "roomShifts.checkedIn": "Shift #{id} checked in — room is ready.",
 "roomShifts.errorCheckIn": "Could not check in this shift.",
 "roomShifts.heading": "Dispatch rooms & shifts",
 "roomShifts.createTitle": "Create a room",
 "roomShifts.openShiftTitle": "Open a shift",
 "roomShifts.createButton": "Create room",
 "roomShifts.openButton": "Open shift",
 "roomShifts.checkInLatest": "Check in latest shift",
 "doctorRoom.errorLoad": "Could not load this room.",
 "doctorRoom.stepCreated": "Clinical step #{id} created.",
 "doctorRoom.errorCreateStep": "Could not create clinical step.",
 "doctorRoom.stepCompleted": "Clinical step #{id} completed.",
 "doctorRoom.errorCompleteStep": "Could not complete clinical step.",
 "doctorRoom.tokenNow": "Token #{token} is now {status}.",
 "doctorRoom.errorUpdate": "Could not update this visit.",
 "doctorRoom.kicker": "Doctor room · UC03",
 "doctorRoom.title": "Room console",
 "doctorRoom.startConsult": "Start consultation",
 "doctorRoom.completeFree": "Complete & free room",
 "doctorRoom.skip": "Skip",
 "doctorRoom.completeStep": "Complete step",
 "doctorRoom.addLabOrder": "Add lab order",
 "doctorRoom.loadingQueue": "Loading room queue…"
};
const NEWROUTES_P1_HI = {
 "rooms.navReception": "रिसेप्शन डेस्क ↗",
 "rooms.navTwin": "समन्वय नक्शा ↗",
 "rooms.navDoctorRoom": "डॉक्टर कक्ष ↗",
 "rooms.loadingRooms": "कक्ष लोड हो रहे हैं…",
 "rooms.kicker": "एडमिन · डिस्पैच सेटअप",
 "rooms.title": "कक्ष और शिफ़्ट",
 "journey.kicker": "रोगी यात्रा · UC07",
 "journey.title": "मेरी जाँच कहाँ है?",
 "journey.signedIn": "साइन इन: {who}",
 "journey.showJourney": "यात्रा दिखाएँ",
 "journey.errorLoad": "यह यात्रा लोड नहीं हो सकी।",
 "journey.errorVisitId": "धनात्मक विज़िट आईडी दर्ज करें (आपके टोकन पर छपी है)।",
 "journey.atRoom": "आप {code} पर हैं",
 "journey.noRoom": "अभी कोई कक्ष आवंटित नहीं",
 "journey.tokenHeader": "टोकन #{token} · {name}",
 "journey.roomHistory": "कक्ष इतिहास",
 "reception.kicker": "रिसेप्शन डिस्पैच",
 "reception.title": "रिसेप्शन डेस्क",
 "reception.issued": "टोकन #{token} {name} के लिए जारी — कक्ष आवंटन प्रतीक्षित।",
 "reception.errorIssue": "यह टोकन जारी नहीं हो सका।",
 "reception.sentTo": "टोकन #{token} {code} भेजा गया।",
 "reception.errorAssign": "आवंटन विफल।",
 "reception.cancelConfirm": "टोकन #{token} ({name}) रद्द करें?",
 "reception.cancelled": "टोकन #{token} रद्द किया गया।",
 "reception.errorCancel": "रद्द करना विफल।",
 "reception.transferring": "टोकन #{token} स्थानांतरित हो रहा है — नीचे गंतव्य कक्ष चुनें।",
 "reception.moved": "टोकन #{token} {from} → {to} ले जाया गया।",
 "reception.errorTransfer": "स्थानांतरण विफल।",
 "reception.issueToken": "टोकन जारी करें",
 "reception.working": "प्रक्रिया जारी…",
 "reception.issueButton": "टोकन जारी करें",
 "reception.loadingQueue": "रिसेप्शन कतार लोड हो रही है…",
 "reception.moveHere": "यहाँ ले जाएँ",
 "reception.sendHere": "यहाँ भेजें",
 "reception.errorRoomQueues": "कक्ष कतारें लोड नहीं हो सकीं।",
 "reception.awaitingTitle": "आवंटन प्रतीक्षित ({n})",
 "twin.kicker": "समन्वय ट्विन · UC08",
 "twin.title": "लाइव कक्ष भार",
 "twin.streaming": "स्ट्रीमिंग",
 "twin.polling": "पोलिंग",
 "twin.loading": "लाइव स्नैपशॉट लोड हो रहा है…",
 "twin.errorLoad": "समन्वय स्नैपशॉट लोड नहीं हो सका।",
 "twin.accepting": "नई विज़िट स्वीकार कर रहा है",
 "twin.notAccepting": "अभी नई विज़िट स्वीकार नहीं कर रहा",
 "roomShifts.errorLoad": "कक्ष लोड नहीं हो सके।",
 "roomShifts.created": "कक्ष {code} बनाया गया।",
 "roomShifts.errorCreate": "कक्ष नहीं बनाया जा सका।",
 "roomShifts.shiftOpened": "शिफ़्ट #{id} खुली। कक्ष को योग्य बनाने के लिए चेक-इन करें।",
 "roomShifts.errorOpenShift": "यह शिफ़्ट नहीं खोली जा सकी।",
 "roomShifts.checkedIn": "शिफ़्ट #{id} चेक-इन — कक्ष तैयार है।",
 "roomShifts.errorCheckIn": "इस शिफ़्ट का चेक-इन नहीं हो सका।",
 "roomShifts.heading": "डिस्पैच कक्ष और शिफ़्ट",
 "roomShifts.createTitle": "कक्ष बनाएँ",
 "roomShifts.openShiftTitle": "शिफ़्ट खोलें",
 "roomShifts.createButton": "कक्ष बनाएँ",
 "roomShifts.openButton": "शिफ़्ट खोलें",
 "roomShifts.checkInLatest": "नवीनतम शिफ़्ट चेक-इन करें",
 "doctorRoom.errorLoad": "यह कक्ष लोड नहीं हो सका।",
 "doctorRoom.stepCreated": "क्लिनिकल चरण #{id} बनाया गया।",
 "doctorRoom.errorCreateStep": "क्लिनिकल चरण नहीं बनाया जा सका।",
 "doctorRoom.stepCompleted": "क्लिनिकल चरण #{id} पूर्ण।",
 "doctorRoom.errorCompleteStep": "क्लिनिकल चरण पूरा नहीं हो सका।",
 "doctorRoom.tokenNow": "टोकन #{token} अब {status} है।",
 "doctorRoom.errorUpdate": "यह विज़िट अपडेट नहीं हो सकी।",
 "doctorRoom.kicker": "डॉक्टर कक्ष · UC03",
 "doctorRoom.title": "कक्ष कंसोल",
 "doctorRoom.startConsult": "परामर्श शुरू करें",
 "doctorRoom.completeFree": "पूर्ण करें और कक्ष खाली करें",
 "doctorRoom.skip": "छोड़ें",
 "doctorRoom.completeStep": "चरण पूर्ण करें",
 "doctorRoom.addLabOrder": "लैब ऑर्डर जोड़ें",
 "doctorRoom.loadingQueue": "कक्ष कतार लोड हो रही है…"
};
const P1_MAX = Number(process.env.P1_MAX || 72);
if (![24, 48, 72].includes(P1_MAX)) { console.error("P1_MAX must be 24, 48 or 72"); process.exit(2); }
const P1_KEYS = P1_KEYS_ALL.slice(0, P1_MAX);
const P1_FUTURE = P1_KEYS_ALL.slice(P1_MAX);
const P1_PH = P1_KEYS.filter((k) => /\{\w+\}/.test(NEWROUTES_P1_EN[k])).length;
const CLINIC_BASE = 310, CLINIC_ADDED = 20, ADMIN_ADDED = 32, CLINIC_B2_ADDED = 20, CLINIC_P2_ADDED = 20, CLINIC_P2B_ADDED = 20, ADMIN_W2_ADDED = 30, ADMIN_W3_ADDED = 30, CLINIC_P2C_ADDED = 45, ADMIN_W4_ADDED = 30, ADMIN_W5_ADDED = 30, ADMIN_W6_ADDED = 22, CLINIC_B3_ADDED = 11, CLINIC_B3P3_ADDED = 54, DEAD_REMOVED = 6, EXPECT = CLINIC_BASE + CLINIC_ADDED + ADMIN_ADDED + CLINIC_B2_ADDED + CLINIC_P2_ADDED + CLINIC_P2B_ADDED + ADMIN_W2_ADDED + ADMIN_W3_ADDED + CLINIC_P2C_ADDED + ADMIN_W4_ADDED + ADMIN_W5_ADDED + ADMIN_W6_ADDED + CLINIC_B3_ADDED + CLINIC_B3P3_ADDED - DEAD_REMOVED + P1_MAX;
assert("parity EN=HI (expected 620+54-6+24*" + (P1_MAX/24) + "=" + EXPECT + ")", en.length === hi.length && en.length === EXPECT, `EN=${en.length} HI=${hi.length}`);
const dupEn = en.length - new Set(en).size, dupHi = hi.length - new Set(hi).size;
assert("duplicate keys 0/0", dupEn === 0 && dupHi === 0, `dupEN=${dupEn} dupHI=${dupHi}`);
assert("no enOnly / hiOnly", en.every((k) => hi.includes(k)) && hi.every((k) => en.includes(k)));

function vals(name) {
  const map = new Map();
  const re = /"([^"]+)":\s*((?:"(?:[^"\\]|\\.)*"\s*)+)/g;
  let m;
  const b = block(name);
  while ((m = re.exec(b))) map.set(m[1], [...m[2].matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((x) => x[1]).join(""));
  return map;
}
const enV = vals("en"), hiV = vals("hi");
assert("dead keys removed: common.you + verify.errorSend absent from EN + HI (and source)", !enV.has("common.you") && !hiV.has("common.you") && !enV.has("verify.errorSend") && !hiV.has("verify.errorSend") && !SRC.includes('"common.you"') && !SRC.includes('"verify.errorSend"'), `en=${enV.has("common.you")}/${enV.has("verify.errorSend")} hi=${hiV.has("common.you")}/${hiV.has("verify.errorSend")}`);
const DEAD_CLINIC_4 = ["clinic.shortWait", "clinic.waitAria", "clinic.waitAriaBusySuffix", "clinic.waitAriaNoQueueSuffix"];
assert("clinic 4 dead keys removed (shortWait/waitAria/waitAriaBusySuffix/waitAriaNoQueueSuffix) absent EN+HI+source", DEAD_CLINIC_4.every((k) => !enV.has(k) && !hiV.has(k) && !SRC.includes('"' + k + '"')), DEAD_CLINIC_4.map((k) => `${k}:${enV.has(k)}/${hiV.has(k)}/${SRC.includes(k)}`).join(" "));
{
  const BAD = /[\u0000-\u001F\u007F`]/;
  const badVals = [];
  for (const [k, v] of enV) if (BAD.test(v)) badVals.push("EN:" + k);
  for (const [k, v] of hiV) if (BAD.test(v)) badVals.push("HI:" + k);
  assert("no dict value contains backtick or control chars", badVals.length === 0, badVals.length ? badVals.join(", ") : "0/1344 values");
}
const ph = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((x) => x[1]).sort().join(",");
let phBad = 0;
for (const [k, v] of enV) if (ph(v) !== ph(hiV.get(k) ?? "")) phBad++;
assert("placeholder parity", phBad === 0, `mismatch=${phBad}`);

// ---------- placeholder call sites ----------
function walk(dir, out = []) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(tsx?|jsx?)$/.test(n)) out.push(p);
  }
  return out;
}
function topKeys(body) {
  const out = [];
  let depth = 0, i = 0, keyNext = false;
  while (i < body.length) {
    const c = body[i];
    if (c === '"' || c === "'" || c === "`") {
      const q = c; i++;
      while (i < body.length) { if (body[i] === "\\") { i += 2; continue; } if (body[i] === q) { i++; break; } i++; }
      continue;
    }
    if (c === "{") { if (++depth === 1) keyNext = true; i++; continue; }
    if (c === "}") { depth--; i++; continue; }
    if (c === "," && depth === 1) { keyNext = true; i++; continue; }
    if (keyNext && depth === 1 && /[A-Za-z_$]/.test(c)) {
      let j = i; while (j < body.length && /[\w$]/.test(body[j])) j++;
      const name = body.slice(i, j);
      let k = j; while (k < body.length && /\s/.test(body[k])) k++;
      if (k >= body.length || body[k] === ":" || body[k] === ",") out.push(name);
      keyNext = false; i = j; continue;
    }
    i++;
  }
  return out;
}
const withPh = new Set([...enV].filter(([, v]) => /\{\w+\}/.test(v)).map(([k]) => k));
let sites = 0, noVars = 0, extraVar = 0, missingVar = 0;
for (const file of [...walk("app"), ...walk("components")]) {
  const text = readFileSync(file, "utf8");
  for (const m of text.matchAll(/\bt\(\s*"([^"]+)"/g)) {
    const key = m[1];
    if (!withPh.has(key)) continue;
    sites++;
    let i = m.index + m[0].length;
    while (i < text.length && /\s/.test(text[i])) i++;
    if (text[i] !== ",") { noVars++; continue; }
    i++; while (i < text.length && /\s/.test(text[i])) i++;
    if (text[i] !== "{") { noVars++; continue; }
    let depth = 0, j = i, body = "";
    for (; j < text.length; j++) {
      if (text[j] === "{") depth++;
      if (text[j] === "}") { depth--; if (!depth) break; }
      body += text[j];
    }
    const given = topKeys(body);
    const want = ph(enV.get(key) ?? "").split(",").filter(Boolean);
    for (const w of want) if (!given.includes(w)) { missingVar++; console.log(`  MISSING ${w} for ${key} in ${file}`); }
    for (const g of given) if (!want.includes(g)) { extraVar++; console.log(`  EXTRA ${g} for ${key} in ${file}`); }
  }
}
assert("placeholder call sites: " + (90 + P1_PH) + " keys / >=20 sites (v94 adds 34 placeholder keys)", withPh.size === 90 + P1_PH && sites >= 20,
  `keys=${withPh.size} sites=${sites} noVars=${noVars} MISSING=${missingVar} EXTRA=${extraVar}`);
assert("placeholder call sites 0 mismatch", missingVar === 0 && extraVar === 0);

// ---------- runtime ----------
const storage = { value: null, throwGet: false, writes: [], dispatch: 0 };
const listeners = [];
globalThis.window = {
  localStorage: {
    getItem() { if (storage.throwGet) throw new Error("blocked"); return storage.value; },
    setItem(k, v) { storage.writes.push([k, v]); },
  },
  addEventListener(type, fn) { listeners.push({ type, fn }); },
  removeEventListener(type, fn) { for (let i = listeners.length - 1; i >= 0; i--) if (listeners[i].type === type && listeners[i].fn === fn) listeners.splice(i, 1); },
  dispatchEvent() { storage.dispatch++; },
};
globalThis.document = { documentElement: {} };

let js = ts.transpileModule(SRC, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.React } }).outputText;
const bodyStart = SRC.indexOf("const setLocale = useCallback((next: Locale) => {") + "const setLocale = useCallback((next: Locale) => {".length;
const bodyEnd = SRC.indexOf("}, [locale]);", bodyStart);
const body = SRC.slice(bodyStart, bodyEnd).replace(/\(LOCALES as readonly string\[\]\)/g, "exports.LOCALES");
js += `\nmodule.exports.__i = { readStoredLocale, subscribeLocale, STORAGE_KEY, LOCALE_CHANGED_EVENT, LOCALES: exports.LOCALES, getMemory: () => memoryLocale, setMemory: (v) => { memoryLocale = v; }, makeSetLocale: (locale) => (next) => {${body}} };`;
const mod = { exports: {} };
new Function("require", "module", "exports", js)(
  (n) => (n === "react" ? {
    createContext: (v) => ({ _v: v }), useCallback: (f) => f, useContext: () => null,
    useEffect: () => {}, useMemo: (f) => f(), useSyncExternalStore: (_s, g) => g(), createElement: () => null,
  } : require(n)), mod, mod.exports
);
const { translate, LOCALE_LABELS } = mod.exports;
const T = mod.exports.__i;

const hostile = ["toString", "constructor", "__proto__", "valueOf", "hasOwnProperty", "nav.nope"];
let hOk = 0;
for (const loc of T.LOCALES) for (const k of hostile) if (translate(loc, k) === k) hOk++;
assert("12 hostile keys return the key", hOk === 12, `${hOk}/12`);

const vc = [
  [{ language: "{language}" }, "Switch language to {language}"],
  [{ language: "{{x}}" }, "Switch language to {{x}}"],
  [{ language: "$&" }, "Switch language to $&"],
  [{ language: "$1" }, "Switch language to $1"],
  [{ language: null }, "Switch language to "],
  [{ language: undefined }, "Switch language to "],
  [undefined, "Switch language to {language}"],
];
let vOk = 0;
for (const [vars, want] of vc) {
  const got = vars === undefined ? translate("en", "language.switchTo") : translate("en", "language.switchTo", vars);
  if (got === want) vOk++; else console.log(`  VARS got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);
}
assert("vars contract 7/7", vOk === 7, `${vOk}/7`);

T.setMemory("hi");
const p1 = [["en", "en"], ["hi", "hi"], ["fr", "hi"], [null, "hi"], ["", "hi"], ["EN", "hi"], ["__proto__", "hi"]];
let pOk = 0;
for (const [stored, want] of p1) { storage.value = stored; if (T.readStoredLocale() === want) pOk++; }
storage.throwGet = true;
const threw = T.readStoredLocale();
storage.throwGet = false;
assert("P1 7 stored values + throwing getItem", pOk === 7 && threw === "hi", `p1=${pOk}/7 throw->${threw}`);

listeners.length = 0;
let cb = 0;
const off = T.subscribeLocale(() => cb++);
const added = listeners.length;
const st = listeners.find((l) => l.type === "storage")?.fn;
const cu = listeners.find((l) => l.type === T.LOCALE_CHANGED_EVENT)?.fn;
st?.({ key: "other" }); const c1 = cb;
st?.({ key: T.STORAGE_KEY }); const c2 = cb;
cu?.(); const c3 = cb;
off();
assert("listener 2 / other 0 / own 1 / custom 2 / cleanup 0",
  added === 2 && c1 === 0 && c2 === 1 && c3 === 2 && listeners.length === 0,
  `add=${added} ${c1}/${c2}/${c3} left=${listeners.length}`);

function setLoc(cur, next) {
  T.setMemory(cur); storage.writes = []; storage.dispatch = 0;
  T.makeSetLocale(cur)(next);
  return { w: storage.writes.length, d: storage.dispatch, m: T.getMemory(), kv: storage.writes[0] };
}
const s1 = setLoc("en", "hi"), s2 = setLoc("hi", "hi"), s3 = setLoc("en", "fr"), s4 = setLoc("en", "en");
assert("setLocale A1-A4",
  s1.w === 1 && s1.d === 1 && s1.m === "hi" && s1.kv?.[0] === T.STORAGE_KEY &&
  s2.w === 0 && s2.d === 0 && s3.w === 0 && s3.d === 0 && s3.m === "en" && s4.w === 0 && s4.d === 0,
  `A1=${s1.w}/${s1.d}/${s1.m} A2=${s2.w}/${s2.d} A3=${s3.w}/${s3.d} A4=${s4.w}/${s4.d}`);

// 404 (another lane split app/not-found.tsx into server not-found.tsx + client not-found-body.tsx)
let nfPath = "app/not-found.tsx";
try { readFileSync("app/not-found-body.tsx"); nfPath = "app/not-found-body.tsx"; } catch {}
const nf = readFileSync(nfPath, "utf8");
let hard = 0;
for (const line of nf.split("\n")) {
  const m = />([^<>{}]+)</.exec(line);
  if (m && /[A-Za-z]{3,}/.test(m[1])) hard++;
}
assert("404 3 t() / 0 hardcoded", (nf.match(/\bt\(/g) || []).length === 3 && hard === 0, `t=${(nf.match(/\bt\(/g) || []).length} hard=${hard}`);

// 2x2 switcher replica
let cells = 0, oneActive = 0, target = 0;
for (const loc of T.LOCALES) {
  if (T.LOCALES.filter((c) => c === loc).length === 1) oneActive++;
  for (const code of T.LOCALES) {
    cells++;
    if (translate(loc, "language.switchTo", { language: LOCALE_LABELS[code] }).includes(LOCALE_LABELS[code])) target++;
  }
}
assert("2x2 replica 4 cells / 1 active / labels name target", cells === 4 && oneActive === 2 && target === 4, `${cells}/${oneActive}/${target}`);

// ---------- new key (baseline change) ----------
const skipEn = translate("en", "a11y.skipToContent");
const skipHi = translate("hi", "a11y.skipToContent");
assert("a11y.skipToContent EN/HI non-empty + distinct",
  skipEn === "Skip to main content" && skipHi === "मुख्य सामग्री पर जाएं" && skipEn !== skipHi,
  `EN="${skipEn}" HI="${skipHi}"`);

// ---------- clinic namespace (v80) ----------
const clinicKeys = en.filter((k) => k.startsWith("clinic."));
assert("clinic.* = 186 keys EN + 186 HI (batch1 20 + batch2 105 + batch3 11 + P3+shared 51)", clinicKeys.length === 186 && hi.filter((k) => k.startsWith("clinic.")).length === 186, `EN=${clinicKeys.length} HI=${hi.filter((k) => k.startsWith("clinic.")).length}`);
const VI_CHAR = /[\u00C0-\u1EF9]/;
const DEV = /[\u0900-\u097F]/;
let cEmpty = 0, cSame = 0, cViInEn = 0, cNoDev = 0, cPh = 0;
for (const k of clinicKeys) {
  const a = translate("en", k), b = translate("hi", k);
  if (!a || !b || a === k || b === k) cEmpty++;
  if (a === b) cSame++;
  if (VI_CHAR.test(a)) cViInEn++;
  if (!DEV.test(b)) cNoDev++;
  if (/\{\w+\}/.test(a) || /\{\w+\}/.test(b)) cPh++;
}
assert("clinic keys: non-empty, EN/HI distinct, no VI in EN, HI uses Devanagari", cEmpty === 0 && cSame === 0 && cViInEn === 0 && cNoDev === 0, `empty=${cEmpty} same=${cSame} viInEn=${cViInEn} noDev=${cNoDev}`);
assert("clinic keys: 50 placeholder keys (17 + 33 P3/shared)", cPh === 50 && /\{\w+\}/.test(enV.get("clinic.resultsCount") ?? ""), `keysWithPlaceholder=${cPh}`);
const mapSample = [["clinic.loading3d", "Loading 3D map…", "3D नक्शा लोड हो रहा है…"], ["clinic.detailDoctor", "In charge", "प्रभारी"], ["clinic.showAllRooms", "View all rooms", "सभी कक्ष देखें"]];
let mOk = 0;
for (const [k, a, b] of mapSample) if (translate("en", k) === a && translate("hi", k) === b) mOk++;
assert("clinic mapping spot-check 3/3 exact", mOk === 3, `${mOk}/3`);

// ---------- clinic batch2 P1 (v83, 20 keys) ----------
const CLINIC_B2 = {
  "clinic.skipRoomList": "Skip to room list",
  "clinic.home": "Home",
  "clinic.pageTitle2d": "2D Clinic Map — Floor 1",
  "clinic.zoneLabel": "Zone:",
  "clinic.categoryLabel": "Group:",
  "clinic.openNow": "Open now",
  "clinic.closed": "Not accepting patients",
  "clinic.zoomIn": "Zoom in map",
  "clinic.zoomOut": "Zoom out map",
  "clinic.homeView": "View full map",
  "clinic.fullscreenEnter": "Open fullscreen map",
  "clinic.hintOverview": "Drag to rotate · Scroll to zoom · 1/2 to switch mode · Home for full view",
  "clinic.hintWalk": "Walk: W A S D to move · Q/E to turn · Esc for overview · Home for full view",
  "clinic.hint2d": "Tap a room to view · Pinch or scroll to zoom · Arrow keys move, Enter selects a room when the map is focused",
  "clinic.journeyTitle": "Standard visit path",
  "clinic.journeyCta": "Walk the journey",
  "clinic.legendTitle": "Area legend",
  "clinic.resultsCount": "{n} matching rooms",
  "clinic.opdQueue": "OPD queue",
  "clinic.registerNow": "Register now",
};
const b2Keys = Object.keys(CLINIC_B2);
let b2Present = 0, b2EnExact = 0, b2Empty = 0, b2Same = 0, b2Vi = 0, b2NoDev = 0, b2PhBad = 0, b2PhKeys = 0;
for (const k of b2Keys) {
  if (enV.has(k) && hiV.has(k)) b2Present++;
  const a = enV.get(k) ?? "", b = hiV.get(k) ?? "";
  if (a === CLINIC_B2[k]) b2EnExact++;
  if (!a || !b) b2Empty++;
  if (a === b) b2Same++;
  if (VI_CHAR.test(a)) b2Vi++;
  if (!DEV.test(b)) b2NoDev++;
  if (ph(a) !== ph(b)) b2PhBad++;
  if (/\{\w+\}/.test(a)) b2PhKeys++;
}
assert("clinic batch2 P1: 20/20 present, EN exact, HI valid, 1 placeholder ({n} resultsCount)",
  b2Keys.length === 20 && b2Present === 20 && b2EnExact === 20 && b2Empty === 0 && b2Same === 0 &&
  b2Vi === 0 && b2NoDev === 0 && b2PhBad === 0 && b2PhKeys === 1 &&
  ph(CLINIC_B2["clinic.resultsCount"]) === "n",
  `present=${b2Present}/20 enExact=${b2EnExact}/20 empty=${b2Empty} same=${b2Same} vi=${b2Vi} noDev=${b2NoDev} phBad=${b2PhBad} phKeys=${b2PhKeys}`);

// ---------- clinic batch2 P2 first 20 (v84) ----------
const CLINIC_P2_FIRST20 = {
  "clinic.searchShortcutTitle": "Press / to search rooms",
  "clinic.fullscreenExit": "Exit fullscreen",
  "clinic.fullscreenExitTitle": "Exit fullscreen (Esc)",
  "clinic.fullscreenEnterTitle": "Open fullscreen map (f, Esc to exit)",
  "clinic.homeViewTitle": "View full map (0)",
  "clinic.zoomInTitle": "Zoom in map (+)",
  "clinic.zoomOutTitle": "Zoom out map (-)",
  "clinic.zoomAtMax": "Maximum zoom reached",
  "clinic.zoomAtMin": "Minimum zoom reached",
  "clinic.zoomControls": "Zoom controls",
  "clinic.modeGroup": "3D map view modes",
  "clinic.map3dLabel": "3D map, floor 1",
  "clinic.map2dLabel": "2D floor plan, floor 1",
  "clinic.detailPanelLabel": "Room details and room list",
  "clinic.roomFunction": "Function room",
  "clinic.waitingSim": "Waiting (illustrative)",
  "clinic.noWaitingPerson": "No one waiting",
  "clinic.noQueue": "No queue",
  "clinic.queueBusy": "Long queue",
  "clinic.journeyNextTitle": "Continue the journey",
};
const p2Keys = Object.keys(CLINIC_P2_FIRST20);
let p2Present = 0, p2EnExact = 0, p2Empty = 0, p2Same = 0, p2Vi = 0, p2NoDev = 0, p2Ph = 0;
for (const k of p2Keys) {
  if (enV.has(k) && hiV.has(k)) p2Present++;
  const a = enV.get(k) ?? "", b = hiV.get(k) ?? "";
  if (a === CLINIC_P2_FIRST20[k]) p2EnExact++;
  if (!a || !b) p2Empty++;
  if (a === b) p2Same++;
  if (VI_CHAR.test(a)) p2Vi++;
  if (!DEV.test(b)) p2NoDev++;
  if (/\{\w+\}/.test(a) || /\{\w+\}/.test(b)) p2Ph++;
}
assert("clinic batch2 P2 first 20: 20/20 present, EN exact, HI valid, 0 placeholder",
  p2Keys.length === 20 && p2Present === 20 && p2EnExact === 20 && p2Empty === 0 && p2Same === 0 &&
  p2Vi === 0 && p2NoDev === 0 && p2Ph === 0,
  `present=${p2Present}/20 enExact=${p2EnExact}/20 empty=${p2Empty} same=${p2Same} vi=${p2Vi} noDev=${p2NoDev} ph=${p2Ph}`);

// ---------- clinic batch2 P2 next 20 (v85) ----------
const CLINIC_P2_NEXT20 = {
  "clinic.journeyFirstStep": "First step",
  "clinic.journeyLastStep": "Last step",
  "clinic.journeyFirstStepLabel": "This is the first step of the journey",
  "clinic.journeyLastStepLabel": "This is the last step of the journey",
  "clinic.journeyPrevLabel": "← Previous:",
  "clinic.journeyNextLabel": "Next:",
  "clinic.pickerPrev": "Previous",
  "clinic.nearestRooms": "Nearest rooms",
  "clinic.relatedRooms": "Related rooms",
  "clinic.bookAhead": "Book ahead",
  "clinic.routeFromGate": "Directions from main gate",
  "clinic.routeFromAmbulance": "Directions from ambulance bay",
  "clinic.hideRoute": "Hide route",
  "clinic.copyLink": "Copy link",
  "clinic.linkCopied": "Link copied",
  "clinic.pickerSelect": "Choose room",
  "clinic.pickerGroup": "Choose a room with the keyboard",
  "clinic.pickerCurrent": "Go to selected room",
  "clinic.dragToWalk": "Drag to walk",
  "clinic.viewAll": "View all",
};
const p2bKeys = Object.keys(CLINIC_P2_NEXT20);
let p2bPresent = 0, p2bEnExact = 0, p2bEmpty = 0, p2bSame = 0, p2bVi = 0, p2bNoDev = 0, p2bPh = 0;
for (const k of p2bKeys) {
  if (enV.has(k) && hiV.has(k)) p2bPresent++;
  const a = enV.get(k) ?? "", b = hiV.get(k) ?? "";
  if (a === CLINIC_P2_NEXT20[k]) p2bEnExact++;
  if (!a || !b) p2bEmpty++;
  if (a === b) p2bSame++;
  if (VI_CHAR.test(a)) p2bVi++;
  if (!DEV.test(b)) p2bNoDev++;
  if (/\{\w+\}/.test(a) || /\{\w+\}/.test(b)) p2bPh++;
}
assert("clinic batch2 P2 next 20: 20/20 present, EN exact, HI valid, 0 placeholder",
  p2bKeys.length === 20 && p2bPresent === 20 && p2bEnExact === 20 && p2bEmpty === 0 && p2bSame === 0 &&
  p2bVi === 0 && p2bNoDev === 0 && p2bPh === 0,
  `present=${p2bPresent}/20 enExact=${p2bEnExact}/20 empty=${p2bEmpty} same=${p2bSame} vi=${p2bVi} noDev=${p2bNoDev} ph=${p2bPh}`);

// ---------- admin.*/doctor.* w1 (v82, 32 keys) ----------
const OPS_W1 = {
  "admin.subtitle": "Operations & Analytics Console",
  "admin.flowNominal": "Hospital Flow Nominal",
  "admin.flowChecking": "Checking hospital flow…",
  "admin.exportToday": "⬇ Export today (CSV)",
  "admin.doctorConsole": "Doctor Console →",
  "admin.title": "Hospital Operations Overview",
  "admin.errorBackendHint": "Ensure the backend server is running at {API_BASE_URL}.",
  "admin.errorConnect": "Unable to connect to hospital analytics service.",
  "admin.errorExport": "CSV export failed. Please try again.",
  "admin.loadingAnalytics": "Loading hospital analytics…",
  "admin.manageOpd": "Manage OPD →",
  "admin.openConsole": "Open Console →",
  "doctor.errorMetaTimeout": "Could not load departments and doctors: the request timed out.",
  "doctor.errorAvailabilityUnconfirmed": "Availability status could not be confirmed. Refreshing queue...",
  "doctor.errorAvailability": "Failed to update doctor availability.",
  "doctor.errorAvailabilityUnreachable": "Failed to update doctor availability. Backend unreachable.",
  "doctor.errorRefresh": "Could not refresh the queue. Showing last loaded patients.",
  "doctor.errorCallNext": "Could not call the next patient.",
  "doctor.errorCallNextUnreachable": "Failed to call next patient. Backend unreachable.",
  "doctor.errorUpdateStatus": "Failed to update status to {action}.",
  "doctor.subtitle": "Staff & Doctor Portal",
  "doctor.doctorAvailable": "Doctor Available",
  "doctor.doctorOnBreak": "Doctor On Break",
  "doctor.selectDepartment": "Select Department:",
  "doctor.closeBanner": "Close",
  "doctor.btnStartConsult": "▶ Patient Entered — Start Consultation",
  "doctor.btnComplete": "✓ Complete Consultation & Free Room",
  "doctor.btnSkip": "⏭ Skip Patient (No Show)",
  "doctor.btnCalling": "Calling Patient...",
  "doctor.btnCallNext": "📢 Call Next Patient",
  "doctor.btnCallNow": "Call Now",
  "doctor.btnRequeue": "Requeue",
};
const opsKeys = Object.keys(OPS_W1);
let oPresent = 0, oEnExact = 0, oEmpty = 0, oSame = 0, oVi = 0, oNoDev = 0, oPhBad = 0, oPhKeys = 0;
for (const k of opsKeys) {
  if (enV.has(k) && hiV.has(k)) oPresent++;
  const a = enV.get(k) ?? "", b = hiV.get(k) ?? "";
  if (a === OPS_W1[k]) oEnExact++;
  if (!a || !b) oEmpty++;
  if (a === b) oSame++;
  if (VI_CHAR.test(a)) oVi++;
  if (!DEV.test(b)) oNoDev++;
  if (ph(a) !== ph(b)) oPhBad++;
  if (/\{\w+\}/.test(a)) oPhKeys++;
}
assert("admin/doctor w1 keys present EN+HI (32/32)", opsKeys.length === 32 && oPresent === 32, `${oPresent}/32`);
assert("admin/doctor w1 EN exact == Ops table (32/32)", oEnExact === 32, `${oEnExact}/32`);
assert("admin/doctor w1 HI: non-empty, not equal EN, Devanagari, no VI in EN, placeholder parity",
  oEmpty === 0 && oSame === 0 && oVi === 0 && oNoDev === 0 && oPhBad === 0,
  `empty=${oEmpty} same=${oSame} viInEn=${oVi} noDev=${oNoDev} phBad=${oPhBad}`);
assert("admin/doctor w1 adds exactly 2 placeholder keys (API_BASE_URL, action)", oPhKeys === 2, `phKeys=${oPhKeys}`);
const reuseOk = ["common.refresh", "common.refreshing", "common.retry", "login.signOut"].every((k) => enV.has(k) && hiV.has(k));
assert("4 reuse keys still present EN+HI (common.refresh/refreshing/retry, login.signOut)", reuseOk);

// ---------- admin/doctor batch 2 next 30 (v86) ----------
const ADMIN_DOC_W2 = {
  "admin.alertBottlenecks": "{n} Bottleneck Alert(s)",
  "doctor.priorityEmergency": "🚨 Emergency",
  "doctor.priorityElderly": "👴 Elderly",
  "doctor.priorityPregnant": "🤰 Pregnant",
  "doctor.priorityFollowUp": "🔄 Follow-up",
  "doctor.priorityRegular": "Regular",
  "doctor.statWaiting": "Waiting Patients",
  "doctor.statWaitingHint": "In line for {dept}",
  "doctor.statPriority": "Priority Cases",
  "doctor.statPriorityHint": "Emergency / Special care",
  "admin.autoRefreshLast": "Auto-refreshing • Last: {time}",
  "admin.description": "Live patient queues, department workloads, physician capacity, and operational bottleneck detection.",
  "admin.todayLiveFlow": "📅 Today's Live Flow",
  "admin.statTotalIntake": "Total Intake",
  "admin.statTotalIntakeHint": "Registered today",
  "admin.statWaiting": "Waiting in Queue",
  "admin.statAvgWait": "~{n}m avg wait",
  "admin.statConsulting": "Consulting Now",
  "admin.statConsultingHint": "In doctor rooms",
  "admin.statCompleted": "Completed Visits",
  "admin.statCompletedHint": "Finished care",
  "admin.statPriority": "Priority / Special",
  "admin.statPriorityHint": "Emergency / Elderly",
  "admin.statPhysicians": "Physicians Active",
  "admin.statPhysiciansHint": "On duty",
  "admin.bottleneckTitle": "Operational Bottleneck Engine & Resource Suggestions",
  "admin.bottleneckDesc": "Automated operational recommendations based on active queue loads, doctor presence, and wait velocity.",
  "admin.bottleneckBadge": "Rule-Based Intelligence",
  "admin.queueLoad": "{dept} — {load_level} Queue Load",
  "admin.waitingHint": "{n} waiting (~{m}m)",
};
const EN_BOTH = new Set([
  "doctor.priorityEmergency", "doctor.priorityElderly", "doctor.priorityPregnant",
  "doctor.priorityFollowUp", "doctor.priorityRegular", "doctor.statPriority",
  "doctor.statPriorityHint", "admin.statPriorityHint",
]);
const w2Keys = Object.keys(ADMIN_DOC_W2);
let w2Present = 0, w2EnExact = 0, w2Empty = 0, w2Vi = 0, w2PhBad = 0, w2PhKeys = 0;
let tOk = 0, tSame = 0, tNoDev = 0, enBothOk = 0;
for (const k of w2Keys) {
  if (enV.has(k) && hiV.has(k)) w2Present++;
  const a = enV.get(k) ?? "", b = hiV.get(k) ?? "";
  if (a === ADMIN_DOC_W2[k]) w2EnExact++;
  if (!a || !b) w2Empty++;
  if (VI_CHAR.test(a)) w2Vi++;
  if (ph(a) !== ph(b)) w2PhBad++;
  if (/\{\w+\}/.test(a)) w2PhKeys++;
  if (EN_BOTH.has(k)) { if (a === b) enBothOk++; }
  else { if (a === b) tSame++; if (!DEV.test(b)) tNoDev++; if (b !== k && DEV.test(b)) tOk++; }
}
assert("admin/doctor w2 30: 30/30 present, EN exact, placeholder parity",
  w2Keys.length === 30 && w2Present === 30 && w2EnExact === 30 && w2Empty === 0 && w2Vi === 0 && w2PhBad === 0,
  `present=${w2Present}/30 enExact=${w2EnExact}/30 empty=${w2Empty} vi=${w2Vi} phBad=${w2PhBad}`);
assert("admin/doctor w2 30: translated HI valid (22 keys); 8 clinical/English-both kept EN==HI",
  tOk === 22 && tSame === 0 && tNoDev === 0 && enBothOk === 8,
  `translatedOk=${tOk}/22 same=${tSame} noDev=${tNoDev} enBoth=${enBothOk}/8`);
assert("admin/doctor w2 30 adds 6 placeholder keys ({n}, {dept}, {time}, {dept}+{load_level}, {n}+{m})",
  w2PhKeys === 6, `phKeys=${w2PhKeys}`);
const newPhKeys = ["admin.alertBottlenecks", "doctor.statWaitingHint", "admin.autoRefreshLast", "admin.statAvgWait", "admin.queueLoad", "admin.waitingHint"];
let newPhOk = 0;
for (const k of newPhKeys) if (newPhKeys.includes(k) && /\{\w+\}/.test(enV.get(k) ?? "")) newPhOk++;
assert("new placeholder keys 6/6 have placeholder in EN", newPhOk === 6, `${newPhOk}/6`);

// ---------- admin batch 2 lô 3 (v87, 30 keys) ----------
const ADMIN_DOC_W3 = {
  "admin.allNominal": "All OPDs are operating within normal queue capacities. No bottlenecks detected. Average wait times are optimal.",
  "admin.loadingDeptLoadsHint": "Loading department loads — bottleneck analysis will appear once live data arrives.",
  "admin.flowChartTitle": "Hourly Patient Arrival Velocity vs Capacity",
  "admin.flowChartDesc": "Patient registrations across OPD hours compared against peak handling capacity.",
  "admin.opdHours": "OPD Hours (08:00 - 17:00)",
  "admin.seriesPatientIntake": "Patient Intake",
  "admin.seriesCapacity": "Handling Capacity",
  "admin.loadingFlow": "Loading flow data...",
  "admin.priorityChartTitle": "Intake Priority Breakdown",
  "admin.priorityChartDesc": "Emergency vs regular hospital intake distribution.",
  "admin.noPriorityData": "No priority data",
  "admin.workloadChartTitle": "Department Workload Comparison",
  "admin.workloadChartDesc": "Active waiting queues versus completed consultations per OPD department.",
  "admin.loadingWorkload": "Loading department comparison...",
  "admin.matrixTitle": "Live Department Queue Matrix & Doctor Availability",
  "admin.matrixDesc": "Granular metrics for each outpatient department, current serving tokens, and status.",
  "admin.colDoctor": "Attending Doctor",
  "admin.colRoom": "Room",
  "admin.colWaiting": "Waiting",
  "admin.colNowServing": "Now Serving",
  "admin.colEstWait": "Est. Wait",
  "admin.colLoadLevel": "Load Level",
  "admin.colAction": "Action",
  "admin.loadingDeptLoads": "Loading department loads…",
  "admin.noDeptLoads": "No department load data yet.",
  "admin.onBreakBadge": "Break",
  "admin.unitPatients": "patients",
  "admin.noWait": "No wait",
  "admin.histTitle": "Historical Hospital Dataset",
  "admin.histDesc": "Imported completed visits, weekly service load and the staff roster. Reported separately from today's live queue.",
};
const W3_EN_BOTH = new Set(["admin.priorityChartDesc"]);
const w3Keys = Object.keys(ADMIN_DOC_W3);
let w3Present = 0, w3EnExact = 0, w3Empty = 0, w3Vi = 0, w3PhBad = 0, w3PhKeys = 0;
let w3Tok = 0, w3Same = 0, w3NoDev = 0, w3EnBothOk = 0;
for (const k of w3Keys) {
  if (enV.has(k) && hiV.has(k)) w3Present++;
  const a = enV.get(k) ?? "", b = hiV.get(k) ?? "";
  if (a === ADMIN_DOC_W3[k]) w3EnExact++;
  if (!a || !b) w3Empty++;
  if (VI_CHAR.test(a)) w3Vi++;
  if (ph(a) !== ph(b)) w3PhBad++;
  if (/\{\w+\}/.test(a)) w3PhKeys++;
  if (W3_EN_BOTH.has(k)) { if (a === b) w3EnBothOk++; }
  else { if (a === b) w3Same++; if (!DEV.test(b)) w3NoDev++; if (b !== k && DEV.test(b)) w3Tok++; }
}
assert("admin w2 lô3 30: 30/30 present, EN exact, placeholder parity",
  w3Keys.length === 30 && w3Present === 30 && w3EnExact === 30 && w3Empty === 0 && w3Vi === 0 && w3PhBad === 0,
  `present=${w3Present}/30 enExact=${w3EnExact}/30 empty=${w3Empty} vi=${w3Vi} phBad=${w3PhBad}`);
assert("admin w2 lô3 30: translated HI valid (29 keys); 1 clinical English-both kept EN==HI",
  w3Tok === 29 && w3Same === 0 && w3NoDev === 0 && w3EnBothOk === 1,
  `translatedOk=${w3Tok}/29 same=${w3Same} noDev=${w3NoDev} enBoth=${w3EnBothOk}/1`);
assert("admin w2 lô3 30 adds 0 placeholder keys (stays 24 keys/26 sites)",
  w3PhKeys === 0, `phKeys=${w3PhKeys}`);

// ---------- clinic batch2 P2 remaining 45 (v88) ----------
import { readFileSync as _rfs } from "node:fs";
const batch2 = _rfs("../HANDOFF_SWARM_RESET_2026-12-16/CLINIC_KEYS_BATCH2.md", "utf8");
const p2sec = batch2.split("## 3. Bảng đầy đủ P2")[1].split("## 4.")[0];
const p2rows = p2sec.split("\n").filter((l) => l.startsWith("| `clinic")).map((l) => l.split("|").slice(1, -1).map((x) => x.trim()));
const remain = p2rows.slice(40, 86).filter((r) => !["clinic.2dWaitSimLower", "clinic.shortWait"].includes(r[0].replace(/`/g, "")));
let rPresent = 0, rEnExact = 0, rHiExact = 0, rEmpty = 0, rSame = 0, rNoDev = 0, rPhBad = 0, rPhKeys = 0;
for (const r of remain) {
  const k = r[0].replace(/`/g, ""), wantEn = r[2], wantHi = r[3];
  if (enV.has(k) && hiV.has(k)) rPresent++;
  const a = enV.get(k) ?? "", b = hiV.get(k) ?? "";
  if (a === wantEn) rEnExact++;
  if (b === wantHi) rHiExact++;
  if (!a || !b) rEmpty++;
  if (a === b) rSame++;
  if (!DEV.test(b)) rNoDev++;
  if (ph(a) !== ph(b)) rPhBad++;
  if (/\{\w+\}/.test(a)) rPhKeys++;
}
assert("clinic P2 remaining 44 (45 minus deleted shortWait): 44/44 present, EN exact, HI exact == report table, placeholder parity",
  remain.length === 44 && rPresent === 44 && rEnExact === 44 && rHiExact === 44 && rEmpty === 0 && rSame === 0 && rNoDev === 0 && rPhBad === 0,
  `n=${remain.length} present=${rPresent}/44 enExact=${rEnExact}/44 hiExact=${rHiExact}/44 empty=${rEmpty} same=${rSame} noDev=${rNoDev} phBad=${rPhBad}`);
assert("clinic P2 remaining 44 adds 10 placeholder keys (total clinic placeholder 11)",
  rPhKeys === 10, `phKeys=${rPhKeys}`);
assert("duplicate clinic.2dWaitSimLower NOT added; clinic.waitingSim exists instead",
  !enV.has("clinic.2dWaitSimLower") && !hiV.has("clinic.2dWaitSimLower") && enV.has("clinic.waitingSim"),
  `dupPresent=${enV.has("clinic.2dWaitSimLower")}`);

// ---------- admin batch 2 lô 4 (v89, 30 keys) ----------
const ADMIN_DOC_W4 = {
  "admin.histBadge": "Demo import",
  "admin.histVisits": "Historical Visits",
  "admin.histVisitsHint": "{weeks} weeks · {services} services",
  "admin.histAvgStay": "Avg. Length of Stay",
  "admin.histAvgStayHint": "Arrival to departure",
  "admin.histSatisfaction": "Avg. Patient Satisfaction",
  "admin.histSatisfactionHint": "Across imported visits",
  "admin.histStaff": "Staff Roster",
  "admin.histStaffHint": "{shifts} weekly shifts imported",
  "admin.demandChartTitle": "Weekly Demand vs Admissions",
  "admin.demandChartDesc": "Summed across the four services for all 52 imported weeks.",
  "admin.seriesRequested": "Patients Requested",
  "admin.seriesAdmitted": "Patients Admitted",
  "admin.seriesRefused": "Patients Refused",
  "admin.servicePerfTitle": "Service Performance",
  "admin.servicePerfDesc": "Visits, stay length, satisfaction and roster attendance per service.",
  "admin.colService": "Service",
  "admin.colVisits": "Visits",
  "admin.colAvgStay": "Avg Stay",
  "admin.colSatisfaction": "Satisfaction",
  "admin.colStaff": "Staff",
  "admin.colAttendance": "Attendance",
  "admin.noServices": "No historical services imported.",
  "admin.serviceEmergency": "Emergency",
  "admin.serviceSurgery": "Surgery",
  "admin.serviceGeneralMedicine": "General Medicine Ward",
  "admin.serviceIcu": "Intensive Care Unit",
  "admin.rosterTitle": "Roster Attendance",
  "admin.rosterDesc": "Highest attendance across the imported 52-week schedule.",
  "admin.noAttendance": "No staff attendance imported.",
};
const W4_EN_BOTH = new Set(["admin.serviceEmergency", "admin.serviceSurgery", "admin.serviceGeneralMedicine", "admin.serviceIcu"]);
const w4Keys = Object.keys(ADMIN_DOC_W4);
let w4Present = 0, w4EnExact = 0, w4Empty = 0, w4Vi = 0, w4PhBad = 0, w4PhKeys = 0;
let w4Tok = 0, w4Same = 0, w4NoDev = 0, w4EnBothOk = 0;
for (const k of w4Keys) {
  if (enV.has(k) && hiV.has(k)) w4Present++;
  const a = enV.get(k) ?? "", b = hiV.get(k) ?? "";
  if (a === ADMIN_DOC_W4[k]) w4EnExact++;
  if (!a || !b) w4Empty++;
  if (VI_CHAR.test(a)) w4Vi++;
  if (ph(a) !== ph(b)) w4PhBad++;
  if (/\{\w+\}/.test(a)) w4PhKeys++;
  if (W4_EN_BOTH.has(k)) { if (a === b) w4EnBothOk++; }
  else { if (a === b) w4Same++; if (!DEV.test(b)) w4NoDev++; if (b !== k && DEV.test(b)) w4Tok++; }
}
assert("admin w2 lô4 30: 30/30 present, EN exact, placeholder parity",
  w4Keys.length === 30 && w4Present === 30 && w4EnExact === 30 && w4Empty === 0 && w4Vi === 0 && w4PhBad === 0,
  `present=${w4Present}/30 enExact=${w4EnExact}/30 empty=${w4Empty} vi=${w4Vi} phBad=${w4PhBad}`);
assert("admin w2 lô4 30: translated HI valid (26 keys); 4 service labels English-both kept EN==HI",
  w4Tok === 26 && w4Same === 0 && w4NoDev === 0 && w4EnBothOk === 4,
  `translatedOk=${w4Tok}/26 same=${w4Same} noDev=${w4NoDev} enBoth=${w4EnBothOk}/4`);
assert("admin w2 lô4 30 adds 2 placeholder keys ({weeks}+{services}, {shifts})",
  w4PhKeys === 2, `phKeys=${w4PhKeys}`);
assert("new placeholder keys 2/2 have placeholder in EN",
  ["admin.histVisitsHint", "admin.histStaffHint"].every((k) => /\{\w+\}/.test(enV.get(k) ?? "")));

// ---------- admin/doctor batch 2 lô 5 (v90, 30 keys) ----------
const ADMIN_DOC_W5 = {
  "admin.qualityTitle": "Import Quality Report",
  "admin.qualitySummary": "Read {rows} schedule rows; {accepted} matched to the roster and {rejected} rejected because {n} names are not on it. {n} matched names had conflicting role/service values, resolved in the roster's favour.",
  "admin.qualityMissing": "The importer did not leave a quality report for this dataset.",
  "admin.qualitySeeded": "{n} dataset visits were also seeded as today's waiting tokens so the live screens stay populated. Historical rows never affect today's counters.",
  "admin.histEmpty": "No historical dataset imported yet. Run {code} inside {dir} to load the CSVs.",
  "doctor.fallbackDoctor": "Attending Specialist",
  "doctor.fallbackRoom": "OPD Room",
  "doctor.availabilitySet": "{name} status set to {status}. Public OPD updated!",
  "doctor.statusAvailable": "Available",
  "doctor.statusOnBreak": "On Break",
  "doctor.announceCalling": "Calling the next patient.",
  "doctor.noWaiting": "No patients currently waiting in this department.",
  "doctor.msgCalled": "Token #{n} ({name}) has been called to {room}.",
  "doctor.confirmSkip": "Skip this patient (no-show)?",
  "doctor.confirmComplete": "Mark consultation completed?",
  "doctor.msgConsultStarted": "Consultation started with",
  "doctor.msgCompleted": "Consultation finished for",
  "doctor.msgSkipped": "Marked as skipped for",
  "doctor.msgCalledSpecific": "Called specific patient",
  "doctor.msgRequeued": "Returned to the waiting queue:",
  "doctor.msgTokenResult": "{label} Token #{n} ({name}).",
  "doctor.liveRefreshed": "Live (Refreshed {time})",
  "doctor.statServing": "Currently Serving",
  "doctor.none": "None",
  "doctor.waitingToCall": "Waiting to call",
  "doctor.statTreated": "Treated Today",
  "doctor.statTreatedHint": "Completed visits",
  "doctor.activeConsultation": "Active Consultation",
  "doctor.currentlyInRoom": "Currently In Room",
  "doctor.tokenNumber": "Token Number",
};
const w5Keys = Object.keys(ADMIN_DOC_W5);
let w5Present = 0, w5EnExact = 0, w5Empty = 0, w5Vi = 0, w5PhBad = 0, w5PhKeys = 0;
let w5Tok = 0, w5Same = 0, w5NoDev = 0;
for (const k of w5Keys) {
  if (enV.has(k) && hiV.has(k)) w5Present++;
  const a = enV.get(k) ?? "", b = hiV.get(k) ?? "";
  if (a === ADMIN_DOC_W5[k]) w5EnExact++;
  if (!a || !b) w5Empty++;
  if (VI_CHAR.test(a)) w5Vi++;
  if (ph(a) !== ph(b)) w5PhBad++;
  if (/\{\w+\}/.test(a)) w5PhKeys++;
  if (a === b) w5Same++;
  if (!DEV.test(b)) w5NoDev++;
  if (b !== k && DEV.test(b)) w5Tok++;
}
assert("admin/doctor w2 lô5 30: 30/30 present, EN exact, placeholder parity",
  w5Keys.length === 30 && w5Present === 30 && w5EnExact === 30 && w5Empty === 0 && w5Vi === 0 && w5PhBad === 0,
  `present=${w5Present}/30 enExact=${w5EnExact}/30 empty=${w5Empty} vi=${w5Vi} phBad=${w5PhBad}`);
assert("admin/doctor w2 lô5 30: all 30 translated HI valid (Devanagari, distinct from EN)",
  w5Tok === 30 && w5Same === 0 && w5NoDev === 0,
  `translatedOk=${w5Tok}/30 same=${w5Same} noDev=${w5NoDev}`);
assert("admin/doctor w2 lô5 30 adds 7 placeholder keys (total 43)", w5PhKeys === 7, `phKeys=${w5PhKeys}`);
assert("new placeholder keys 7/7 have placeholder in EN",
  ["admin.qualitySummary", "admin.qualitySeeded", "admin.histEmpty", "doctor.availabilitySet", "doctor.msgCalled", "doctor.msgTokenResult", "doctor.liveRefreshed"].every((k) => /\{\w+\}/.test(enV.get(k) ?? "")));

// ---------- admin/doctor batch 2 lô 6 (v91, final 18 doctor + 4 common) ----------
const ADMIN_DOC_W6 = {
  "doctor.ageMobile": "Age: {age} • Mobile: +91 {phone}",
  "doctor.symptomsLabel": "Reason For Visit / Reported Symptoms",
  "doctor.noSymptoms": "No specific symptoms reported during registration.",
  "doctor.roomEmptyTitle": "Consultation Room Empty",
  "doctor.roomEmptyDesc": "No patient is currently called. Click below to call the next eligible patient according to priority.",
  "doctor.dispatchTitle": "Priority Dispatch",
  "doctor.dispatchDesc": "Auto-selects Emergency → Elderly → Pregnant → Follow-up → Regular",
  "doctor.waitingCount": "{n} waiting",
  "doctor.tabWaiting": "Waiting Queue ({n})",
  "doctor.tabResolved": "Resolved Today ({n})",
  "doctor.loadingQueue": "Loading queue records...",
  "doctor.queueClearTitle": "Queue is Clear",
  "doctor.queueClearDesc": "There are no patients waiting in {dept}.",
  "doctor.tokenPrefix": "Token #{n}",
  "doctor.ageShort": "({age}y)",
  "doctor.noTreated": "No patients treated yet today.",
  "doctor.historyMeta": "Phone: +91 {phone} • Priority: {priority}",
  "doctor.requeueTitle": "Return this patient to the waiting queue",
};
const W6_EN_BOTH = new Set(["doctor.dispatchTitle", "doctor.dispatchDesc"]);
const w6Keys = Object.keys(ADMIN_DOC_W6);
let w6Present = 0, w6EnExact = 0, w6Empty = 0, w6Vi = 0, w6PhBad = 0, w6PhKeys = 0;
let w6Tok = 0, w6Same = 0, w6NoDev = 0, w6EnBothOk = 0;
for (const k of w6Keys) {
  if (enV.has(k) && hiV.has(k)) w6Present++;
  const a = enV.get(k) ?? "", b = hiV.get(k) ?? "";
  if (a === ADMIN_DOC_W6[k]) w6EnExact++;
  if (!a || !b) w6Empty++;
  if (VI_CHAR.test(a)) w6Vi++;
  if (ph(a) !== ph(b)) w6PhBad++;
  if (/\{\w+\}/.test(a)) w6PhKeys++;
  if (W6_EN_BOTH.has(k)) { if (a === b) w6EnBothOk++; }
  else { if (a === b) w6Same++; if (!DEV.test(b)) w6NoDev++; if (b !== k && DEV.test(b)) w6Tok++; }
}
assert("admin/doctor w2 lô6 18: 18/18 present, EN exact, placeholder parity",
  w6Keys.length === 18 && w6Present === 18 && w6EnExact === 18 && w6Empty === 0 && w6Vi === 0 && w6PhBad === 0,
  `present=${w6Present}/18 enExact=${w6EnExact}/18 empty=${w6Empty} vi=${w6Vi} phBad=${w6PhBad}`);
assert("admin/doctor w2 lô6 18: translated HI valid (16 keys); 2 priority-dispatch English-both kept EN==HI",
  w6Tok === 16 && w6Same === 0 && w6NoDev === 0 && w6EnBothOk === 2,
  `translatedOk=${w6Tok}/16 same=${w6Same} noDev=${w6NoDev} enBoth=${w6EnBothOk}/2`);
assert("admin/doctor w2 lô6 18 adds 8 placeholder keys (total 51)", w6PhKeys === 8, `phKeys=${w6PhKeys}`);
const COMMON_W6 = {
  "common.publicView": "Public View ↗",
  "common.retrying": "Retrying…",
  "common.loadingEllipsis": "Loading…",
  "common.department": "Department",
};
let c6En = 0, c6HiDev = 0, c6Same = 0;
for (const [k, v] of Object.entries(COMMON_W6)) {
  if (enV.get(k) === v) c6En++;
  const b = hiV.get(k) ?? "";
  if (DEV.test(b) && b !== v) c6HiDev++; else c6Same++;
}
assert("common 4 keys (publicView/retrying/loadingEllipsis/department) present EN exact + HI Devanagari",
  c6En === 4 && c6HiDev === 4 && c6Same === 0, `en=${c6En}/4 hiDev=${c6HiDev}/4`);

// ---------- completeness: all 174 report-proposed admin/doctor/common keys ----------
const opsRep = _rfs("../HANDOFF_SWARM_RESET_2026-12-16/I18N_VONG62_TRICH_REPORT.md", "utf8");
const opsTbl = opsRep.split("## 1. Bảng trích đầy đủ")[1].split("## 3.")[0];
const proposed = new Set();
for (const line of opsTbl.split("\n")) {
  if (!line.startsWith("| admin") && !line.startsWith("| doctor")) continue;
  const cols = line.split("|").slice(1, -1).map((x) => x.trim());
  const k = (cols[4] ?? "").replace(/`/g, "");
  if (k.startsWith("admin.") || k.startsWith("doctor.")) proposed.add(k);
}
for (const k of Object.keys(COMMON_W6)) proposed.add(k);
let missingProps = [...proposed].filter((k) => !enV.has(k) || !hiV.has(k));
assert("completeness: all 174 report-proposed admin/doctor/common keys present EN+HI (170 admin/doctor + 4 common)",
  proposed.size === 174 && missingProps.length === 0,
  `proposed=${proposed.size} missing=${missingProps.length} ${missingProps.slice(0, 5).join(",")}`);

// ---------- clinic batch3 P1+P2 (v93, 11 unique keys; 4 cross-doc dedup) ----------
const CLINIC_B3 = {
  "clinic.headerMetaShort": "{rooms} rooms · {open} open",
  "clinic.2dWaitingInline": "~{n} waiting (illustrative)",
  "clinic.walkDistance": "~{meters} m · ~{minutes} min",
  "clinic.routeSummary": "From {origin} to {code}: ~{meters} m · ~{minutes} min walk",
  "clinic.viewing": "Viewing",
  "clinic.allLabel": "All",
  "clinic.allZones": "All zones",
  "clinic.allCategories": "All groups",
  "clinic.waitInline": "· wait ~{mins} min",
  "clinic.pickerNext": "Next",
  "clinic.waitPanelLineBusy": "~{n} people · long wait expected ~{mins} min",
};
const b3Keys = Object.keys(CLINIC_B3);
let b3Present = 0, b3EnExact = 0, b3Empty = 0, b3Same = 0, b3NoDev = 0, b3PhBad = 0, b3PhKeys = 0;
for (const k of b3Keys) {
  if (enV.has(k) && hiV.has(k)) b3Present++;
  const a = enV.get(k) ?? "", b = hiV.get(k) ?? "";
  if (a === CLINIC_B3[k]) b3EnExact++;
  if (!a || !b) b3Empty++;
  if (a === b) b3Same++;
  if (!DEV.test(b)) b3NoDev++;
  if (ph(a) !== ph(b)) b3PhBad++;
  if (/\{\w+\}/.test(a)) b3PhKeys++;
}
assert("clinic batch3 P1+P2 11: 11/11 present, EN exact, HI valid, placeholder parity",
  b3Keys.length === 11 && b3Present === 11 && b3EnExact === 11 && b3Empty === 0 && b3Same === 0 && b3NoDev === 0 && b3PhBad === 0,
  `present=${b3Present}/11 enExact=${b3EnExact}/11 empty=${b3Empty} same=${b3Same} noDev=${b3NoDev} phBad=${b3PhBad}`);
assert("clinic batch3 P1+P2 adds 6 placeholder keys (total clinic 17)", b3PhKeys === 6, `phKeys=${b3PhKeys}`);
assert("cross-doc dedup: aliases not added (headerMeta2dShort, nearestItemDistance, viewingBadge); canonical keys present",
  !enV.has("clinic.headerMeta2dShort") && !enV.has("clinic.nearestItemDistance") && !enV.has("clinic.viewingBadge") &&
  enV.has("clinic.headerMetaShort") && enV.has("clinic.walkDistance") && enV.has("clinic.routeSummary") && enV.has("clinic.viewing"));

// ---------- clinic batch3 P3 + shared 8 (v94, 51 new unique keys after v97 deleted 3) ----------
const CLINIC_B3P3 = {
  "clinic.filterQuery": "Keyword “{q}”",
  "clinic.openOnlySr": "Show only open rooms ({n} rooms)",
  "clinic.kbHelp2d": "Keyboard: focus the map, arrow keys move, plus/minus zoom, 0 or Home for full view, f for fullscreen, / or Ctrl+K to search rooms. Double-click or double-tap to zoom at the pointer. Tab to a room then press Enter or Space to view details. The room list below can also select rooms with the keyboard.",
  "clinic.map2dDesc": "2D floor plan of hospital floor 1 with {n} rooms. Use arrow keys to move, plus/minus to zoom, Enter to select a room.",
  "clinic.pointsAria": "Point A: {a} · Point B: {b}",
  "clinic.journeySectionAria": "Journey: {title}",
  "clinic.journeyProgress": "Step {n}/{total} · Current:",
  "clinic.journeyPrevAria": "Go back to the previous journey step {title}: {code} — {name}",
  "clinic.journeyNextAria": "Go to the next journey step {title}: {code} — {name}",
  "clinic.nearestRoomsAria": "Rooms nearest to {code}",
  "clinic.relatedRoomsAria": "Rooms related to {code}",
  "clinic.viewRelatedAria": "View related room {code} — {name}",
  "clinic.routeStepsAria": "Steps from {from} to {to}",
  "clinic.filterZoneActive": "Zone: {zone}",
  "clinic.filterCategoryActive": "Group: {category}",
  "clinic.announceWalkMode": "Walk mode. Use W A S D or the buttons to move, Q E to turn, Esc for Overview. Viewing {code} — {name}.",
  "clinic.announceOverviewMode": "Overview mode.",
  "clinic.announceRoute": "From {origin} to {code}, about {meters} metres, roughly {minutes} minutes on foot.",
  "clinic.announceSelected": "Selected {code} — {name}. {status}.",
  "clinic.announceJourneyStart": "Journey started: {title}. {n} steps, about {meters} metres total.",
  "clinic.journeyNavAria": "Standard visit journey",
  "clinic.journeyStepsAria": "Steps: {title}",
  "clinic.journeyStepAria": "Step {n}: {role} — {code} {name}",
  "clinic.viewportAria": "3D viewport, floor 1.",
  "clinic.modeAriaWalk": "Walk mode: use W A S D or the on-screen buttons to move, Q E to turn, Esc for overview.",
  "clinic.modeAriaOverview": "Overview mode: drag to rotate, scroll to zoom, arrow keys to move the view.",
  "clinic.sceneDesc3d": "This is a 3D map of hospital floor 1 with {n} rooms. When the view is focused, the keyboard controls the camera (W A S D, Q E, 1/2, Home, Esc). If the browser does not support WebGL, use the room list and details panel below to select and view rooms.",
  "clinic.kbHelpWalk": "Keyboard: focus the map frame, W A S D or arrow keys to walk along the view direction, Q E or drag to turn, Esc or 1 for overview, Home for full view. The room list below can still select rooms. Tab to the Choose room cluster below the map: left/right arrows or the Previous/Next buttons change to adjacent rooms in the list, and the Go to selected room button flies to the current room then returns focus to the map frame.",
  "clinic.kbHelpOverview": "Keyboard: focus the map frame, arrow keys move the view, plus/minus zoom, Q E rotate the view, 0 or Home for full view, 1 for overview, 2 for walk mode, f for fullscreen. Note that arrow keys only move the view while the map frame is focused; when Tab reaches the Choose room cluster below the map, left/right arrows change to adjacent rooms in the list and the Go to selected room button flies to the current room. The room list below can also select rooms with the keyboard.",
  "clinic.pickerPrevAria": "Previous room: {code} — {name}",
  "clinic.pickerPrevTitle": "Previous room (left arrow while this cluster is focused)",
  "clinic.pickerCurrentAria": "Choose a room from the list, currently viewing {code} — {name}",
  "clinic.pickerNextAria": "Next room: {code} — {name}",
  "clinic.pickerNextTitle": "Next room (right arrow while this cluster is focused)",
  "clinic.pickerFlyTitle": "Fly to the selected room, then use W A S D / arrow keys to control the camera",
  "clinic.pickerHint": "Left/right arrows change to the adjacent room in the list · Home/End jump to the first/last room · Enter flies to the current room. When the map frame is focused, arrow keys still control the camera as before.",
  "clinic.roomAriaBusy": "{code} — {name}, {status}, about {n} people waiting (illustrative figures), estimated long wait ~{mins} min",
  "clinic.roomAriaWait": "{code} — {name}, {status}, about {n} people waiting (illustrative figures), estimated wait ~{mins} min",
  "clinic.roomAriaNoQueue": "{code} — {name}, {status}, no queue",
  "clinic.filterOptionSr": "{label} ({n} rooms)",
  "clinic.viewNearestAria": "View {code} — {name}, about {meters} m away, about {minutes} min walk",
  "clinic.announceViewing": "Viewing {code} — {name}.",
  "clinic.pickerFlyAria": "Fly to the current room {code} — {name} and return focus to the 3D map frame",
  "clinic.statusOpenWaiting": "Open now · ~{n} waiting",
  "clinic.statusOpenWaitingSim": "Open now · ~{n} waiting (illustrative)",
  "clinic.statusOpenEmpty": "Open now · no one waiting",
  "clinic.sortOptionRelevance": "Most relevant",
  "clinic.sortOptionCode": "Room code A-Z",
  "clinic.sortOptionWaitAsc": "Shortest wait first",
  "clinic.sortOptionWaitDesc": "Longest wait first",
  "clinic.sortOptionQueueDesc": "Most people waiting"
};
const CLINIC_B3P3_HI = {
  "clinic.filterQuery": "कीवर्ड “{q}”",
  "clinic.openOnlySr": "केवल खुले कक्ष दिखाएँ ({n} कक्ष)",
  "clinic.kbHelp2d": "कीबोर्ड: नक्शा चुनें, तीर कुंजियाँ हिलाती हैं, प्लस/माइनस ज़ूम, 0 या Home पूरा दृश्य, f फ़ुलस्क्रीन, / या Ctrl+K से कक्ष खोजें। पॉइंटर पर ज़ूम के लिए डबल-क्लिक या डबल-टैप करें। किसी कक्ष तक Tab करें और विवरण के लिए Enter या Space दबाएँ। नीचे की कक्ष सूची से भी कीबोर्ड द्वारा कक्ष चुने जा सकते हैं।",
  "clinic.map2dDesc": "अस्पताल की तल 1 का 2D तल योजना, जिसमें {n} कक्ष हैं। हिलने के लिए तीर कुंजियाँ, ज़ूम के लिए प्लस/माइनस, कक्ष चुनने के लिए Enter उपयोग करें।",
  "clinic.pointsAria": "बिंदु A: {a} · बिंदु B: {b}",
  "clinic.journeySectionAria": "यात्रा: {title}",
  "clinic.journeyProgress": "चरण {n}/{total} · वर्तमान:",
  "clinic.journeyPrevAria": "यात्रा के पिछले चरण {title} पर लौटें: {code} — {name}",
  "clinic.journeyNextAria": "यात्रा के अगले चरण {title} पर जाएँ: {code} — {name}",
  "clinic.nearestRoomsAria": "{code} के निकटतम कक्ष",
  "clinic.relatedRoomsAria": "{code} से संबंधित कक्ष",
  "clinic.viewRelatedAria": "संबंधित कक्ष {code} — {name} देखें",
  "clinic.routeStepsAria": "{from} से {to} तक के चरण",
  "clinic.filterZoneActive": "क्षेत्र: {zone}",
  "clinic.filterCategoryActive": "समूह: {category}",
  "clinic.announceWalkMode": "वॉक मोड। चलने के लिए W A S D या बटन, मुड़ने के लिए Q E, अवलोकन के लिए Esc। {code} — {name} देख रहे हैं।",
  "clinic.announceOverviewMode": "अवलोकन मोड।",
  "clinic.announceRoute": "{origin} से {code} तक लगभग {meters} मीटर, पैदल लगभग {minutes} मिनट।",
  "clinic.announceSelected": "{code} — {name} चुना गया। {status}।",
  "clinic.announceJourneyStart": "यात्रा शुरू: {title}। {n} चरण, कुल लगभग {meters} मीटर।",
  "clinic.journeyNavAria": "मानक जाँच यात्रा",
  "clinic.journeyStepsAria": "चरण: {title}",
  "clinic.journeyStepAria": "चरण {n}: {role} — {code} {name}",
  "clinic.viewportAria": "3D दृश्य क्षेत्र, तल 1.",
  "clinic.modeAriaWalk": "वॉक मोड: चलने के लिए W A S D या स्क्रीन बटन, मुड़ने के लिए Q E, अवलोकन के लिए Esc।",
  "clinic.modeAriaOverview": "अवलोकन मोड: घुमाने के लिए खींचें, ज़ूम के लिए स्क्रॉल करें, दृश्य घुमाने के लिए तीर कुंजियाँ।",
  "clinic.sceneDesc3d": "यह अस्पताल की तल 1 का 3D नक्शा है, जिसमें {n} कक्ष हैं। दृश्य चयनित होने पर कीबोर्ड कैमरा नियंत्रित करता है (W A S D, Q E, 1/2, Home, Esc)। यदि ब्राउज़र WebGL समर्थित नहीं है, तो कक्ष चुनने और देखने के लिए नीचे की कक्ष सूची और विवरण पैनल उपयोग करें।",
  "clinic.kbHelpWalk": "कीबोर्ड: नक्शा फ़्रेम चुनें, दृश्य दिशा में चलने के लिए W A S D या तीर कुंजियाँ, मुड़ने के लिए Q E या खींचें, अवलोकन के लिए Esc या 1, पूरा दृश्य Home। नीचे की कक्ष सूची से भी कक्ष चुने जा सकते हैं। नक्शे के नीचे कक्ष चुनें समूह तक Tab करें: बाएँ/दाएँ तीर या पिछला/अगला बटन सूची में निकटवर्ती कक्ष बदलते हैं, चयनित कक्ष बटन वर्तमान कक्ष पर उड़कर फ़ोकस नक्शा फ़्रेम पर लौटाता है।",
  "clinic.kbHelpOverview": "कीबोर्ड: नक्शा फ़्रेम चुनें, तीर कुंजियाँ दृश्य हिलाती हैं, प्लस/माइनस ज़ूम, Q E दृश्य घुमाते हैं, 0 या Home पूरा दृश्य, 1 अवलोकन, 2 वॉक मोड, f फ़ुलस्क्रीन। ध्यान रखें कि तीर कुंजियाँ केवल तब दृश्य हिलाती हैं जब नक्शा फ़्रेम चयनित हो; Tab से नक्शे के नीचे कक्ष चुनें समूह पर पहुँचने पर बाएँ/दाएँ तीर सूची में निकटवर्ती कक्ष बदलते हैं और चयनित कक्ष बटन वर्तमान कक्ष पर उड़ता है। नीचे की कक्ष सूची से भी कीबोर्ड द्वारा कक्ष चुने जा सकते हैं।",
  "clinic.pickerPrevAria": "पिछला कक्ष: {code} — {name}",
  "clinic.pickerPrevTitle": "पिछला कक्ष (यह समूह चयनित होने पर बायाँ तीर)",
  "clinic.pickerCurrentAria": "सूची से कक्ष चुनें, वर्तमान में {code} — {name} देख रहे हैं",
  "clinic.pickerNextAria": "अगला कक्ष: {code} — {name}",
  "clinic.pickerNextTitle": "अगला कक्ष (यह समूह चयनित होने पर दायाँ तीर)",
  "clinic.pickerFlyTitle": "चयनित कक्ष पर उड़ें, फिर कैमरा नियंत्रित करने के लिए W A S D / तीर कुंजियाँ उपयोग करें",
  "clinic.pickerHint": "बाएँ/दाएँ तीर सूची में निकटवर्ती कक्ष बदलते हैं · Home/End पहले/अंतिम कक्ष पर ले जाते हैं · Enter वर्तमान कक्ष पर उड़ता है। नक्शा फ़्रेम चयनित होने पर तीर कुंजियाँ पहले की तरह कैमरा नियंत्रित करती हैं।",
  "clinic.roomAriaBusy": "{code} — {name}, {status}, लगभग {n} लोग प्रतीक्षा में (उदाहरणात्मक), अनुमानित लंबी प्रतीक्षा ~{mins} मिनट",
  "clinic.roomAriaWait": "{code} — {name}, {status}, लगभग {n} लोग प्रतीक्षा में (उदाहरणात्मक), अनुमानित प्रतीक्षा ~{mins} मिनट",
  "clinic.roomAriaNoQueue": "{code} — {name}, {status}, कोई कतार नहीं",
  "clinic.filterOptionSr": "{label} ({n} कक्ष)",
  "clinic.viewNearestAria": "{code} — {name} देखें, लगभग {meters} मीटर दूर, पैदल लगभग {minutes} मिनट",
  "clinic.announceViewing": "{code} — {name} देख रहे हैं।",
  "clinic.pickerFlyAria": "वर्तमान कक्ष {code} — {name} पर उड़ें और फ़ोकस 3D नक्शा फ़्रेम पर लौटाएँ",
  "clinic.statusOpenWaiting": "अभी खुला · ~{n} प्रतीक्षा में",
  "clinic.statusOpenWaitingSim": "अभी खुला · ~{n} प्रतीक्षा में (उदाहरणात्मक)",
  "clinic.statusOpenEmpty": "अभी खुला · कोई प्रतीक्षा में नहीं",
  "clinic.sortOptionRelevance": "सबसे प्रासंगिक",
  "clinic.sortOptionCode": "कक्ष कोड A-Z",
  "clinic.sortOptionWaitAsc": "सबसे कम प्रतीक्षा पहले",
  "clinic.sortOptionWaitDesc": "सबसे लंबी प्रतीक्षा पहले",
  "clinic.sortOptionQueueDesc": "सबसे अधिक लोग प्रतीक्षा में"
};
const b3p3Keys = Object.keys(CLINIC_B3P3);
let b3p3Present = 0, b3p3EnExact = 0, b3p3HiExact = 0, b3p3Empty = 0, b3p3Same = 0, b3p3NoDev = 0, b3p3PhBad = 0, b3p3PhKeys = 0;
for (const k of b3p3Keys) {
  if (enV.has(k) && hiV.has(k)) b3p3Present++;
  const a = enV.get(k) ?? "", b = hiV.get(k) ?? "";
  if (a === CLINIC_B3P3[k]) b3p3EnExact++;
  if (b === CLINIC_B3P3_HI[k]) b3p3HiExact++;
  if (!a || !b) b3p3Empty++;
  if (a === b) b3p3Same++;
  if (!DEV.test(b)) b3p3NoDev++;
  if (ph(a) !== ph(b)) b3p3PhBad++;
  if (/\{\w+\}/.test(a)) b3p3PhKeys++;
}
assert("clinic batch3 P3+shared 51: 51/51 present, EN exact, HI exact, placeholder parity",
  b3p3Keys.length === 51 && b3p3Present === 51 && b3p3EnExact === 51 && b3p3HiExact === 51 && b3p3Empty === 0 && b3p3Same === 0 && b3p3NoDev === 0 && b3p3PhBad === 0,
  `present=${b3p3Present}/51 enExact=${b3p3EnExact}/51 hiExact=${b3p3HiExact}/51 empty=${b3p3Empty} same=${b3p3Same} noDev=${b3p3NoDev} phBad=${b3p3PhBad}`);
assert("clinic batch3 P3+shared 51 adds 33 placeholder keys (total clinic 50)", b3p3PhKeys === 33, `phKeys=${b3p3PhKeys}`);
assert("dedup: filterOpenOnly not added (existing clinic.onlyOpen); filterChipAria alias of filterOptionSr; statusOpenNoQueue not added",
  !enV.has("clinic.filterOpenOnly") && enV.has("clinic.onlyOpen") &&
  !enV.has("clinic.filterChipAria") && enV.has("clinic.filterOptionSr") &&
  !enV.has("clinic.statusOpenNoQueue") && enV.has("clinic.statusOpenEmpty"));
assert("DM fixed 8 keys EN exact (statusOpenWaiting/Sim/Empty + sortOption*)",
  enV.get("clinic.statusOpenWaiting") === "Open now · ~{n} waiting" &&
  enV.get("clinic.statusOpenWaitingSim") === "Open now · ~{n} waiting (illustrative)" &&
  enV.get("clinic.statusOpenEmpty") === "Open now · no one waiting" &&
  enV.get("clinic.sortOptionRelevance") === "Most relevant" &&
  enV.get("clinic.sortOptionCode") === "Room code A-Z" &&
  enV.get("clinic.sortOptionWaitAsc") === "Shortest wait first" &&
  enV.get("clinic.sortOptionWaitDesc") === "Longest wait first" &&
  enV.get("clinic.sortOptionQueueDesc") === "Most people waiting");

// ---------- cancel terminology (v77) ----------
const leaveEn = translate("en", "queue.leave");
const leaveHi = translate("hi", "queue.leave");
const yesEn = translate("en", "queue.yesLeave");
const yesHi = translate("hi", "queue.yesLeave");
assert("queue.leave/yesLeave EN+HI = cancel terminology",
  leaveEn === "Cancel token" && leaveHi === "टोकन रद्द करें" &&
  yesEn === "Yes, cancel token" && yesHi === "हाँ, टोकन रद्द करें",
  `leave=${leaveEn}/${leaveHi} yes=${yesEn}/${yesHi}`);

// ---------- string matrix 310 keys x 2 locales x 2 modes = 1240 ----------
let matrixCalls = 0, violations = 0;
for (const key of en) {
  const vars = {};
  for (const ph of (enV.get(key) ?? "").matchAll(/\{(\w+)\}/g)) vars[ph[1]] = "X";
  for (const loc of ["en", "hi"]) {
    for (const mode of [0, 1]) {
      matrixCalls++;
      const out = mode === 0 ? translate(loc, key) : translate(loc, key, vars);
      if (typeof out !== "string" || out.length === 0 || out.includes("undefined")) {
        violations++;
        if (violations <= 5) console.log(`  MATRIX VIOLATION ${loc}/${key}/mode${mode}: ${JSON.stringify(out)}`);
      }
    }
  }
}
assert(`string matrix ${en.length}x2x2 = ${en.length * 4} calls, 0 violations`,
  matrixCalls === en.length * 4 && violations === 0, `calls=${matrixCalls} violations=${violations}`);

// ---------- switcher (a)-(d) ----------
const switcher = readFileSync("components/LanguageSwitcher.tsx", "utf8");
const motionReduce = (switcher.match(/motion-reduce:transition-none/g) || []).length;
const baseTransition = /className=\{`[^`]*\btransition\b/.test(switcher);
assert("(a) motion-reduce exactly 1 + base transition kept", motionReduce === 1 && baseTransition, `${motionReduce}/${baseTransition}`);
assert("(b) ring = outline 2px + offset 2px",
  /focus-visible:outline-2/.test(switcher) && /focus-visible:outline-offset-2/.test(switcher));
assert("(c) aria-label names the target via LOCALE_LABELS[code]",
  /aria-label=\{t\("language\.switchTo",\s*\{\s*language: LOCALE_LABELS\[code\]/.test(switcher.replace(/\n/g, " ")));
const lum = (hex) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const outlineClass = /focus-visible:outline-(?!\d|offset\b)([a-z0-9-]+)/.exec(switcher)?.[1];
const globalsCss = readFileSync("app/globals.css", "utf8");
const tokenFocus = /--color-focus:\s*(#[0-9a-fA-F]{6})\s*;/.exec(globalsCss)?.[1];
const shade = /^blue-(\d+)$/.exec(outlineClass)?.[1];
const HEX = { 600: "#2563eb", 700: "#1d4ed8" };
const ringHex = outlineClass === "focus" ? tokenFocus : (shade ? HEX[shade] : null);
const cr = ringHex ? ratio(ringHex, "#ffffff") : 0;
assert("(d) ring contrast >= 3:1 (outline token or blue shade)", cr >= 3, `${outlineClass}=${ringHex} ${cr.toFixed(2)}:1`);

// ---------- new routes P1 batches (v98) ----------
let p1Present = 0, p1EnExact = 0, p1HiExact = 0, p1Empty = 0, p1Same = 0, p1NoDev = 0, p1PhBad = 0, p1SameLang = 0;
for (const k of P1_KEYS) {
  const a = enV.get(k) ?? "", b = hiV.get(k) ?? "";
  if (enV.has(k) && hiV.has(k)) p1Present++;
  if (a === NEWROUTES_P1_EN[k]) p1EnExact++;
  if (b === NEWROUTES_P1_HI[k]) p1HiExact++;
  if (!a || !b) p1Empty++;
  if (a === b) p1Same++;
  if (!DEV.test(b)) p1NoDev++;
  if (ph(a) !== ph(b)) p1PhBad++;
  if (VI_CHAR.test(a)) p1SameLang++;
}
assert(`new routes P1 prefix ${P1_MAX}: present EN+HI ${P1_MAX}/${P1_MAX}, EN exact, HI exact, no empty/same/VI-in-EN/Devanagari, placeholder parity`,
  p1Present === P1_MAX && p1EnExact === P1_MAX && p1HiExact === P1_MAX && p1Empty === 0 && p1Same === 0 && p1NoDev === 0 && p1SameLang === 0 && p1PhBad === 0,
  `present=${p1Present}/${P1_MAX} enExact=${p1EnExact}/${P1_MAX} hiExact=${p1HiExact}/${P1_MAX} empty=${p1Empty} same=${p1Same} noDev=${p1NoDev} viInEn=${p1SameLang} phBad=${p1PhBad}`);
const p1FuturePresent = P1_FUTURE.filter((k) => enV.has(k) || hiV.has(k));
assert(`${P1_FUTURE.length} future P1 keys not added yet`, p1FuturePresent.length === 0, p1FuturePresent.join(", "));
assert(`P1 prefix ${P1_MAX} adds ${P1_PH} placeholder keys (total ${90 + P1_PH})`,
  withPh.size === 90 + P1_PH && P1_PH === P1_KEYS.filter((k) => /\{\w+\}/.test(NEWROUTES_P1_EN[k])).length,
  `withPh=${withPh.size} expected=${90 + P1_PH} p1Ph=${P1_PH}`);

// ---------- report ----------
const started = Date.now();
let bad = 0;
for (const r of results) {
  if (!r.ok) bad++;
  console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name}${r.detail ? "  " + r.detail : ""}`);
}
console.log(`\nEXIT:${bad ? 1 : 0}  failures=${bad}  assertions=${results.length}`);
process.exit(bad ? 1 : 0);
