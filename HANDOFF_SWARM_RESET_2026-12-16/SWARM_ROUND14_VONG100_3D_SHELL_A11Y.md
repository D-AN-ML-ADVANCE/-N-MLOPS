# SWARM ROUND 14 — VÒNG 100: A11Y 3D SHELL (FOCUS TRAP, ROUTE STEPS, CONTRAST, ANNOUNCE)

## 1. Swarm rule cũ (3 lane độc lập)
- Base `8cc3eb2`, `tien-feature`; test build `1Aj5ku9oC2iQTlRR5bYXM` → verify `CaeqCYBUn7yayrDX88fGr`.
- Lane: `scene2d-100` (swan), `scene3d-100` (t-rex), `ux3d-100` (tiger, hoàn tất). Coordinator dừng 2 lane
  còn lại sau ~40 phút chỉ probe (không sửa file, không report) để không chặn round; không có thay đổi
  2D/3D scene trong vòng này.

## 2. Thay đổi (commit `66b1740`, 1 file `Clinic3DClient.tsx`, i18n `6ac75579` không đổi)
`Clinic3DClient.tsx` `538861e1356b1556` → `f00f53b13c30301b`:
- **Fullscreen focus trap**: Tab/Shift+Tab (không Ctrl/Cmd/Alt) khi `document.fullscreenElement === mapSectionRef`
  cycle trong các focusable control của section (wrap first↔last, kể cả khi focus đang ngoài element);
  trước đó Tab thứ 5 rơi ra `<body>` sau fullscreen.
- **Route steps mobile** (`#clinic-route-steps`, max-h-48 overflow-y-auto): thêm `tabIndex={0}` → axe
  `scrollable-region-focusable` serious hết (bàn phím cuộn được 258px trong khung 192px).
- **Active filter chip count badge** (3 chip zone/category/openOnly): `bg-white/20 text-white` (3.68:1) →
  `bg-white text-emerald-800` (6.7:1+), đạt WCAG AA.
- **Repeat Copy link**: lần copy thứ 2 trở đi route qua `announce()` (clear rồi set lại live status) →
  được thông báo lại trong đúng 1 live region; lần đầu vẫn dùng sr-only status span như v97.

## 3. Gates + control âm (verify build `CaeqCYBUn7yayrDX88fGr`)
- `ux3d-100/gate_v100_ux3d.py`: BEFORE **6 FAIL/15** EXIT 1 (chip contrast, repeat-copy announce ×2,
  fullscreen trap ×2, route-steps focusable) → AFTER **15/15 PASS** EXIT 0; `--sim` 15/15, `--sim-neg`
  6 FAIL/15, post-edit pre-rebuild 6 FAIL/15 (đúng kỳ vọng).
  Regression trong gate: Escape rời fullscreen, canvas idle static (demand frameloop), key '2' walk,
  320 touch targets ≥44px, no page errors desktop+mobile, first copy vẫn announce.
- Regression full suite trên verify build: v99 2d 55/55, 3d 15/15, ux 18/18; v97 29/29, 16/16, 18/18;
  v96 meta 2/2, 2d 67/67, 3d 18/18, ux 23/23; v95 44/44; v90 9/9; v91 31/31; v92 6/6+10/10; v93 6/6+4/4;
  verify3d 20/20; layout 41/41; text2d 8/8; polish 9/9; audit 42/42; r2features 34/34. tsc 0, eslint 0.
- Delivery build KHÔNG env **`eH-HaABnKzYz2EmUX2rn6`** (grep 8010 static/server = 0; build từ working tree
  trùng commit `66b1740`), pin v132: `v130` **83/83**, `v131` **42/42**, `v132` **46/46**. Server đã dừng.

## 4. Việc còn lại / rủi ro
- 320×568 map vẫn dưới fold (header ~316px + journey card ~190px → map top ~538px): cần variant journey
  compact trên mobile nếu muốn; chưa làm để tránh regression CTA/steps a11y.
- Heading order H1 → H2(detail) → H3(room list) sibling-level (candidate).
- 2D lane probe ghi nhận: journey card grid overflow ở 320 EN (`gridSW 285 > gridW 228`, nút "Next: P203…"
  rộng 283px vượt section 287px), `<dt>` "Waiting (illustrative)" `sw 111 > cw 98`; chưa sửa (lane bị dừng).
