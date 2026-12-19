# RESUME — QueueLess UI/UX/3D (đọc file này trước)

> **Đọc tiếp: `CONTEXT_DIGEST_2026-12-19.md`** — bản nén cửa sổ ngữ cảnh (85 dòng, tự chứa):
> vị trí repo, lệnh chuẩn, baseline sha256, công thức test browser thật, chuẩn chất lượng,
> swarm rule cũ, việc đã xong tới vòng 77, việc còn mở. File này chỉ là điểm vào.

Cập nhật: 2026-12-19 08:05Z.

## Trạng thái
- Nhánh push duy nhất: **`tien-feature`**; commit mới nhất **`acc007a`**.
- Build xanh **`wRME8fhkQwGcz514OCbm8`**: tsc 0, next build 0, eslint 0; 24 HTML; 23/23 trang `main=1 skip=1`.
- `lib/i18n.tsx` **`f1951207`** EN=HI=**837**; 1090 site `t()` resolve 0 thiếu; content guard 0 placeholder.
- Không còn todo treo; không còn server test chạy (3000/8010/8081 free).

## Nếu muốn test lại bằng browser
Xem §2 của `CONTEXT_DIGEST_2026-12-19.md` (venv `$JCODE_SCRATCH_DIR/usertest/venv`, DB copy,
backend 8010 với `OTP_DEBUG=true`, frontend build có `NEXT_PUBLIC_API_URL=http://127.0.0.1:8010`).
Nhớ: build delivery cuối cùng phải build lại **không** env.
