/**
 * Clinic2D v85 — interaction parity between 2D (/clinic-2d/classic) and 3D (/clinic-2d).
 *
 * Static evidence read from the real sources:
 *   - app/clinic-2d/Clinic2DClient.tsx
 *   - app/clinic-2d/Clinic3DClient.tsx
 *   - app/clinic-2d/clinic3d/controls.ts
 *
 * Asserts shared features have the same controls/keys/labels, and records the
 * known intentional / out-of-lane differences as measured facts (not failures):
 *   - 3D has no `f` key handler although its button says aria-keyshortcuts="f"
 *     (controls.ts comment assumes the shell has it; it does not) -> 3D lane.
 *   - 3D has a keyboard room picker (select + prev/next + ArrowLeft/Right/
 *     Home/End); 2D uses its focusable SVG rooms + list rows instead.
 *   - 3D has a dedicated live announcer for selection/mode/journey; 2D has
 *     aria-live status lines (result count, sort status, selected status).
 *
 * Usage: node clinic2d_v85_parity.mjs [--2d <path>] [--3d <path>] [--controls <path>]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..", "frontend");
const argv = process.argv.slice(2);
const arg = (flag, fallback) => {
  const i = argv.indexOf(flag);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};
const P2 = path.resolve(arg("--2d", path.join(root, "app/clinic-2d/Clinic2DClient.tsx")));
const P3 = path.resolve(arg("--3d", path.join(root, "app/clinic-2d/Clinic3DClient.tsx")));
const PC = path.resolve(arg("--controls", path.join(root, "app/clinic-2d/clinic3d/controls.ts")));
const s2 = fs.readFileSync(P2, "utf8");
const s3 = fs.readFileSync(P3, "utf8");
const sc = fs.readFileSync(PC, "utf8");
const I18NP = path.join(root, "lib/i18n.tsx");
const i18nS = fs.readFileSync(I18NP, "utf8");
const enBlock85 = i18nS.slice(i18nS.indexOf("const en = {"), i18nS.indexOf("export type TranslationKey"));
const dictEn85 = new Map([...enBlock85.matchAll(/^\s*"(clinic\.[^"]+)":\s*"((?:[^"\\]|\\.)*)"/gm)].map((m) => [m[1], JSON.parse(`"${m[2]}"`)]));

const results = [];
const ok = (name, pass, detail = "") => results.push({ name, pass: !!pass, detail });
const has = (src, needle) => src.includes(needle);
const count = (src, re) => (src.match(re) || []).length;
const ENTER_SNIPPET = 'onKeyDown={(e) => { if (e.key === "Enter" && sortedMatches[0]) { e.preventDefault(); selectRoom(sortedMatches[0].id); } }}';

// ---- feature table --------------------------------------------------------
const rows = [];
const feat = (name, f2, f3, status) => rows.push({ name, f2, f3, status });

// 1. search
const searchEnter2 = has(s2, ENTER_SNIPPET), searchEnter3 = has(s3, ENTER_SNIPPET);
ok("search: Enter selects first match in 2D (same as 3D)", searchEnter2 && searchEnter3, `2D=${searchEnter2} 3D=${searchEnter3}`);
ok("search: input id + i18n keys in both", has(s2, 'id="clinic-room-search"') && has(s3, 'id="clinic-room-search"') && has(s2, 't("clinic.searchPlaceholder")') && has(s3, 't("clinic.searchPlaceholder")'));
feat("tìm kiếm", "input + Xoá key + Enter chọn kết quả đầu", "input + Xoá key + Enter chọn kết quả đầu", "SAME");

// 2. shortcuts window
ok("shortcut: '/' and Ctrl/Cmd+K focus search in both", has(s2, 'e.key === "/"') && has(s2, 'e.key.toLowerCase() === "k"') && has(s3, 'e.key === "/"') && has(s3, 'e.key.toLowerCase() === "k"'));
feat("phím tắt tìm kiếm", "/ · Ctrl/Cmd+K", "/ · Ctrl/Cmd+K", "SAME");

// 3. fullscreen
const fs2 = has(s2, "function toggleFullscreen") && has(s2, "document.fullscreenElement") && has(s2, 'aria-keyshortcuts="f"');
const fs3 = has(s3, "function toggleFullscreen") && has(s3, "document.fullscreenElement") && has(s3, 'aria-keyshortcuts="f"');
ok("fullscreen: toggle + button aria-keyshortcuts=f in both", fs2 && fs3, `2D=${fs2} 3D=${fs3}`);
ok("fullscreen: fullscreenchange sync in both", has(s2, '"fullscreenchange"') && has(s3, '"fullscreenchange"'));
ok("fullscreen: 2D binds f key in map handler", /case "f": case "F": e\.preventDefault\(\); toggleFullscreen\(\)/.test(s2));
ok("KNOWN 3D gap: 3D has no f key handler (button/help claim f)", !/case "f"|KeyF/.test(s3) && !/KeyF/.test(sc), "3D lane owns this");
feat("toàn màn hình", "nút + phím f (khi bản đồ focus) + Esc browser", "nút + aria-keyshortcuts=f; thiếu handler phím f", "LỆCH (3D thiếu f-key)");

// 4. zoom
ok("zoom: +/- and 0 buttons/labels in both", has(s2, 'aria-label={t("clinic.zoomIn")}') && has(s2, 'aria-label={t("clinic.zoomOut")}') && has(s2, 'aria-label={t("clinic.homeView")}') && has(s3, 'aria-label={t("clinic.zoomIn")}') && has(s3, 'aria-label={t("clinic.zoomOut")}') && has(s3, 'aria-label={t("clinic.homeView")}'));
ok("zoom: 2D wheel + pinch + dblclick/tap", has(s2, 'addEventListener("wheel"') && has(s2, "pinchStartRef") && has(s2, "onDoubleClick") && has(s2, "lastTapRef"));
ok("zoom: 3D OrbitControls + dollyBy + double-tap in controls.ts", has(sc, "OrbitControls") && has(sc, "dollyBy") && has(sc, "DOUBLE_TAP_ZOOM_FACTOR"));
feat("zoom", "nút +/-/0 · cuộn chuột · pinch · double-click/tap · phím +/-/0/Home", "overview: nút +/-/0 · cuộn chuột · double-click · Q/E xoay; walk: không zoom", "KHÁC CƠ CHẾ (3D thêm xoay/nhìn)");

// 5. keyboard map
ok("keyboard: arrow pan in both (2D svg, 3D controls)", has(s2, 'case "ArrowLeft"') && has(sc, 'case "ArrowLeft"') && has(sc, 'case "ArrowRight"'));
ok("keyboard: Home/0 home in both", /case "0": case "Home"/.test(s2) && /case "Home": case "Digit0"/.test(sc));
ok("keyboard: 3D mode keys 1/2 + Q/E + walk WASD", has(sc, 'case "Digit1"') && has(sc, 'case "Digit2"') && has(sc, '"KeyW"') && has(sc, '"KeyQ"') && has(sc, '"KeyE"'));
feat("phím tắt bản đồ", "mũi tên di chuyển · +/- zoom · 0/Home · f · Enter/Space chọn phòng", "mũi tên di chuyển · +/- · 0/Home · 1/2 chế độ · Q/E xoay · WASD walk · Esc", "KHÁC (2D không có walk/xoay)");

// 6. keyboard help
const kb2 = has(s2, 'id="clinic2d-kb-help"') && has(s2, 'aria-describedby="clinic2d-kb-help"');
const kb3 = has(s3, 'id="clinic3d-kb-help"') && has(s3, 'aria-describedby="clinic3d-kb-help clinic3d-scene-desc"');
ok("keyboard help sr-only + describedby in both", kb2 && kb3, `2D=${kb2} 3D=${kb3}`);
// v92: help text lives in the dictionary (clinic.kbHelp2d / kbHelpWalk /
// kbHelpOverview); assert the key is used and the real EN value mentions
// the promised controls.
const help2dEn = dictEn85.get("clinic.kbHelp2d") || "";
const help3dEn = `${dictEn85.get("clinic.kbHelpWalk") || ""} ${dictEn85.get("clinic.kbHelpOverview") || ""}`;
ok("2D help mentions arrows/+/-/0/Home/f/search/Enter/Space", has(s2, 't("clinic.kbHelp2d")') && ["arrow keys", "plus/minus", "0 or Home", "f for fullscreen", "Ctrl+K", "Enter or Space"].every((x) => help2dEn.includes(x)), help2dEn.slice(0, 80));
ok("3D help mentions arrows/+/-/0/Home/1/2/f/walk", has(s3, 't("clinic.kbHelpWalk")') && has(s3, 't("clinic.kbHelpOverview")') && ["arrow keys", "plus/minus", "0 or Home", "1 for overview", "2 for walk mode", "f for fullscreen"].every((x) => help3dEn.includes(x)), help3dEn.slice(0, 80));
feat("trợ giúp bàn phím", "sr-only #clinic2d-kb-help (đủ phím)", "sr-only #clinic3d-kb-help + #clinic3d-scene-desc", "SAME (nội dung theo chế độ)");

// 7. screen reader announcements
const live2 = count(s2, /aria-live="polite"/g), live3 = count(s3, /aria-live="polite"/g);
ok("2D has polite live regions for counts/sort/selected status", live2 >= 3 && has(s2, 'role="status"'), `live2=${live2}`);
ok("3D has polite live regions + dedicated announcer", live3 >= 2 && has(s3, 'id="clinic3d-live"') && has(s3, "const announce =") && has(s3, 't("clinic.announceSelected"'), `live3=${live3}`);
ok("KNOWN difference: 2D has no dedicated announce() for selected name/route", !has(s2, "const announce =") && !has(s2, "Đã chọn ${"), "2D live status shows code/status/wait");
feat("thông báo screen reader", "aria-live: kết quả lọc, trạng thái sắp xếp, trạng thái phòng đang chọn", "aria-live + announcer: chế độ, chọn phòng (tên+lộ trình), hành trình", "KHÁC (3D chi tiết hơn)");

// 8. copy link
// v88: labels moved into i18n keys (clinic.copyLink / clinic.linkCopied) in both clients.
const copy2 = has(s2, "function copyRoomLink") && has(s2, "navigator.clipboard?.writeText") && has(s2, "function fallbackCopy") && has(s2, 't("clinic.copyLink")') && has(s2, 't("clinic.linkCopied")');
const copy3 = has(s3, "function copyRoomLink") && has(s3, "navigator.clipboard?.writeText") && has(s3, "function fallbackCopy") && has(s3, 't("clinic.copyLink")') && has(s3, 't("clinic.linkCopied")');
ok("copy link: same implementation + labels in both", copy2 && copy3, `2D=${copy2} 3D=${copy3}`);
ok("copy link: button present in both (with ?room= update)", has(s2, "onClick={copyRoomLink}") && has(s3, "onClick={copyRoomLink}") && has(s2, 'url.searchParams.set("room"') && has(s3, 'url.searchParams.set("room"'));
feat("sao chép liên kết", "nút 'Sao chép liên kết' (clipboard + fallback, ?room=)", "nút 'Sao chép liên kết' (clipboard + fallback, ?room=)", "SAME");

// 9. sort + filters
ok("sort: LIST_SORTS + sortRooms + select id in both", has(s2, "LIST_SORTS.map") && has(s3, "LIST_SORTS.map") && has(s2, 'id="clinic-room-sort"') && has(s3, 'id="clinic-room-sort"'));
ok("filter: zone/category/open groups + keys in both", ["clinic.filterZone", "clinic.filterCategory", "clinic.filterOpen", "clinic.onlyOpen"].every((k) => has(s2, k) && has(s3, k)));
ok("filter: chip counts (zoneCounts/categoryCounts/activeFilterSummary) in both", has(s2, "zoneCounts") && has(s3, "zoneCounts") && has(s2, "categoryCounts") && has(s3, "categoryCounts") && has(s2, "activeFilterSummary") && has(s3, "activeFilterSummary"));
feat("sắp xếp", "select 5 LIST_SORTS + aria-live", "select 5 LIST_SORTS + aria-live", "SAME");
feat("lọc", "khu vực/nhóm/mở cửa + counts + Xoá bộ lọc", "khu vực/nhóm/mở cửa + counts + Xoá bộ lọc", "SAME");

// 10. keyboard room picker / room selection
ok("KNOWN difference: 3D keyboard picker present", has(s3, "handleRoomPickerKeyDown") && has(s3, 'id="clinic-room-picker-select"') && has(s3, "function stepKeyboardRoom"));
ok("KNOWN difference: 2D has no room picker; uses focusable SVG rooms + list", !has(s2, "clinic-room-picker-select") && has(s2, 'role="button"') && has(s2, "const handleRoomKeyDown") && has(s2, 'id="clinic-room-list"'));
feat("chọn phòng bằng bàn phím", "48 <g role=button tabIndex=0> + list rows (Enter/Space)", "SVG room list + picker: select, Trước/Sau, ArrowLeft/Right/Home/End", "KHÁC (3D có picker riêng)");

// 11. mode-specific design differences
ok("design: 2D pan (drag) vs 3D walk (WASD) both present", has(s2, "onPointerDown={onPointerDown}") && has(s2, "active:cursor-grabbing") && has(sc, '"KeyW"') && has(sc, '"KeyS"'));
feat("kéo/di chuyển bản đồ", "kéo chuột / 1 ngón để pan", "walk: WASD/joystick; overview: kéo để xoay", "THIẾT KẾ (khác bản chất 2D/3D)");

// ---- table output ---------------------------------------------------------
console.log("FEATURE | 2D | 3D | STATUS");
for (const r of rows) console.log(`${r.name} | ${r.f2} | ${r.f3} | ${r.status}`);

console.log("\nRESULT");
for (const r of results) console.log(`  ${r.pass ? "PASS" : "FAIL"}  ${r.name}${r.detail ? `  (${r.detail})` : ""}`);
const failed = results.filter((r) => !r.pass);
console.log(`\nGATES: ${results.length - failed.length}/${results.length} PASS`);
console.log("PARITY_INTERACTION_EXIT:", failed.length ? 1 : 0);
process.exit(failed.length ? 1 : 0);
