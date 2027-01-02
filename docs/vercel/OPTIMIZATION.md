# Ghi chú lịch sử — chưa triển khai Vercel

> Ưu tiên [hướng dẫn hiện tại](README.md). Các nhận định về font tải online, OTP, trạng thái DB và dung lượng ở dưới là snapshot cũ. Bản 31/12/2026 dùng font cục bộ, tách JS theo tính năng và bắt buộc PostgreSQL trên Vercel.

# Tối ưu Vercel theo đặc thù QueueLess

> Đợt tối ưu thứ hai, vẫn **không deploy**, vẫn **không sửa code ứng dụng**.
> Chỉ sửa các file cấu hình mẫu trong `docs/vercel/` và thêm `frontend/.vercelignore`.
> File chặn deploy ở root `vercel.json` giữ nguyên.

## 1. Kết quả audit: project này khác gì các mẫu Vercel thông thường

| Khía cạnh | Thực tế của QueueLess | Hệ quả cho cấu hình |
| --- | --- | --- |
| Route handlers | Không có `app/**/route.ts`, không có `app/api/` | Mọi cấu hình `functions` cho Next.js đều thừa, đã bỏ ở bản v2 |
| Server fetch | 4 server page (`clinic-2d`, `login/[section]`, `privacy`, `queue/[id]`) không fetch API, chỉ render client component | Không có SSR data-fetching cần tối ưu bằng binding |
| Browser fetch | Gần như toàn bộ API call chạy ở client qua `apiUrl()` trong `lib/api.ts` và `lib/auth.ts` | Same-origin `/api` rewrite là đường chính, binding chỉ là dự phòng |
| Polling | Admin 5 giây, Doctor 4 giây, OPD board 8 giây | Backend Function chịu tải polling liên tục, đây là chi phí chính, không phải chi phí page load |
| Ảnh | Không dùng `next/image`, chỉ có 5 file SVG mặc định trong `public/`, tổng 8 KB | Bỏ cấu hình `images`, giữ nguyên `unoptimized` vì không ai dùng |
| Thư viện 3D | `three` và `@types/three` vừa xuất hiện trong `package.json` lúc 21:23 do session song song, dùng cho clinic-2d | Không thêm cấu hình riêng, Vercel build như JS thường, bundle clinic-2d sẽ nặng thêm, cần theo dõi ở lần build Preview đầu tiên |
| Font | `Geist` và `Geist_Mono` qua `next/font/google`, subset `latin` | Vercel tự tối ưu font tại build, không cần cấu hình thêm |
| OG image | `app/opengraph-image.tsx` dùng `force-static` cho bản export | Trên Vercel SSR nó sẽ là Function, chi phí nhỏ và chỉ chạy khi có bot chia sẻ link |
| robots/sitemap | Đã có `app/robots.ts`, `app/sitemap.ts`, đều `force-static` | Chỉ cần đặt đúng `NEXT_PUBLIC_SITE_URL` |
| Redirect cũ | `frontend/public/_redirects` chứa luật Cloudflare `/queue/*` | Vercel bỏ qua file này, không tạo thêm redirect ở config |
| Backend import | `create_all`, `ensure_indexes`, seed khoa, seed portal user chạy ngay lúc import module | Cold start tốn DB round-trip mỗi instance mới, đây là nút cổ chai thật |
| Backend bundle | Import closure thật chỉ 14 file, 92.9 KB mã nguồn | Bundle Python rất nhẹ, nút thắt nằm ở cold start và DB, không nằm ở kích thước |

## 2. Những gì đã sửa trong mẫu v2

### Giai đoạn 1, file `docs/vercel/vercel.phase1-frontend-only.json`

- Bỏ toàn bộ khối `functions` cho `app/**/route.*` vì project không có route handler. Giữ lại chỉ gây hiểu lầm và có thể làm lệch preset.
- Bỏ rewrite `/api/(.*)` sang Render. Lý do: mọi trang client đã dùng `NEXT_PUBLIC_API_URL` làm base URL, và `lib/api.ts` tự thêm `https://` khi chỉ có host. Rewrite cứng vào một host Render sẽ xung đột với cách code đang chạy và khóa cứng một URL có thể chết. Ở Giai đoạn 1, đường đúng là đặt `NEXT_PUBLIC_API_URL` trỏ thẳng API Render.
- Thêm `ignoreCommand` bỏ qua build khi commit chỉ đổi `.github` hoặc `docs`. Repo này có CI rất dày, tránh được nhiều build Preview lãng phí.
- Thêm header `Cache-Control: private, no-store` cho `/api/(.*)` để CDN không bao giờ giữ response OTP, token hay hàng đợi bệnh nhân. Polling 4 tới 8 giây ở client tự lo làm mới, CDN không được chen vào.
- Khai rõ `cleanUrls: false` và `trailingSlash: false` cho khớp mặc định App Router, tránh ai sửa nhầm về sau.

### Giai đoạn 2, file `docs/vercel/vercel.phase2-services.json`

- Bỏ header toàn cục `/(.*)` ở top level. Trong Services mode, header đó sẽ áp lên cả frontend lẫn backend và dễ ghi đè cache policy của API. Header bảo mật đã nằm đúng chỗ trong service `frontend`, còn chi phí CDN request ở tầng rewrite giữ nguyên.
- Thêm header `Cache-Control: private, no-store` cho `/api/(.*)` và `/api` ở top level, đúng một chỗ duy nhất có thể ép cho cả hai service.
- Giữ nguyên binding `API_URL` từ frontend sang backend, kể cả khi hiện tại chưa có server fetch nào dùng tới. Lý do: giữ làm dự phòng có kiểm soát cho đợt code sau muốn chuyển một trang sang SSR, và `lib/api.ts` đã đọc `API_URL` trước tiên nên không tốn công sửa code.
- Thứ tự rewrite đặt `/api` đứng trước `/api/(.*)`, để request trần `/api` luôn vào backend thay vì rơi xuống frontend. `ApiPrefixMiddleware` trong backend sẽ chuẩn hóa thành `/`.
- Mở rộng `excludeFiles` của Python Function gồm `.ci-venv*/**`, các file `requirements-ci*`, `requirements-dev.txt` và `.env*`. Tổng độ dài 116 ký tự, vẫn an toàn dưới giới hạn 256 của schema.
- Không thêm `regions` ở frontend service. Backend đã ghim `sin1` ở cấp function, đó là nơi duy nhất chạm PostgreSQL. Ép thêm region cho frontend chỉ làm giảm độ linh hoạt của CDN và Fluid compute.

### File ignore

- Giữ `.vercelignore` ở root cho Giai đoạn 2 với Root Directory là repo root.
- Thêm mới `frontend/.vercelignore` cho Giai đoạn 1. Docs Vercel nói rõ file ở Root Directory được ưu tiên hơn file ở repo root, nên trước đây khi Root Directory là `frontend` thì file ở root bị bỏ qua. Đây là lỗ hổng thật đã được vá.
- Cả hai file đều loại `.env`, DB SQLite, `node_modules`, `.next`, `target` của Rust, toàn bộ thư mục làm việc tạm của clinic 2D nằm ngoài hai service.

## 3. Thứ tự ưu tiên tối ưu đúng với project này

### Ưu tiên 1: chi phí polling trên backend Function

Ba màn hình nghiệp vụ poll liên tục bằng `setInterval`: Doctor mỗi 4 giây, Admin mỗi 5 giây, OPD mỗi 8 giây. Khi backend chuyển lên Vercel Function, mỗi lần poll là một lần invocation. Đây sẽ là chi phí lớn nhất, vượt xa chi phí tải trang.

Cấu hình đã làm được: header `private, no-store` ngăn CDN cache sai dữ liệu hàng đợi.
Cấu hình không làm được: giảm số lần poll. Muốn giảm phải sửa code sang SSE, WebSocket hoặc tăng chu kỳ poll sau này. Ở đợt này chỉ ghi nhận trong checklist cutover, không sửa.

### Ưu tiên 2: cold start của FastAPI

`backend/main.py` chạy `Base.metadata.create_all`, `ensure_indexes`, `seed_initial_data`, `seed_portal_users` ngay khi import. Trên Render, tiến trình sống lâu nên chi phí này trả một lần. Trên Vercel Function, mỗi instance lạnh đều trả lại.

Cấu hình đã làm được: `excludeFiles` giữ bundle gọn 92.9 KB mã nguồn, Python 3.12 và bytecode biên dịch sẵn tại build giúp import nhanh hơn.
Cấu hình không làm được: bỏ các lệnh seed lúc import. Muốn xử lý triệt để phải chuyển sang lifespan có kiểm soát hoặc lệnh quản trị chạy một lần khi cutover. Đã liệt kê trong runbook chính.

### Ưu tiên 3: không khóa cứng host Render

Bản mẫu cũ dùng rewrite sang `queueless-api-REPLACE-ME.onrender.com`. Host Render có đuôi ngẫu nhiên và có thể đổi bất cứ lúc nào. Đường đi bền vững hơn là dùng chính cơ chế mà code đã hỗ trợ sẵn:

```text
Giai doan 1: NEXT_PUBLIC_API_URL = https://queueless-api-tpwt.onrender.com
Giai doan 2: NEXT_PUBLIC_API_URL = /api  (browser), API_URL tu binding (server)
```

### Ưu tiên 4: build lãng phí

`ignoreCommand` mới bỏ qua build với commit chỉ chạm `.github` và `docs`. Repo này vừa thêm toàn bộ CI, nếu không có dòng này thì mỗi lần sửa workflow sẽ kéo theo một build Preview không cần thiết.

## 4. Những thứ cố ý không thêm

- Không thêm `images` vào `vercel.json`. Project không dùng `next/image`, thêm vào chỉ thêm route và bề mặt cấu hình vô ích.
- Không thêm `crons`. Hiện không có tác vụ nền định kỳ nào trong frontend, và backend retention purge chạy lúc khởi động chứ không theo lịch.
- Không thêm `redirects` cho `/queue/*`. Luật cũ trong `_redirects` là cú pháp Cloudflare, Vercel không đọc file đó, và route `/queue/[id]` là App Router thật nên thêm redirect cứng sẽ làm vỡ trang theo dõi hàng đợi.
- Không thêm CSP. CSP sai sẽ làm vỡ toàn bộ trang client ngay lập tức. Chỉ nên thí điểm trên Preview ở đợt code riêng, sau khi có danh sách domain thật.
- Không tăng `maxDuration` vượt 30 giây. Ping poll và request nghiệp vụ hiện tại đều ngắn, tăng thời gian chỉ làm tăng mặt bằng chi phí khi có sự cố treo.
- Không đưa Rust backend vào Services. Runtime Rust gốc không dùng được binding, và đường container image sẽ làm mọi thứ phức tạp hơn trong khi Rust backend vẫn đang ở giai đoạn hardening.

## 5. Biến môi trường bổ sung phát hiện khi audit

Trong đợt trước còn thiếu một biến mà code thật đang đọc:

| Biến | Đọc ở đâu | Production nên đặt | Lý do |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | `frontend/app/layout.tsx`, `robots.ts`, `sitemap.ts` | domain production đầy đủ `https://...` | Quyết định `metadataBase`, URL trong `robots.txt` và `sitemap.xml`. Thiếu biến này sẽ trỏ về domain Render cũ |

Toàn bộ biến còn lại đã khớp với bảng trong `docs/vercel/README.md`: `NEXT_PUBLIC_API_URL`, `DATABASE_URL`, `FRONTEND_ORIGINS`, `AUTH_SECRET`, các biến OTP, `TRUST_PROXY_HEADERS`, `PATIENT_RETENTION_DAYS` và bộ mã PIN cổng.

## 6. Giới hạn Vercel áp dụng trực tiếp lên project này

- Build tối đa 45 phút mỗi deployment, đủ rộng cho Next build của repo.
- Upload tĩnh qua CLI tối đa 100 MB ở gói Hobby và 1 GB ở Pro. Ignore file hiện tại giữ upload ở mức mã nguồn vài MB.
- Function trên Hobby mặc định và tối đa 300 giây, bộ nhớ 2 GB. `maxDuration` 30 giây nằm gọn trong giới hạn này.
- Request qua rewrite tới đích ngoài có timeout 120 giây. Ở Giai đoạn 1 nếu dùng rewrite sang Render sẽ chịu trần này, đây là một lý do nữa để ưu tiên `NEXT_PUBLIC_API_URL` trực tiếp.
- Mỗi rewrite, header được tính là một route, trần 2048 route. Cấu hình hiện tại dùng 3 rewrite và vài header, cách trần rất xa.
- File `.vercelignore` ở Root Directory được ưu tiên hơn file ở repo root. Đây là lý do `frontend/.vercelignore` được thêm trong đợt này.

## 7. Kiểm chứng đã chạy

- Cả hai mẫu v2 và `vercel.json` chặn deploy đều đạt schema chính thức lấy từ `https://openapi.vercel.sh/vercel.json`.
- Logic của job `vercel-guard` trong CI đã chạy thử cục bộ bằng đúng các lệnh trong workflow, kết quả đạt.
- `actionlint` đạt trên `.github/workflows/ci.yml` sau khi thêm guard ở đợt trước.
- Ước lượng bundle backend theo đúng import closure thật: 14 file, 92.9 KB, chưa tính thư viện từ PyPI.
- Không có lệnh deploy nào được chạy, không có thư mục `.vercel/` nào được tạo.

## 8. Việc còn lại thuộc đợt code riêng, ngoài phạm vi cấu hình

- Chuyển seed lúc import sang khởi tạo có kiểm soát khi chạy serverless.
- Thay OTP store và rate limit trong bộ nhớ bằng kho dùng chung nếu nhiều instance cùng phục vụ.
- Cân nhắc giảm tần suất poll hoặc chuyển sang kênh đẩy thời gian thực cho màn hình Doctor.
- Thí điểm CSP trên Preview sau khi đã có domain production cố định.

## 9. Bổ sung từ swarm Vercel-sâu (đối chiếu ngược với audit trước)

Kết quả rà soát độc lập của lane nghiên cứu sâu, đã đối chiếu lại với code thật:

- Chu kỳ poll thật là Doctor 4 giây, Admin 5 giây, Queue bệnh nhân 5 giây, OPD 8 giây. Cả 4 đều đã tự dừng khi tab ẩn và có chống request chồng. Một tab Doctor tạo khoảng 900 request mỗi giờ, tức khoảng 21.600 request mỗi ngày cho một màn hình mở liên tục. Con số này đi thẳng tới Render ở Giai đoạn 1, Vercel không giảm được và không được cache ở CDN vì response có dữ liệu hàng đợi theo phiên. Luât `private, no-store` trong mẫu v2 giữ đúng nguyên tắc này.
- Vercel Cron không thay được polling phía client, vì cron là tác vụ phía máy chủ chạy theo lịch chứ không phải kênh đẩy về trình duyệt. Không thêm cron cho hàng đợi.
- Ba thư viện ảnh hưởng bundle: `recharts` chỉ nằm ở trang Admin nên tách theo route, `lucide-react` dùng rộng nhưng tree-shake tốt, `three` mới thêm hiện chỉ xuất hiện trong `clinic3d/controls.ts` và `sceneSpec.ts` chưa có trang nào import nên chưa vào bundle chính. Cần kiểm tra lại sau lần build Preview đầu tiên bằng bundle analyzer phía Vercel, không suy đoán từ danh sách dependency.
- Chạy SSR Next trên Vercel mặc định region `iad1` ở xa Việt Nam. Cấu hình hiện tại đã ghim `sin1` cho backend Function và cho project ở Giai đoạn 1, nhưng khi tạo project thủ công vẫn phải kiểm tra lại mục Region trong dashboard, vì giá trị trong `vercel.json` chỉ là khai báo còn lựa chọn cuối nằm ở project settings.
- Chuyển backend Python sang Vercel Function vẫn bị chặn bởi ba điều kiện thuộc đợt code riêng gồm PostgreSQL riêng ngoài Vercel, xử lý trạng thái serverless cho OTP và rate limit, và khởi tạo lạnh có seed lúc import. Trước khi đủ ba điều kiện đó, phương án giữ backend ở Render và chỉ đưa frontend lên Vercel là đường fit nhất về rủi ro, dù polling vẫn tốn chi phí ở Render.
- Một biện pháp vận hành rẻ cho Render free là dịch vụ uptime monitor bên ngoài ping `GET /health` mỗi 5 phút để giảm thời gian ngủ đông. Đây là hành động vận hành ngoài repo, không nằm trong cấu hình đợt này.

