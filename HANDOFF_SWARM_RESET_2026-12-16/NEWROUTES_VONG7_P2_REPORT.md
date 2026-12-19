# NEWROUTES vòng 7 — Báo cáo áp P2/P3 vào 3 route (journey/reception/twin)

Ngày: 2026-12-19 · Lane: **UI-NEWROUTES** · Repo: `/mnt/d/Hospital-Management-main/Hospital-Management-main`

## 0. Phạm vi & quy tắc

- Chỉ sửa 3 file thuộc lane:
  - `frontend/app/journey/page.tsx`
  - `frontend/app/reception/page.tsx`
  - `frontend/app/reception/twin/page.tsx`
- KHÔNG sửa `frontend/lib/i18n.tsx`, KHÔNG `next build`, KHÔNG commit/push, KHÔNG xoá `.next`, KHÔNG kill process lane khác.
- KHÔNG tạo file `.bak/.orig` (kiểm tra: `find frontend -name '*.bak' -o -name '*.orig'` → rỗng).
- Không có browser: báo cáo chỉ dùng bằng chứng tĩnh/AST/hash, không claim LCP/CLS/INP/FPS/ảnh chụp/a11y-tree runtime.
- Dict thật hiện tại: `frontend/lib/i18n.tsx` **EN=837 HI=837** (sha256 `f1951207e62b415cd28867c488adfb0a97cf424eed0f7b0ffcd194cf80091e2d`), không đổi.

## 1. Tóm tắt thay đổi

Tất cả thay đổi là chuỗi hiển thị → `t("key")`; không đổi logic, class/id/data-*. `reason: "reception transfer"` giữ nguyên literal không dịch.

| File | Site literal `t("…")` trước → sau | Dynamic `t()` | Nội dung P2/P3 |
|---|---:|---:|---|
| `app/journey/page.tsx` | 11 → **23** | 1 (`visitStatusKey`) | 12 key P2 mới (`journey.visitIdLabel`, `visitIdPlaceholder`, `otpHint`, `emptyPrompt`, `statusLine`, `refreshed`, `roomHistoryEmpty`, `from`, `until`, `milestones`, `milestonesEmpty`, `common.loadingEllipsis`); P3 map `visit.status` qua `VISIT_STATUS_KEYS` (`status.*`) |
| `app/reception/page.tsx` | 23 → **62** | 5 (`o.labelKey` x3, `priorityKey`, `statusKey`) | 39 key `reception.*` P2 còn lại; reuse `login.signOut`, `common.dismiss`, `queue.age`, `queue.priority`, `admin.colService`, `hospital.cancel`, `rooms.recommended`; option labels `dept.*`/`priority.*` qua `labelKey`; P3 map `room.position_status` qua `rooms.status.*`; map `visit.priority` qua `PRIORITY_KEYS` khi render `reception.visitMeta` |
| `app/reception/twin/page.tsx` | 9 → **35** | 2 (`o.labelKey`, `statusKey`) | 26 key `twin.*` P2 còn lại; reuse `login.signOut`, `admin.colService`, `admin.colWaiting`, `card.estWait`, `common.minutes`, `rooms.recommended`; option labels `dept.*` qua `labelKey`; P3 map `room.position_status` qua `rooms.status.*`; signal state ghép từ `twin.signalLabel/None/Ago/Fresh/JustNow/Stale` |
| **Tổng** | **43 → 120** | **8** (tổng call `t()` = 128) | 114 key literal unique + dynamic/status keys |

Chi tiết P2/P3:

- 3 file đều đã giữ `<SkipLink />` + `<main id="main">`; không đổi cấu trúc landmark.
- `SERVICE_OPTIONS`/`PRIORITY_OPTIONS` đổi `label` tĩnh → `labelKey` (giá trị `code` giữ nguyên), render `t(o.labelKey)`; 11 label key reception + 6 label key twin được harness kiểm tra trong dict.
- **P3 map enum**:
  - `journey/page.tsx`: `const visitStatusKey = journey ? VISIT_STATUS_KEYS[journey.visit.status] : undefined;` → `visitStatusLabel = visitStatusKey ? t(visitStatusKey) : journey.visit.status;` dùng cho cả badge và `journey.statusLine`. Giá trị lạ ngoài map (`VISIT_STATUS_KEYS`) **giữ nguyên chuỗi thô cũ**.
  - `reception/page.tsx` + `twin/page.tsx`: bảng local `ROOM_STATUS_KEYS` map 6 giá trị `ready/busy/called/paused/unconfirmed/closed` → `rooms.status.*`; `statusKey = ROOM_STATUS_KEYS[room.position_status]`, `statusLabel = statusKey ? t(statusKey) : room.position_status`. Giá trị lạ **giữ nguyên chuỗi thô cũ**. `POSITION_STYLES[room.position_status]` không đổi (class lookup).
  - `reception/page.tsx`: `visit.priority` map qua `PRIORITY_KEYS` (fallback `visit.priority ?? "regular"`).
- `twin/page.tsx`: tín hiệu `signal_fresh`/`signal_age_seconds` giữ nguyên nhánh logic, chỉ thay chuỗi bằng `twin.signal*`; ` · map ({x}, {y})` giữ nguyên KHÔNG-DỊCH.
- Chuỗi DỮ LIỆU giữ nguyên: `journey.next_step`, `row.status`, `row.reason`, `event.type`, `room.code/name`, `visit.service`, `—`, `→`, `reason: "reception transfer"`.

## 2. Bằng chứng harness i18n (đọc dict THẬT EN+HI)

Harness mới: `/home/vuduytien/.jcode/scratch/newroutes/newroutes_i18n_verify_v7.mjs` (kế thừa v6, mở rộng P1+P2+P3).
Chạy:

```
node /home/vuduytien/.jcode/scratch/newroutes/newroutes_i18n_verify_v7.mjs \
  /mnt/d/Hospital-Management-main/Hospital-Management-main/frontend
```

Kết quả (lưu tại `scratch/newroutes/v7_after_final.out`, **EXIT 0**):

```
DICT /mnt/d/Hospital-Management-main/Hospital-Management-main/frontend/lib/i18n.tsx: EN=837 (unsupported=0) HI=837 (unsupported=0)
PASS real dict parsed: EN=837 HI=837
DICT_CHECK missing_hi=0 EN==HI_known_intentional=15
== app/journey/page.tsx: sites BEFORE=11 AFTER=23 (expected 23) unique_keys=23
PASS app/journey/page.tsx: 23 literal t() sites valid (key/vars/EN+HI/no-old-literal)
PASS app/journey/page.tsx: no raw position_status/visit.status JSX display
== app/reception/page.tsx: sites BEFORE=23 AFTER=62 (expected 62) unique_keys=60
PASS app/reception/page.tsx: 62 literal t() sites valid (key/vars/EN+HI/no-old-literal)
  dynamic labelKey sites (t(o.labelKey)) = 11: dept.general, dept.orthopedics, dept.cardiology, dept.dental, dept.neurology, dept.gastro, priority.regular, priority.follow_up, priority.elderly, priority.pregnant, priority.emergency
  ROOM_STATUS_KEYS values = 6: rooms.status.ready, rooms.status.busy, rooms.status.called, rooms.status.paused, rooms.status.unconfirmed, rooms.status.closed
PASS app/reception/page.tsx: no raw position_status/visit.status JSX display
== app/reception/twin/page.tsx: sites BEFORE=9 AFTER=35 (expected 35) unique_keys=35
PASS app/reception/twin/page.tsx: 35 literal t() sites valid (key/vars/EN+HI/no-old-literal)
  dynamic labelKey sites (t(o.labelKey)) = 6: dept.general, dept.orthopedics, dept.cardiology, dept.dental, dept.neurology, dept.gastro
  ROOM_STATUS_KEYS values = 6: rooms.status.ready, rooms.status.busy, rooms.status.called, rooms.status.paused, rooms.status.unconfirmed, rooms.status.closed
PASS app/reception/twin/page.tsx: no raw position_status/visit.status JSX display
TOTAL_SITES BEFORE=43 AFTER=120 UNIQUE_KEYS=114
PASS app/reception/page.tsx: reason: "reception transfer" preserved untranslated
FAILURES=0
```

Harness kiểm tra:
- Key set chính xác từng file (so khớp expected set; thiếu/thừa đều FAIL).
- Mọi key có trong EN **và** HI; EN≠HI; placeholder EN/HI khớp nhau; placeholder khớp đúng biến truyền ở `t(key, {...})`; call không truyền vars mà key có placeholder → FAIL.
- Mọi mảnh literal tĩnh ≥6 ký tự của EN template **đã biến mất** khỏi source (bỏ qua literal dùng trong so sánh `===` như `"waiting"` để không phá điều kiện logic).
- Dynamic `labelKey` (17 key) và `ROOM_STATUS_KEYS` (6 key × 2 file) cũng được kiểm tra tồn tại/EN≠HI/placeholder/no-old-literal.
- AST check không còn JSX expression render thô `room.position_status` / `journey.visit.status`.
- `reason: "reception transfer"` còn nguyên literal.

### 2.1 Control âm (mutation trên bản copy scratch)

Script: `/home/vuduytien/.jcode/scratch/newroutes/v7_controls.mjs` → output `v7_controls.out`, process exit 0 (mọi control đều FAIL gate như kỳ vọng):

| Control | Mutation | Gate exit | Dòng FAIL chứng minh |
|---|---|---:|---|
| 1a (bắt buộc a) | `t("journey.errorLoad")` → `t("journey.errorLoadX")` | **1** | `key "journey.errorLoadX" not in expected set`; `missing in EN dict`; `FAILURES=3` |
| 2b (bắt buộc b) | Xoá dòng HI `"reception.patientName": "रोगी का नाम",` khỏi bản copy `i18n.tsx` | **1** | `dict parity EN=837 != HI=836`; `FAIL HI missing key reception.patientName`; `FAILURES=3` |
| 3 | Chèn lại literal cũ `Patient name` cạnh `t("reception.patientName")` | **1** | `old literal fragment still present: "Patient name" (reception.patientName)`; `FAILURES=1` |
| 4 | Bỏ vars: `t("journey.atRoom", { code: … })` → `t("journey.atRoom")` | **1** | `vars [] != EN placeholders [code] for journey.atRoom`; `FAILURES=1` |
| 5 | Render lại thô `{room.position_status}` thay `{statusLabel}` | **1** | `raw enum still rendered in JSX: room.position_status`; `FAILURES=1` |

(Bản copy dict ở control 2b xác nhận xoá đúng dòng HI: `removed HI line: "\"reception.patientName\": \"रोगी का नाम\","`.)

## 3. Các gate bắt buộc khác

| Gate | Lệnh | Exit | Kết quả |
|---|---|---:|---|
| AST a11y 4 check | `node scratch/newroutes/newroutes_ast_check.mjs frontend` | **0** | 3/3 PASS: skip-first=true, href-target=true, one-main=true, no-nesting=true (`v7_ast.out`) |
| Palette proof | `node scratch/newroutes/newroutes_palette_proof.mjs frontend` | **0** | `FAILURES=0`; residual mapped old classes 0 (`v7_palette.out`) |
| Content guard frontend source | `node scratch/newroutes/v7_content_guard.mjs` | **0** | `FILES=67 STRING_LITERALS=10231 HITS=0` (quét `frontend/{app,components,lib}` cho `[PERSON_NAME]`, `[ADDRESS]`, `[REDACTED]`, `[PHONE_NUMBER]`, `[PLACEHOLDER]`, `[LOREM]`) |
| `tsc --noEmit` toàn project | `cd frontend && ./node_modules/typescript/bin/tsc --noEmit` | **0** | output rỗng (`v7_tsc.out`) |
| eslint 3 file | `cd frontend && ./node_modules/.bin/eslint app/journey/page.tsx app/reception/page.tsx app/reception/twin/page.tsx` | **0** | output rỗng (`v7_eslint.out`) |

Ghi chú content guard toàn repo: ngoài source frontend, `[PERSON_NAME]` chỉ còn xuất hiện trong các tài liệu lịch sử `docs/*.md` và báo cáo `HANDOFF_SWARM_RESET_2026-12-16/*.md` (ví dụ `A11Y_VONG97_REPORT.md` ghi nhận defect cũ đã sửa); không có trong source code `frontend/app|components|lib` hay 3 file lane này. Nếu coordinator muốn guard quét cả docs thì cần cập nhật scope (không thuộc quyền sửa của lane).

## 4. sha256 3 file sau khi xong

| File | sha256 |
|---|---|
| `frontend/app/journey/page.tsx` | `93424e6beea6dde7e8bc7d3e09398ed26587abee94258665d686f3270899c5d3` |
| `frontend/app/reception/page.tsx` | `9b6e77e71920dcc055933f1ee00178f5a975be220135d52bfe5739b183643ad5` |
| `frontend/app/reception/twin/page.tsx` | `a72dceec4097cc0c59a7f466d7c96f67fc75e49925e5bda56735764dabbfdb03` |
| `frontend/lib/i18n.tsx` (không đổi) | `f1951207e62b415cd28867c488adfb0a97cf424eed0f7b0ffcd194cf80091e2d` |

Trước sửa (tham chiếu):
- `journey/page.tsx` `e8857ba2c5af766b0fea1d1368f4e2233574d4a52934116f005f101594be338c`
- `reception/page.tsx` `1f2ef59ad3b89ecbb3f53b83b195fb4fd1ef9d0d490d298470b3af5e4fce1f8a`
- `twin/page.tsx` `5ad00da7aee597bd3a179d0fc5dd28c550c0e2733c7f09c32cdfeb021f2a5142`

## 5. Tổng site `t()` cuối cùng

- Literal `t("…")`: **120** (journey 23, reception 62, twin 35).
- Dynamic `t()`: **8** — journey 1 (`visitStatusKey`), reception 5 (`o.labelKey` x3, `priorityKey`, `statusKey`), twin 2 (`o.labelKey`, `statusKey`).
- Tổng call `t()` trong 3 file: **128**.
- Unique literal key: **114**; cộng dynamic/status key đang dùng (dept 6, priority 5, rooms.status 6, status.* runtime map) vẫn nằm trong dict 837 key sẵn có.

## 6. Chuỗi chrome còn lại

`node scratch/newroutes/newroutes_chrome_strings.mjs frontend` (sau sửa):

```
== app/journey/page.tsx :: TOTAL=0
== app/reception/page.tsx :: TOTAL=0
== app/reception/twin/page.tsx :: TOTAL=1
  jsxText: 1
    "· map ("
GRAND_TOTAL=1
```

- Chuỗi chrome còn lại duy nhất: `"· map ("` trong `app/reception/twin/page.tsx` — toạ độ kỹ thuật `map ({x}, {y})`, proposal xếp **KHÔNG-DỊCH**, giữ nguyên có chủ ý.
- Không còn chuỗi chrome tiếng Anh cứng nào khác trong 3 file (các chuỗi dữ liệu như `next_step`, `reason`, `row.status`, `event.type`, `room.code/name`, `visit.service`, `—`, `→` được giữ nguyên theo phân loại DỮ LIỆU/KHÔNG-DỊCH).
