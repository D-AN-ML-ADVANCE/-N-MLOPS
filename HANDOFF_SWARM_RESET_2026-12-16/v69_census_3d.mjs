#!/usr/bin/env node
// 3D lane v69 — READ-ONLY census of remaining hard-coded Vietnamese CHROME
// strings in frontend/app/clinic-2d/Clinic3DClient.tsx. Writes nothing.
// Checks: occurrence totals (AST, comments excluded, escapes decoded),
// data-vs-chrome split, pending BATCH2 P3 keys, NEW keys, no dict overlap,
// EN/HI placeholder parity of the NEW proposals, dict integrity.
import ts from "./../frontend/node_modules/typescript/lib/typescript.js";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const FILE = "frontend/app/clinic-2d/Clinic3DClient.tsx";
const MD = "HANDOFF_SWARM_RESET_2026-12-16/CLINIC_KEYS_BATCH2.md";
const I18N = "frontend/lib/i18n.tsx";
const src = readFileSync(FILE, "utf8");
const sf = ts.createSourceFile(FILE, src, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TSX);

const VI = /[\u00C0-\u1EF9]/;
const hasVi = (s) => VI.test(s) && /[A-Za-zÀ-ỹ]/.test(s);
function decode(raw) {
  return raw.replace(/\\(u\{[0-9a-fA-F]+\}|u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|n|r|t|b|f|v|0|\\)/g, (m, e) => {
    if (e[0] === "u") return String.fromCodePoint(parseInt(e[1] === "{" ? e.slice(2, -1) : e.slice(1), 16));
    if (e[0] === "x") return String.fromCharCode(parseInt(e.slice(1), 16));
    return ({ n: "\n", r: "\r", t: "\t", b: "\b", f: "\f", v: "\v", "0": "\0", "\\": "\\" })[e] ?? m;
  });
}
const lineOf = (n) => sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1;
const occ = [];
function ctxOf(node) {
  let p = node.parent;
  while (p) {
    if (ts.isJsxAttribute(p)) return `attr:${p.name.getText(sf)}`;
    if (ts.isCallExpression(p)) return `call:${p.expression.getText(sf)}`;
    if (ts.isPropertyAssignment(p)) return `prop:${p.name.getText(sf)}`;
    if (ts.isVariableDeclaration(p)) return `var:${p.name.getText(sf)}`;
    if (ts.isJsxExpression(p)) { p = p.parent; continue; }
    if (ts.isJsxElement(p) || ts.isJsxFragment(p) || ts.isJsxSelfClosingElement(p)) break;
    p = p.parent;
  }
  return ts.isJsxText(node) ? "jsx-text" : "expr";
}
function visit(node) {
  if (ts.isJsxText(node)) {
    const v = node.getText(sf).replace(/\s+/g, " ").trim();
    if (v && hasVi(v)) occ.push({ line: lineOf(node), kind: "jsx-text", ctx: ctxOf(node), value: v });
  }
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    const v = decode(node.text);
    if (hasVi(v)) occ.push({ line: lineOf(node), kind: "string", ctx: ctxOf(node), value: v });
  }
  if (ts.isTemplateExpression(node)) {
    const head = decode(node.head.text);
    if (hasVi(head)) occ.push({ line: lineOf(node), kind: "chunk", ctx: ctxOf(node), value: head });
    for (const span of node.templateSpans) {
      const t = decode(span.literal.text);
      if (hasVi(t)) occ.push({ line: lineOf(span.literal), kind: "chunk", ctx: ctxOf(node), value: t });
    }
  }
  ts.forEachChild(node, visit);
}
visit(sf);
const seen = new Set();
const rows = occ.filter((o) => { const k = `${o.line}|${o.ctx}|${o.value}`; if (seen.has(k)) return false; seen.add(k); return true; });

const DATA_LINES = new Set([599, 614, 683, 776, 1015]);
const CHROME_LINES = new Set([270, 271, 272, 273, 319, 321, 330, 331, 413, 551, 608, 623, 635, 680, 688, 698, 787, 792, 833, 834, 854, 855, 865, 875, 876, 883, 884, 885, 891, 971, 1010, 1037, 1041, 1046, 1051, 1060, 1065, 1068, 1077, 1082, 1128, 1130, 1198, 1211]);
const byLine = {};
for (const r of rows) byLine[r.line] = (byLine[r.line] ?? 0) + 1;
const dataOcc = rows.filter((r) => DATA_LINES.has(r.line)).length;
const chromeOcc = rows.filter((r) => CHROME_LINES.has(r.line)).length;
const unclassified = rows.filter((r) => !DATA_LINES.has(r.line) && !CHROME_LINES.has(r.line));

// ASCII-only VN label NOT caught by the diacritic filter ("Sau" button, line 879)
const sauLine = src.split("\n")[878] ?? "";
const hasSau = /^\s*Sau\s*<ChevronRight/.test(sauLine);

// --- dict / proposals ---
const dictSrc = readFileSync(I18N, "utf8");
const dict = new Set([...dictSrc.matchAll(/"clinic\.[A-Za-z0-9_]+"/g)].map((m) => m[0].slice(1, -1)));
const used = new Set([...src.matchAll(/t\("clinic\.[A-Za-z0-9_]+"/g)].map((m) => m[0].slice(3, -1)));
const md = readFileSync(MD, "utf8");
const batch2 = new Set([...md.matchAll(/^\| `(clinic\.[A-Za-z0-9_]+)`/gm)].map((m) => m[1]));
const batch2Pending = [...batch2].filter((k) => !dict.has(k));

// 36 pending BATCH2 keys still backed by a literal site in the 3D file
const PENDING_3D = {
  "clinic.filterQuery": [270], "clinic.filterZoneActive": [271], "clinic.filterCategoryActive": [272], "clinic.filterOpenOnly": [273],
  "clinic.announceWalkMode": [319], "clinic.announceOverviewMode": [321], "clinic.announceRoute": [330], "clinic.announceSelected": [331],
  "clinic.announceJourneyStart": [413], "clinic.openOnlySr": [635], "clinic.journeyNavAria": [680], "clinic.journeyStepsAria": [688],
  "clinic.journeyStepAria": [698], "clinic.viewportAria": [787], "clinic.modeAriaWalk": [787], "clinic.modeAriaOverview": [787],
  "clinic.sceneDesc3d": [792], "clinic.kbHelpWalk": [833], "clinic.kbHelpOverview": [834], "clinic.pickerPrevAria": [854],
  "clinic.pickerPrevTitle": [855], "clinic.pickerCurrentAria": [865], "clinic.pickerNextAria": [875], "clinic.pickerNextTitle": [876],
  "clinic.pickerFlyTitle": [885], "clinic.pickerHint": [891], "clinic.pointsAria": [971], "clinic.journeySectionAria": [1037],
  "clinic.journeyProgress": [1041], "clinic.journeyPrevAria": [1046], "clinic.journeyNextAria": [1051], "clinic.nearestRoomsAria": [1060],
  "clinic.relatedRoomsAria": [1077], "clinic.viewRelatedAria": [1082], "clinic.routeStepsAria": [1130], "clinic.waitAria": [1198],
};
// 12 NEW keys (not in BATCH2, not in dict)
const NEW = [
  { key: "clinic.headerMetaShort", lines: [551], vi: "{rooms} khoa phòng · {open} đang mở", en: "{rooms} rooms · {open} open", hi: "{rooms} कक्ष · {open} खुले", pri: "P1" },
  { key: "clinic.pickerNext", lines: [879], vi: "Sau", en: "Next", hi: "अगला", pri: "P1" },
  { key: "clinic.nearestItemDistance", lines: [1068], vi: "~{meters} m · ~{minutes} phút", en: "~{meters} m · ~{minutes} min", hi: "~{meters} m · ~{minutes} मिनट", pri: "P1" },
  { key: "clinic.routeSummary", lines: [1128], vi: "Từ {origin} đến {code}: ~{meters} m · đi bộ ~{minutes} phút", en: "From {origin} to {code}: ~{meters} m · ~{minutes} min on foot", hi: "{origin} से {code} तक: ~{meters} m · पैदल ~{minutes} मिनट", pri: "P1" },
  { key: "clinic.viewingBadge", lines: [1211], vi: "Đang xem", en: "Viewing", hi: "देख रहे हैं", pri: "P1" },
  { key: "clinic.waitPanelLineBusy", lines: [1010], vi: "~{n} người · dự kiến chờ lâu ~{mins} phút", en: "~{n} people · long wait expected ~{mins} min", hi: "~{n} लोग · लंबी प्रतीक्षा अपेक्षित ~{mins} मिनट", pri: "P2" },
  { key: "clinic.filterChipAria", lines: [608, 623], vi: "{label} ({n} phòng)", en: "{label} ({n} rooms)", hi: "{label} ({n} कक्ष)", pri: "P3" },
  { key: "clinic.announceViewing", lines: [883], vi: "Đang xem {code} — {name}.", en: "Viewing {code} — {name}.", hi: "{code} — {name} देख रहे हैं।", pri: "P3" },
  { key: "clinic.pickerFlyAria", lines: [884], vi: "Bay tới phòng hiện tại {code} — {name} và đưa focus về khung bản đồ 3D", en: "Fly to the current room {code} — {name} and return focus to the 3D map frame", hi: "वर्तमान कक्ष {code} — {name} पर उड़ें और फ़ोकस 3D नक्शा फ़्रेम पर लौटाएँ", pri: "P3" },
  { key: "clinic.viewNearestAria", lines: [1065], vi: "Xem {code} — {name}, cách khoảng {meters} mét, đi bộ khoảng {minutes} phút", en: "View {code} — {name}, about {meters} metres away, roughly {minutes} minutes on foot", hi: "{code} — {name} देखें, लगभग {meters} मीटर दूर, पैदल लगभग {minutes} मिनट", pri: "P3" },
  { key: "clinic.waitAriaBusySuffix", lines: [1198], vi: ", hàng chờ lâu", en: ", long queue", hi: ", लंबी कतार", pri: "P3" },
  { key: "clinic.waitAriaNoQueueSuffix", lines: [1198], vi: ", không có hàng chờ", en: ", no queue", hi: ", कोई कतार नहीं", pri: "P3" },
];

let fail = 0;
const ok = (name, cond, detail = "") => { if (!cond) fail++; console.log(`${cond ? "PASS" : "FAIL"} | ${name}${detail ? " | " + detail : ""}`); };
const ph = (s) => [...s.matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((m) => m[1]).sort().join(",");

ok("hash == 0b8ad7e71c158462", createHash("sha256").update(src).digest("hex").startsWith("0b8ad7e71c158462"), createHash("sha256").update(src).digest("hex").slice(0, 16));
ok("AST occurrences == 87", rows.length === 87, String(rows.length));
ok("data occurrences == 20", dataOcc === 20, String(dataOcc));
ok("chrome occurrences == 67 (+1 ASCII 'Sau' = 68)", chromeOcc === 67 && hasSau, `${chromeOcc}${hasSau ? " +Sau" : ""}`);
ok("no unclassified occurrence", unclassified.length === 0, unclassified.map((u) => `${u.line}:${u.value}`).join(" ; ") || "0");
ok("dict clinic.* == 125", [...dict].length === 125, String([...dict].length));
ok("3D t() keys == 112", used.size === 112, String(used.size));
ok("every used key exists in dict", [...used].every((k) => dict.has(k)));
ok("BATCH2 pending keys == 39 (36 in 3D + 2dWaitSimLower/kbHelp2d/map2dDesc)", batch2Pending.length === 39, String(batch2Pending.length));
ok("all 36 PENDING_3D keys are pending in dict", Object.keys(PENDING_3D).every((k) => !dict.has(k) && batch2.has(k)), `${Object.keys(PENDING_3D).length}`);
ok("all 36 PENDING_3D keys have a chrome literal line", Object.values(PENDING_3D).flat().every((l) => CHROME_LINES.has(l)));
ok("NEW keys count == 12 and none in dict/BATCH2", NEW.length === 12 && NEW.every((n) => !dict.has(n.key) && !batch2.has(n.key)));
ok("NEW keys have no VI diacritics in EN", NEW.every((n) => !hasVi(n.en)));
ok("NEW keys EN != HI", NEW.every((n) => n.en !== n.hi));
ok("NEW keys placeholder parity EN/HI", NEW.every((n) => ph(n.en) === ph(n.hi)), "");
ok("NEW key lines all classified chrome", NEW.flatMap((n) => n.lines).every((l) => l === 879 || CHROME_LINES.has(l)));
ok("NEW P1 count == 5", NEW.filter((n) => n.pri === "P1").length === 5);
const coveredLines = new Set([...Object.values(PENDING_3D).flat(), ...NEW.flatMap((n) => n.lines)].filter((l) => l !== 879));
const uncoveredChrome = [...CHROME_LINES].filter((l) => !coveredLines.has(l));
ok("every chrome literal line covered by PENDING_3D or NEW", uncoveredChrome.length === 0, uncoveredChrome.join(",") || "0");
const extraCovered = [...coveredLines].filter((l) => !CHROME_LINES.has(l));
ok("no PENDING_3D/NEW line outside chrome set", extraCovered.length === 0, extraCovered.join(",") || "0");
console.log(`--- breakdown: pending36=${Object.keys(PENDING_3D).length} new12=${NEW.length} total=${Object.keys(PENDING_3D).length + NEW.length} P1(new)=${NEW.filter((n) => n.pri === "P1").length}`);
console.log(`FAIL=${fail}`);
process.exit(fail ? 1 : 0);
