# A11Y VÒNG 88 — 45 key clinic.* P2 còn thiếu (parity 482 → 527)

Ngày: 2026-12-18 · Lane: UX-A11Y · Không browser, không `next build`, không sửa file 3D/2D.

## 0. Kết quả

| Hạng mục | Trước | Sau |
|---|---|---|
| `lib/i18n.tsx` sha256 | `2be5a3d3…` | **`d1a3c4c5…`** |
| `components/LanguageSwitcher.tsx` | `4873da8f…` | `4873da8f…` (không đổi) |
| `components/SkipLink.tsx` | `f3dc44cb…` | `f3dc44cb…` (không đổi) |
| `app/globals.css` | `e0d8e6ad…` | `e0d8e6ad…` (không đổi) |
| Parity EN / HI | 482 / 482 | **527 / 527** (+45 clinic P2) |
| enOnly / hiOnly / duplicate | 0 / 0 / 0 | **0 / 0 / 0** |
| Placeholder keys / call sites | 24 / 26 | **34 / 32** (+10 key; +6 site do Ops áp key v86) |
| Placeholder mismatch | 0 | **0** (noVars=0 MISSING=0 EXTRA=0) |
| String matrix | 482×2×2 | **527×2×2 = 2108 calls, 0 violation** |
| Regression v88 | 39 assertion | **42 assertion, EXIT 0** (2.1s) |
| `tsc --noEmit` toàn project | 0 | **EXIT 0**, 0 dòng, 48.93s |
| `eslint` 3 file owned | 0 | **EXIT 0**, 0 dòng, 66.42s |

## A. 46 key P2 thiếu theo 3D_VONG67_REPORT — thêm 45, bỏ 1 trùng nghĩa

- **Đã thêm 45 key** đúng tên/tứ tự theo `CLINIC_KEYS_BATCH2.md` hàng 41–86 (trừ 1 key dưới).
  EN 45/45 khớp nguyên văn bảng; HI 45/45 nguyên văn bảng (Devanagari thật); 0 key EN-both.
- **KHÔNG thêm 1 key trùng nghĩa**: `clinic.2dWaitSimLower` (VI "đang chờ (minh họa)", EN "waiting (illustrative)")
  trùng nghĩa với key đã có **`clinic.waitingSim`** (VI "Đang chờ (minh họa)", EN "Waiting (illustrative)"),
  chỉ khác hoa/thường. Đề nghị lane 3D/2D dùng key cũ `clinic.waitingSim` (có thể CSS `lowercase` nếu cần).
  Vì vậy parity = 482 + 45 = **527** (không phải 528).

### 10 placeholder key mới (placeholder keys 24 → 34)

| Key | Placeholder |
|---|---|
| `clinic.copyLinkTitle` | `{code}` `{name}` |
| `clinic.sortStatus` | `{label}` |
| `clinic.listCount` | `{n}` |
| `clinic.headerMeta3d` | `{rooms}` `{open}` |
| `clinic.headerMeta2d` | `{rooms}` `{open}` |
| `clinic.waitBusyBadge` | `{mins}` |
| `clinic.waitBadge` | `{mins}` |
| `clinic.waitCardLine` | `{n}` `{mins}` |
| `clinic.waitPanelLine` | `{n}` `{mins}` |
| `clinic.2dClosedNotice` | `{hours}` |

Call sites 26 → 32: +6 site vào `app/admin/page.tsx` + `app/doctor/page.tsx` cho 6 key v86 Ops vừa áp
(`admin.alertBottlenecks`, `admin.autoRefreshLast`, `admin.statAvgWait`, `admin.queueLoad`, `admin.waitingHint`,
`doctor.statWaitingHint`), MISSING=0 EXTRA=0. Các placeholder key mới của v88 chưa có call site (chưa lane nào áp).

## B. Bảng 45 key đã thêm (nguyên văn bảng Ops)

| # | Key | EN | HI |
|---:|---|---|---|
| 0 | `clinic.roomListTitle` | Room list | कक्ष सूची |
| 1 | `clinic.sortRelevance` | By relevance | प्रासंगिकता के अनुसार |
| 2 | `clinic.sortMapOrder` | By map order | नक्शा क्रम के अनुसार |
| 3 | `clinic.emptyOpen` | No open rooms match the current filters. | वर्तमान फ़िल्टर से कोई खुला कक्ष मेल नहीं खाता। |
| 4 | `clinic.emptySearch` | No rooms found. Try another keyword, e.g. “heart”, “pediatric”, “eye”. | कोई कक्ष नहीं मिला। दूसरा शब्द आज़माएँ, जैसे “हृदय”, “बाल”, “आँख”। |
| 5 | `clinic.filterNoneTitle` | No rooms match the current filters | वर्तमान फ़िल्टर से कोई कक्ष मेल नहीं खाता |
| 6 | `clinic.hintTouchShort` | Tap a room to view · Pinch to zoom | देखने के लिए कक्ष पर टैप करें · ज़ूम के लिए दो उँगलियाँ |
| 7 | `clinic.walkTitle` | In walk mode | वॉक मोड में हैं |
| 8 | `clinic.resetRouteLabel` | Return to route start | मार्ग के प्रारंभ पर लौटें |
| 9 | `clinic.resetRouteText` | Back to gate | गेट पर लौटें |
| 10 | `clinic.orbitLeft` | Rotate view left | दृश्य बाएँ घुमाएँ |
| 11 | `clinic.orbitRight` | Rotate view right | दृश्य दाएँ घुमाएँ |
| 12 | `clinic.turnLeftHold` | Hold to turn left while walking | चलते समय बाएँ मुड़ने के लिए दबाए रखें |
| 13 | `clinic.turnRightHold` | Hold to turn right while walking | चलते समय दाएँ मुड़ने के लिए दबाए रखें |
| 14 | `clinic.turnLeftTitle` | Turn left (Q) | बाएँ मुड़ें (Q) |
| 15 | `clinic.turnRightTitle` | Turn right (E) | दाएँ मुड़ें (E) |
| 16 | `clinic.turnLeftHoldTitle` | Hold to turn left (Q) | बाएँ मुड़ने के लिए दबाए रखें (Q) |
| 17 | `clinic.turnRightHoldTitle` | Hold to turn right (E) | दाएँ मुड़ने के लिए दबाए रखें (E) |
| 18 | `clinic.holdForward` | Hold to move forward | आगे बढ़ने के लिए दबाए रखें |
| 19 | `clinic.holdBack` | Hold to move back | पीछे जाने के लिए दबाए रखें |
| 20 | `clinic.footerNote` | Wayfinding note: Main gate (South) → Lobby P404 → Reception P203 to register → Waiting area P303 → Clinic rooms by department. West Wing has vaccination, blood draw and infusion. Emergency (ER), ICU and Operating Rooms are in East Wing — ambulances use the separate east entrance, not the main gate. Waiting counts on the map are illustrative; see actual queues at | मार्ग नोट: मुख्य गेट (दक्षिण) → लॉबी P404 → पंजीकरण के लिए रिसेप्शन P203 → प्रतीक्षा क्षेत्र P303 → विभाग अनुसार क्लिनिक कक्ष। पश्चिम विंग में टीकाकरण, रक्त नमूना और इन्फ्यूशन है। आपातकाल (ER), ICU और ऑपरेशन थिएटर पूर्व विंग में हैं — एम्बुलेंस पूर्व द्वार से आती है, मुख्य गेट से नहीं। नक्शे पर प्रतीक्षा संख्या उदाहरणात्मक है; वास्तविक कतार देखें: |
| 21 | `clinic.webglError` | Could not load the 3D map. The room list below still lets you select and view room details. | 3D नक्शा लोड नहीं हो सका। नीचे की कक्ष सूची से कक्ष चुनकर विवरण देखा जा सकता है। |
| 22 | `clinic.webglRecovering` | 3D graphics were interrupted and are recovering… The room list below is still usable. | 3D ग्राफ़िक्स बाधित हुआ, पुनर्प्राप्ति जारी है… नीचे की कक्ष सूची अभी भी उपयोगी है। |
| 23 | `clinic.journeyRouteError` | Could not build the journey route. | यात्रा मार्ग नहीं बनाया जा सका। |
| 24 | `clinic.registerTitle` | Register: | पंजीकरण: |
| 25 | `clinic.bookAheadTitle` | Book an appointment: | अपॉइंटमेंट बुक करें: |
| 26 | `clinic.copyLinkTitle` | Copy link to {code} — {name} | {code} — {name} का लिंक कॉपी करें |
| 27 | `clinic.sortStatus` | Sorting by: {label} | क्रम: {label} |
| 28 | `clinic.listCount` | Room list ({n}) | कक्ष सूची ({n}) |
| 29 | `clinic.headerMeta3d` | {rooms} rooms · {open} open · Tap a room for details · choose Overview or Walk for the 3D tour | {rooms} कक्ष · {open} खुले · विवरण के लिए कक्ष पर टैप करें · 3D भ्रमण के लिए Overview या Walk चुनें |
| 30 | `clinic.headerMeta2d` | {rooms} rooms · {open} open · Tap a room for details & directions from the main gate | {rooms} कक्ष · {open} खुले · विवरण और मुख्य गेट से रास्ते के लिए कक्ष पर टैप करें |
| 31 | `clinic.waitBusyBadge` | Long wait ~{mins} min (illustrative) | लंबी प्रतीक्षा ~{mins} मिनट (उदाहरणात्मक) |
| 32 | `clinic.waitBadge` | Wait ~{mins} min (illustrative) | प्रतीक्षा ~{mins} मिनट (उदाहरणात्मक) |
| 33 | `clinic.waitCardLine` | ~{n} people waiting · estimated ~{mins} min (illustrative) | ~{n} लोग प्रतीक्षा में · अनुमानित ~{mins} मिनट (उदाहरणात्मक) |
| 34 | `clinic.waitPanelLine` | ~{n} people · estimated wait ~{mins} min | ~{n} लोग · अनुमानित प्रतीक्षा ~{mins} मिनट |
| 35 | `clinic.2dNoOnline` | does not accept online registration | ऑनलाइन पंजीकरण स्वीकार नहीं करता |
| 36 | `clinic.2dReceptionTitle` | Go to Reception & Registration (P203): | रिसेप्शन और पंजीकरण (P203) पर जाएँ: |
| 37 | `clinic.2dReceptionNote` | Go to reception P203 to be assigned a room | कक्ष आवंटन के लिए रिसेप्शन P203 पर जाएँ |
| 38 | `clinic.2dBookingNotice` | This room does not accept online registration — go to Reception P203 for staff to assign a room. | यह कक्ष ऑनलाइन पंजीकरण स्वीकार नहीं करता — कक्ष आवंटन के लिए रिसेप्शन P203 पर जाएँ। |
| 39 | `clinic.2dClosedNotice` | This room is not accepting patients ({hours}). Directions and services are still viewable; booking is only available once the room reopens. | यह कक्ष मरीज़ स्वीकार नहीं कर रहा ({hours})। रास्ता और सेवाएँ देखी जा सकती हैं; बुकिंग केवल कक्ष दोबारा खुलने पर उपलब्ध है। |
| 40 | `clinic.2dBadgeOpenShort` | Open | खुला |
| 41 | `clinic.2dBadgeClosedShort` | Closed | बंद |
| 42 | `clinic.2dWaitShort` | wait (sim) | प्रतीक्षा (उदा.) |
| 44 | `clinic.shortWait` | Wait ~ | प्रतीक्षा ~ |
| 45 | `clinic.longWait` | Long wait | लंबी प्रतीक्षा |

*(Số thứ tự bảng trên đánh theo 45 key đã thêm; `clinic.2dWaitSimLower` không có trong bảng.)*

## C. Verify

- `a11y_v88_regress.mjs` **EXIT 0 / 42 assertion** (2.1s): parity 527/527, dup 0, no enOnly/hiOnly,
  placeholder parity mismatch 0, placeholder call sites 34 keys/32 sites noVars=0 MISSING=0 EXTRA=0,
  12 hostile, vars 7/7, P1 7/7+throw, listener 2/0/1/2/0, setLocale A1–A4, 404 3 t()/0 hard, 2x2 4/4,
  skipToContent, clinic.* 125/125 (11 placeholder keys), batch1, batch2 P1 20/20, P2 first 20 20/20,
  P2 next 20 20/20, remaining 45/45 EN+HI exact, 10 placeholder key mới, duplicate không thêm,
  admin/doctor w1 32/32, w2 30/30, w2 lô3 30/30, reuse keys, cancel terminology,
  matrix 527×2×2 = 2108 call 0 violation, switcher (a)–(d) 5.25:1.
- Control âm: thêm `{extra}` vào EN `clinic.shortWait` ở bản copy scratch (I18N_PATH) ⇒ 5 FAIL
  (placeholder mismatch=1, keys 35/12, enExact=44/45, phKeys=11), **EXIT 1**. File gốc không đổi.
- `tsc --noEmit` EXIT 0 (0 dòng, 48.93s); `eslint` 3 file owned EXIT 0 (0 dòng, 66.42s).
