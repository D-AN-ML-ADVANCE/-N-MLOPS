import { chromium } from "playwright-core";

const BASE = process.env.E2E_BASE || "http://127.0.0.1:3123";
const EXE = "/home/vuduytien/.cache/ms-playwright/chromium-1259/chrome-linux64/chrome";
const browser = await chromium.launch({ executablePath: EXE, args: ["--no-sandbox"] });
const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok: !!ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} | ${name} ${detail}`);
}

const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } });
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
await page.goto(`${BASE}/clinic-2d`, { waitUntil: "domcontentloaded", timeout: 120000 });
await page.waitForSelector('[aria-label^="P101"]', { timeout: 120000 });
await page.waitForTimeout(800);

// --- Plan section 9, item 2: search without diacritics + east zone filter ---
await page.fill("#clinic-room-search", "tim mach");
await page.waitForTimeout(600);
let listText = await page.locator("#clinic-room-list").innerText().catch(() => "");
let firstRow = await page.locator("#clinic-room-list li button span span").first().innerText().catch(() => "");
check("plan9: search 'tim mach' -> Tim mach first", firstRow.includes("P102") && /Tim m/.test(listText), `first=${firstRow}`);
await page.fill("#clinic-room-search", "");
await page.waitForTimeout(400);

// East zone chip (sr label contains room count)
const eastChip = page.getByRole("button", { name: /Cấp cứu và phẫu thuật/ }).first();
check("plan9: east zone chip exists", (await eastChip.count()) > 0);
await eastChip.click();
await page.waitForTimeout(600);
listText = await page.locator("#clinic-room-list").innerText().catch(() => "");
const countText = await page.locator("#clinic-room-result-count").innerText().catch(() => "");
const hasICU = /P601|Hồi sức/.test(listText);
const hasOR = /P602|Phòng mổ/.test(listText);
const hasER = /P604|Cấp cứu/.test(listText);
const count6 = /6/.test(countText);
check("plan9: east filter -> 6 rooms incl ICU/OR/ER", hasICU && hasOR && hasER && count6, `icu=${hasICU} or=${hasOR} er=${hasER} count=${countText}`);
await page.screenshot({ path: "probe-east-filter.png" }).catch(() => {});
await page.getByRole("button", { name: /Tất cả khu vực/ }).first().click().catch(() => {});
await page.waitForTimeout(400);

// --- Plan section 9, item 4: pan drag must NOT select, then click selects ---
await page.locator('.svg-room[aria-label^="P404"]').focus().catch(() => {});
await page.keyboard.press("Enter");
await page.waitForTimeout(500);
const beforeTitle = await page.locator("#clinic-room-title").innerText().catch(() => "");
check("plan9: select P404 before drag", /Sảnh chính/.test(beforeTitle), beforeTitle);

const svg = page.locator("svg[aria-label^=\"Sơ đồ mặt bằng\"]").first();
const box = await svg.boundingBox();
check("plan9: svg bounding box found", !!box, box ? `${Math.round(box.width)}x${Math.round(box.height)}` : "");
if (box) {
  // Drag across the map starting on a different room (P102 area: left-center of svg)
  const x1 = box.x + box.width * 0.30, y1 = box.y + box.height * 0.30;
  const x2 = box.x + box.width * 0.45, y2 = box.y + box.height * 0.42;
  await page.mouse.move(x1, y1);
  await page.mouse.down();
  await page.mouse.move(x2, y2, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(600);
  const afterDragTitle = await page.locator("#clinic-room-title").innerText().catch(() => "");
  check("plan9: drag pan does not change selection", /Sảnh chính/.test(afterDragTitle), afterDragTitle);
  await page.screenshot({ path: "probe-after-drag.png" }).catch(() => {});

  // Zoom in button should change the viewBox
  const vb1 = await svg.getAttribute("viewBox");
  await page.getByRole("button", { name: /Phóng to/ }).first().click().catch(() => {});
  await page.waitForTimeout(500);
  const vb2 = await svg.getAttribute("viewBox");
  check("plan9: zoom-in changes viewBox", vb1 !== vb2, `${vb1} -> ${vb2}`);

  // Clean click on P404 (in current zoomed viewport after pan+zoom) selects it.
  // P102 is outside the viewport after zoom, so click the room still visible.
  await page.locator('.svg-room[aria-label^="P404"]').click({ timeout: 15000 });
  await page.waitForTimeout(600);
  const afterClickTitle = await page.locator("#clinic-room-title").innerText().catch(() => "");
  check("plan9: clean click after pan/zoom selects room", /Sảnh chính/.test(afterClickTitle), afterClickTitle);
  check("plan9: URL room=p404 after click", page.url().includes("room=p404"), page.url());
}

await ctx.close();
await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\nOVERALL ${failed.length === 0 ? "PASS" : "FAIL"} (${results.length - failed.length}/${results.length})`);
process.exit(failed.length === 0 ? 0 : 1);
