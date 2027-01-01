# QueueLess — phát hành frontend công khai

`youngboyyenduyen2004.app` là miền chính. `queueless-3pi.pages.dev` chuyển 301 bằng Bulk Redirect `queueless_pages_to_app` (giữ đường dẫn và query, không áp dụng preview). Không thêm chuyển hướng `/*` vào `_redirects`: sẽ lặp trên miền chính. Giữ rewrite `/queue/* /queue/active 200`.

Cloudflare Access bảo vệ All Workers. Route `youngboyyenduyen2004.app/*` phục vụ public static assets từ `queueless-public-web`; chỉ dự án tĩnh và hostname này có chính sách public. Không bỏ bảo vệ toàn tài khoản. Giữ DNS apex CNAME proxied tới Pages và bản ghi Resend của `otp` độc lập. Trang công khai không thay thế xác thực API.

Từ frontend, build **một lần**, kiểm thử rồi phát hành cùng `out` ở cả hai đích. Chỉ chạy khi đã xác nhận production, không dùng bản có khóa bí mật trong frontend. Route Worker đã cấu hình riêng trên Cloudflare; không xóa khi cập nhật. Deploy Pages đơn lẻ không cập nhật website chính.

```sh
export NEXT_PUBLIC_SITE_URL=https://youngboyyenduyen2004.app
export NEXT_PUBLIC_API_URL=https://queueless-api-tpwt.onrender.com
export NEXT_PUBLIC_EMAIL_ONLY=true NEXT_PUBLIC_EMAIL_FIRST=true NEXT_PUBLIC_REQUIRE_STAFF_MFA=true
STATIC_EXPORT=true npm run build
python3 ../tests/initial-js.py out --check
wrangler deploy -c wrangler.public.jsonc
wrangler pages deploy out --project-name queueless-3pi --branch main
curl -sSIL 'https://queueless-3pi.pages.dev/queue/42?source=qr&lang=vi'
```

Kiểm tra: 301 rồi 200, không qua màn hình Access, giữ nguyên query; `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, vé `private, no-store`. Render: `PATIENT_EMAIL_ONLY=true`, giữ khóa định danh email và MFA, `FRONTEND_ORIGINS` gồm cả hai origin HTTPS. Khi đổi origin, người dùng cần đăng nhập lại; không chuyển token qua URL. Nếu Worker lỗi, tắt rule 301 trước khi chuyển người dùng về Pages và rollback Worker về phiên bản đã kiểm thử.
