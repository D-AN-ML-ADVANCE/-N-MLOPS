# HANDOFF NGHỈ — 2026-12-25 đêm (nhánh `tien-feature`, chưa push gì thêm)

> Mở lại: `cd /mnt/d/Hospital-Management-main/Hospital-Management-main && git log --oneline -3 && git status`
> Branch: **`tien-feature`** (chỉ nhánh này; **KHÔNG** đụng `main`). Backend **FROZEN**.
> **File này CHƯA commit / CHƯA push** (theo yêu cầu "chưa push code vội"). Máy tắt được ngay.

## 1. Trạng thái lúc nghỉ (đã kiểm bằng lệnh)

| mục | giá trị |
|---|---|
| HEAD (local) | commit docs handoff *này* — **1 commit trước `origin`**, CHƯA push (theo yêu cầu). Xem hash bằng `git log --oneline -1` |
| `origin/tien-feature` | `65676dd` (docs v123) — code mới nhất đã push là `8d01194` (v122) |
| `git status --porcelain` | sạch |
| Delivery build (`.next/BUILD_ID`) | **`myQJ6dkS97sUGjqsNs8vr`** — khớp pin `v132_build_audit.cjs`, 0 ref `:8010` |
| Cổng 3000 / 8010 | `000` / `000` (đã dừng) |
| `doctor-plant-llama-cpp-1` | `Up (healthy)` (đã bật lại sau khi tạm dừng để đủ RAM) |
| RAM | ~1.3GB available (llama-cpp ~2.6GB + stack Docker) |

**Không cần làm gì thêm để tắt máy.** Không có tiến trình nào của mình còn chạy.

## 2. Việc nếu muốn push commit handoff này (khi nào rảnh)

Commit đã nằm sẵn ở local, chỉ còn push:

```bash
CF=$HOME/.jcode/scratch/coord-104/.gcred
printf 'protocol=https\nhost=github.com\n\n' | "/mnt/c/Program Files/GitHub CLI/gh.exe" auth git-credential get > "$CF"
chmod 600 "$CF"
U=$(grep '^username=' "$CF" | cut -d= -f2-); P=$(grep '^password=' "$CF" | cut -d= -f2-)
git push "https://${U}:${P}@github.com/D-AN-ML-ADVANCE/-N-MLOPS.git" HEAD:refs/heads/tien-feature
rm -f "$CF"
```

## 3. Đã xong trong phiên này (v113 → v123), tất cả đã push

| vòng | việc | commit | gate |
|---|---|---|---|
| v113 | classic header 284.1 → 208.1px (badge ẩn `<sm`, trim padding) | `f484a21`/docs | 19/21 → 21/21 |
| v114 | đo classic HI 223.3px, thử `truncate` rồi **REVERT** (phá gate v99_2d) | revert | — |
| v115 | RSI 3 lane đo; fix contrast chip journey 3D 4.76 → 7.58 | `ca908d6` | 12/14 → 14/14 |
| v120 | shadow map tĩnh không refresh khi `items` furniture đổi; `FurnitureInstances` + `laidOutRef` | `3f445e9` | BEFORE 3/6 → **14/14** |
| v121 | **CLS 0.1353 → 0** (xoá `isCompact`, CSS `sm:` thuần) + **Escape đóng disclosure** journey | `5970df6` | BEFORE 5/14 → **14/14** |
| v122 | **focus ring bản đồ 2D** (`focus:outline-none` làm nhiễm `--tw-outline-style`) | `8d01194` | BEFORE 4/8 → **8/8** |
| v123 | quét mở rộng 2 lớp lỗi trên: **0 bug mới**, không sửa code | `65676dd` (docs) | — |

Mỗi vòng đều: gate before/after + negative control + regression **28/28** + delivery build
(0 ref `:8010`) + audits **83/83 · 42/42 · 46/46** + `tsc` 0 + `eslint` 0.

### sha16 hiện tại của các file chính

- `frontend/app/clinic-2d/Clinic3DClient.tsx` = **`a4479768891aac35`** (v121)
- `frontend/app/clinic-2d/Clinic2DClient.tsx` = **`ebd42111a5d92891`** (v122)
- `frontend/app/clinic-2d/clinic3d/furniture3d.tsx` = **`2b78d478294c470e`** (v120)
- `frontend/lib/i18n.tsx` = **`6ac755792bf3e1b3`** (KHÔNG đổi, EN=HI=843 key)

## 4. Việc còn mở — cần **bạn quyết định** trước khi làm gì thêm

1. **v114 (đang treo từ lâu)**: classic HI header 223.3px vs 3D HI 208.1px. Hai lựa chọn, không
   cái nào miễn phí:
   - (a) rút gọn chuỗi HI `clinic.hintTouchShort` — nhưng `lib/i18n.tsx` đang đóng băng;
   - (b) nới `scene2d-99/gate_v99_live.py` ("mobile touch hint not clipped").
2. **10 chuỗi tiếng Việt hardcode trong SVG bản đồ 2D** (`Clinic2DClient.tsx` ~dòng 944-976:
   "CÁNH TÂY — DỊCH VỤ KHÁM", "TÒA NHÀ CHÍNH", "★ CỔNG CHÍNH — SẢNH P404", …). Sửa đúng cách
   phải **thêm key i18n mới** ⇒ chờ bạn cho phép. (Đo bằng `coord-104/probe_v121_i18n_complete.out`.)

Không còn việc nào khác đang mở. Các advisory cũ đều đã đo và đóng: aria-live **không phải bug**
(`#clinic-room-result-count` đổi text 48→6→0→48), skip-link **không phải bug** (đo bbox giữa
lúc transition 150ms), contrast 320 en+hi 0 vi phạm, axe 0 violation, bóng chân 4 xe không chập.

## 5. Lệnh chuẩn để chạy lại (khi mở máy làm tiếp)

```bash
# biến hay dùng
USERTEST=$HOME/.jcode/scratch/usertest
REPO=/mnt/d/Hospital-Management-main/Hospital-Management-main

# 1) nếu RAM còn < ~700MB thì tạm dừng llama (nhớ bật lại sau)
docker stop doctor-plant-llama-cpp-1

# 2) test build (bundle trỏ API 8010) — dùng cho gate/regression
cd $REPO/frontend && NEXT_PUBLIC_API_URL=http://127.0.0.1:8010 CIRCLE_NODE_TOTAL=1 \
  NODE_OPTIONS=--max-old-space-size=2048 ./node_modules/.bin/next build

# 3) backend 8010 (SQLite đường dẫn tuyệt đối cần 4 gạch)
cd $REPO/backend && APP_ENV=development \
  DATABASE_URL=sqlite:////home/vuduytien/.jcode/scratch/usertest/queueless_deep.db \
  AUTH_SECRET=dev-secret-for-user-testing-1234567890 OTP_DEBUG=true \
  FRONTEND_ORIGINS=http://127.0.0.1:3000,http://localhost:3000 \
  nohup $USERTEST/venv/bin/python -m uvicorn main:app --host 127.0.0.1 --port 8010 \
  > $USERTEST/back8010.log 2>&1 &

# 4) frontend 3000
cd $REPO/frontend && PORT=3000 nohup node $USERTEST/startnext_safe.cjs \
  > $USERTEST/next3000.log 2>&1 &

# 5) regression 28 gate
bash $HOME/.jcode/scratch/coord-102/run_regression.sh

# 6) delivery build (KHÔNG env API) rồi pin BUILD_ID + 3 audit
cd $REPO/frontend && env -u NEXT_PUBLIC_API_URL CIRCLE_NODE_TOTAL=1 \
  NODE_OPTIONS=--max-old-space-size=2048 ./node_modules/.bin/next build
cat .next/BUILD_ID   # -> sửa BUILD_EXPECTED trong ~/.jcode/scratch/uifound111/v132_build_audit.cjs
node ~/.jcode/scratch/uifound111/v130_metadata.cjs   # 83/83
node ~/.jcode/scratch/uifound111/v131_robots.cjs     # 42/42
node ~/.jcode/scratch/uifound111/v132_build_audit.cjs # 46/46

# 7) dọn
$USERTEST/venv/bin/python $USERTEST/stopnext.py
$USERTEST/venv/bin/python $USERTEST/stopback.py
docker start doctor-plant-llama-cpp-1
```

## 6. Bẫy đã gặp (đừng dính lại)

1. **RAM < ~700MB**: `next build` chết `node:fs ENOMEM`, Playwright timeout 30s. Kiểm `free -m`;
   dừng `doctor-plant-llama-cpp-1`, xong **bật lại** và xác nhận `Up (healthy)`.
2. **Backend 8010 có thể chết giữa regression** (v122 dính): `audit_batch` báo
   `URLError: Connection refused` ⇒ bật lại backend rồi chạy riêng gate đó (97/97), **không phải**
   lỗi code.
3. **Regression phải chạy trên TEST build** (API 8010); chạy trên delivery build (baked `:8000`)
   làm `audit_batch` đỏ oan.
4. **`tagName`**: HTML là CHỮ HOA (`BUTTON`), SVG là chữ thường (`svg`) ⇒ so sánh phải `.lower()`.
5. **`blur()`** reset điểm bắt đầu Tab về `<body>` ⇒ muốn lấy phần tử kế bên trong tab order thì
   dùng **Shift+Tab**, không phải blur rồi Tab.
6. **Playwright**: đọc bbox ngay sau focus có thể dính giữa transition (skip-link 150ms) ⇒ chờ
   settle rồi mới kết luận.
7. **Tailwind v4**: `focus:outline-none` set `--tw-outline-style: none` **dùng chung**; mọi
   `focus-visible:outline-2` sau đó resolve thành `none` ⇒ mất viền. Dùng
   `focus-visible:outline-solid`.
8. **WebGL instrumentation**: patch `WebGL2RenderingContext.prototype`, không phải context tự tạo;
   phân biệt shadow pass bằng `getParameter(FRAMEBUFFER_BINDING) != null`.
9. `write` tool ghi đè cả file — ưu tiên `edit`/`apply_patch`, kiểm `git status` sau mỗi lần sửa.
10. Không dùng `npx`; dùng `./node_modules/.bin/<tool>`. curl cần `--noproxy '*'`.

## 7. Bằng chứng nằm ở đâu

- Gate mới nhất: `~/.jcode/scratch/coord-104/gate_v121_cls_escape.py`,
  `gate_v122_focus_ring.py`, `gate_v120_shadow_refresh.py`
- Before/after: `gate_v121_before.out`, `gate_v121_after.out`, `gate_v122_before.out`,
  `gate_v122_after.out`
- Regression: `~/.jcode/scratch/coord-104/regression_v121.out`, `regression_v122.out`
  (+ `audit_batch_rerun_v122.out`), runner `~/.jcode/scratch/coord-102/run_regression.sh`
- Audit delivery: `audit_v130_final.out`, `audit_v131_final.out`, `audit_v132_final.out` (v121),
  `audit_v13{0,1,2}_v122.out` (v122)
- Probe theo lane: `probe_v121_console_net.out/.summary.md`, `probe_v121_i18n_complete.out`,
  `probe_v121_perf_motion.out`, `probe_v121_keyboard_focus.out`, `probe_v121_escape_live.out`,
  `probe_v122_svg_ring.out`, `probe_v123_cls_2d.out`, `audit_focus_indicator.out`
- Docs: `SWARM_ROUND29_VONG120_SHADOW_REFRESH.md`, `SWARM_ROUND30_VONG121_RSI_ROUND2.md`,
  `SWARM_ROUND31_VONG122_FOCUS_RING.md`, `SWARM_ROUND32_VONG123_LOP_LOI_MO_RONG.md`,
  compress **§85–§88**, `RESUME.md`

## 8. Câu để mở lại việc (paste khi quay lại)

> "Đọc `HANDOFF_SWARM_RESET_2026-12-16/HANDOFF_NGHI_2026-12-25.md` rồi làm tiếp. Quyết định của
> tôi cho 2 việc còn mở: (a) v114 chọn ___ (rút chuỗi HI / nới gate v99); (b) 10 chuỗi VI hardcode
> trong SVG 2D ___ (cho thêm key i18n / để nguyên)."
