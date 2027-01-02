# QueueLess — RSI 30/12/2026 (giờ Việt Nam)

Nhánh tien-feature. Dùng git log và đối chiếu SHA trên Render/Pages để kiểm tra triển khai; mã triển khai ở mục 29/12 là mốc trước thay đổi. Phát hành API trước frontend (UI mới dùng status/mutable). Không cần migration.

- Lịch theo giờ bệnh viện: khóa đổi/hủy từ đầu khung, trễ sau 30 phút, lỡ hẹn khi qua ngày nếu chưa tiếp nhận. Quầy lọc theo khoa và làm mới 30 giây, khi có mạng hoặc quay lại. Kiểm tra tài khoản và vai trò nhân viên trên yêu cầu mới, không tự ngắt stream đang mở.
- 3D: la bàn theo điểm rẽ và quãng đường hành lang khi có tuyến, phân biệt với đường thẳng.
- Trước phát hành: 319 pytest đạt, static export 28/28; Playwright intake-browser, coordination-browser (kể cả giả lập đến giờ khi đang hủy), walk-speed-browser đạt trên dữ liệu cô lập. Camera và loa được giả lập, chưa thử phần cứng bệnh viện.

---

# QueueLess — bàn giao tối 29/12/2026 (22:45 Việt Nam)

**Đọc mục này trước.** Các ghi chú cũ phía dưới chỉ để tra lịch sử. Nhánh làm việc là **tien-feature** trên origin, không đổi main. Mã ứng dụng cuối: 1694f9dc. Commit bàn giao chỉ thêm tài liệu, không cần deploy lại. Không còn build hoặc migration chờ xử lý.

## Bản đang chạy độc lập với máy cá nhân

- Cloudflare Pages: https://queueless-3pi.pages.dev/ — deployment 6f58714e, commit 1694f9dc. Bản đồ /clinic-2d; bản trước 0c7f4d79. Sau deploy có 404 JS thoáng qua; lần cuối đã so 47/47 chunk và chạy lại thành công trên tab mới.
- Render: https://queueless-api-tpwt.onrender.com — commit 6d6c5843, PostgreSQL. Cây backend trùng 1694f9dc. /health và /auth/otp-options trả 200 lần kiểm tra trước. Không bật OTP_DEBUG trên production.
- Đọc docs/USE-CASES.md (UC01–13), docs/verify-flow.md, README.md. Không dùng ui-canvas. Không cần khôi phục file tạm để lấy mã nguồn.

## Phạm vi đã hoàn thành

- 6 ngôn ngữ, 18 vùng nhập số. Một số đã xác minh có tối đa 5 lượt gia đình hoạt động, QR riêng hết hạn sau 120 giây. Chưa biết khoa → Nội tổng hợp; ưu tiên do nhân viên xác nhận. Chuyển khoa, xét nghiệm và quay lại, điều phối phòng quá tải, cảnh báo tài khoản + 3D, nút phát loa trình duyệt.
- /doctor → Sau khám: tối đa 20 dòng thuốc gắn mã đơn đã ký ngoài. Nhà thuốc P405 đối chiếu rồi xác nhận cấp một lần. Trang chủ → Sau khám → đặt, đổi, hủy giờ 30 phút theo ngày và khoa, tải ICS. /reception xem ngày và xác nhận đến; cấp số riêng. Giờ bệnh viện IST UTC+05:30, không phải giờ Việt Nam. Không có ký số đơn nội bộ hay quản lý tồn kho.
- /clinic-2d → Đi bộ: phím WASD, Q/E, kéo nhìn, nút 1×/3×/5×, giữ Shift hoặc đẩy joystick ra trước vượt vành. Camera theo bước, giảm chuyển động, la bàn chỉ hướng thẳng; đi theo đường hành lang trên minimap. Mã ở frontend/app/clinic-2d/clinic3d và Clinic3DClient.tsx.

## Kiểm chứng và tiếp tục

- Đã chạy 312 pytest backend; build static, lint phần thay đổi. E2E cô lập: tests/intake-browser.py và tests/coordination-browser.py dùng frontend export cùng API tạm, mỗi lần một SQLite mới, không trỏ thao tác ghi vào production. Đã thử cạnh tranh cùng giờ, giờ cũ, hủy và check-in. tests/walk-speed-browser.py PORT dùng Chromium Playwright. Đã đo 1,4 / 4,2 / 7 m/s ở 60 FPS; kiểm tra 320/844/1280 px, site thật 320/1280.
- Đã đăng nhập Admin/Hospital/Staff thật, kiểm tra production chỉ đọc, không phát thuốc hay tạo lịch thật. Camera QR và loa vật lý chưa nghiệm thu. Cần thêm bệnh nhân thử thứ hai có đồng ý và tài khoản riêng lễ tân/bác sĩ/dược sĩ thay vì Staff chung nếu mở rộng.
- **Ưu tiên khi quay lại:** Infobip thử đã giao 1 SMS thật phí 0; giới hạn một số. Cấu hình ngừng lúc 07:00 ngày 30/12/2026 giờ Việt Nam (00:00 UTC), không tự gia hạn. Kiểm tra kênh Firebase riêng và /auth/otp-options. Xoay các API key từng gửi qua chat trước khi dùng tiếp. Không ghi token, PIN, số điện thoại, OTP hay JSON quản trị trong Git. Không gửi tin tính phí.
- Bắt đầu phiên sau: git status -sb; git log -4 --oneline; kiểm tra origin/tien-feature, trạng thái Render/Pages và yêu cầu mới. Chạy python -m pytest backend/tests từ repo với môi trường đã cài dependency. Build trong frontend bằng STATIC_EXPORT=true NEXT_PUBLIC_API_URL=https://queueless-api-tpwt.onrender.com NEXT_PUBLIC_SITE_URL=https://queueless-3pi.pages.dev npm run build. Không tự ghi đè bản mới hơn.

---

## Lịch sử — 13/12/2026

Đọc file này đầu tiên ở phiên sau là làm tiếp được ngay, không cần hỏi lại lịch sử.
Repo: `_dieuphoi_branch/` (git, nhánh `dieuphoi`). HEAD tại lúc lưu: `98c0259`. Cây git sạch.

## 1. Lệnh cứng hiện hành (override mọi thói quen cũ)

1. **ĐÓNG BĂNG TUYỆT ĐỐI phần 2D/UI/UX.** Toàn bộ Clinic 2D (`/clinic-2d`, `frontend/app/clinic-2d/*`, `frontend/lib/clinic2d-data.ts`, `docs/CLINIC-2D-PLAN.md`, `_clinic2d_safe/*`, `tests/clinic-2d-browser/*`) đã lưu sang một bên, KHÔNG đụng lại nữa: không sửa code/dữ liệu, không chạy lại E2E 2D, không đồng bộ bản copy. Nguồn sự thật: `_clinic2d_safe/FROZEN-2D-INSTRUCTIONS.md` + `_clinic2d_safe/FROZEN-2D-MANIFEST.md` (ngoài repo). Hash đóng băng cuối: Client `fb464c94814d...`, data `fc194d00...`, page `17b28cc4...`.
2. **Mọi yêu cầu vô tình liên quan 2D phải TỪ CHỐI DỨT KHOÁT**, nhắc lệnh đóng băng, chuyển sang backend/all-else-other. Ngoại lệ duy nhất: chủ dự án nói rõ "gỡ đóng băng 2D" kèm xác nhận hiểu là mở lại toàn bộ phạm vi.
3. Phần đang làm: **backend/all-else-other** — điều phối `/rooms` UC01–UC09 + frontend vận hành `/reception`, `/reception/twin`, `/doctor/room`, `/admin/rooms`, `lib/rooms.ts`. File hướng dẫn riêng: `docs/ACTIVE-BACKEND-SCOPE.md`. Lưu ý `/reception/twin` thuộc backend, không phải 2D đóng băng.

## 2. Kết quả đã làm (theo dòng thời gian, để khỏi làm lại)

### Phần 2D (đã đóng băng, chỉ ghi lịch sử)

- `3ff0674` feat(clinic-2d): bản hợp nhất 48 phòng + bằng chứng E2E 21/21 (Client lúc đó `3100c9f0...`, nhãn Đông `x=1101`).
- `96dbf16` test(clinic-2d): tick nghiệm thu `CLINIC-2D-PLAN` mục 9 đủ 5/5 bằng probe/E2E/build, xóa hàm chết `furnSurgicalLight` (Client lên `fb464c94...`).
- Toàn bộ handoff/audit/prerender/backup của 2D nằm ở `_clinic2d_safe/`; bằng chứng trong `tests/clinic-2d-browser/` (e2e-final, probe_plan9 9/9, build-final...). Từ đây chỉ đọc khi thật cần đối chiếu, không sửa.

### Phần backend/all-else-other

- `0bf01c7` Batch A/B/C: service alias (`cardio→cardiology`...), event cancel/absent (cancel được cả `awaiting_assignment`), `POST /rooms/{id}/signal` cadence 15s/45s + snapshot `signal_fresh/signal_age_seconds/cadence_seconds`, `median_consult_minutes`, `map_x/map_y`, `POST /rooms/seed-demo` idempotent, `GET /rooms/permission-matrix`, QR HMAC-SHA256 (`GET /rooms/visits/{id}/qr`, `POST /rooms/visits/qr/verify`), UC06 clinical steps (complete bị chặn 409 khi còn step pending, replay no-op), `Patient.visit_step`.
- `9b0041a` Week 1 browser E2E: hai phiên trình duyệt tách biệt (staff + patient) trên cùng API/DB — PASS toàn luồng, bằng chứng `tests/week1-browser/`.
- `6e8e05c` Đồng bộ bảng §2 `docs/PLAN-DIEUPHOI.md` với code thật; sửa `.gitignore` dòng dính `.wrangler/.e2e-run/` thành 2 dòng riêng.
- `6362da2` Đóng băng 2D + thêm `docs/ACTIVE-BACKEND-SCOPE.md`.
- `cfa280d` Swarm backend đợt 1 (3 lane, thu hồi từng worker khi xong):
  - Lane A: +4 test siết chặt — signal cadence/fresh theo trạng thái phòng, QR chữ ký sai 1 ký tự (hành vi thật: HTTP 200 `valid=false`), permission-matrix cấu trúc + patient bị chối (hành vi thật: KHÔNG có room-scope restriction, `roles.staff` luôn True), median consult chặt không nhánh rỗng.
  - Lane C: thêm `GET /rooms/transfer-suggestions?service=` (staff+, chỉ phòng eligible làm nguồn/đích, trả `saved_minutes`, không tự chuyển) + 3 test.
  - Lane B: probe SSE trình duyệt thật OVERALL PASS, không sửa code (xem mục Prove).
- `b417ef1` feat(reception): hiện khối "Suggested transfers" trên `/reception` + client `getTransferSuggestions` trong `lib/rooms.ts`. Nút "Use this suggestion" chỉ đặt sẵn phòng nguồn/đích và hướng dẫn chọn lượt + bấm "Move here" — không tự chuyển.
- `3c822eb` test(reception): probe trình duyệt cho khối gợi ý + 2 ảnh.
- `98c0259` docs(reception): ghi bằng chứng build + cập nhật scope/handoff.

## 3. Prove / bằng chứng (đường dẫn cụ thể để mở lại)

- Backend test: `tests/week1-browser/pytest-swarm1.out` — 92 passed (85 cũ + 7 mới). Chạy lại bằng `cd backend && python3 -m pytest tests -q`.
- Build: `tests/week1-browser/build-swarm1.out` và `tests/reception-suggest-browser/build-suggest-ui.out` — 27/27 static, `BUILD_EXIT=0`.
- SSE twin (`tests/backend-sse-browser/probe-sse.out` + 3 ảnh `shot-twin-*.png`): backend 18099 + FE 3199 trên DB riêng; header Streaming; abort `/rooms/stream` → chuyển Polling; `waiting_count` tự cập nhật 1→2 qua poll 5s. Run 1 fail CORS origin 3199 — khắc bằng `FRONTEND_ORIGINS` khi khởi động probe, không phải lỗi twin.
- Gợi ý chuyển phòng (`tests/reception-suggest-browser/probe-suggest.out` + 2 ảnh): API seed P101/P102, nạp P101 2 waiting, gợi ý P101→P102 `saved_minutes=12`; UI hiện đúng dòng gợi ý + nút dùng gợi ý hiện banner hướng dẫn. OVERALL PASS 8/8.
- Week 1 (`tests/week1-browser/e2e.out` + 4 ảnh): luồng admin/staff/patient hai phiên tách biệt PASS.
- 2D (đóng băng, chỉ tham chiếu): `tests/clinic-2d-browser/e2e-final.out` 21/21, `probe_plan9.out` 9/9.

## 4. Plan và việc đang dở

Plan gốc: `docs/PLAN-DIEUPHOI.md` (đã đồng bộ §2 với code; §8 là các điểm cần nhóm quyết khi hợp nhất).
Phạm vi + backlog đang làm: `docs/ACTIVE-BACKEND-SCOPE.md` (22 route, 36 hàm test rooms).

Việc dở/chưa giao (làm tiếp theo thứ tự này khi được lệnh):
1. Hiển thị gợi ý chuyển hàng loạt ở twin (hiện reception chỉ gợi ý từng cặp phòng; endpoint đã có ở backend).
2. Siết permission-matrix theo room-scope thật nếu nhóm quyết: hiện endpoint trả mọi phòng cho staff và `roles.staff` luôn True — đổi hành vi phải kèm test mới, không tự ý đổi khi ngủ dậy nếu chưa được quyết.
3. Demo vật lý hai máy cho luồng điều phối (hiện mới 2 phiên trình duyệt trên cùng API/DB).
4. Backlog §2/§8 còn lại: handled/turnaway ngoài event hiện có, thí nghiệm A/B; mục 2D World trong E2E_CHECKPOINT giữ nguyên chưa tick và KHÔNG thuộc phạm vi đang làm (2D đóng băng).

## 5. Cấu hình máy/runbook mở lại

- Không có lệnh `python`; dùng `python3` (3.12.3). Backend chạy bằng `python3 -m uvicorn main:app` từ thư mục `backend/`.
- Khi chạy probe nhiều cổng: backend DB riêng bằng `DATABASE_URL=sqlite://// đường dẫn .e2e-run/probe.db`, frontend riêng bằng `NEXT_PUBLIC_API_URL` + nhớ `FRONTEND_ORIGINS` cho backend nếu cổng FE không phải mặc định :3000.
- Playwright-core nằm trong `_dieuphoi_branch/.e2e-run/node_modules`; Chromium `~/.cache/ms-playwright/chromium-1259/chrome-linux64/chrome`. Script phải chạy từ trong `.e2e-run/` mới resolve package.
- NTFS chậm + Turbopack hay serve bundle cũ: curl kiểm tra marker/HTTP trước khi kết luận; lệnh dài dễ chuyển nền sau 3s, dùng `bg wait` lấy kết quả.
- Tiến trình còn sống lúc lưu: dev server cũ cổng 3123 (pid 191381, cây parent 191250/191271) từ bản `Hospital-Management-main/frontend` — của phiên trước, KHÔNG restart/kill khi chưa được yêu cầu. Cổng probe 18098/3198/18099/3199 đã dọn trống. Đừng đụng cổng 8000/3000 của người khác.
- `.e2e-run/` đã gitignore (dòng 54); đừng commit log/DB/node_modules trong đó. Bằng chứng chính thức chép vào `tests/week1-browser/`, `tests/backend-sse-browser/`, `tests/reception-suggest-browser/`.

## 6. Chiến lược subagent/swarm đã dùng (toàn bộ, để tái sử dụng)

- Mẫu lane: mỗi worker một file/lane riêng không giẫm nhau; prompt luôn mở đầu bằng: (a) repo `_dieuphoi_branch` nhánh `dieuphoi`, (b) 2D đóng băng tuyệt đối + đường dẫn cấm, (c) đọc `docs/ACTIVE-BACKEND-SCOPE.md` trước, (d) tiêu chí xong đo bằng lệnh cụ thể, (e) chỉ sửa file được giao, không commit.
- Đợt 1 đã chạy: Lane A (chỉ append test cuối `test_rooms_api.py`) thêm 4 test siết chặt; Lane C (`rooms_api.py` + test cuối file có marker riêng) thêm endpoint gợi ý; Lane B (probe trình duyệt cổng riêng) kiểm chứng SSE twin không sửa code. Cả ba chạy song song, root `await_members` chờ, xong lane nào `swarm stop` thu hồi lane đó ngay (camel/rhino/elephant đều đã stopped).
- Root tích hợp sau mỗi đợt: đọc diff từng lane, chạy lại toàn cục (`pytest`, `tsc`, lint targeted, `npm run build`), chép bằng chứng vào `tests/`, cập nhật `ACTIVE-BACKEND-SCOPE.md` + file này, stage đúng phạm vi rồi commit theo cụm nhỏ (`feat`/`test`/`docs` tách riêng như `b417ef1`/`3c822eb`/`98c0259`).
- Bài học giữ nguyên: assert đúng hành vi code thật rồi mới kết luận (QR 200 `valid=false`, permission-matrix không restrict); tên hàm bắt đầu bằng `use` sẽ bị lint rules-of-hooks chặn — đặt tên thường như `applySuggestion`; probe phải tự dọn tiến trình cổng riêng và không dùng DB đang chạy thật.

## 7. Sở thích của chủ dự án

- Tiếng Việt, mạch lạc; hành động thật bằng lệnh, báo cáo ngắn kèm bằng chứng (số test, commit, đường dẫn log/ảnh). Ưu tiên làm xong + commit hơn hỏi lại; chỉ hỏi khi cần quyết định hoặc thao tác không đảo ngược.
- Sau khi lưu này: máy tắt đi ngủ. Phiên sau mở file này + `docs/ACTIVE-BACKEND-SCOPE.md` là đủ ngữ cảnh; 2D vẫn đóng băng.

## 8. Push lên GitHub `tien-feature` (2026-12-13, sau bản lưu ngủ)

- Theo lệnh trực tiếp của chủ dự án (cấp full quyền): toàn bộ hệ thống trong repo này (backend + UI/UX vận hành + 2D như hiện trạng đóng băng, không sửa thêm file 2D nào) được push lên nhánh `tien-feature` thuộc `https://github.com/D-AN-ML-ADVANCE/-N-MLOPS`.
- Cách làm: kiểm tra nhánh đích qua MCP GitHub (đầu cũ `34b07f2`), push thử `HANDOFF.md` qua MCP `push_files` thành công (commit `1eb5900`), rồi tạo một commit con trực tiếp của đầu nhánh đích với cây đúng bằng cây của repo này tại thời điểm push và đẩy bằng git (token lấy từ `gh` phía Windows trong bộ nhớ, không lưu vào file/remote). Lịch sử đích được giữ nguyên qua nút cha; cây trên nhánh sau push bằng đúng cây repo này.
- Lưu ý trung thực: hai lịch sử không có merge-base; 17 file chỉ có ở nhánh đích cũ (backend twin/dispatch đời đầu, `LO_TRINH_DIEU_PHOI.md`, `BAO_CAO_CHAY_FE.md`...) không còn trong cây sau push nhưng vẫn còn trong lịch sử ở các commit trước (`34b07f2` trở về trước). Cây đích cũ tự nó không xanh trên máy này (8 passed / 52 errors) và trộn hai mô hình có xung đột bảng `room_services`; cây sau push là hệ thống local đã kiểm chứng (92 passed). Muốn khôi phục file cũ nào, lấy từ commit `34b07f2`.
