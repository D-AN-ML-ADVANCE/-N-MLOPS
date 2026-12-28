# 3D lane vòng72 — XỬ 4 DEAD KEY `clinic.shortWait` / `waitAria` / `waitAriaBusySuffix` / `waitAriaNoQueueSuffix`

Ngày: 2026-12-18 · Lane **SCENE-3D** · Repo `frontend/`
Chỉ đọc/kiểm `app/clinic-2d/Clinic3DClient.tsx` (+ 9 file `app/clinic-2d/clinic3d/*`), harness/report. Không sửa `lib/i18n.tsx` (`3ce1edb5`), `lib/clinic-shared.ts` (`66b880e8`), `Clinic2DClient.tsx`, `components/**`, `app/globals.css`. Không git commit/push, không `next build`, không browser, không claim GPU.

## 0. Kết luận ngắn

**Không sửa code.** Cả 4 key đều KHÔNG có site đúng nghĩa (kể cả hardcoded) trong 3D lane hay bất kỳ file live nào ngoài `lib/i18n.tsx` → đề xuất coordinator **xoá 4 key khỏi dict** (parity 672 → 668). `Clinic3DClient.tsx` giữ nguyên hash **`6ad0f97bc385a9db`** (179 call / 159 key).

## 1. Hash (trước == sau)

| File | Trước | Sau |
|---|---|---|
| `app/clinic-2d/Clinic3DClient.tsx` | `6ad0f97bc385a9db` | **`6ad0f97bc385a9db`** (không đổi) |
| `app/clinic-2d/clinic3d/*` (9 file) | 89b983b6 / 9c62c29b / 4e6ba0e7 / 7b69d11d / 0f59bdfb / 0ebb2d2d / 203c29a3 / dc7907bc / 7c6eaa60 | nguyên vẹn |
| `lib/i18n.tsx` | `3ce1edb5` | `3ce1edb5` (không sửa) |
| `lib/clinic-shared.ts` | `66b880e8` | `66b880e8` (không sửa) |

## 2. Bảng key → hành động (kèm file:dòng + chuỗi hiện tại)

| Key | Dict EN / HI | Site live ngoài dict | Quyết định lane 3D | Ghi chú |
|---|---|---|---|---|
| `clinic.shortWait` | `"Wait ~"` / `"प्रतीक्षा ~"` | **0** (66 file live quét AST, 0 call, 0 literal) | **Đề xuất XOÁ** | Fragment không có site đứng riêng. Các chỗ chờ đều dùng key trọn câu: `waitBadge` (`Clinic3DClient.tsx:1184,1219`), `waitBusyBadge` (`:991,1219`), `waitCardLine` (`:1229`), `waitPanelLine`/`waitPanelLineBusy` (`:1010-1012`). Không có template `"Wait ~" + {mins}` nào bị hardcode. |
| `clinic.waitAria` | `"{code} — {name}, estimated wait about {mins} min (illustrative figures)"` / HI | **0** | **Đề xuất XOÁ** | Đã bị thay bởi câu trọn `roomAriaBusy` / `roomAriaWait` (v71). |
| `clinic.waitAriaBusySuffix` | `", long queue"` / `", लंबी कतार"` | **0** | **Đề xuất XOÁ** | Không còn chuỗi `", long queue"` hardcoded trong lane 3D (S3). `roomAriaBusy` (`:1198`) đã gộp sẵn "estimated long wait ~{mins} min". |
| `clinic.waitAriaNoQueueSuffix` | `", no queue"` / `", कोई कतार नहीं"` | **0** | **Đề xuất XOÁ** | Không còn chuỗi `", no queue"` hardcoded (S3). `roomAriaNoQueue` (`:1200`) đã gộp sẵn ", no queue"/", कोई कतार नहीं". |

### Vì sao KHÔNG áp `waitAria` + suffix vào aria-label hàng chờ

Site aria-label hiện tại (`app/clinic-2d/Clinic3DClient.tsx:1194-1200`):

- `:1194-1195` phòng đóng: `${room.code} — ${room.nameVi}, ${statusText}` (literal, không thuộc 4 key)
- `:1198` `t("clinic.roomAriaBusy", { code, name, status: statusText, n: room.queueNow, mins: room.waitMins })`
- `:1199` `t("clinic.roomAriaWait", { code, name, status: statusText, n: room.queueNow, mins: room.waitMins })`
- `:1200` `t("clinic.roomAriaNoQueue", { code, name, status: statusText })`

Áp `waitAria` + suffix sẽ (a) trùng lặp/đè lên template trọn câu đang tốt hơn (có `{status}` và `{n}` người chờ), (b) lùi chất lượng a11y (mất status và số người chờ), (c) không còn lý do tồn tại của 2 suffix. Vì vậy lane 3D **không áp** mà báo xoá.

## 3. Bằng chứng (harness đọc dict THẬT EN+HI)

`v72_deadkey_audit.js`: **11/11 PASS, FAIL=0, EXIT 0** (`v72-deadkey-audit.log`)

- D0-D3: cả 4 key có trong EN+HI, in đúng giá trị.
- S1: quét AST `t("clinic.…")` trên **66 file live** (`app/`, `lib/`, `components/`, trừ `lib/i18n.tsx`) → **0 site** cho 4 key.
- S2: quét mọi string/template literal → **0 mention** tên 4 key ngoài `i18n.tsx`.
- S3: quét 10 file lane 3D → **0 literal** bằng fragment ("Wait ~", "long queue", "no queue").
- S4: `roomAriaBusy/Wait/NoQueue` đúng **3 site**, tất cả ở `Clinic3DClient.tsx:1198-1200`.
- **Control âm**: C1 chèn `t("clinic.waitAria", …)` → bắt; C2 chèn literal `", long queue"` → bắt; C3 chèn `"Wait ~"` → bắt (3/3).

## 4. Gate chạy lại trên cây hiện tại (không sửa gì, tất cả EXIT 0)

| Suite | Kết quả |
|---|---|
| 43/43 regression (`v71_regress_3d.js`, baseline `6ad0f97b`, 1262/1261 dòng) | **43/43 PASS** |
| i18n verify (`v71_i18n_verify.js`) | **27/27 PASS + 6/6 control** (179 call / 159 key; 8 điểm nhãn minh họa vẫn nguyên; 4 dead key không dùng) |
| Context loss/restore latch (`v70_context_handlers.js`) | **FAIL=0** (12/12). (`v62_audit_webgl_latch.js` cũ pin sha v53 nên từ chối chạy — superseded, không phải lỗi source.) |
| rAF coalescing (`v62_raf-harness.mjs`) | **PASS EXIT 0** |
| Allocation probes (`v62_alloc_audit_AFTER.js`) | **EXIT 0** |
| Dispose idempotency (`v62_dispose_audit.js`) | **FAIL=0** (18/18) |
| Cross-id 2D↔3D (`v71_crossid.js`) | **FAIL=0** (13/13) |
| Shared equivalence (`v71_shared_equivalence.js`) | **FAIL=0** (10/10) |
| Canvas a11y census (`v71_canvas_a11y.js`) | **26/26 PASS** |
| SkipLink + main (`v63_skip_main.js`) | **FAIL=0** (13/13) |
| Palette EXACT-only (`v69_palette_proof.mjs`) | **34/34 PASS** |
| `f`/Esc fullscreen (`v71_f_fullscreen_harness.js`) | **9/9 PASS** |
| `tsc --noEmit` toàn project | **EXIT 0, 0 dòng** (`v72-tsc.log`) |
| `eslint` 10 file lane 3D | **EXIT 0, 0 dòng** (`v72-eslint.log`) |

## 5. Phần chờ coordinator quyết

1. **Xoá 4 key** khỏi `lib/i18n.tsx` (EN+HI, 8 dòng) — ngoài lane 3D. Sau khi xoá: parity 672 → **668**; cần chạy lại parity/placeholder matrix của coordinator; lane 3D không cần đổi gì (0 call).
2. Không có thay đổi nào khác chờ lane này. `Clinic3DClient.tsx` giữ `6ad0f97bc385a9db`.
