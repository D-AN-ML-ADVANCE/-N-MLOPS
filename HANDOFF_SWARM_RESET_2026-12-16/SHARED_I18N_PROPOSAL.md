# SHARED_I18N_PROPOSAL — Tách text khỏi `lib/clinic-shared.ts` (v91, read-only)

Ngày: 2026-12-18 · Lane: CLINIC2D · Repo: `frontend/`
**Chỉ đề xuất. KHÔNG sửa `lib/clinic-shared.ts` (coordinator sở hữu, hash `408e1857`), KHÔNG sửa source/i18n.** Không browser, không `next build`.

## 0. Hiện trạng đo được

`lib/clinic-shared.ts` dài **61 dòng** (hash `408e1857`), header tự khai "Pure module: no React, no DOM, no network". Nội dung:

| Thành phần | Dòng | Trả về / chứa | Chuỗi VI cứng |
|---|---|---|---|
| `ListSort` | 14 | union 5 giá trị | - |
| `LIST_SORTS` | 16-22 | `{ value: ListSort; label: string }[]` | 5 `label`: `Liên quan nhất`, `Mã phòng A-Z`, `Chờ ít nhất trước`, `Chờ lâu nhất trước`, `Đông người chờ nhất` |
| `sortRooms` | 27-38 | copy đã sort theo `ListSort` | không |
| `waitTone` | 40-45 | `"none" \| "ok" \| "warn" \| "busy"` | không |
| `RoomStatusOptions` | 47-50 | `{ simulationNote?: boolean }` | không |
| `roomStatusText` | 52-61 | 3 nhánh `string` | `Ngưng tiếp nhận`; `Hiện mở cửa · ~{n} đang chờ (minh họa)`; `Đang mở cửa · không có người chờ` |

Baseline chạy lại hôm nay (read-only, `node ../HANDOFF_SWARM_RESET_2026-12-16/clinic2d_v79_regress.mjs`, EXIT 0):

```
G1 BN-2: occurrences=8 (expect 8) | markerLines=3 | census=24 (queue/wait lines 22 + no-queue branch 1 + footer note 1) (expect 24)
G2 identity: status 48/48 | sort 25/25 | waitTone 186/186 | search 14/14
GATES: 20/20 PASS
```

G1/G2 trong harness tính bằng: `roomStatusText` gọi **không có `t`** so với chuỗi VI tham chiếu độc lập cho đủ 48 phòng (`48/48`), và `LIST_SORTS.map(x => x.label)` so với mảng 5 chuỗi VI. Ngoài ra G1 đếm occurrence từ khóa `minh họa|mô phỏng` trên source 2D + shared (hiện 8; line 58 của shared đóng góp 1) và `census` đếm dòng có `queueNow|waitMins` trên 2D + shared (hiện 24; shared đóng góp 3 dòng: 53, 57, 58).

Repo-wide: `lib/clinic-shared.ts` chỉ được import bởi **2 file** (`Clinic2DClient.tsx:18`, `Clinic3DClient.tsx:17`); ngoài ra chỉ harness/guard đọc nội dung (không import runtime trực tiếp, trừ v79 regress/parity transpile để test).

## 1. Phương án A và B

### Phương án A — trả enum / value, component tự render bằng key

- `roomStatusText(room, opts)` → đổi thành `roomStatusKind(room): "closed" | "openQueue" | "openEmpty"` (hoặc giữ tên cũ nhưng đổi kiểu trả về, xem cảnh báo dưới). `simulationNote` không còn thuộc shared: component biết mình có truyền nhãn mô phỏng hay không.
- `LIST_SORTS` → chỉ còn `{ value: ListSort }` (bỏ `label`), hoặc đổi thành `LIST_SORT_VALUES: ListSort[]`.
- Component (2D + 3D) tự map:
  - `closed` → `t("clinic.closed")`
  - `openQueue` + `simulationNote` → `t("clinic.statusOpenWaitingSim", { n })`
  - `openQueue` (không note) → `t("clinic.statusOpenWaiting", { n })`
  - `openEmpty` → `t("clinic.statusOpenNoQueue")`
  - sort value → `t("clinic.sortOptionRelevance" | "sortOptionCode" | "sortOptionWaitAsc" | "sortOptionWaitDesc" | "sortOptionQueueDesc")`
- Key cần thêm: **8 key** (3 `clinic.statusOpenWaiting*` + 5 `clinic.sortOption*`; `clinic.closed` đã có) → parity 609 → 617. Đây đúng là 8 key đã liệt kê ở `CLINIC_KEYS_BATCH3_2D.md` §6.

### Phương án B — thêm tham số `t` tùy chọn, fallback VI

- `RoomStatusOptions` thêm `t?: (key: string, vars?: Record<string, string | number>) => string` (khai báo **structural type** trong shared, không import runtime `lib/i18n.tsx` để giữ module thuần/no-React; nếu muốn chặt kiểu thì `import type` `TranslationKey` vẫn bị xóa khi compile).
- `roomStatusText(room, opts)`:
  - nếu `opts.t` có mặt → trả `t("clinic.closed")` / `t("clinic.statusOpenWaitingSim", { n })` / `t("clinic.statusOpenWaiting", { n })` / `t("clinic.statusOpenNoQueue")`;
  - nếu không có `t` → giữ nguyên 3 chuỗi VI hiện tại (fallback 100% hành vi cũ cho test/lane chưa chuyển).
- `LIST_SORTS`: giữ nguyên `label` VI, thêm field tùy chọn `labelKey?: string` (additive) **hoặc** không sửa LIST_SORTS mà 2D/3D map `value → key` cục bộ; cách thêm `labelKey` thuận tiện hơn vì 1 nguồn mapping, vẫn tương thích kiểu cũ.
- Key cần thêm: cùng **8 key** như A (parity 609 → 617).
- Chuyển đổi tăng dần: 2D có thể truyền `t` trước, 3D giữ nguyên call cũ (fallback) rồi chuyển sau; không cần đồng bộ hai lane trong cùng commit.

## 2. So sánh chi phí / rủi ro A vs B

| Tiêu chí | A (enum + value) | B (tham số `t` + fallback) |
|---|---|---|
| Giữ "identity 48/48" của test hiện có (v79 G2 gọi `roomStatusText` không `t` so chuỗi VI) | **KHÔNG**. Hàm đổi kiểu trả về (enum) hoặc bị bỏ → `S.roomStatusText(r,{simulationNote:true})` không còn trả 3 chuỗi VI chuẩn; gate `roomStatusText 48/48` FAIL. Muốn đo lại 48/48 phải viết lại harness. | **CÓ, nguyên vẹn**. Gọi không `t` trả đúng 3 chuỗi VI cũ → `48/48` PASS không đổi. Khi component truyền `t`, có thể thêm gate mới 48/48 đối chiếu key thay vì chuỗi. |
| Phá test hiện có (đo trên `clinic2d_v79_regress.mjs` 20 gate) | **Phá tối thiểu 5 gate**: `BN-2 markers=8` (occurrence 8→7 vì xoá `minh họa` ở shared:58), `BN-2 no 9th marker` (cùng occ), `census=24` (queue lines 22→21 nếu bỏ line 58, census 23), `roomStatusText 48/48`, `LIST_SORTS labels` (label bị bỏ). → 15/20, exit 1. Cộng thêm nếu 3D lane có harness dựa `roomStatusText` string/`LIST_SORTS.label` thì lane đó cũng vỡ. | **0 gate vỡ** (fallback VI giữ nguyên 3 chuỗi, marker `minh họa` vẫn còn ở shared:58, 3 dòng queue/wait của shared vẫn còn, `LIST_SORTS.label` vẫn còn; thêm `labelKey` và `t` chỉ là additive). 20/20 PASS giữ nguyên. |
| Dễ test hơn? | **Dễ hơn ở đơn vị thuần logic**: `roomStatusKind` trả enum, so sánh enum trên 48 phòng là 48/48 identity không phụ thuộc ngôn ngữ; không cần mock. Nhưng phải viết lại gate 48/48 cũ và thêm test mapping key cho từng component. | Vẫn dễ test: unit test `roomStatusText(r, {simulationNote:true})` như cũ + thêm test với `t` giả lập (spy) kiểm key được gọi (`clinic.statusOpenWaitingSim` với `{n}`) cho 4 nhánh × 48 phòng. Chậm hơn A một chút vì phải inject/stub `t`, nhưng không đổi test cũ. |
| Không phá hot path | Không phá: `sortRooms`/`waitTone` không đổi; `roomStatusText` chỉ được gọi lúc render (2D 2 site/render cho phòng đang chọn; 3D 3 site/render + 1 site trong map 48 dòng aria-label). String formatting chuyển sang JSX, cùng độ phức tạp. | Không phá: cùng lý do; thêm 1 lần kiểm tra `opts.t` và tra dict khi đã chuyển. `sortRooms` vẫn O(n log n) cùng comparator; `waitTone` vẫn hằng số ngưỡng. Không đụng `useMemo`/dependency. |
| Chi phí sửa source | **Cao + bắt buộc đồng bộ 2 lane**: đổi export shared (1 file, coordinator), sửa 5 call `roomStatusText` + 4 call `LIST_SORTS` + 2 import trên 2 component; nếu giữ tên cũ với kiểu enum sẽ **biên dịch vẫn qua** (string gán được) và UI render literal `"openQueue"` — bẫy im lặng; phải đặt tên mới `roomStatusKind` để `tsc` báo lỗi mọi site. | **Thấp + làm cuốn chiếu**: shared thêm 1 field optional + 3 nhánh dùng `t` (fallback giữ nguyên); mỗi component chuyển từng site độc lập (truyền `{ simulationNote: true, t }`); 2D chuyển trước, 3D giữ nguyên rồi chuyển sau. Không vỡ compile ở lane chưa chuyển. |
| Rủi ro lệch câu chữ 2D↔3D | Trung bình: logic mapping key nằm ở từng component (4 nhánh × 2 surface), dễ lệch nếu một lane quên một nhánh; test không còn 1 nguồn "cid 48/48" mặc định. | Thấp: key selection nằm trong 1 hàm shared duy nhất; hai surface chỉ truyền `t`. Fallback VI giữ hành vi cũ. Rủi ro còn lại: quên truyền `t` ở 1 site thì site đó vẫn VI (phát hiện bằng grep/harness census). |
| Marker `minh họa` / census (G1 của v79) | Mất 1 occurrence + 1 dòng queue/wait ở shared → harness v79 (không thuộc lane 2D) phải được coordinator cập nhật logic đếm key (`clinic.statusOpenWaitingSim` chứa `minh họa`). | Giữ nguyên 8 / 24. Nếu sau này thêm key `statusOpenWaitingSim` và template `t`, có thể bổ sung key vào danh sách markerWords của harness, nhưng không bắt buộc để pass. |
| Nợ kỹ thuật còn lại | Sạch: shared không còn chuỗi hiển thị; "pure logic" đúng nghĩa. | Fallback VI vẫn nằm trong shared (và `LIST_SORTS.label` vẫn VI) → chuỗi chrome vẫn tồn tại ở module thuần; chỉ hết khi coordinator quyết định xoá fallback sau khi cả 2 lane chuyển xong. |
| Lane coordination | Cần coordinator sửa shared + 2 lane (2D, 3D) đổi cùng đợt (hoặc 3D bị vỡ `tsc` nếu xoá export cũ). | Cần coordinator sửa shared (1 lần, additive, không phá gì) + A11Y thêm 8 key; 2D/3D chuyển độc lập, không cần cùng commit. |

## 3. Đếm chính xác call site (token, không tính import binding)

| Helper | 2D (`Clinic2DClient.tsx`) | 3D (`Clinic3DClient.tsx`) | Tổng | Dòng 2D | Dòng 3D |
|---|---|---|---|---|---|
| `roomStatusText` | **2** | **3** | **5** | 2051, 2257 | 988, 1183, 1198 |
| `LIST_SORTS` | **2** | **2** | **4** | 2240, 2249 | 1166, 1175 |
| `sortRooms` | **1** | **1** | **2** | 998 | 242 |
| `waitTone` | **5** (4 dòng; 2072 gọi 2 lần) | **5** (4 dòng; 1009 gọi 2 lần) | **10** | 2053, 2072×2, 2253, 2265 | 990, 1009×2, 1179, 1191 |
| Tổng call site | **10** | **11** | **21** | | |

Ngoài ra: 2 dòng import (2D:18, 3D:17) mỗi dòng bind cả 4 tên; nếu tính cả token ở import thì 2D 15, 3D 15 (tổng 30). `ListSort` type chỉ dùng trong 2 file này.

Live-region / aria-label phụ thuộc chuỗi sinh từ shared:

| Surface | Live-region / aria | Chứa chuỗi gì từ shared | Tổng phụ thuộc |
|---|---|---|---|
| 2D | 2255 `aria-live="polite"` (dòng 2257) | `roomStatusText(selected, { simulationNote: true })` | 1 |
| 2D | 2244 `aria-live="polite"` (dòng 2249, qua `clinic.sortStatus { label }`) | `LIST_SORTS.find(...).label` | 1 |
| 3D | 1181 `aria-live="polite"` (dòng 1183) | `roomStatusText(selected, { simulationNote: true })` | 1 |
| 3D | 1198 `aria-label` nút phòng (mỗi phòng trong danh sách) | `roomStatusText(room, { simulationNote: true })` | 1 |
| 3D | 1170 `aria-live="polite"` (dòng 1175, qua `clinic.sortStatus { label }`) | `LIST_SORTS.find(...).label` | 1 |
| **Tổng** | | | **5** (2D 2 · 3D 3) |

Không phụ thuộc: badge hiển thị 2D:2051 / 3D:988 và `<option>` 2D:2240 / 3D:1166 là text thường (không aria-live/aria-label). Hai live-region đếm kết quả 2D:1471 và 3D:642 dùng `activeFilterSummary` (literal ở 2D, không gọi shared) nên không tính. `sortRooms` và `waitTone` không sinh chuỗi, chỉ logic nên không có phụ thuộc text.

## 4. Khuyến nghị

**Chọn B** (`roomStatusText(room, { simulationNote, t? })` + `labelKey` optional cho `LIST_SORTS` hoặc map cục bộ ở component), triển khai tăng dần: 2D trước, 3D sau, fallback VI giữ nguyên.

Lý do:
- Giữ nguyên **identity 48/48**, `BN-2 markers=8`, `census=24`, `LIST_SORTS labels` — toàn bộ **20/20** gate v79 hiện có không vỡ.
- Rủi ro thấp nhất, additive, mỗi lane chuyển độc lập, `tsc` không phá lane kia; `t` là structural type nên shared vẫn thuần/no-React, không tạo vòng import với `lib/i18n.tsx`.
- Không đổi hot path: cùng độ phức tạp, cùng số lần gọi; chỉ thêm 1 nhánh chọn nhánh theo `opts.t` và tra dict khi đã chuyển.
- Đổi lại: chuỗi VI fallback tạm còn trong shared; sau khi cả 2D và 3D đều truyền `t` và harness được coordinator cập nhật (đếm key `clinic.statusOpenWaitingSim` + gate key thay chuỗi), có thể xoá fallback và tiến tới trạng thái A (sạch chuỗi trong shared).

Chi tiết key cần A11Y thêm (đã có trong `CLINIC_KEYS_BATCH3_2D.md` §6, parity 609 → 617): `clinic.statusOpenWaitingSim` ({n}), `clinic.statusOpenWaiting` ({n}), `clinic.statusOpenNoQueue`, `clinic.sortOptionRelevance`, `clinic.sortOptionCode`, `clinic.sortOptionWaitAsc`, `clinic.sortOptionWaitDesc`, `clinic.sortOptionQueueDesc`; `clinic.closed` dùng lại. Không đổi tên key batch3 nào.

## 5. Kiểm tĩnh + xác nhận không sửa gì

| Kiểm | Kết quả |
|---|---|
| Hash trước/sau | `Clinic2DClient.tsx` **d5fb163d** · `Clinic3DClient.tsx` **0b8ad7e7** · `lib/clinic-shared.ts` **408e1857** (không đổi). `lib/i18n.tsx`: lúc đầu vòng **83cd58c7** (parity 609), lúc kiểm cuối **c42d5d62** — lane khác đang sửa song song, lane này KHÔNG ghi file đó. |
| `tsc --noEmit` toàn project | **EXIT 0** |
| `eslint` 7 file sở hữu | **EXIT 0** |
| File ghi trong vòng này | Chỉ `HANDOFF_SWARM_RESET_2026-12-16/SHARED_I18N_PROPOSAL.md`; **0** file source/dict |
| `.next/lock` / build / browser | không đụng, không chạy |
