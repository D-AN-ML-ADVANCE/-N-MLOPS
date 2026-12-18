# PUBLIC lane — vòng61: bỏ live region cập nhật theo tick (chống spam screen reader)

Owner: ui-public. Written 2026-12-17T08:33Z. Repo: `/mnt/d/Hospital-Management-main/Hospital-Management-main`.
Scope: 4 file public. Không sửa `lib/i18n.tsx`, không sửa lane khác, không build/browser.

Quyết định coordinator (DM 08:16Z): sửa anti-pattern "live region cập nhật mỗi giây / mỗi 8 giây".

## 1. ĐO TRƯỚC (tái lập được từ bằng chứng, `tick_before.cjs`)

Nguồn trước sửa: log census vòng59 chạy trên cây v60 (`public_loop59/a11y59_after.log`).

| Live region | file:dòng (trước) | Tần suất đổi text | Bằng chứng |
|---|---|---|---|
| Nút resend đếm ngược | verify:288 | **30 lần / 30 s** (1 s/tick, 31 giá trị) | mô phỏng biểu thức `resendIn > 0 ? … : …` qua 31 tick |
| Lưới OPD cards | opds:521 | mỗi poll **8 s** (đổi khi bất kỳ field hàng đợi đổi) | `aria-live="polite"` + `setInterval(fetchOpds, 8000)` |

`BEFORE_LIVE_REGIONS_ON_TICK_SOURCE=2` → **2 live region gắn trực tiếp vào nguồn tick**.

## 2. SỬA tối thiểu

### 2.1 `app/verify/page.tsx` (countdown)

- Nút resend: `aria-live="polite"` → **`aria-live="off"`** (verify:288). Text đếm ngược vẫn hiển thị
  y nguyên, chỉ không còn bị đọc mỗi giây.
- Thêm MỘT node chuyển trạng thái (verify:301):
  ```tsx
  <span role="status" className="sr-only">
    {resendIn === 0 ? t("verify.resend") : ""}
  </span>
  ```
  Nội dung chỉ đổi đúng 1 lần khi countdown về 0 ("" → "Resend"), nên screen reader chỉ nghe khi
  thực sự hữu ích. Không thêm key i18n (dùng `verify.resend` sẵn có), không đổi layout (`sr-only`).

### 2.2 `app/opds/page.tsx` (poll 8 s)

- Bỏ `aria-live="polite"` khỏi lưới cards (opds:538), **giữ `aria-busy={loading}`**.
- Dòng "Updated at HH:MM" visible (opds:483): **`aria-live="off"`** — vẫn cập nhật mỗi poll nhưng im lặng.
- Thêm fingerprint + một status duy nhất:
  ```tsx
  const [announcement, setAnnouncement] = useState("");
  const lastFingerprint = useRef<string | null>(null);
  ...
  const fingerprint = JSON.stringify(data);
  setOpds(data);
  setError("");
  const stamped = new Date();
  setLastUpdated(stamped);
  if (lastFingerprint.current !== fingerprint) {
    lastFingerprint.current = fingerprint;
    setAnnouncement(t("live.updated", { time: formatClock(stamped) }));
  }
  ```
  và node ẩn opds:496:
  ```tsx
  <p role="status" className="sr-only">{announcement}</p>
  ```
  ⇒ chỉ announce khi dữ liệu ĐỔI THẬT. Poll 8 s với dữ liệu y hệt: 0 thay đổi DOM ⇒ 0 announcement.
  Không thêm key (`live.updated` sẵn có), không đổi layout.
- Nút Refresh vẫn `aria-live="polite"` (opds:499) vì label chỉ đổi do người dùng bấm, không theo tick.
- Error vẫn `role="alert"` (opds:516); `check-token` không đổi (không có nguồn tick).

## 3. ĐO SAU — harness MỚI `a11y61.cjs` (node --check 0, `A11Y61_EXIT:0`, 19/19)

| Nhóm | Kết quả |
|---|---|
| (a) status regions (11) | 11/11 — gồm `resendBtn.silenced` (aria-live=off) + `resendStatus.status` |
| (b) result regions (3) | 3/3 — check.notFound live; **opds announcement role=status**; **opds grid NOT live** |
| (c) busy regions (4) | 4/4 unchanged |

Bảng (d) — mọi announcing region và mô phỏng tick:

```
OK  verify:218 aria-live=polite  event-driven (not tick)
OK  verify:243 aria-live=polite  event-driven (not tick)
OK  verify:279 aria-live=polite  event-driven (not tick)
OK  verify:301 role=status       resendIn ternary: changes=1 over 31 ticks
OK  verify:323 role=alert        event-driven (not tick)
OK  verify:329 role=status       event-driven (not tick)
OK  check:156  aria-live=polite  event-driven (not tick)
OK  check:168  role=alert        event-driven (not tick)
OK  check:173  aria-live=polite  event-driven (not tick)
OK  opds:496   role=status       announcement: changes=0 over 3 stable polls
OK  opds:499   aria-live=polite  event-driven (not tick)
OK  opds:516   role=alert        event-driven (not tick)
TICK_DRIVEN_LIVE_REGIONS=0
```

**Trước: 2 live region theo tick → Sau: 0.**

## 4. Hồi quy + build gate

Thư mục harness: `/home/vuduytien/.jcode/scratch/public_loop61/`.

| Harness | Exit | Kết quả |
|---|---|---|
| `loop61_replica.mjs` (MỚI, node --check 0, FRESH 9000000056 / OLD 9000000057, cooldown cô lập trước mọi verify-otp) | 0 | **52/52** `{R1:9,R2:7,R3:15,R4:5,R5:16}` |
| `audit55_errorpaths.cjs` | 0 | 15/15 |
| `audit56_timer.cjs` | 0 | 16/16 |
| `audit57_post.cjs` | 0 | 5/5 (`throws=0`, `setErrorErrMessage=false`) |
| `audit58_detail.cjs` | 0 | 36/36 |
| `a11y61.cjs` | 0 | 19/19, tick-driven = 0 |
| `a11y60.cjs` (harness vòng60, giữ nguyên lịch sử) | **1** | **14/16**: 2 tiêu chí bị coordinator cho nghỉ hưu đúng như chỉ đạo — `a.verify.resend` (yêu cầu live trên nút đếm ngược) và `b.opds.grid` (yêu cầu live trên lưới). `a11y61` tái lập hai tiêu chí này theo định nghĩa mới (status chuyển trạng thái + announcement khi data đổi). 14 tiêu chí còn lại vẫn PASS. |

`tsc --noEmit`: 08:28:44Z → 08:29:38Z, **EXIT 0**. `eslint` 4 file: 08:29:38Z → 08:30:14Z, **EXIT 0**.
`.next/lock` absent ở đầu và cuối. Không chạy `next build`.

Parity i18n: **618 entries = 309 key × 2 ngôn ngữ**, 0 key lệch ⇒ **309/309**. Không thêm key.

## 5. Hash trước / sau (cần cho build mới)

Hash được ghi SAU khi sửa và TRƯỚC khi chạy bộ kiểm (08:27:43Z) rồi ghi lại sau eslint
(08:30:14Z); hai lần **giống hệt** (không có ghi đè ngoài ý muốn trong lúc verify):

```
08:27:43Z = 08:30:14Z
187d6fa6…  app/opds/page.tsx
bc4ede73…  app/verify/page.tsx
dcb59eec…  app/check-token/page.tsx
e36e175f…  app/privacy/page.tsx
```

So với cây nhận bàn giao vòng60:

| File | v60 | v61 |
|---|---|---|
| `app/opds/page.tsx` | 867a6627… | **187d6fa6f99e49ad57abd9b7e9b2a76b8721e4c44d964147998e3f9e3414f632** |
| `app/verify/page.tsx` | a6b84362… | **bc4ede73ea72d2c6fa55bf532adf3c39058d4416a0e1545284c11e9ad4dfd505** |
| `app/check-token/page.tsx` | dcb59eec… | dcb59eec… (không đổi) |
| `app/privacy/page.tsx` | e36e175f… | e36e175f… (không đổi) |

Cây đã sẵn sàng cho coordinator build. Không browser, không claim runtime/AT.
