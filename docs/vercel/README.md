# QueueLess trên Vercel: cấu hình sẵn sàng, chưa deploy

> Trạng thái: **CHƯA DEPLOY**. Code hệ thống chưa xong nên mọi file trong đợt này chỉ là cấu hình và tài liệu.
> Không có lệnh `vercel deploy`, không có `vercel link`, không có thư mục `.vercel/` được tạo.
> Không một dòng code ứng dụng nào bị sửa. Bằng chứng checksum ghi ở cuối tài liệu này.

## 1. Hiện trạng repo và quyết định kiến trúc

Dự án hiện có ba tầng:

| Tầng | Công nghệ | Deploy hiện tại |
| --- | --- | --- |
| Frontend | Next.js 16, React 19, App Router, Tailwind 4 trong `frontend/` | Render (`queueless-web`), Cloudflare Pages (`out` static export) |
| Backend Python, chính | FastAPI 0.115, SQLAlchemy 2, `backend/main.py` | Render (`queueless-api`, `uvicorn main:app`) |
| Backend Rust, phụ | Axum 0.7 trong `backend_rust/` | Chưa có production chính thức, mới có Dockerfile |

PostgreSQL là database production trong `render.yaml`. SQLite chỉ là fallback local/test, và trong `backend/database.py` khi chạy trên Vercel mà không có `DATABASE_URL` thì app fallback sang SQLite trong `/tmp`, tức là **mất dữ liệu sau mỗi cold start**. Vì vậy database không được phép để trống khi cutover.

## 2. Hai giai đoạn, không nhảy thẳng lên toàn bộ

### Giai đoạn 1: chỉ frontend lên Vercel, backend giữ nguyên Render

```mermaid
flowchart LR
    U["Người dùng"] --> V["Vercel<br/>frontend/ Next.js"]
    V -->|"rewrite /api/:path*<br/>hoặc NEXT_PUBLIC_API_URL"| R["Render queueless-api<br/>FastAPI + PostgreSQL sin1"]
    R --> PG[("PostgreSQL<br/>Render Singapore")]
```

- Root Directory của project Vercel: `frontend`
- Framework preset: `nextjs`
- File mẫu: `docs/vercel/vercel.phase1-frontend-only.json` (bản tối ưu ở `docs/vercel/OPTIMIZATION.md`)
- File thật đang nằm ở root `vercel.json` hiện là **phiên bản chặn deploy**, xem mục 3.

### Giai đoạn 2: một project Vercel duy nhất với 2 Services

```mermaid
flowchart LR
    U["Người dùng"] -->|"GET /... (không phải /api)"| FE["Service frontend<br/>frontend/ Next.js"]
    U -->|"GET/POST /api/:path*"| BE["Service backend<br/>backend/ FastAPI main:app"]
    FE -->|"binding API_URL<br/>(server-side, không lộ public)"| BE
    BE --> PG[("PostgreSQL<br/>ngoài Vercel, sin1")]
```

- File mẫu: `docs/vercel/vercel.phase2-services.json` (bản tối ưu ở `docs/vercel/OPTIMIZATION.md`)
- Backend là Python Function trên Vercel, entrypoint `main:app`, runtime `python3.12`.
- Frontend SSR gọi backend qua binding `API_URL`. Code hiện tại trong `frontend/lib/api.ts` đã đọc sẵn `process.env.API_URL` trước `NEXT_PUBLIC_API_URL`, nên **không cần sửa code** để dùng binding.
- Browser gọi `/api/...` same-origin qua rewrite. `ApiPrefixMiddleware` trong `backend/main.py` đã chuẩn hóa path `/api` về `/`, nên backend nhận `/api/users` vẫn chạy đúng route `/users`.

## 3. File đã tạo trong repo, và trạng thái an toàn mặc định

| File | Mục đích | Ghi chú |
| --- | --- | --- |
| `vercel.json` ở root | Chặn mọi auto-deploy | `git.deploymentEnabled` để `main: false` và `*: false`. Import repo vào Vercel lúc này cũng không tự deploy |
| `.vercelignore` ở root | Loại artifact, cache, DB local, env khỏi upload | Tránh bundle phình và rò rỉ `.env`, `queueless.db` |
| `frontend/.nvmrc` | Ghim Node `22.24.0` | LTS mới nhất tại thời điểm nghiên cứu 2026-12-13, đạt 2026-12-07 |
| `docs/vercel/vercel.phase1-frontend-only.json` | Mẫu Giai đoạn 1 | Đã validate khớp schema `https://openapi.vercel.sh/vercel.json`, chưa kích hoạt |
| `docs/vercel/vercel.phase2-services.json` | Mẫu Giai đoạn 2 | Đã validate khớp schema, chưa kích hoạt |
| `.github/workflows/ci.yml` đã có từ trước | CI gate | Đã bổ sung job Vercel dry-run guard, xem mục 8 |

Muốn kích hoạt thật thì copy một file mẫu đè lên `vercel.json`, hoặc copy vào `frontend/vercel.json` khi Root Directory là `frontend`, sửa placeholder rồi mới deploy thủ công. Tuyệt đối không copy trước khi code xong.

## 4. Frontend trên Vercel: cấu hình cụ thể

```text
Root Directory:        frontend
Framework Preset:      Next.js
Install Command:       npm ci
Build Command:         next build
Dev Command:           next dev
Output Directory:      (để trống, Next.js tự quản lý .next)
Node.js Version:       22.x trong Project Settings, khớp frontend/.nvmrc 22.24.0
Region:                sin1 (Singapore, cùng vùng với Render hiện tại)
```

Lưu ý bắt buộc:

- **Không** đặt `STATIC_EXPORT=true` và **không** đặt `CF_PAGES=1` trên Vercel. Hai biến đó khiến `next.config.ts` bật `output: "export"`, phù hợp Cloudflare/GitHub Pages nhưng làm mất SSR, route handlers và image optimization của Vercel.
- `GITHUB_PAGES` cũng phải trống, nếu không Next sẽ thêm `basePath` sai môi trường.
- `images.unoptimized: true` đang có trong `next.config.ts` nên Image Optimization của Vercel tạm thời không được dùng. Muốn bật lại phải sửa code, đợt này không sửa, chỉ ghi nhận.
- `NEXT_PUBLIC_*` được inline vào bundle lúc build. Đổi giá trị xong phải redeploy mới có hiệu lực, deployment cũ không tự cập nhật.

## 5. Backend FastAPI trên Vercel: điều kiện bắt buộc trước cutover

Docs Vercel hiện hành cho Python runtime: entrypoint hợp lệ gồm `main.py` với biến `app`, dependencies lấy từ `requirements.txt`, phiên bản Python đặt bằng `pyproject.toml` hoặc `.python-version`, mặc định hỗ trợ 3.12, 3.13, 3.14. Repo hiện khớp 3.12 qua `render.yaml`, nhưng muốn Vercel tự nhận thì ở Giai đoạn 2 cần thêm `backend/.python-version` chứa `3.12` hoặc `backend/pyproject.toml` với `requires-python`. Cả hai đều là file mới, đợt này chưa tạo để tránh kích hoạt sớm, chỉ ghi trong checklist.

Ba rào cản kỹ thuật phải xử lý ở đợt code riêng, ngoài phạm vi đợt cấu hình này:

1. **Database bắt buộc là PostgreSQL ngoài Vercel.** Không dùng SQLite `/tmp` cho production. `DATABASE_URL` lấy từ Neon/Supabase/Render Postgres cùng region `sin1`, bật pooler, và kiểm tra `/health` trả `database: reachable`.
2. **FastAPI lifespan và startup seeding.** Vercel Functions chạy serverless, lạnh khởi động nhiều lần. Các việc nặng lúc import như tạo DB, seed user, purge retention cần được rà soát lại khi cutover, nếu không sẽ chậm và có thể chạy lặp.
3. **State trong bộ nhớ.** OTP store và rate limit trong `backend/main.py` đang dựa vào bộ nhớ tiến trình. Serverless nhiều instance sẽ làm chúng không nhất quán. Cần chuyển sang Redis/Upstash hoặc chấp nhận rủi ro có chủ đích trước khi dùng OTP thật.

`excludeFiles` trong mẫu Giai đoạn 2 loại `tests/`, `demo_data/`, `*.db`, venv khỏi bundle Python để khỏi chạm giới hạn bundle và khỏi vô tình đóng gói dữ liệu demo.

## 6. Biến môi trường: bảng đầy đủ theo môi trường Vercel

Type `Secret` cho mọi giá trị nhạy cảm, type `Config` cho giá trị đọc được. Không commit giá trị thật vào repo.

### Frontend project hoặc service frontend

| Biến | Production | Preview | Development | Ghi chú |
| --- | --- | --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | `/api` ở Giai đoạn 2, hoặc URL Render ở Giai đoạn 1 | `/api` | bỏ trống để dùng fallback local | Giai đoạn 1 phải thay bằng host API thật trước build |
| `NEXT_PUBLIC_SITE_URL` | domain production đầy đủ `https://...` | domain preview đầy đủ | bỏ trống khi dev local | Đọc ở `layout.tsx`, `robots.ts`, `sitemap.ts`. Thiếu biến này sẽ trỏ về domain Render cũ. Xem `docs/vercel/OPTIMIZATION.md` mục 5 |
| `NODE_ENV` | Vercel tự đặt `production` | Vercel tự đặt | `development` | Không cần thêm thủ công |
| `STATIC_EXPORT` | trống | trống | trống | Tuyệt đối không đặt `true` trên Vercel |
| `CF_PAGES` | trống | trống | trống | Chỉ dành cho Cloudflare |
| `GITHUB_PAGES` | trống | trống | trống | Chỉ dành cho GitHub Pages |

### Backend project hoặc service backend

| Biến | Production | Preview | Development | Ghi chú |
| --- | --- | --- | --- | --- |
| `DATABASE_URL` | Secret, Postgres thật | Secret, database preview riêng | file `.env` local, không commit | Thiếu biến này app fallback SQLite `/tmp`, cấm dùng production |
| `FRONTEND_ORIGINS` | domain production, phân tách dấu phẩy | thêm domain preview nếu cần | `http://localhost:3000` | Backend cũng đã có sẵn regex `*.vercel.app`, nhưng production vẫn khai rõ |
| `AUTH_SECRET` | Secret, chuỗi ngẫu nhiên dài | Secret riêng cho preview | giá trị dev riêng | Không đặt thì mỗi instance tự sinh secret tạm, session chết khi restart |
| `OTP_DEBUG` | `false` | `false` | chỉ local dev mới `true` | Code fail-safe, chỉ lộ `dev_code` khi đúng `true/1/yes` |
| `OTP_REQUEST_IP_LIMIT` | `10` | `10` | `10000` khi chạy test | Giữ như `render.yaml` |
| `OTP_VERIFY_IP_LIMIT` | `30` | `30` | `10000` khi chạy test | Giữ như `render.yaml` |
| `TRUST_PROXY_HEADERS` | chỉ `true` khi đã kiểm chứng proxy | `false` mặc định | `false` | Mặc định an toàn là `false` |
| `PATIENT_RETENTION_DAYS` | `90` | `90` | `90` hoặc `0` khi test | `0` tắt purge |
| `ADMIN_CODE`, `ADMIN_PIN`, `HOSPITAL_CODE`, `HOSPITAL_PIN`, `STAFF_CODE`, `STAFF_PIN` | Secret thật của bệnh viện | Secret preview riêng | giá trị demo trong `.env.example` | Không dùng `123456` cho production |
| `VERCEL`, `VERCEL_ENV`, `VERCEL_URL` | Vercel tự inject | Vercel tự inject | không có khi chạy thường | Chỉ để code nhận diện môi trường, không tự đặt |

### Biến do Vercel Services tự inject khi sang Giai đoạn 2

| Biến | Ai nhận | Ai đặt |
| --- | --- | --- |
| `API_URL` | service frontend, chỉ server runtime | Vercel binding `frontend -> backend`, env `API_URL` |

Không tự tạo `API_URL` thủ công trong dashboard khi dùng Services, vì Vercel sẽ ghi đè bằng URL deployment-aware cho từng deployment.

## 7. Routing, region, header, giới hạn cần biết

- Giai đoạn 2 rewrite theo thứ tự: `/api/(.*)` và `/api` vào service `backend` trước, mọi path còn lại vào service `frontend`. Thứ tự này quan trọng, đổi ngược sẽ nuốt mất API.
- Service nhận nguyên path gốc. `/api/users` tới backend vẫn là `/api/users`, `ApiPrefixMiddleware` lo phần cắt tiền tố.
- Region chọn `sin1` cho cả frontend function và backend để gần PostgreSQL Singapore và người dùng Việt Nam. Static files vẫn phân phối toàn cầu qua CDN.
- Header bảo mật đã có trong mẫu: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` tắt camera/microphone/geolocation là quyền mặc định chưa dùng. Chưa thêm CSP vì CSP sai có thể làm vỡ app ngay, phải thí điểm trên Preview ở đợt code riêng.
- Function `maxDuration` để 30 giây trong mẫu là điểm khởi đầu. Danh sách bệnh nhân lớn hoặc báo cáo nặng có thể cần tăng theo gói cước, nhưng không tăng mù vì chi phí và timeout của client.
- Python bundle mặc định giới hạn 500 MB. Repo chứa `demo_data`, node_modules ở root, target Rust rất lớn, nên `.vercelignore` và `excludeFiles` là bắt buộc chứ không phải tùy chọn.
- Rust backend chưa có đường chạy native trên Vercel Services ở giai đoạn này. Muốn đưa lên phải đóng container image hoặc giữ ở Render/Hetzner. Đợt này giữ nguyên, không đụng `backend_rust/`.

## 8. CI guard đã thêm để chống deploy nhầm

Trong `.github/workflows/ci.yml` đã có job `vercel-guard` chạy không cần secret và không gọi Vercel API:

- Nếu `vercel.json` ở root còn bật `git.deploymentEnabled` cho `main`, job fail kèm thông báo phải hoàn tất checklist ở tài liệu này.
- Nếu xuất hiện thư mục `.vercel/` đã commit, job fail.
- Nếu `frontend/.nvmrc` lệch khỏi Node 22, job fail.

Job này là hàng rào quy trình, không phải bằng chứng đã deploy. Muốn tắt hàng rào thì phải cố ý sửa `vercel.json` thành bản Giai đoạn 1 hoặc 2 và đổi `deploymentEnabled`, tức là hành động có chủ đích tại thời điểm cutover.

## 9. Checklist cutover, chỉ làm khi code đã xong

### Trước khi chạm Vercel

- [ ] CI xanh trên nhánh release, gồm cả job `vercel-guard` đang ở trạng thái chặn có chủ đích
- [ ] Đã quyết định Giai đoạn 1 hay Giai đoạn 2, ghi vào PR cutover
- [ ] Đã có PostgreSQL production ngoài Vercel, backup bật, `DATABASE_URL` dạng Secret đã sẵn sàng trong trình quản lý mật khẩu, không dán vào chat hay commit
- [ ] Đã chốt `AUTH_SECRET` mới, toàn bộ mã PIN cổng thật, và khẳng định `OTP_DEBUG=false` ở Production
- [ ] Đã rà soát startup seeding, OTP in-memory, rate-limit in-memory ở mục 5 và chấp nhận hoặc đã xử lý

### Tạo project trên Vercel

- [ ] Import repo `WARRIORXR/Hospital-Management` vào đúng team
- [ ] Giai đoạn 1: Root Directory `frontend`, framework `nextjs`, Node 22.x, region `sin1`
- [ ] Giai đoạn 2: giữ Root Directory ở repo root, dán nội dung `docs/vercel/vercel.phase2-services.json` thành `vercel.json`, thêm mới `backend/.python-version` chứa `3.12`
- [ ] Điền env theo bảng mục 6 cho đúng từng môi trường, Secret cho mọi biến nhạy cảm
- [ ] Tắt auto-deploy mặc định bằng `git.deploymentEnabled` hoặc tắt trong Git settings cho tới khi sẵn sàng phát hành
- [ ] Bật Deployment Protection cho Preview, chỉ team được xem preview

### Deploy thử và kiểm chứng, vẫn chưa phải production thật

- [ ] Deploy Preview trước, không dùng `--prod`
- [ ] Mở Preview, kiểm tra trang chủ, đăng nhập từng cổng, đăng ký bệnh nhân, OTP, hàng đợi, admin analytics
- [ ] Gọi trực tiếp `GET /api/health` ở Giai đoạn 2 hoặc `GET /health` ở host Render Giai đoạn 1, kỳ vọng `{"status":"ok","database":"reachable"}`
- [ ] Kiểm tra CORS từ domain Preview và domain production, kiểm tra `X-Frame-Options` và `X-Content-Type-Options` trong response header
- [ ] Xem Runtime Logs, đảm bảo không có lỗi import, không có warning database unreachable

### Phát hành production

- [ ] Copy mẫu đã chọn thành `vercel.json` thật, thay mọi placeholder, đặt lại `deploymentEnabled` cho `main` đúng ý đồ
- [ ] Deploy production thủ công lần đầu, gán domain, cấu hình DNS, kiểm tra HTTPS
- [ ] Cập nhật `FRONTEND_ORIGINS` ở backend và `NEXT_PUBLIC_API_URL` ở frontend cho khớp domain cuối, redeploy sau khi đổi
- [ ] Giữ Render làm đường lui cho tới khi chạy ổn định, chưa xóa service cũ ngay

## 10. Tuyệt đối không làm

- Không chạy `vercel deploy`, `vercel deploy --prod`, `vercel --prod`, `vercel link` trong đợt chuẩn bị này.
- Không tạo thư mục `.vercel/` và không commit token Vercel vào repo.
- Không đặt `STATIC_EXPORT=true` lên Vercel.
- Không để production thiếu `DATABASE_URL` rồi chạy SQLite `/tmp`.
- Không dùng PIN demo `123456` hay OTP cố định cho dữ liệu bệnh nhân thật.
- Không sửa code ứng dụng để phục vụ riêng cho Vercel nếu chưa có đợt code riêng được duyệt.

## 11. Bằng chứng không sửa code trong đợt này

Baseline SHA256 chụp trước khi tạo file:

```text
/tmp/jcode-vercel/baseline.sha256 (228 dòng, chụp tại thời điểm bắt đầu đợt Vercel)
```

Đối chiếu sau khi tạo file:

```text
sha256sum -c /tmp/jcode-vercel/baseline.sha256
kết quả: toàn bộ file gốc OK, chỉ có file mới xuất hiện thêm
```

File mới được phép xuất hiện gồm `vercel.json`, `.vercelignore`, `frontend/.nvmrc`, `docs/vercel/`, và phần bổ sung job `vercel-guard` trong `.github/workflows/ci.yml` vốn là file CI tạo ở đợt trước, không phải code ứng dụng. Mọi file trong `frontend/`, `backend/`, `backend_rust/` giữ nguyên checksum.

## 12. Nguồn đã đối chiếu khi nghiên cứu

- Vercel Project Configuration và `vercel.json` hiện hành, gồm cả schema máy đọc tại `https://openapi.vercel.sh/vercel.json`
- Next.js on Vercel, gồm lưu ý Node, SSR qua Functions, Image Optimization
- Python runtime và FastAPI trên Vercel, gồm entrypoint `main:app`, Python 3.12 mặc định, `excludeFiles`, giới hạn bundle 500 MB
- Vercel Services, Service Routing và Service Bindings, gồm rewrite `/api` vào backend, binding `API_URL` chỉ ở server runtime
- Environment Variables của Vercel, gồm phân biệt Config/Secret, Preview/Production/Development, và tính chất inline lúc build của `NEXT_PUBLIC_*`
- Node.js bản phát hành LTS tại nodejs.org: 22.24.0 ngày 2026-12-07
