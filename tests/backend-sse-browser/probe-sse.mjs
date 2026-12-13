// Lane B probe: verify /reception/twin SSE + poll fallback on real servers.
// Backend 18099 (isolated DB), Frontend 3199. Abort /rooms/stream via route,
// then change data via API and confirm poll (5s) updates the page.
import { chromium } from "playwright-core";

const BACKEND = "http://127.0.0.1:18099";
const FRONTEND = "http://127.0.0.1:3199";
const EXE = process.env.HOME + "/.cache/ms-playwright/chromium-1259/chrome-linux64/chrome";
const ADMIN = { employee_code: "ADM-001", pin: "123456" };
const STAFF = { employee_code: "DR-101", pin: "123456" };
const SHOT = (n) => new URL(`./${n}`, import.meta.url).pathname;
let failures = 0;
function check(label, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"} ${label} ${extra}`);
  if (!cond) failures += 1;
}
async function api(path, { method = "GET", body, token } = {}) {
  const res = await fetch(BACKEND + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = {};
  try { json = JSON.parse(text || "{}"); } catch { json = { raw: text }; }
  return { status: res.status, json };
}
async function bodyText(page) { return (await page.locator("body").innerText().catch(() => "")).replace(/\s+/g, " "); }

async function main() {
  const browser = await chromium.launch({ executablePath: EXE, headless: true, args: ["--no-sandbox"] });

  // Seed via API (like week1)
  const { json: adminLogin } = await api("/auth/staff-login", { method: "POST", body: ADMIN });
  const adminToken = adminLogin.access_token;
  const { json: staffLogin } = await api("/auth/staff-login", { method: "POST", body: STAFF });
  const staffToken = staffLogin.access_token;
  check("api logins", Boolean(adminToken && staffToken), `admin=${Boolean(adminToken)} staff=${Boolean(staffToken)}`);

  const { status: seedStatus, json: seed } = await api("/rooms/seed-demo", { method: "POST", body: {}, token: adminToken });
  const seeded = seed.rooms || seed.seeded || [];
  const roomIdByCode = Object.fromEntries(seeded.map((r) => [r.code, r.id]));
  check("seed-demo P101/P102/P103", ["P101", "P102", "P103"].every((c) => roomIdByCode[c]), `status=${seedStatus} ${JSON.stringify(seeded).slice(0, 200)}`);

  const now = Date.now();
  for (const code of ["P101", "P102"]) {
    const { status, json: shift } = await api("/rooms/shifts", {
      method: "POST", token: adminToken,
      body: { room_id: roomIdByCode[code], staff_name: `Nurse ${code}`, open_at: new Date(now - 3600e3).toISOString(), close_at: new Date(now + 6 * 3600e3).toISOString(), accepts_new: true },
    });
    check(`shift open ${code}`, status === 201 || status === 409, `status=${status}`);
    if (status === 201 && shift.id) {
      const chk = await api(`/rooms/shifts/${shift.id}/check-in`, { method: "POST", body: {}, token: staffToken });
      check(`shift check-in ${code}`, chk.status === 200, `status=${chk.status}`);
    }
  }

  const snap0 = await api("/rooms/snapshot?service=general", { token: staffToken });
  const p101before = (snap0.json.rooms || []).find((r) => r.code === "P101");
  check("snapshot API has P101+P102", Boolean(p101before), JSON.stringify((snap0.json.rooms || []).map((r) => r.code)));
  const waitingBefore = p101before?.waiting_count ?? null;
  console.log(`INFO P101 waiting_before=${waitingBefore} version=${p101before?.room_version}`);

  // Staff login via form (reuse week1 pattern), land somewhere, then go twin
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const streamReqs = [];
  page.on("request", (r) => { if (r.url().includes("/rooms/stream")) streamReqs.push(r.url()); });
  page.on("console", (m) => { if (m.type() === "error") console.log("PAGE-ERR", m.text().slice(0, 200)); });

  await page.goto(`${FRONTEND}/login/staff`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#employee-code", { timeout: 60000 });
  await page.waitForTimeout(2500);
  await page.fill("#employee-code", STAFF.employee_code);
  await page.fill("#pin", STAFF.pin);
  let loggedIn = false;
  for (let i = 1; i <= 5 && !loggedIn; i++) {
    await page.click('button[type="submit"]');
    try { await page.waitForURL(/doctor|reception/, { timeout: 8000 }); loggedIn = true; }
    catch { console.log(`login attempt ${i} no nav url=${page.url()}`); await page.waitForTimeout(1500); }
  }
  check("staff login via form", loggedIn, page.url());

  await page.goto(`${FRONTEND}/reception/twin`, { waitUntil: "domcontentloaded" });
  // Snapshot visible: room cards or Streaming/Polling header
  try {
    await page.getByText(/Streaming|Polling/).first().waitFor({ timeout: 30000 });
    check("twin header shows Streaming/Polling", true);
  } catch { check("twin header shows Streaming/Polling", false, (await bodyText(page)).slice(0, 300)); }
  await page.waitForTimeout(3000);
  // Wait for P101 card text
  let p101Visible = false;
  try { await page.getByRole("heading", { name: "P101" }).waitFor({ timeout: 20000 }); p101Visible = true; } catch {}
  const text1 = await bodyText(page);
  check("twin shows P101 room card (snapshot rendered)", p101Visible || text1.includes("P101"), text1.slice(0, 250));
  const mode1 = /Streaming/.test(text1) ? "Streaming" : /Polling/.test(text1) ? "Polling" : "unknown";
  console.log(`INFO mode_before_abort=${mode1} stream_reqs=${streamReqs.length}`);
  await page.screenshot({ path: SHOT("shot-twin-before-abort.png") }).catch(() => {});

  // --- Abort /rooms/stream, then change data via API, expect poll update ---
  // Playwright route() only intercepts NEW requests, so reload after
  // installing abort: the re-opened stream fails (real stream-dead scenario).
  await page.route("**/rooms/stream*", (route) => route.abort("failed"));
  console.log("INFO route abort installed for /rooms/stream; reloading twin");
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3000);
  const textAbort = await bodyText(page);
  console.log(`INFO after reload+abort mode=${/Streaming/.test(textAbort) ? "Streaming" : /Polling/.test(textAbort) ? "Polling" : "unknown"} stream_reqs=${streamReqs.length}`);
  await page.screenshot({ path: SHOT("shot-twin-stream-aborted.png") }).catch(() => {});

  // Create a visit + assign to P101 via API (waiting_count 0 -> 1 on P101)
  const phone = `9900000${String(Date.now()).slice(-3)}`;
  const visitRes = await api("/rooms/visits", {
    method: "POST", token: staffToken,
    body: { name: "Probe Patient", age: 33, phone, service: "general", priority: "regular", idempotency_key: `probe-${Date.now()}` },
  });
  check("create visit via API", visitRes.status === 200 || visitRes.status === 201, `status=${visitRes.status} ${JSON.stringify(visitRes.json).slice(0, 200)}`);
  const patientId = visitRes.json.id ?? visitRes.json.patient_id;
  // Fresh snapshot version for P101
  const snap1 = await api("/rooms/snapshot?service=general", { token: staffToken });
  const p101v = (snap1.json.rooms || []).find((r) => r.code === "P101");
  const assignRes = await api("/rooms/assignments", {
    method: "POST", token: staffToken,
    body: { patient_id: patientId, room_id: roomIdByCode.P101, expected_room_version: p101v?.room_version, idempotency_key: `probe-assign-${Date.now()}` },
  });
  check("assign visit to P101 via API", assignRes.status === 200 || assignRes.status === 201, `status=${assignRes.status} ${JSON.stringify(assignRes.json).slice(0, 250)}`);

  const snap2 = await api("/rooms/snapshot?service=general", { token: staffToken });
  const p101after = (snap2.json.rooms || []).find((r) => r.code === "P101");
  const waitingAfter = p101after?.waiting_count ?? null;
  console.log(`INFO P101 waiting_after_api=${waitingAfter} (before=${waitingBefore})`);
  check("API waiting_count increased", waitingAfter !== null && waitingBefore !== null && waitingAfter > waitingBefore, `before=${waitingBefore} after=${waitingAfter}`);

  // Page must catch up via poll within ~12s (5s interval) WITHOUT stream.
  // Read P101 card's Waiting number from DOM.
  async function p101WaitingInDom() {
    return page.evaluate(() => {
      const cards = [...document.querySelectorAll("article")];
      const card = cards.find((c) => c.querySelector("h2")?.textContent?.includes("P101"));
      if (!card) return null;
      const dds = [...card.querySelectorAll("dd")].map((d) => d.textContent.trim());
      return dds.length ? Number(dds[0]) : null;
    });
  }
  let domWaiting = await p101WaitingInDom().catch(() => null);
  console.log(`INFO dom_waiting_immediately=${domWaiting}`);
  let pollUpdated = domWaiting === waitingAfter;
  const deadline = Date.now() + 20000;
  while (!pollUpdated && Date.now() < deadline) {
    await page.waitForTimeout(2000);
    domWaiting = await p101WaitingInDom().catch(() => null);
    console.log(`INFO poll check dom_waiting=${domWaiting} expected=${waitingAfter} text_mode=${(await bodyText(page)).match(/Streaming|Polling/)?.[0]}`);
    pollUpdated = domWaiting === waitingAfter;
  }
  check("page updates via poll after stream abort (waiting_count in DOM)", pollUpdated, `dom=${domWaiting} expected=${waitingAfter}`);
  const text2 = await bodyText(page);
  console.log(`INFO mode_after_abort=${/Streaming/.test(text2) ? "Streaming(stale?)" : /Polling/.test(text2) ? "Polling" : "unknown"} stream_reqs_total=${streamReqs.length}`);
  check("header shows Polling after abort (or updated anyway)", /Polling/.test(text2) || pollUpdated, text2.slice(0, 200));
  await page.screenshot({ path: SHOT("shot-twin-after-abort.png") }).catch(() => {});

  await browser.close();
  console.log(failures === 0 ? "OVERALL PASS" : `OVERALL FAIL (${failures} failures)`);
  process.exit(failures === 0 ? 0 : 1);
}
main().catch((e) => { console.error("PROBE ERROR", e?.message || e); process.exit(2); });
