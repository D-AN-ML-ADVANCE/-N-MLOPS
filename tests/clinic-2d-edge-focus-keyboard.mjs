#!/usr/bin/env node
/**
 * clinic-2d-edge-focus-keyboard.mjs
 * Extended keyboard + focus tests for /clinic-2d, driven over real CDP
 * Input.dispatchKeyEvent against Microsoft Edge (preferred) or a local
 * Chromium fallback. No synthetic `dispatchEvent(new KeyboardEvent)`:
 * keys go through the browser input pipeline, so trusted Tab order,
 * Space/Enter activation and :focus-visible matching are genuine.
 *
 * Usage:
 *   node tests/clinic-2d-edge-focus-keyboard.mjs [--url http://127.0.0.1:8794/clinic-2d/classic]
 *        [--shots DIR] [--keep-open] [--browser edge|chromium] [--port 9333]
 * Env: EDGE_BIN=/path/to/browser  CLINIC2D_URL=...
 * Exit: 0 = all checks pass (WARN allowed), 1 = at least one FAIL, 2 = setup error.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { writeFileSync } from "node:fs";

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : def; };
const URL_ = opt("url", process.env.CLINIC2D_URL || "http://127.0.0.1:8794/clinic-2d/classic");
const SHOTS = opt("shots", "");
const PORT = Number(opt("port", "9333"));
const WANT = opt("browser", "edge");
const KEEP = args.includes("--keep-open");

const EDGE_CANDIDATES = [
  process.env.EDGE_BIN,
  "/mnt/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/mnt/c/Program Files/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/microsoft-edge", "/usr/bin/microsoft-edge-stable", "/usr/bin/msedge",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
].filter(Boolean);
const CHROMIUM_CANDIDATES = [
  process.env.CHROMIUM_BIN,
  `${process.env.HOME}/.cache/ms-playwright/chromium-1260/chrome-linux64/chrome`,
  `${process.env.HOME}/.cache/ms-playwright/chromium-1259/chrome-linux64/chrome`,
  `${process.env.HOME}/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome`,
  "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser",
].filter(Boolean);

function pick(cands) { for (const c of cands) if (existsSync(c)) return c; return null; }
const BIN = WANT === "chromium" ? pick(CHROMIUM_CANDIDATES) : (pick(EDGE_CANDIDATES) || pick(CHROMIUM_CANDIDATES));
const KIND = !BIN ? "none" : /msedge|microsoft-edge/i.test(BIN) ? "Edge" : "Chromium(fallback)";
if (!BIN) { console.error("SETUP-FAIL no Edge/Chromium binary found (set EDGE_BIN)"); process.exit(2); }

// ---------- tiny CDP client ----------
let seq = 0; const pending = new Map(); let ws;
function send(method, params = {}) {
  return new Promise((res, rej) => { const id = ++seq; pending.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params })); });
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function ev(expr) {
  const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error("eval: " + JSON.stringify(r.exceptionDetails).slice(0, 400));
  return r.result.value;
}
async function waitFor(expr, timeout = 6000, poll = 120) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) { try { if (await ev(expr)) return true; } catch {} await sleep(poll); }
  return false;
}
const KEYCODE = { Tab: 9, Enter: 13, Escape: 27, " ": 32, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Backspace: 8 };
const CODE = { Tab: "Tab", Enter: "Enter", Escape: "Escape", " ": "Space", ArrowLeft: "ArrowLeft", ArrowUp: "ArrowUp", ArrowRight: "ArrowRight", ArrowDown: "ArrowDown", Backspace: "Backspace", "+": "Equal", "=": "Equal", "-": "Minus", "_": "Minus", "0": "Digit0" };
async function key(kind, k) {
  const p = { key: k, code: CODE[k] || k, windowsVirtualKeyCode: KEYCODE[k] || 0, nativeVirtualKeyCode: KEYCODE[k] || 0 };
  if (kind === "keyDown" && k.length === 1 && k !== " ") { p.text = k; }
  if (kind === "keyDown" && k === "Enter") p.text = "\r"; // native button activation in Chromium
  await send("Input.dispatchKeyEvent", { type: kind, ...p });
}
async function press(k) { await key("keyDown", k); await sleep(30); await key("keyUp", k); await sleep(k === "Tab" ? 35 : 120); }
async function pressShiftTab() {
  const p = { key: "Tab", code: "Tab", windowsVirtualKeyCode: 9, modifiers: 8 };
  await send("Input.dispatchKeyEvent", { type: "keyDown", ...p }); await sleep(30);
  await send("Input.dispatchKeyEvent", { type: "keyUp", ...p }); await sleep(120);
}
const focusDesc = () => ev(`(() => { const a = document.activeElement; if (!a || a === document.body) return {tag:'BODY'}; const r = a.getBoundingClientRect(); const cs = getComputedStyle(a); return { tag: a.tagName, id: a.id || '', cls: (a.getAttribute('class')||'').slice(0,60), label: a.getAttribute('aria-label') || a.getAttribute('aria-labelledby') || (a.textContent||'').trim().slice(0,60), role: a.getAttribute('role'), tabindex: a.getAttribute('tabindex'), pressed: a.getAttribute('aria-pressed'), current: a.getAttribute('aria-current'), top: Math.round(r.top), left: Math.round(r.left), w: Math.round(r.width), h: Math.round(r.height), outline: cs.outlineStyle + '/' + cs.outlineWidth, shadow: cs.boxShadow !== 'none' }; })()`);
const viewBox = () => ev(`document.querySelector('svg[tabindex]')?.getAttribute('viewBox')`);
const selTitle = () => ev(`document.getElementById('clinic-room-title')?.textContent?.trim()`);
const selCode = () => ev(`document.querySelector('[aria-pressed="true"] .svg-room, .svg-room[aria-pressed="true"]')?.getAttribute('aria-label')?.slice(0,10)`);

// ---------- results ----------
const results = [];
function check(id, name, pass, detail = "", hard = true) {
  const st = pass ? "PASS" : hard ? "FAIL" : "WARN";
  results.push({ id, name, st, detail });
  console.log(`${st} ${id} ${name}${detail ? " — " + detail : ""}`);
}
async function shot(name) {
  if (!SHOTS) return;
  try {
    const r = await send("Page.captureScreenshot", { format: "png" });
    writeFileSync(join(SHOTS, name + ".png"), Buffer.from(r.data, "base64"));
    console.log(`  shot ${name}.png`);
  } catch (e) { console.log(`  shot ${name} failed: ${e.message}`); }
}

// ---------- main ----------
const IS_WIN_EDGE = /\\.exe$/i.test(BIN);
const profile = IS_WIN_EDGE ? `C:\\temp\\edge-clinic2d-${PORT}` : mkdtempSync(join(tmpdir(), "edge-clinic2d-"));
const browser = spawn(BIN, [`--remote-debugging-port=${PORT}`, "--remote-debugging-address=127.0.0.1", "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check", "--window-size=1366,1000", `--user-data-dir=${profile}`, "about:blank"], { stdio: ["ignore", "pipe", "pipe"] });
browser.stderr.on("data", () => {});
let exitCode = 0;
try {
  // attach
  let wsUrl = null;
  for (let i = 0; i < 60 && !wsUrl; i++) {
    await sleep(500);
    try { const j = await (await fetch(`http://localhost:${PORT}/json/list`)).json(); wsUrl = j.find(t => t.type === "page")?.webSocketDebuggerUrl?.replace("ws://[::1]", "ws://localhost").replace("ws://127.0.0.1", "ws://localhost"); } catch {}
  }
  if (!wsUrl) { console.error(`SETUP-FAIL CDP ws not available on :${PORT} (binary ${BIN})`); process.exit(2); }
  ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { const p = pending.get(d.id); pending.delete(d.id); d.error ? p.rej(new Error(JSON.stringify(d.error))) : p.res(d.result); } };
  await send("Page.enable"); await send("Runtime.enable"); await send("DOM.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1366, height: 1000, deviceScaleFactor: 1, mobile: false });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `localStorage.setItem('queueless.locale', 'vi')` });
  await send("Page.navigate", { url: URL_ });
  if (!await waitFor(`document.querySelectorAll('.svg-room').length >= 40 && !!document.getElementById('clinic-room-title')`, 15000))
    { console.error("SETUP-FAIL page did not render 40+ rooms at " + URL_); process.exit(2); }
  await sleep(800);
  // Wait for React hydration (handlers attach only after fibers appear)
  await waitFor(`Object.keys(document.querySelector('svg[tabindex]')||{}).some(k=>k.startsWith('__reactProps'))`, 20000);
  await sleep(600);
  console.log(`# ${KIND} ${BIN}\n# ${URL_}`);
  const initialVB = await viewBox();
  const initialTitle = await selTitle();

  // F1 skip-link: first Tab lands on it, it becomes visible, Enter moves focus to room list
  await press("Tab");
  let f = await focusDesc();
  check("F1a", "first Tab -> skip-link", /skip-link/.test(f.cls || ""), JSON.stringify(f));
  for (let i = 0; i < 12 && !/skip-link/.test(f.cls || ""); i++) {
    await press("Tab");
    f = await focusDesc();
  }
  if (!/skip-link/.test(f.cls || "")) throw new Error("Skip link unreachable");
  await sleep(200);
  f = await focusDesc();
  check("F1b", "skip-link visible while focused (top>=0)", f.top >= 0, `top=${f.top}`);
  await shot("f1-skip-link-focused");
  await press("Enter");
  await sleep(400);
  f = await focusDesc();
  check("F1c", "Enter on skip-link focuses #clinic-room-list", await ev(`!!document.activeElement.closest('#clinic-room-list[open]')`), JSON.stringify(f));
  await press("Escape");

  // F2 Tab-order sweep: bounded, no trap, no body loss, no positive tabindex, key controls reachable
  const positive = await ev(`[...document.querySelectorAll('[tabindex]')].filter(e => Number(e.getAttribute('tabindex')) > 0).length`);
  check("F2a", "no tabindex>0 in DOM", positive === 0, `positive=${positive}`);
  let sawRoom = false;
  const visited = []; let bodyLoss = 0, stuck = 0, prevSig = "";
  for (let i = 0; i < 140; i++) {
    await press("Tab");
    const d = await focusDesc(); const sig = d.id || d.label || d.tag;
    if (sig === prevSig && sig !== "BODY") stuck++; else stuck = 0;
    if (d.tag === "BODY") bodyLoss++;
    sawRoom ||= d.role === "button" && /svg-room/.test(d.cls);
    visited.push(sig);
    if (stuck >= 3) break;
    if (i > 0 && sig === visited[0]) break; // wrapped around
  }
  const seen = (re) => visited.some(s => re.test(s || ""));
  check("F2b", "Tab sweep: focus never lost to BODY mid-order", bodyLoss <= 1, `bodyLoss=${bodyLoss} steps=${visited.length}`);
  check("F2c", "Tab reaches search input", seen(/clinic-room-search/), "");
  check("F2d", "Tab reaches zoom buttons (+/-/0)", seen(/Phóng to/) && seen(/Thu nhỏ/) && seen(/toàn bộ bản đồ/), "");
  check("F2e", "Tab reaches at least one SVG room", sawRoom, `steps=${visited.length}`);
  check("F2f", "no keyboard trap (no element holds focus 3+ Tabs)", stuck < 3, `stuck=${stuck}`);

  // F3 Shift+Tab moves backwards
  await ev(`document.getElementById('clinic-room-search')?.focus()`);
  const before3 = await focusDesc();
  await pressShiftTab();
  const after3 = await focusDesc();
  check("F3", "Shift+Tab from search goes backwards (not search/body)", after3.id !== "clinic-room-search" && after3.tag !== "BODY", `${JSON.stringify(before3.label)} -> ${JSON.stringify(after3.label || after3.id)}`);

  // F4 :focus-visible ring on a room reached by keyboard (real Tab, not .focus())
  await ev(`document.querySelector('svg[tabindex]')?.focus()`); // map container; next Tab should enter controls/rooms
  let roomFocused = null;
  for (let i = 0; i < 60; i++) {
    await press("Tab");
    const ok = await ev(`document.activeElement?.classList?.contains('svg-room')`);
    if (ok) { roomFocused = await ev(`document.activeElement.getAttribute('aria-label')`); break; }
  }
  check("F4a", "keyboard Tab can land on an SVG room (role=button)", !!roomFocused, roomFocused || "");
  if (roomFocused) {
    const ring = await ev(`(() => { const a=document.activeElement, cs=getComputedStyle(a); return {outline: cs.outlineStyle+'/'+cs.outlineWidth, shadow: cs.boxShadow!=='none'}; })()`);
    check("F4b", "focused SVG room shows visible focus indicator (outline or ring)", ring.outline.startsWith("solid") || ring.shadow, JSON.stringify(ring));
    await shot("f4-room-focused");

    // F5 Enter selects the focused room
    await press("Enter"); await sleep(300);
    const pressed = await ev(`document.activeElement?.getAttribute('aria-pressed')`);
    const t5 = await selTitle(); const u5 = await ev(`location.search`); check("F5", "Enter on focused room selects it", pressed === "true" || /room=/.test(u5||"") || t5 !== initialTitle, `pressed=${pressed} title=${t5} url=${u5} room=${roomFocused.slice(0,40)}`);
    check("F5b", "focus retained after Enter selection (not BODY)", (await focusDesc()).tag !== "BODY", "");

    // F6 Space selects a different room (Tab to next room first)
    let other = null;
    for (let i = 0; i < 10 && !other; i++) {
      await press("Tab");
      const cand = await ev(`document.activeElement?.classList?.contains('svg-room') ? document.activeElement.getAttribute('aria-label') : null`);
      if (cand && cand !== roomFocused) other = cand;
    }
    if (other) {
      await press(" ");
      await sleep(300);
      const p2 = await ev(`document.activeElement?.getAttribute('aria-pressed')`);
      check("F6", "Space/Enter on another room selects it", p2 === "true" || /room=/.test(await ev(`location.search`)||""), `other=${other.slice(0, 40)} pressed=${p2} url=${await ev(`location.search`)}`);
    } else check("F6", "Space on another room selects it", false, "no second room reached by Tab");
  } else {
    check("F4b/F5/F6", "room focus-dependent checks", false, "skipped: no room focus");
  }

  // F7/F8 SVG keyboard pan/zoom/reset (focus the svg container first)
  await ev(`document.querySelector('svg[tabindex]')?.focus()`);
  await press("ArrowRight"); await sleep(600);
  const vbPan = await viewBox();
  check("F7", "ArrowRight pans map (viewBox x changes)", !!vbPan && vbPan.split(" ")[0] !== initialVB.split(" ")[0], `${initialVB} -> ${vbPan}`);
  await press("+"); await sleep(600);
  const vbIn = await viewBox();
  const wOf = (v) => Number(v.split(/\s+/)[2]);
  check("F8a", "'+' zooms in (viewBox w shrinks)", !!vbIn && wOf(vbIn) < wOf(vbPan), `${vbPan} -> ${vbIn}`);
  await press("-"); await sleep(600);
  const vbOut = await viewBox();
  check("F8b", "'-' zooms out (viewBox w grows)", !!vbOut && wOf(vbOut) > wOf(vbIn), `${vbIn} -> ${vbOut}`);
  await press("0"); await sleep(600);
  const vbReset = await viewBox();
  check("F8c", "'0' resets to full view (== initial)", vbReset === initialVB, `${vbReset} vs ${initialVB}`);
  check("F8d", "focus stays on map through pan/zoom keys (not BODY)", (await focusDesc()).tag !== "BODY", JSON.stringify(await focusDesc()));

  // F9 arrows/+/-/0 typed in search must NOT pan/zoom the map
  await ev(`document.getElementById('clinic-room-search')?.focus()`);
  const vbBeforeType = await viewBox();
  for (const k of ["+", "-", "0"]) await press(k);
  await sleep(200);
  check("F9", "'+/-/0' while typing in search do not zoom/pan map", (await viewBox()) === vbBeforeType, `${vbBeforeType} vs ${await viewBox()}`);
  await ev(`document.getElementById("clinic-room-search").select()`);
  await press("Backspace");

  // F10 zoom buttons activate via keyboard Enter
  await ev(`document.querySelector('button[aria-label="Phóng to bản đồ"]')?.focus()`);
  const vbB = await viewBox();
  await press("Enter"); await sleep(600);
  const vbB2 = await viewBox();
  check("F10", "Enter on 'Phóng to' button zooms in", wOf(vbB2) < wOf(vbB), `${vbB} -> ${vbB2}`);
  await ev(`document.querySelector('button[aria-label="Xem toàn bộ bản đồ"]')?.focus()`);
  await press("Enter"); await sleep(600);
  check("F10b", "Enter on 'Xem toàn bộ bản đồ' resets view", (await viewBox()) === initialVB, `${await viewBox()}`);

  // F11 search by keyboard + clear button + filter buttons via Space
  await ev(`document.getElementById('clinic-room-search')?.focus()`);
  for (const ch of "P205") await press(ch);
  await sleep(700);
  const rc = await ev(`document.getElementById('clinic-room-result-count')?.textContent?.trim()`);
  check("F11a", "typing 'P205' filters to 1 room (result count)", /^1\s/.test(rc || "") || /phòng hợp/.test(rc || "") && rc.startsWith("1"), rc || "");
  // dimmed rooms must not be tabbable while filtered
  const dimTab = await ev(`[...document.querySelectorAll('.svg-room')].filter(e=>e.getAttribute('tabindex')==='0' && e.getAttribute('aria-hidden')==='true').length`);
  check("F11b", "filtered-out (dim) rooms have tabindex=-1, not 0", dimTab === 0, `dimTabbable=${dimTab}`);
  const cleared = await waitFor(`!!document.querySelector('button[aria-label="Xóa từ khóa tìm kiếm"]')`, 3000);
  if (cleared) {
    await ev(`document.querySelector('button[aria-label="Xóa từ khóa tìm kiếm"]')?.focus()`);
    await press("Enter"); await sleep(400);
    const v = await ev(`document.getElementById('clinic-room-search')?.value`);
    check("F11c", "Enter on 'Xóa từ khóa' clears search box", v === "", `value=${JSON.stringify(v)}`);
  } else check("F11c", "Enter on 'Xóa từ khóa' clears search box", false, "clear button not found");

  // F12 room-list button via keyboard
  await ev(`document.querySelector('button[aria-controls="clinic-room-list"]').focus()`);
  await press("Enter");
  const listOk = await waitFor(`[...document.querySelectorAll('#clinic-room-list[open] li button')].length > 5`, 4000);
  if (listOk) {
    const target = await ev(`(() => { const b=[...document.querySelectorAll('#clinic-room-list[open] li button')].find(x=>/P101|ER|Cấp cứu/i.test(x.textContent)); const el=b||document.querySelectorAll('#clinic-room-list[open] li button')[2]; el?.focus(); return el?.textContent?.trim().match(/^P[0-9]{3}/)?.[0]; })()`);
    await press("Enter"); await sleep(400);
    const cur = await ev(`document.querySelector('#clinic-room-list button[aria-current="true"]')?.textContent?.trim().match(/^P[0-9]{3}/)?.[0]`);
    check("F12", "Enter on room-list item selects it (aria-current moves)", !!cur && cur === target && !await ev(`document.querySelector("#clinic-room-list").open`), `target=${target} current=${cur}`);
  } else check("F12", "Enter on room-list item selects it", false, "room list not found");

  // F13 detail-panel buttons via keyboard: route toggle (Space), copy link (Enter, soft)
  const routeSelector = 'button[aria-pressed]:has(svg.lucide-route)';
  const routeBtn = await ev(`document.querySelector('${routeSelector}')?.getAttribute('aria-pressed')`);
  if (routeBtn != null) {
    await ev(`document.querySelector('${routeSelector}').focus()`);
    if (routeBtn === "true") {
      await press(" ");
      check("F13hide", "Space hides current route", await ev(`!document.getElementById('clinic-route-steps') && document.activeElement.getAttribute('aria-pressed') === 'false'`));
    }
    await press(" "); await sleep(500);
    const shown = await ev(`!!document.getElementById('clinic-route-steps')`);
    const pressedR = await ev(`document.querySelector('${routeSelector}')?.getAttribute('aria-pressed')`);
    check("F13a", "Space on route toggle shows steps + aria-pressed=true", shown && pressedR === "true", `steps=${shown} pressed=${pressedR}`);
    await shot("f13-route-shown");
  } else check("F13a", "Space on route toggle shows steps", false, "route button not found");

  const copyBtn = await ev(`(() => { const b=[...document.querySelectorAll('button')].find(x=>/liên kết/.test(x.textContent)); b?.focus(); return !!b; })()`);
  if (copyBtn) {
    await press("Enter"); await sleep(600);
    const txt = await ev(`document.activeElement.textContent?.trim()`);
    check("F13b", "Enter on copy-link gives copied feedback", /đã sao chép/i.test(txt || ""), txt || "", false);
  }

  // F14 Escape in search clears/blur sanity (soft: behaviour not specified in UI copy)
  await ev(`document.getElementById('clinic-room-search')?.focus()`);
  for (const ch of "tim") await press(ch);
  await press("Escape");
  check("F14", "Escape in search does not lose focus to BODY / crash", (await focusDesc()).tag !== "BODY", JSON.stringify(await focusDesc()));

  console.log(`# initialTitle=${initialTitle}`);
} catch (e) {
  console.error("ERROR", e.stack || e); exitCode = 1;
} finally {
  const fails = results.filter(r => r.st === "FAIL").length;
  const warns = results.filter(r => r.st === "WARN").length;
  console.log(`SUMMARY ${results.length} checks: ${results.length - fails - warns} PASS, ${warns} WARN, ${fails} FAIL`);
  if (fails) exitCode = 1;
  try { ws?.close(); } catch {}
  if (!KEEP) { browser.kill("SIGTERM"); setTimeout(() => { try { browser.kill("SIGKILL"); } catch {} rmSync(profile, { recursive: true, force: true }); }, 400); }
  else console.log(`# keep-open: profile left at ${profile}, pid ${browser.pid}`);
  if (SHOTS) mkdirSync(SHOTS, { recursive: true });
  process.exit(KERNAL_EXIT(exitCode));
}
function KERNAL_EXIT(c) { return c; }
