/**
 * Clinic2D v83 — key consistency between 2D and 3D clients.
 *
 * Same concept must use the same `clinic.*` key in both clients. Reads both
 * sources with the TypeScript AST, extracts every t("clinic.*") call site,
 * and compares the key sets + a concept table.
 *
 * Exemptions (documented, NOT a bug):
 *   clinic.loading3d     2D has no loading state
 *   clinic.modeOverview  2D has no 3D journal mode toggle
 *   clinic.modeWalk      2D has no 3D journal mode toggle
 *   clinic.pageTitle     3D value says "3D Clinic Map — Floor 1"; 2D keeps
 *                        its own literal "Bản đồ phòng khám 2D — Tầng 1"
 *
 * Usage: node clinic2d_v83_consistency.mjs [--2d <path>] [--3d <path>]
 *        [--i18n <path>]
 * Negative controls point --2d / --3d at mutated copies in /tmp.
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..", "frontend");
const ts = require(path.join(root, "node_modules", "typescript"));

const argv = process.argv.slice(2);
const arg = (flag, fallback) => {
  const i = argv.indexOf(flag);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};
const TWO_D = path.resolve(arg("--2d", path.join(root, "app/clinic-2d/Clinic2DClient.tsx")));
const THREE_D = path.resolve(arg("--3d", path.join(root, "app/clinic-2d/Clinic3DClient.tsx")));
const I18N = path.resolve(arg("--i18n", path.join(root, "lib/i18n.tsx")));

const src2 = fs.readFileSync(TWO_D, "utf8");
const src3 = fs.readFileSync(THREE_D, "utf8");
const i18nSrc = fs.readFileSync(I18N, "utf8");

// ---- dictionary values for clinic.* --------------------------------------
const enBlock = i18nSrc.slice(i18nSrc.indexOf("const en = {"), i18nSrc.indexOf("export type TranslationKey"));
const clinicVal = new Map();
for (const m of enBlock.matchAll(/^\s*"(clinic\.[^"]+)":\s*"((?:[^"\\]|\\.)*)"/gm)) {
  clinicVal.set(m[1], JSON.parse(`"${m[2]}"`));
}

// ---- extract t("clinic.*") from a TSX file --------------------------------
function extract(src, file) {
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TSX);
  const out = [];
  const lineOf = (n) => sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1;
  const visit = (node) => {
    if (ts.isCallExpression(node)) {
      const callee = node.expression.getText(sf);
      const a0 = node.arguments[0];
      if (callee === "t" && a0 && (ts.isStringLiteral(a0) || ts.isNoSubstitutionTemplateLiteral(a0))) {
        const key = a0.text;
        if (key.startsWith("clinic.")) out.push({ line: lineOf(node), key });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out;
}
const sites2 = extract(src2, TWO_D);
const sites3 = extract(src3, THREE_D);
const set2 = new Set(sites2.map((s) => s.key));
const set3 = new Set(sites3.map((s) => s.key));
const count = (sites, k) => sites.filter((s) => s.key === k).length;

const EXEMPT = new Map([
  ["clinic.loading3d", "2D has no loading state"],
  ["clinic.modeOverview", "2D has no mode toggle"],
  ["clinic.modeWalk", "2D has no mode toggle"],
  ["clinic.pageTitle", "3D value says 3D; 2D keeps 2D literal"],
  ["clinic.hintOverview", "3D overview-only hint"],
  ["clinic.hintWalk", "3D walk-only hint"],
  ["clinic.journeyTitle", "3D journey banner only"],
  ["clinic.journeyCta", "3D journey banner only"],
  // v88: 3D-only controls (no 2D equivalent UI)
  ["clinic.modeGroup", "3D overview/walk mode toggle only"],
  ["clinic.map3dLabel", "3D map label; 2D uses clinic.map2dLabel"],
  ["clinic.pickerPrev", "3D keyboard room picker only"],
  ["clinic.pickerSelect", "3D keyboard room picker only"],
  ["clinic.pickerGroup", "3D keyboard room picker only"],
  ["clinic.pickerCurrent", "3D keyboard room picker only"],
  ["clinic.dragToWalk", "3D walk mode only"],
  // v89: 3D-only keys live in i18n v88 and adopted by the 3D client
  ["clinic.headerMeta3d", "3D header meta; 2D uses clinic.headerMeta2d"],
  ["clinic.walkTitle", "3D walk mode only"],
  ["clinic.resetRouteLabel", "3D reset-route control only"],
  ["clinic.resetRouteText", "3D reset-route control only"],
  ["clinic.orbitLeft", "3D camera orbit control only"],
  ["clinic.orbitRight", "3D camera orbit control only"],
  ["clinic.turnLeftHold", "3D walk touch control only"],
  ["clinic.turnRightHold", "3D walk touch control only"],
  ["clinic.turnLeftTitle", "3D walk touch control only"],
  ["clinic.turnRightTitle", "3D walk touch control only"],
  ["clinic.turnLeftHoldTitle", "3D walk touch control only"],
  ["clinic.turnRightHoldTitle", "3D walk touch control only"],
  ["clinic.holdForward", "3D walk touch control only"],
  ["clinic.holdBack", "3D walk touch control only"],
  ["clinic.webglError", "3D WebGL fallback only"],
  ["clinic.webglRecovering", "3D WebGL recovery only"],
  ["clinic.journeyRouteError", "3D journey route only"],
  ["clinic.waitBadge", "3D room badge only"],
  // v92: batch3 P3 3D-only keys (3D lane adopted; 2D has no equivalent UI)
  ["clinic.filterZoneActive", "3D active filter announce/a11y only"],
  ["clinic.filterCategoryActive", "3D active filter announce/a11y only"],
  ["clinic.announceWalkMode", "3D walk-mode announcer only"],
  ["clinic.announceOverviewMode", "3D overview-mode announcer only"],
  ["clinic.announceRoute", "3D route announcer only"],
  ["clinic.announceSelected", "3D selection announcer only"],
  ["clinic.announceJourneyStart", "3D journey announcer only"],
  ["clinic.journeyNavAria", "3D journey nav landmark only"],
  ["clinic.journeyStepsAria", "3D journey steps list only"],
  ["clinic.journeyStepAria", "3D journey step item only"],
  ["clinic.viewportAria", "3D viewport only"],
  ["clinic.modeAriaWalk", "3D walk mode only"],
  ["clinic.modeAriaOverview", "3D overview mode only"],
  ["clinic.sceneDesc3d", "3D scene description only"],
  ["clinic.kbHelpWalk", "3D walk help only"],
  ["clinic.kbHelpOverview", "3D overview help only"],
  ["clinic.pickerPrevAria", "3D keyboard room picker only"],
  ["clinic.pickerPrevTitle", "3D keyboard room picker only"],
  ["clinic.pickerCurrentAria", "3D keyboard room picker only"],
  ["clinic.pickerNextAria", "3D keyboard room picker only"],
  ["clinic.pickerNextTitle", "3D keyboard room picker only"],
  ["clinic.pickerNext", "3D keyboard room picker only"],
  ["clinic.announceViewing", "3D fly-to-room announcer only"],
  ["clinic.pickerFlyAria", "3D picker fly button only"],
  ["clinic.pickerFlyTitle", "3D picker fly button only"],
  ["clinic.pickerHint", "3D picker hint only"],
  ["clinic.waitPanelLineBusy", "3D wait panel busy line only"],
]);

// 2D-only keys adopted by 2D; 3D has no equivalent UI (or a different key).
// Pinned strictly: each must be used in 2D, absent from 3D, and in the dict.
const PENDING_3D = new Set([
  "clinic.pageTitle2d", "clinic.hint2d", "clinic.map2dLabel",
  // v89: keys with 2d-specific wording / 2D-only map badges
  "clinic.headerMeta2d", "clinic.longWait",
  "clinic.2dWaitShort", "clinic.2dBadgeOpenShort", "clinic.2dBadgeClosedShort",
  "clinic.2dNoOnline", "clinic.2dReceptionTitle", "clinic.2dReceptionNote", "clinic.2dBookingNotice",
  // v92: batch3 2D-only keys (3D has no 2D filter chips / 2D help / inline wait)
  "clinic.allLabel", "clinic.allZones", "clinic.allCategories",
  "clinic.kbHelp2d", "clinic.map2dDesc", "clinic.2dWaitingInline", "clinic.waitInline",
]);

// concepts that intentionally have NO key in either client (both literal)
const LITERAL_CONCEPTS = [];

// concepts that must share a key
const KEY_CONCEPTS = [
  ["tìm kiếm (nhãn)", "clinic.searchLabel"],
  ["tìm kiếm (placeholder)", "clinic.searchPlaceholder"],
  ["xoá tìm kiếm", "clinic.clearSearch"],
  ["xoá bộ lọc", "clinic.clearFilters"],
  ["lọc khu vực", "clinic.filterZone"],
  ["lọc nhóm", "clinic.filterCategory"],
  ["lọc trạng thái", "clinic.filterOpen"],
  ["chỉ phòng mở", "clinic.onlyOpen"],
  ["xem tất cả phòng", "clinic.showAllRooms"],
  ["sắp xếp", "clinic.listSort"],
  ["vị trí", "clinic.detailLocation"],
  ["giờ khám", "clinic.detailHours"],
  ["ngoài giờ tiếp nhận", "clinic.detailOffHours"],
  ["phụ trách", "clinic.detailDoctor"],
  ["dịch vụ tại phòng", "clinic.detailServices"],
  ["không có phòng khớp", "clinic.listEmpty"],
  // v92: room list heading moved to a key in both clients
  ["danh sách phòng", "clinic.roomListTitle"],
  // v89 batch2 P2 concepts now keyed (same key in both clients)
  ["đăng ký khám", "clinic.registerTitle"],
  ["phòng gần nhất", "clinic.nearestRooms"],
  ["phòng liên quan", "clinic.relatedRooms"],
  ["sao chép liên kết", "clinic.copyLink"],
  ["xem tất cả", "clinic.viewAll"],
];

const results = [];
const ok = (name, pass, detail = "") => results.push({ name, pass: !!pass, detail });

// ---- concept table --------------------------------------------------------
console.log("CONCEPT | 2D KEY | 3D KEY | STATUS");
for (const [name, key] of KEY_CONCEPTS) {
  const k2 = set2.has(key), k3 = set3.has(key);
  const status = k2 && k3 ? "SAME" : "MISMATCH";
  console.log(`${name.padEnd(22)} | ${k2 ? `t(${key})` : "(literal)"} | ${k3 ? `t(${key})` : "(literal)"} | ${status}`);
  ok(`concept ${name}: same key ${key}`, k2 && k3, `2D=${k2} 3D=${k3}`);
}
for (const [name, literal] of LITERAL_CONCEPTS) {
  const in2 = src2.includes(literal), in3 = src3.includes(literal);
  console.log(`${name.padEnd(22)} | literal "${literal}" | literal "${literal}" | ${in2 && in3 ? "SAME-LITERAL (no key)" : "MISMATCH"}`);
  ok(`literal concept ${name}: present in both`, in2 && in3, `2D=${in2} 3D=${in3}`);
}
console.log("tiêu đề trang            | literal \"Bản đồ phòng khám 2D — Tầng 1\" | t(clinic.pageTitle) | EXEMPT (3D wording)");

// ---- set equality minus exemptions ---------------------------------------
const expected2 = new Set([...[...set3].filter((k) => !EXEMPT.has(k)), ...PENDING_3D]);
const missingIn2 = [...expected2].filter((k) => !set2.has(k));
const extraIn2 = [...set2].filter((k) => !expected2.has(k));
ok("2D keys == (3D keys minus exemptions) + pending 2D-only", missingIn2.length === 0 && extraIn2.length === 0, `missing=${missingIn2.join(",")} extra=${extraIn2.join(",")}`);
ok("2D-only keys (not applicable to 3D): pageTitle2d, hint2d, map2dLabel", [...PENDING_3D].every((k) => set2.has(k) && !set3.has(k) && clinicVal.has(k)), `2dOnly=${PENDING_3D.size}`);
ok("2D has no unknown clinic.* key", [...set2].every((k) => clinicVal.has(k)), [...set2].filter((k) => !clinicVal.has(k)).join(","));
ok("3D has no unknown clinic.* key", [...set3].every((k) => clinicVal.has(k)), [...set3].filter((k) => !clinicVal.has(k)).join(","));

// ---- search placeholder is uniform in both (no compact literal) ----------
ok("2D placeholder uses key (no compact literal)", src2.includes('placeholder={t("clinic.searchPlaceholder")}') && !src2.includes('"Tìm phòng\\u2026"') && !src2.includes('"Tìm phòng…"'));
ok("3D placeholder uses key", src3.includes('placeholder={t("clinic.searchPlaceholder")}'));
ok("2D searchPlaceholder sites == 1", count(sites2, "clinic.searchPlaceholder") === 1, String(count(sites2, "clinic.searchPlaceholder")));

// ---- exemptions are still real -------------------------------------------
ok("pageTitle EN mentions 3D (exemption justified)", /3D/.test(clinicVal.get("clinic.pageTitle") || ""), clinicVal.get("clinic.pageTitle"));
ok("2D title uses clinic.pageTitle2d (2D wording)", src2.includes('t("clinic.pageTitle2d")') && /2D/.test(clinicVal.get("clinic.pageTitle2d") || ""), clinicVal.get("clinic.pageTitle2d"));
ok("2D has no loading/mode keys", !set2.has("clinic.loading3d") && !set2.has("clinic.modeOverview") && !set2.has("clinic.modeWalk"));
ok("3D still uses loading/mode keys", set3.has("clinic.loading3d") && set3.has("clinic.modeOverview") && set3.has("clinic.modeWalk"));

// ---- summary -------------------------------------------------------------
console.log(`\n2D_SITES=${sites2.length} 2D_KEYS=${set2.size} | 3D_SITES=${sites3.length} 3D_KEYS=${set3.size}`);
console.log(`EXEMPT_KEYS=${[...EXEMPT.keys()].join(",")}`);
console.log("\nRESULT");
for (const r of results) console.log(`  ${r.pass ? "PASS" : "FAIL"}  ${r.name}${r.detail ? `  (${r.detail})` : ""}`);
const failed = results.filter((r) => !r.pass);
console.log(`\nGATES: ${results.length - failed.length}/${results.length} PASS`);
console.log("CONSISTENCY_EXIT:", failed.length ? 1 : 0);
process.exit(failed.length ? 1 : 0);
