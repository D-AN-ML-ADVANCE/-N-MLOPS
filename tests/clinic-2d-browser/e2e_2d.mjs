const { chromium } = await import(process.env.PLAYWRIGHT_CORE || "playwright-core");

const BASE = process.env.E2E_BASE || "http://127.0.0.1:8794";
const TAG = process.env.E2E_TAG || "before";
const EXE = process.env.CHROMIUM_BIN ?? chromium.executablePath();

const browser = await chromium.launch({ executablePath: EXE, args: ["--no-sandbox"] });
const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok: !!ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} | ${name} ${detail}`);
}

async function shotSafe(page, path) {
  await page.screenshot({ path }).catch((e) => console.log("SHOTFAIL", path, e.message));
}

async function openPage(width, height) {
  const ctx = await browser.newContext({ locale: "vi", hasTouch: width < 600, viewport: { width, height }, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => localStorage.setItem("queueless.locale", "vi"));
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
  await page.goto(`${BASE}/clinic-2d/classic`, { waitUntil: "domcontentloaded", timeout: 120000 });
  await page.waitForSelector('[aria-label^="P101"]', { timeout: 120000 });
  await page.waitForTimeout(800);
  return { ctx, page };
}

// ---------- Desktop ----------
{
  const { ctx, page } = await openPage(1440, 950);
  await page.screenshot({ path: `shot-${TAG}-desktop.png` });

  const roomCount = await page.locator('[role="button"][aria-label^="P"]').count();
  check("desktop: 48 room buttons", roomCount === 48, `count=${roomCount}`);

  // Search ranking: exact code first after typing P101
  await page.fill("#clinic-room-search", "P101");
  await page.waitForTimeout(500);
  const directory = page.locator('button[aria-controls="clinic-room-list"]').first();
  await directory.click();
  const firstRow = await page.locator("#clinic-room-list li button span span").first().innerText().catch(() => "");
  check("desktop: search P101 first row is P101", firstRow.includes("P101"), `first=${firstRow}`);
  await page.keyboard.press("Escape");
  await page.fill("#clinic-room-search", "");
  await page.waitForTimeout(300);

  // Select ICU from list -> detail + route steps + URL param
  await directory.click();
  await page.locator("#clinic-room-list li button").filter({ hasText: "P601" }).click();
  await page.waitForTimeout(900);
  const h2 = await page.locator("#clinic-room-title").innerText();
  check("desktop: ICU selected", h2.includes("Hồi sức"), h2);
  const routeBox = await page.locator("ol#clinic-route-steps").innerText().catch(() => "");
  check("desktop: ICU route mentions ambulance bay", /bãi xe cứu thương/.test(routeBox), routeBox.slice(0, 120).replace(/\n/g, " | "));
  const urlAfter = page.url();
  check("desktop: ?room=p601 written to URL", urlAfter.includes("room=p601"), urlAfter);

  // Copy link button if present
  const copyBtn = page.getByRole("button", { name: /Sao chép liên kết|Copy link/i });
  check("desktop: copy-link button exists", await copyBtn.count() > 0);

  // Keyboard: focus P102 room on map and press Enter
  await page.locator('.svg-room[aria-label^="P102"]').focus();
  await page.keyboard.press("Enter");
  await page.waitForTimeout(700);
  const h2b = await page.locator("#clinic-room-title").innerText();
  check("desktop: keyboard Enter selects P102", h2b.includes("Tim mạch"), h2b);
  check("desktop: URL updated to p102", page.url().includes("room=p102"), page.url());

  // --- Batch 2 checks ---
  // Long-wait badges rendered inside room cells (P201 ~24', P305 ~20')
  const badgeCount = await page.evaluate(() =>
    [...document.querySelectorAll("svg text")].filter((t) => t.textContent.trim() === "Chờ lâu").length,
  );
  check("desktop: long-wait badges on map (>=2)", badgeCount >= 2, `count=${badgeCount}`);

  // East zone label centered over east tint (x 1012..1190, center 1101)
  const zoneCenter = await page.evaluate(() => {
    const el = [...document.querySelectorAll("svg text")].find((t) => t.textContent.includes("CẤP CỨU & PHẪU THUẬT"));
    if (!el) return null;
    const b = el.getBBox();
    return Math.round(b.x + b.width / 2);
  });
  check("desktop: east zone label centered ~1101", zoneCenter !== null && zoneCenter >= 1090 && zoneCenter <= 1112, `center=${zoneCenter}`);

  // Open-only filter toggle -> 46 open rooms
  const openBtn = page.getByRole("button", { name: "Chỉ hiện phòng đang mở" });
  const openBtnCount = await openBtn.count();
  check("desktop: open-only toggle exists", openBtnCount > 0, `count=${openBtnCount}`);
  if (openBtnCount > 0) {
    await openBtn.click();
    await page.waitForTimeout(500);
    const pressed = await openBtn.getAttribute("aria-pressed");
    const countText = await page.locator("#clinic-room-result-count").innerText();
    check("desktop: open-only on -> 46 rooms", pressed === "true" && /46/.test(countText), `pressed=${pressed} count=${countText}`);
    await page.screenshot({ path: `shot-${TAG}-openonly.png` }).catch(() => {});
    await openBtn.click();
    await page.waitForTimeout(400);
    const countText2 = await page.locator("#clinic-room-result-count").innerText();
    check("desktop: open-only off -> 48 rooms", /48/.test(countText2), `count=${countText2}`);
  }

  // Keyboard shortcuts: "/" and Ctrl+K focus search
  await page.locator('.svg-room[aria-label^="P102"]').focus().catch(() => {});
  await page.keyboard.press("/");
  await page.waitForTimeout(300);
  const active1 = await page.evaluate(() => document.activeElement && document.activeElement.id);
  check("desktop: '/' focuses search", active1 === "clinic-room-search", `active=${active1}`);
  await page.locator('.svg-room[aria-label^="P102"]').focus().catch(() => {});
  await page.keyboard.press("Control+k");
  await page.waitForTimeout(300);
  const active2 = await page.evaluate(() => document.activeElement && document.activeElement.id);
  check("desktop: Ctrl+K focuses search", active2 === "clinic-room-search", `active=${active2}`);

  // Fullscreen map enter/exit
  const fsEnter = page.getByRole("button", { name: "Mở bản đồ toàn màn hình" });
  const fsEnterCount = await fsEnter.count();
  check("desktop: fullscreen enter button exists", fsEnterCount > 0, `count=${fsEnterCount}`);
  if (fsEnterCount > 0) {
    await fsEnter.click().catch((e) => console.log("FSCLICKFAIL", e.message));
    await page.waitForTimeout(900);
    const fs1 = await page.evaluate(() => !!document.fullscreenElement);
    check("desktop: fullscreen entered", fs1);
    await shotSafe(page, `shot-${TAG}-fullscreen.png`);
    if (fs1) {
      // Two exit buttons share this name (header + in-map overlay).
      // The header one is outside the fullscreen subtree and gets
      // intercepted by the map section, so scope to the map section
      // (the fullscreen element) and click its overlay button.
      const fsExit = page.locator(':fullscreen').getByRole("button", { name: "Thoát chế độ toàn màn hình" });
      const exitCount = await fsExit.count();
      console.log("FS EXIT in-map count=", exitCount);
      if (exitCount > 0) {
        await fsExit.first().click({ timeout: 10000 }).catch((e) => console.log("FSEXITCLICKFAIL", e.message));
        await page.waitForTimeout(900);
      }
    }
    const fs2 = await page.evaluate(() => !!document.fullscreenElement);
    check("desktop: fullscreen exited", !fs2);
  }

  await shotSafe(page, `shot-${TAG}-desktop-icu.png`);
  await ctx.close();
}

// ---------- Mobile ----------
{
  const { ctx, page } = await openPage(390, 844);
  await page.screenshot({ path: `shot-${TAG}-mobile.png` });
  const inputSize = await page.locator("#clinic-room-search").evaluate((el) => getComputedStyle(el).fontSize);
  check("mobile: search input >=16px (no iOS zoom)", parseFloat(inputSize) >= 16, `font=${inputSize}`);
  const hOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check("mobile: no horizontal overflow", hOverflow <= 1, `overflow=${hOverflow}px`);
  await page.locator('button[aria-controls="clinic-room-list"]').first().tap();
  await page.locator("#clinic-room-list li button").filter({ hasText: "P201" }).tap();
  await page.waitForTimeout(800);
  const h2 = await page.locator("#clinic-room-title").innerText();
  check("mobile: tap P201 selects Nhi khoa", h2.includes("Nhi khoa"), h2);
  await ctx.close();
}

await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\nOVERALL ${failed.length === 0 ? "PASS" : "FAIL"} (${results.length - failed.length}/${results.length})`);
process.exit(failed.length === 0 ? 0 : 1);
