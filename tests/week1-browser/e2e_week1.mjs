// Week-1 browser E2E (two isolated browser sessions on one shared API/DB).
// Session A = staff (reception desk + doctor room), Session B = patient (OTP + journey).
// Backend: 127.0.0.1:8001, Frontend: http://localhost:3000 (NEXT_PUBLIC_API_URL baked to backend).
import { chromium } from "playwright-core";

const BACKEND = "http://127.0.0.1:8001";
const FRONTEND = "http://localhost:3000";
const EXE = process.env.HOME + "/.cache/ms-playwright/chromium-1259/chrome-linux64/chrome";
const ADMIN = { employee_code: "ADM-001", pin: "123456" };
const STAFF = { employee_code: "DR-101", pin: "123456" };
const PHONE = process.env.E2E_PHONE || "9900000020";
const NAME = "E2E Patient";
const SHOT = (name) => new URL(`./${name}`, import.meta.url).pathname;
async function shot(page, name) {
  try { await page.screenshot({ path: SHOT(name) }); } catch {}
}
function bodySnippet(text) { return (text || "").replace(/\s+/g, " ").slice(0, 500); }

let failures = 0;
function check(label, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"} ${label} ${extra}`);
  if (!cond) failures += 1;
}

async function api(path, { method = "GET", body, token } = {}) {
  const res = await fetch(BACKEND + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = {};
  try { json = JSON.parse(text || "{}"); } catch { json = { raw: text }; }
  return { status: res.status, json };
}

async function loginViaForm(page, section, creds, expectPath) {
  await page.goto(`${FRONTEND}/login/${section}`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#employee-code", { timeout: 30000 });
  // Let React hydrate before submitting; retry the submit if the first
  // click lands before handlers are attached (no navigation, no request).
  await page.waitForTimeout(2500);
  await page.fill("#employee-code", creds.employee_code);
  await page.fill("#pin", creds.pin);
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    await page.click('button[type="submit"]');
    try {
      await page.waitForURL(new RegExp(expectPath), { timeout: 8000 });
      return;
    } catch {
      console.log(`login attempt ${attempt} on ${section} did not navigate (url=${page.url()}); retrying`);
      await page.waitForTimeout(1500);
      const codeVal = await page.inputValue("#employee-code").catch(() => "");
      if (!codeVal) await page.fill("#employee-code", creds.employee_code);
      const pinVal = await page.inputValue("#pin").catch(() => "");
      if (!pinVal) await page.fill("#pin", creds.pin);
    }
  }
  await page.screenshot({ path: new URL(`./shot-login-fail-${section}.png`, import.meta.url).pathname }).catch(() => {});
  throw new Error(`loginViaForm(${section}) failed to reach ${expectPath}`);
}

async function main() {
  const browser = await chromium.launch({ executablePath: EXE, headless: true, args: ["--no-sandbox"] });

  // --- Seed shared demo data through the real API (admin) ---
  const { json: adminLogin } = await api("/auth/staff-login", { method: "POST", body: ADMIN });
  const adminToken = adminLogin.access_token;
  const { json: staffLogin } = await api("/auth/staff-login", { method: "POST", body: STAFF });
  const staffToken = staffLogin.access_token;
  check("api logins", Boolean(adminToken && staffToken));

  const { json: seed } = await api("/rooms/seed-demo", { method: "POST", body: {}, token: adminToken });
  const seeded = seed.rooms || seed.seeded || [];
  const roomIdByCode = Object.fromEntries(seeded.map((r) => [r.code, r.id]));
  check("seed-demo P101/P102/P103", ["P101", "P102", "P103"].every((c) => roomIdByCode[c]), JSON.stringify(seeded));

  const now = Date.now();
  for (const code of ["P101", "P102"]) {
    const { status, json: shift } = await api("/rooms/shifts", {
      method: "POST", token: adminToken,
      body: {
        room_id: roomIdByCode[code], staff_name: `Nurse ${code}`,
        open_at: new Date(now - 3600e3).toISOString(), close_at: new Date(now + 6 * 3600e3).toISOString(),
        accepts_new: true,
      },
    });
    check(`shift open ${code}`, status === 201 || status === 409, `status=${status}`);
    if (status === 201 && shift.id) {
      const chk = await api(`/rooms/shifts/${shift.id}/check-in`, { method: "POST", body: {}, token: staffToken });
      check(`shift check-in ${code}`, chk.status === 200);
    }
  }

  // --- Session A (staff browser = "machine 1"): login + reception desk ---
  const ctxA = await browser.newContext();
  const a = await ctxA.newPage();
  await loginViaForm(a, "staff", STAFF, "/doctor");
  check("staff login lands on /doctor", a.url().includes("/doctor"), a.url());

  await a.goto(`${FRONTEND}/reception`, { waitUntil: "domcontentloaded" });
  await a.getByRole("heading", { name: "Reception desk" }).waitFor({ timeout: 20000 });
  await a.fill("#reception-name", NAME);
  await a.fill("#reception-age", "40");
  await a.fill('input[name="phone"]', PHONE);
  await a.click('button:has-text("Issue token")');
  await a.getByText(/Token #\d+ issued/).waitFor({ timeout: 20000 });
  check("reception issued token via UI", true);

  // Select the awaiting visit row, then click "Send here" on the P101 room card.
  await a.getByRole("button", { name: new RegExp(NAME) }).first().click();
  await a.waitForTimeout(800);
  const clicked = await a.evaluate(() => {
    const btns = [...document.querySelectorAll("button")].filter((b) => b.textContent.trim() === "Send here");
    const target = btns.find((b) => {
      let el = b;
      for (let i = 0; i < 8 && el; i += 1) {
        if ((el.textContent || "").includes("P101")) return true;
        el = el.parentElement;
      }
      return false;
    });
    if (target) { target.click(); return true; }
    return false;
  });
  check("clicked Send here on P101 card", clicked);
  await a.waitForTimeout(2500);
  await a.screenshot({ path: new URL("./shot-reception.png", import.meta.url).pathname });

  // Cross-check through the API: visit is waiting in P101.
  const { json: queue101 } = await api(`/rooms/${roomIdByCode.P101}/queue`, { token: staffToken });
  const visit = (Array.isArray(queue101) ? queue101 : []).find((v) => v.phone === PHONE);
  check("visit waiting in P101 (api cross-check)", Boolean(visit), JSON.stringify(queue101).slice(0, 200));
  const visitId = visit?.id;

  // --- Session B (patient browser = "machine 2"): OTP verify + journey ---
  const ctxB = await browser.newContext();
  const b = await ctxB.newPage();
  await b.goto(`${FRONTEND}/verify`, { waitUntil: "domcontentloaded" });
  async function requestOtpWithRetry() {
    // The verify page only renders the dev OTP after a successful request.
    // If the submit lands before hydration (or is rate-limited), the phone
    // form stays on screen; retry until the OTP form appears, then fail
    // with a screenshot + page text instead of a bare locator timeout.
    await b.getByLabel(/Mobile Number/i).waitFor({ timeout: 30000 });
    await b.waitForTimeout(2500);
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      const phoneVal = await b.inputValue("#phone").catch(() => "");
      if (phoneVal !== PHONE) await b.fill("#phone", PHONE);
      await b.getByRole("button", { name: /Send OTP/i }).click().catch(() => {});
      try {
        await b.getByText(/Prototype OTP:/).waitFor({ timeout: 8000 });
        return true;
      } catch {
        const text = await b.locator("body").innerText().catch(() => "");
        console.log(`otp attempt ${attempt} did not show dev code; page: ${bodySnippet(text)}`);
        await b.waitForTimeout(2000);
      }
    }
    await shot(b, "shot-verify-fail.png");
    return false;
  }

  if (visitId) {
    const otpShown = await requestOtpWithRetry();
    check("dev OTP displayed", otpShown);
    if (otpShown) {
      const bodyText = await b.locator("body").innerText();
      const otp = bodyText.match(/Prototype OTP:\s*(\d{6})/)?.[1];
      await b.getByLabel(/Enter OTP/i).fill(otp || "");
      await b.getByRole("button", { name: /Verify & Continue/i }).click();
      await b.waitForTimeout(3000);
      const afterVerify = await b.locator("body").innerText().catch(() => "");
      console.log(`after patient verify url=${b.url()} snippet=${bodySnippet(afterVerify)}`);
    }
  } else {
    check("patient journey (no visit id)", false);
  }

  if (visitId) {
    await b.goto(`${FRONTEND}/journey?visit=${visitId}`, { waitUntil: "domcontentloaded" });
    await b.getByText(/You are at P101/).waitFor({ timeout: 20000 });
    check("patient session sees room P101", true);
    await b.screenshot({ path: new URL("./shot-journey.png", import.meta.url).pathname });
  } else {
    check("patient journey (no visit id)", false);
  }

  // Isolation proof: patient context holds no staff portal session.
  const patientPortal = await b.evaluate(() => window.localStorage.getItem("queueless.portal"));
  check("sessions isolated (patient ctx has no portal token)", !patientPortal);

  // --- Session A again: doctor room console call/consult/complete ---
  await a.goto(`${FRONTEND}/doctor/room`, { waitUntil: "domcontentloaded" });
  await a.getByText("My room").waitFor({ timeout: 20000 });
  await a.waitForSelector("#doctor-room-select option[value]:not([value=\"\"])", { timeout: 30000 }).catch(async () => {
    await shot(a, "shot-doctor-no-rooms.png");
    console.log(`doctor room options missing; page: ${bodySnippet(await a.locator("body").innerText().catch(() => ""))}`);
  });
  const roomValue = await a.evaluate(() => {
    const sel = document.querySelector("#doctor-room-select");
    const opt = [...sel.options].find((o) => o.textContent.startsWith("P101"));
    return opt ? opt.value : null;
  });
  if (roomValue) await a.selectOption("#doctor-room-select", roomValue);
  check("doctor room selected P101", Boolean(roomValue));
  await a.waitForTimeout(1500);
  await a.getByRole("button", { name: "Call now" }).first().click();
  await a.waitForTimeout(1500);
  await a.getByRole("button", { name: "Start consultation" }).click();
  await a.waitForTimeout(1500);
  await a.getByRole("button", { name: "Complete & free room" }).click();
  await a.waitForTimeout(2500);
  await a.screenshot({ path: new URL("./shot-doctor.png", import.meta.url).pathname });

  // --- Session B reload: journey now shows completed ---
  if (visitId) {
    await b.goto(`${FRONTEND}/journey?visit=${visitId}`, { waitUntil: "domcontentloaded" });
    await b.getByText(/completed/i).first().waitFor({ timeout: 20000 });
    check("patient session sees completed after reload", true);
    await b.screenshot({ path: new URL("./shot-journey-done.png", import.meta.url).pathname });
  }

  await browser.close();
  console.log(failures === 0 ? "OVERALL PASS" : `OVERALL FAIL (${failures} failures)`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch(async (err) => {
  console.error("E2E ERROR", err?.message || err);
  process.exit(2);
});
