import { chromium } from "playwright-core";

// Browser probe for the reception "Suggested transfers" block.
// Backend expected at http://127.0.0.1:18098, frontend at http://127.0.0.1:3198.
// Data is seeded through the API (seed-demo + shifts + intakes + assignments)
// so P101 is loaded and P102 is empty, which must yield a P101 -> P102 suggestion.

const API = process.env.PROBE_API || "http://127.0.0.1:18098";
const FE = process.env.PROBE_FE || "http://127.0.0.1:3198";
const EXE = "/home/vuduytien/.cache/ms-playwright/chromium-1259/chrome-linux64/chrome";
const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok: !!ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} | ${name} ${detail}`);
}

async function api(path, opts = {}) {
  const res = await fetch(`${API}${path}`, opts);
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* keep text */ }
  return { status: res.status, json, text };
}

function bearer(token) {
  return { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
}

// --- Seed via API ------------------------------------------------------------
const adminLogin = await api("/auth/staff-login", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ employee_code: "ADM-001", pin: "123456" }),
});
const staffLogin = await api("/auth/staff-login", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ employee_code: "DR-101", pin: "123456" }),
});
check("api logins", adminLogin.status === 200 && staffLogin.status === 200, `admin=${adminLogin.status} staff=${staffLogin.status}`);
const adminToken = adminLogin.json?.access_token;
const staffToken = staffLogin.json?.access_token;

await api("/rooms/seed-demo", { method: "POST", headers: bearer(adminToken) });
const rooms = await api("/rooms", { headers: bearer(staffToken) });
const byCode = Object.fromEntries((rooms.json || []).map((r) => [r.code, r]));
check("seeded rooms", !!byCode.P101 && !!byCode.P102, JSON.stringify((rooms.json || []).map((r) => r.code)));

const now = new Date();
const openAt = new Date(now.getTime() - 60 * 60000).toISOString();
const closeAt = new Date(now.getTime() + 240 * 60000).toISOString();
for (const code of ["P101", "P102"]) {
  const roomId = byCode[code]?.id;
  if (!roomId) continue;
  const shift = await api("/rooms/shifts", {
    method: "POST",
    headers: bearer(adminToken),
    body: JSON.stringify({ room_id: roomId, staff_name: "Nurse Probe", open_at: openAt, close_at: closeAt, accepts_new: true }),
  });
  if (shift.status === 201 && shift.json?.id) {
    await api(`/rooms/shifts/${shift.json.id}/check-in`, { method: "POST", headers: bearer(staffToken) });
  }
}

const snap0 = await api("/rooms/snapshot?service=general", { headers: bearer(staffToken) });
const byCodeSnap = Object.fromEntries((snap0.json?.rooms || []).map((r) => [r.code, r]));
const p101v = byCodeSnap.P101?.room_version;
const p102v = byCodeSnap.P102?.room_version;
check("snapshot versions", p101v !== undefined && p102v !== undefined, `P101v=${p101v} P102v=${p102v}`);

async function intake(phone) {
  const r = await api("/rooms/visits", {
    method: "POST",
    headers: bearer(staffToken),
    body: JSON.stringify({ name: "Probe Patient", age: 40, phone, service: "general", priority: "regular", idempotency_key: `probe-${phone}-${Date.now()}` }),
  });
  return r.json;
}
async function snapshotRoom(code) {
  const s = await api("/rooms/snapshot?service=general", { headers: bearer(staffToken) });
  return (s.json?.rooms || []).find((r) => r.code === code);
}

// Load P101 with two waiting visits; P102 stays empty.
for (const phone of ["9900000701", "9900000702"]) {
  const visit = await intake(phone);
  const room = await snapshotRoom("P101");
  const asg = await api("/rooms/assignments", {
    method: "POST",
    headers: bearer(staffToken),
    body: JSON.stringify({ patient_id: visit.id, room_id: room.room_id, expected_room_version: room.room_version, idempotency_key: `asg-${phone}` }),
  });
  if (asg.status !== 200) console.log("ASSIGN_FAIL", phone, asg.status, asg.text.slice(0, 200));
}

const suggestions = await api("/rooms/transfer-suggestions?service=general", { headers: bearer(staffToken) });
const suggList = suggestions.json?.suggestions || [];
const top = suggList[0];
check("api suggestion P101->P102", suggestions.status === 200 && top?.source_room_code === "P101" && top?.target_room_code === "P102" && top?.saved_minutes > 0, JSON.stringify(top));

// --- Browser: staff login form, then reception page ---------------------------
const browser = await chromium.launch({ executablePath: EXE, args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("PAGEERROR", e.message));

await page.goto(`${FE}/login/staff`, { waitUntil: "domcontentloaded", timeout: 120000 });
await page.waitForTimeout(1500);
const codeInput = page.locator('input[name="employee_code"], input[placeholder*="code" i], input').first();
await codeInput.fill("DR-101").catch((e) => console.log("FILL_CODE_FAIL", e.message));
const pinInput = page.locator('input[type="password"]').first();
await pinInput.fill("123456").catch((e) => console.log("FILL_PIN_FAIL", e.message));
await page.locator('button[type="submit"]').first().click().catch((e) => console.log("LOGIN_CLICK_FAIL", e.message));
await page.waitForTimeout(4000);
console.log("AFTER_LOGIN", page.url());

await page.goto(`${FE}/reception`, { waitUntil: "domcontentloaded", timeout: 120000 });
await page.waitForTimeout(4000);
const bodyText = await page.locator("body").innerText().catch(() => "");
const hasHeading = /Suggested transfers/.test(bodyText);
const hasPair = /P101/.test(bodyText) && /P102/.test(bodyText) && /saves ~/.test(bodyText);
check("ui shows Suggested transfers heading", hasHeading);
check("ui shows P101 -> P102 suggestion with saving", hasPair, bodyText.slice(bodyText.indexOf("Suggested transfers"), bodyText.indexOf("Suggested transfers") + 320).replace(/\n/g, " | "));
await page.screenshot({ path: "shot-reception-suggestions.png" }).catch(() => {});

const useBtn = page.getByRole("button", { name: /Use this suggestion/ }).first();
const useCount = await useBtn.count();
check("ui has Use this suggestion button", useCount > 0, `count=${useCount}`);
if (useCount > 0) {
  await useBtn.click();
  await page.waitForTimeout(1200);
  const after = await page.locator("body").innerText().catch(() => "");
  check("clicking suggestion shows guidance banner", /Suggestion: move a waiting visit/.test(after));
  await page.screenshot({ path: "shot-reception-suggestion-clicked.png" }).catch(() => {});
}

await ctx.close();
await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\nOVERALL ${failed.length === 0 ? "PASS" : "FAIL"} (${results.length - failed.length}/${results.length})`);
process.exit(failed.length === 0 ? 0 : 1);
