<img src="docs/guide/queueless.svg" width="48" alt="QueueLess">

# QueueLess | Mô phỏng và tối ưu luồng khám ngoại trú

**Website:** [youngboyyenduyen2004.app](https://youngboyyenduyen2004.app) · **Mã nguồn:** [D-AN-ML-ADVANCE/-N-MLOPS](https://github.com/D-AN-ML-ADVANCE/-N-MLOPS)

Người bệnh lấy số, theo dõi lượt trên điện thoại và tìm đường đến phòng khám. Lễ tân phân phòng, bác sĩ xác nhận kết thúc khám, rồi lễ tân gọi người tiếp theo. **Có vé chưa có nghĩa là đã có phòng. Có phòng chưa có nghĩa là đã đến lượt vào khám.**

Nhóm phát triển phiên bản này từ một bản fork của [WARRIORXR/Hospital-Management](https://github.com/WARRIORXR/Hospital-Management).

## Bắt đầu từ đây

Mở [QueueLess](https://youngboyyenduyen2004.app), chọn **Tiếng Việt**, rồi chọn vai trò của bạn tại [Chọn mục phù hợp với bạn](https://youngboyyenduyen2004.app/sections). Các đường dẫn bên dưới tính từ trang web đó. Nếu bạn chạy trên máy cá nhân, xem [cài đặt](#cai-dat).

| Bạn muốn làm gì? | Mở trang | Hướng dẫn |
|---|---|---|
| Lấy số, xem vé của mình hoặc người thân | `/verify`, `/register`, `/check-token` | [Người bệnh và gia đình](#lay-ve) |
| Đăng nhập bằng mã nhân viên và PIN | `/login/staff`, `/login/hospital`, `/login/admin` | [Authenticator và OTP](#dang-nhap) · [Kích hoạt lần đầu](#kich-hoat) |
| Tiếp nhận, phân phòng, chuyển người bệnh, gọi số | `/reception`, `/reception/twin` | [Lễ tân và điều phối](#le-tan) |
| Tạo tài khoản, phân quyền, xem báo cáo | `/admin` | [Quản trị viên](#phan-quyen) |
| Tổ chức khoa, bác sĩ, ca trực và bàn giao | `/hospital`, `/doctor` | [Quản lý và người trực](#ca-truc) |
| Khám, chuyển khoa, chỉ định, trả kết quả | `/doctor/room`, `/doctor` | [Bác sĩ và kỹ thuật viên](#kham) |
| Giao thuốc, đặt lại lịch, xác nhận đến | `/doctor`, `/`, `/reception` | [Sau khám và tái khám](#sau-kham) |
| Tìm phòng, đi thang máy, tra vé tại quầy ảo | `/clinic-2d`, `/clinic-2d/classic` | [Bản đồ 3D và 2D](#ban-do) |
| Chỉnh hồ sơ, ảnh thẻ, email hoặc PIN | `/profile` | [Hồ sơ và khôi phục](#ho-so) |
| Trình diễn một ca khám từ đầu đến cuối | Mỗi vai trò dùng một hồ sơ trình duyệt riêng | [Kịch bản mẫu](#demo) · [Xử lý lỗi](#go-loi) |

> [!NOTE]
> Các hình minh họa lấy từ kịch bản kiểm thử QueueLess với dữ liệu giả. Một số ảnh dùng giao diện tiếng Anh. Không dùng dữ liệu bệnh nhân thật để trình diễn. Thời gian chờ là ước tính, không phải giờ hẹn.

<a id="dang-nhap"></a>

## Đăng nhập nội bộ: mã tài khoản → PIN → Authenticator

**Người bệnh không cần mã nhân viên.** Nếu bạn đi khám, chuyển đến [lấy vé](#lay-ve). Nếu bạn chỉ có thư mời hoặc mã kích hoạt, hãy [kích hoạt trước](#kich-hoat).

### Ảnh 1 · Nhập mã tài khoản và mật khẩu số

![Ảnh 084206: điền mã nhân viên và PIN, sau đó nhấn Đăng nhập](docs/guide/login-pin.png)

Ảnh minh họa **cổng quản trị**. Nếu đăng nhập nhân viên hoặc quản lý, chọn cổng tương ứng, không dùng PIN trong ô của quản trị viên. Trong thông tin bàn giao, `pass` là **Mã PIN**. Nhập PIN mới nhất do quản trị viên cấp, rồi nhấn **Đăng nhập**.

### Ảnh 2 · Chọn dòng khóa Authenticator theo cổng đăng nhập

![Ảnh 084747: thứ tự ba dòng khóa và phần cần nhập khi thiết lập Authenticator](docs/guide/login-totp.png)

| Dòng trong ảnh 2 | Cổng đăng nhập | Nhập ở ô Mã nhân viên | Nhãn trong ảnh |
|---|---|---|---|
| 1 | Quản lý bệnh viện · `/login/hospital` | `HOSP-001` | `HOSP-001` |
| 2 | Nhân viên · `/login/staff` | `DR-101` | `DR101` |
| 3 | Quản trị viên · `/login/admin` | `ADM-001` | `ADM-001-ADMIN-QUEUELESS` |

**Lưu ý dòng 2:** `DR101` là nhãn trong ảnh, còn mã đăng nhập được bàn giao là `DR-101` (có dấu gạch nối). Nhãn Authenticator không thay đổi mã tài khoản trên hệ thống. Nếu bạn có mã khác, dùng đúng mã và khóa được cấp cho mình. Hai ảnh trong Git đã ẩn mật khẩu và khóa riêng.

### Nhập khóa vào ứng dụng Authenticator để lấy mã OTP

**Lần đầu:** Mở ứng dụng Authenticator trên điện thoại → chọn **+** → **Nhập khóa thiết lập** → nhập **khóa riêng của đúng tài khoản** → chọn **Dựa trên thời gian** → **Thêm**.

**Khi đăng nhập:** Nhập mã nhân viên và PIN trên QueueLess. Mở Authenticator, chọn đúng tài khoản rồi nhập **mã OTP 6 chữ số do ứng dụng tạo** vào màn hình xác thực của QueueLess. Không nhập khóa thiết lập vào ô OTP và không chờ email.

#### Cách lấy khóa thiết lập từ thông tin bàn giao

1. Mở ứng dụng xác thực trên điện thoại, chẳng hạn Google Authenticator. Chọn **+ → Nhập khóa thiết lập**. Nếu đã có đúng tài khoản, bỏ qua bước thiết lập này.
2. Đặt tên dễ nhận ra, ví dụ `QueueLess – DR-101`. Chọn loại khóa **Dựa trên thời gian** (TOTP).
3. Nhập khóa riêng hiển thị khi kích hoạt. Nếu được bàn giao một dòng theo mẫu dưới đây, chọn đúng dòng khớp mã tài khoản. **Chỉ lấy giá trị sau `secret=` và trước dấu `&` kế tiếp** (hoặc đến hết dòng nếu không có `&`). Không nhập cả dòng vào ô khóa.

   ```text
   otpauth://totp/DR-101?secret=<KHOA_RIENG>&issuer=QueueLess
   ```

4. Nhấn **Thêm**. Ứng dụng hiện mã 6 chữ số thay đổi theo thời gian. Dùng mã đang hiển thị, kể cả số 0 đầu tiên. Mẫu trên không chứa khóa dùng được.

> [!WARNING]
> Khóa thiết lập tạo được nhiều OTP. Không gửi khóa, ảnh QR, PIN hay OTP cho người khác. Không nhập khóa lên trang tạo OTP trực tuyến. Nếu khóa bị lộ, yêu cầu người vận hành thay khóa MFA. Đổi PIN không thay khóa Authenticator.

### Mỗi lần đăng nhập

1. Chọn đúng cổng → **Mã PIN**. Nhập mã tài khoản và PIN, rồi chọn **Đăng nhập**. Không cần email cho bước này. Ô PIN tự xóa sau 5 phút.
2. Khi màn hình chuyển sang xác thực, mở đúng mục trong Authenticator. Nhập **6 chữ số đang hiện** và xác nhận trước khi hết hạn. Không chờ email ở bước này.
   Nếu màn hình ghi rõ **SMS** thay vì Authenticator, làm theo yêu cầu trên màn hình với số đã đăng ký. Hai loại mã không thay thế nhau.
3. Kiểm tra vai trò ở thanh trên cùng. Nhân viên mở đúng chức năng được giao. Nếu thấy sai vai trò, đăng xuất rồi chọn lại cổng.

![Nhập mã quản trị, chuyển sang ô xác thực và thông báo khi mã sai](docs/guide/mfa.png)

<a id="kich-hoat"></a>

### Lần đầu nhận tài khoản

- **Nhân viên và quản lý:** chọn **Kích hoạt tài khoản** (`/activate`). Nhập mã tài khoản và email công việc. Nếu nhận thư mời, để trống ô mã kích hoạt. Nếu được cấp mã riêng, nhập đủ 24 ký tự. Mã dùng một lần trong 24 giờ.
- Chọn **Gửi mã qua email**, nhập 6 chữ số trong thư rồi chọn **Xác minh email**. Thêm khóa mới vào Authenticator như trên. Đặt PIN 6–8 chữ số, nhập lại PIN và nhập mã từ ứng dụng. Khi thấy **Đã kích hoạt tài khoản**, chọn **Đăng nhập**. Nếu mã vừa dùng bị từ chối ở lần đăng nhập, đợi mã mới.
- **Quản trị viên:** nút **Kích hoạt quản trị viên** mở hướng dẫn riêng. Chỉ người phụ trách dùng `QueueLess-MFA.cmd` do đơn vị vận hành cung cấp trên máy quản trị nếu cần liên kết lần đầu. Không chạy tệp này cho nhân viên, quản lý hoặc người bệnh.

<a id="ho-so"></a>

### Hồ sơ, đăng nhập qua email và quên PIN

- **Hồ sơ:** mở `/profile`, chọn đúng phiên người bệnh hoặc nội bộ. Sửa tên hiển thị, ngày sinh hoặc địa chỉ. Chọn **Lưu thông tin** rồi tải lại để kiểm tra. Để thay ảnh thẻ, chọn JPEG hoặc PNG tối đa 2 MiB rồi tải lên. Xóa ảnh riêng nếu không muốn xóa các thông tin khác. **Xóa hồ sơ** xóa cả thông tin, email đã xác minh và ảnh nhưng giữ tài khoản.
- **Liên kết email:** nếu đã có PIN và Authenticator, dùng **Đăng ký email** rồi đăng nhập và xác minh email trong hồ sơ. Email dùng để lấy vé không tự liên kết với tài khoản nhân viên.
- **Quên PIN:** chọn **Quên PIN? → Mã qua email**, nhập mã tài khoản và email đã xác minh. Nhập OTP mới nhất trong thư, sau đó nhập TOTP từ Authenticator. Trong vòng 15 phút sau xác thực MFA, vào **Hồ sơ → Đặt lại mã PIN**, yêu cầu mã xác minh, nhập mã cùng PIN mới hai lần. Hệ thống đăng xuất sau khi đặt lại.
- **Chưa liên kết email hoặc mất điện thoại:** liên hệ quản trị viên để xác minh danh tính và khôi phục đúng yếu tố bị mất. Quản trị viên mất quyền truy cập cần người vận hành hỗ trợ. PIN không được gửi qua email.

## Tài liệu hệ thống

Xem [đặc tả UC01–UC13](docs/USE-CASES.md) để tra điều kiện và ngoại lệ. Để thực hành, dùng [hướng dẫn theo vai trò](#huong-dan).

| Mục lục | Nội dung |
|---|---|
| [1. Bài toán](#bai-toan) | Mục tiêu, thuật ngữ và ranh giới hệ thống |
| [2. Kiến trúc](#kien-truc) | Các tầng, luồng dữ liệu, cập nhật trạng thái |
| [3. Phân rã chức năng](#phan-ra) | Trách nhiệm từng module, màn hình và mã nguồn |
| [4. Tác nhân và ca sử dụng](#use-case) | Phân quyền, điều kiện, kết quả và trạng thái |
| [5. Cơ sở dữ liệu](#du-lieu) | ERD, từ điển bảng, khóa và vòng đời dữ liệu |
| [6. Cài đặt](#cai-dat) | Khởi chạy local, cấu hình, tài khoản mẫu |
| [7. Hướng dẫn sử dụng](#huong-dan) | Lấy vé, phân quyền, ca trực, lộ trình khám và bản đồ |
| [8. API](#api) | Hợp đồng giao tiếp, trình tự gọi API và lỗi |
| [9. Dữ liệu mẫu](#du-lieu-mau) | Nhập CSV, kiểm tra chất lượng và đọc báo cáo |
| [10. Kiểm thử](#kiem-thu) | Lệnh kiểm tra, tình huống nghiệm thu và kết quả đo |
| [11. Triển khai và vận hành](#van-hanh) | Pages, Render, bảo mật và xử lý sự cố |

<a id="bai-toan"></a>

## 1. Bài toán và phạm vi

Ở quầy khám ngoại trú (OPD, *Outpatient Department*), người đến sau có thể được gọi trước theo mức ưu tiên. Một khoa cũng có thể có nhiều phòng phục vụ cùng dịch vụ. Vì vậy, **số in trên phiếu, vị trí trong hàng và phòng hiện tại là ba thông tin khác nhau**.

| Vấn đề | Cách QueueLess xử lý | Dấu hiệu kiểm chứng |
|---|---|---|
| Khó biết nên đến khoa nào, phải đợi bao lâu | Bảng công khai hiển thị lịch, bác sĩ, số chờ và thời gian ước tính | Xem `/opds` mà không đăng nhập ứng dụng |
| Nhiều người dùng chung điện thoại | Kiểm tra tên và giới hạn lượt đang hoạt động trong ngày | Cho phép thêm người thân sau khi xác nhận, chặn trùng tên |
| Nhiều phòng cùng dịch vụ nhưng tải không đều | So sánh phòng đủ điều kiện, gợi ý phân hoặc chuyển phòng | Nhân viên xác nhận, lịch sử phân công vẫn tra cứu được |
| Hai nhân viên thao tác trên dữ liệu khác thời điểm | Kiểm tra phiên bản phòng và khóa chống ghi lặp | Thao tác xung đột bị từ chối, không tự ghi đè quyết định mới |
| Khó phân biệt tải hôm nay và thống kê lịch sử | Tách dữ liệu khám vận hành và bộ CSV minh họa | Đối chiếu `/admin` với báo cáo nhập dữ liệu |

**Ví dụ:** URL `/queue/42` mở lượt có `patients.id = 42`. Phiếu có thể mang số `#7` ở khoa Nội tổng quát nhưng đang đứng thứ 3 vì còn 2 lượt chờ trước. Nếu lượt này được phân vào P101, P101 là mã phòng chứ không phải mã phiếu. JWT dùng đăng nhập cũng không phải số thứ tự.

<a id="kien-truc"></a>

## 2. Kiến trúc hệ thống

### 2.1. Thành phần và ranh giới triển khai

```mermaid
flowchart LR
    Patient["Người bệnh"] --> Web
    Team["Nhân viên, quản lý, quản trị"] --> Web
    subgraph Browser["Trình duyệt"]
        Web["Next.js App Router + React"]
        Map["Bản đồ SVG và WebGL"]
        Client["API client, phiên và xử lý lỗi"]
        Web --> Map
        Web --> Client
    end
    Pages["Cloudflare Pages: HTML, JS, CSS"] --> Web
    Catalog["Danh mục bản đồ frontend"] --> Map
    subgraph Server["FastAPI trên Uvicorn"]
        API["REST + kiểm tra quyền"]
        Dept["Hàng đợi khoa, danh mục và báo cáo"]
        Rooms["Ca trực, điều phối và sự kiện"]
        ORM["SQLAlchemy"]
        API --> Dept --> ORM
        API --> Rooms --> ORM
        API --> Care[Chuyển khoa và trả kết quả] --> ORM
    end
    Client -->|"HTTP JSON, Bearer khi cần"| API
    Rooms -->|"SSE cho bảng điều phối"| Client
    ORM --> DB[("SQLite local hoặc PostgreSQL")]
    CSV["CSV mẫu trên môi trường demo"] --> Import["Trình nhập dữ liệu"] --> DB
```

- **Giao diện:** [Next.js 16.5.3, React 19.2.8, TypeScript, Tailwind CSS 4](frontend/package.json). Recharts vẽ biểu đồ; Three.js và React Three Fiber dựng cảnh 3D. [Drei](https://drei.docs.pmnd.rs/getting-started/introduction) tải mô hình qua `useGLTF` trong [furniture3d](frontend/app/clinic-2d/clinic3d/furniture3d.tsx). Khi đi bộ ở tầng 1, [Target](frontend/app/clinic-2d/clinic3d/Target.tsx) dùng `Billboard` và `ScreenSizer` để vòng gợi ý hướng về camera và giữ kích thước theo pixel CSS. Vòng dùng cùng mục tiêu với nút tương tác, không nhận nhấp, ẩn khi ngồi hoặc tắt gợi ý. Kiểm tra bằng `python tests/drei-marker-browser.py http://127.0.0.1:3000` với bản web local, Playwright Chromium và Pillow. Bản xuất tĩnh chạy phần tương tác trong trình duyệt, không chứa máy chủ FastAPI.
  - **P0 — độ phân giải:** [Resolution](frontend/app/clinic-2d/clinic3d/Resolution.tsx) chỉ bật `AdaptiveDpr` và `PerformanceMonitor` ở Auto. Khi camera di chuyển, tỷ lệ điểm ảnh bắt đầu ở 85% mức thiết bị, điều chỉnh trong 70–95% theo nhịp khung hình. Sau 450 ms đứng yên, khôi phục mức thiết bị (giới hạn 1,5 trên màn hình nhỏ/cảm ứng và 2 trên desktop). Low, Medium, High, Ultra dùng DPR cố định 0,8 / 1 / 1,5 / 2.
  - **P1 — chi tiết và ánh sáng:** [BatchLOD](frontend/app/clinic-2d/clinic3d/BatchLOD.tsx) chuyển cả nhóm nội thất, xe và cây sang mô hình đơn giản khi ở xa, không đổi vùng va chạm. [SceneLighting](frontend/app/clinic-2d/clinic3d/SceneLighting.tsx) chỉ chạy ở High/Ultra: ánh sáng môi trường ngày/đêm dựng tại chỗ, không tải HDR bên ngoài. Bóng tiếp xúc tĩnh trong nhà phụ thuộc tuỳ chọn Bóng và tầng hiện tại.
  - **P2 — khám phá:** ở Tổng quan, bật gợi ý và chọn phòng để thấy mã, tên và số đang gọi nếu có. Chọn Ngoại cảnh → Tham quan 3D để xem hai góc mặt tiền rồi trở lại vị trí ban đầu. Dừng bằng nút hoặc Esc. Không hiện tour khi bật giảm chuyển động hoặc camera ổn định. Xem [SceneGuide](frontend/app/clinic-2d/clinic3d/SceneGuide.tsx); kiểm thử với `python tests/drei-priorities-browser.py http://127.0.0.1:3000`.
- **Dịch vụ chính:** [FastAPI 0.170.4, Pydantic 2.9.0, SQLAlchemy 2.1.10](backend/requirements.txt). Một ứng dụng Python gồm API theo khoa, phòng, cận lâm sàng, tái khám, phân quyền và thông báo. API kiểm tra quyền và điều kiện nghiệp vụ trước khi ghi DB. Trình duyệt không kết nối trực tiếp với DB.
- **Lưu trữ:** SQLite dùng cho phát triển; [Render Blueprint](render.yaml) khai báo PostgreSQL 16. Hai luồng khám dùng chung bảng `patients` nhưng không phải mọi lượt đều có phân công phòng.
- **Nhánh thử nghiệm:** [backend_rust](backend_rust/README.md) dùng Axum, Tokio và SQLx với tính năng SQLite trong [Cargo.toml](backend_rust/Cargo.toml). Có thể thử riêng bằng `cd backend_rust && cargo run --release` (mặc định `8001`). Không cần Rust để chạy hướng dẫn này; không giả định Rust hỗ trợ đầy đủ các API Python hoặc dùng chung DB đang vận hành.

### 2.2. Hệ thống cập nhật dữ liệu như thế nào?

| Màn hình | Cách nhận dữ liệu | Điều cần chú ý |
|---|---|---|
| `/opds` | Gọi `GET /opds` định kỳ 8 giây khi tab hiển thị | Nếu lần mới lỗi, giữ dữ liệu cũ và thời điểm thành công cuối cùng |
| `/queue/{id}` | Đọc lượt và `queue-status` mỗi 5 giây khi tab hiện; SSE báo thay đổi để đọc sớm hơn | Lượt kết thúc không cần tiếp tục cập nhật như lượt đang chờ |
| `/doctor`, `/admin` | Theo khoa 4 giây; bảng quản trị 5 giây | Không suy ra thứ tự khám từ số phiếu đơn lẻ |
| `/reception`, `/doctor/room` | Tải lại theo chu kỳ 5 giây và sau thao tác | Phiên bản vừa đọc có thể đã cũ khi xác nhận |
| `/reception/twin` | Ưu tiên SSE (Server-Sent Events), chuyển sang hỏi lại sau mỗi 5 giây khi luồng lỗi hoặc không khởi tạo được | SSE dùng để nhận thay đổi; ghi dữ liệu vẫn qua HTTP |
| `/clinic-2d`, `/clinic-2d/classic` | Đọc danh mục đóng gói cùng frontend | Tên phòng, số chờ và trạng thái trên bản đồ là dữ liệu minh họa |

![Kiến trúc đọc phiếu: trình duyệt đọc queue-status và nhận refresh qua SSE](docs/queue-ticket.svg)

[watchTicket](frontend/app/queue/%5Bid%5D/watchTicket.ts) mở `GET /patients/{id}/updates` bằng phiên người bệnh. [ticket_stream](backend/ticket_stream.py) kiểm tra lại quyền khi đọc phiên bản; chỉ gửi tín hiệu, không đẩy hồ sơ. Trình duyệt vẫn hỏi định kỳ nếu luồng bị chặn. Đó là luồng khác với bảng tải phòng.

### 2.3. Cách tính thời gian chờ

| Nơi hiển thị | Công thức hiện có | Ví dụ |
|---|---|---|
| Bảng khoa `/opds` | Số lượt đang chờ của khoa × 8 phút | 5 lượt chờ → 40 phút |
| Phiếu chờ theo khoa, chưa có phân công | Số lượt chờ đứng trước sau khi xếp ưu tiên × 8 phút | Vị trí thứ 3 → 2 × 8 = 16 phút |
| Phiếu đã vào phòng | Mốc phân công muộn nhất trong nhóm chờ phía trước và bản thân, hoặc thời điểm dự kiến xong lượt hiện tại nếu muộn hơn; cộng thời lượng từng lượt trước theo dịch vụ (mặc định 8 phút) | Đang khám còn 3 phút, trước mình có 2 lượt 6 và 8 phút → khoảng 17 phút |
| Đề xuất phòng | Thời gian còn lại ước tính của lượt đang phục vụ + số lượt chờ × thời lượng tham chiếu của phòng | Còn 3 phút, 2 lượt chờ, 6 phút/lượt → 15 phút |

**Đếm ngược không phải lệnh gọi.** [QueueWait](frontend/app/queue/%5Bid%5D/QueueWait.tsx) dùng `eta_at` và `server_now`; hỏi lại không tự đẩy mốc ra sau. `00:00` nghĩa là đã đến mốc ước tính, không tự sang `called`. Không có ca hợp lệ hoặc phòng ngừng hoạt động thì vẫn có thể biết vị trí nhưng ETA chờ là `null`. Tạm dừng nhận thêm không đồng nghĩa dừng khám.

Riêng với đề xuất phòng, theo từng cặp phòng và dịch vụ, hệ thống dùng trung vị thời lượng khám hợp lệ. Nếu chưa có lịch sử, hệ thống dùng số phút đã cấu hình cho dịch vụ tại phòng hoặc mặc định 8 phút.

Hai công thức theo khoa không cộng riêng phần thời gian còn lại của lượt đang khám. Đây là [quy tắc trong API khoa](backend/main.py) và [API phòng](backend/rooms_api.py), không phải mô hình học máy. Lượt ưu tiên mới hoặc thay đổi ca có thể làm kết quả thay đổi.

<a id="phan-ra"></a>

## 3. Phân rã chức năng và mã nguồn

```mermaid
flowchart TB
    Q[QueueLess] --> P[Người bệnh]
    Q --> D[Điều phối]
    Q --> C[Khám và sau khám]
    Q --> M[Vận hành]
    P --> P1[Tra cứu · OTP · lấy số]
    P --> P2[Phiếu · QR · bản đồ · tái khám]
    D --> D1[Tiếp nhận · ưu tiên]
    D --> D2[Phân và chuyển phòng · tải]
    C --> C1[Gọi · khám · chỉ định · trả kết quả]
    C --> C2[Hoàn tất · đơn thuốc · cấp phát]
    M --> M1[Khoa · bác sĩ · ca · bàn giao]
    M --> M2[Tài khoản · quyền · nhật ký · báo cáo]
```

### 3.1. Tổ chức thư mục

```text
QueueLess/
├── frontend/
│   ├── app/           Trang, bố cục và tương tác theo tuyến URL
│   ├── components/    Thành phần giao diện dùng chung
│   ├── lib/           API client, phiên, bản dịch và đồ thị bản đồ
│   └── public/        Tài sản tĩnh, mô hình 3D và quy tắc chuyển tiếp
├── backend/
│   ├── main.py        Khởi tạo FastAPI, quản lý khoa, lượt khám và báo cáo
│   ├── rooms_api.py   Điều phối phòng, ca, sự kiện và hành trình
│   ├── care.py        Chuyển khoa và trả kết quả cận lâm sàng
│   ├── domain/        Quy tắc thuần Python: ngày ICT, ưu tiên và ETA
│   ├── queue_eta.py   Đọc hàng phòng và dựng phản hồi cho phiếu
│   ├── queue_queries.py  Biểu thức thứ tự SQL và truy vấn ca mở
│   ├── operations.py  Chính sách quyền theo khoa, chức năng và nhật ký
│   ├── operations_api.py  HTTP quản lý phân công và tra cứu nhật ký
│   ├── staff_commands.py  Gán chức năng và xác thực ngoại lệ lập ca
│   ├── room_commands.py   Tạo phòng, lập ca, bàn giao, nhận ca
│   ├── room_store.py      Khóa phòng, phiên bản và phân công hiện hành
│   ├── visit_commands.py  Chuyển trạng thái lượt khám theo khoa
│   ├── schemas/       Kiểu dữ liệu và kiểm tra đầu vào
│   ├── models/        Ánh xạ bảng SQLAlchemy
│   ├── demo_data/     Nguồn CSV minh họa
│   ├── tests/         Kiểm thử API trên SQLite tạm
│   └── tests_pg/      Kiểm thử riêng cho PostgreSQL
├── backend_rust/      Dịch vụ thử nghiệm độc lập
├── tests/             Kịch bản kiểm thử trình duyệt
├── docs/              Tài liệu kỹ thuật và vận hành
└── render.yaml        Khai báo môi trường triển khai Render
```

### 3.2. Từ màn hình đến mã xử lý

| Phân hệ | Màn hình hoặc đầu vào | Xử lý và đầu ra | Điểm vào mã nguồn |
|---|---|---|---|
| Trang công khai | `/`, `/sections`, `/opds`, `/privacy` | Chọn cổng, xem tải khoa, chính sách dữ liệu | [Trang chủ](frontend/app/page.tsx), [bảng OPD](frontend/app/opds/page.tsx) |
| Định danh | `/login/{section}`, `/verify` | Xác thực OTP hoặc mã nhân viên và PIN kèm MFA nếu được yêu cầu, điều hướng theo vai trò | [Đăng nhập](frontend/app/login/%5Bsection%5D/SectionLoginClient.tsx), [JWT và quyền](backend/auth.py) |
| Tự phục vụ | `/register`, `/check-token`, `/queue/{id}` | Đăng ký gia đình, hiển thị QR, tra cứu, theo dõi, in hoặc hủy phiếu | [Đăng ký](frontend/app/register/page.tsx), [phiếu khám](frontend/app/queue/%5Bid%5D/QueueClient.tsx) |
| Khám theo khoa | `/doctor` | Chọn khoa, gọi, khám, chuyển khoa, hoàn tất, bỏ qua, xếp lại | [Bàn bác sĩ](frontend/app/doctor/page.tsx), [chuyển lượt](frontend/app/doctor/Care.tsx), [API khoa](backend/main.py) |
| Tiếp nhận và phân phòng | `/reception`, `/reception/twin` | Cấp lượt tại quầy, so sánh tải, phân hoặc chuyển phòng | [Quầy](frontend/app/reception/page.tsx), [bảng điều phối](frontend/app/reception/twin/page.tsx) |
| Khám theo phòng | `/doctor/room`, `/journey?visit={id}` | Ghi sự kiện, quản lý bước khám, tra cứu lịch sử | [Phòng khám](frontend/app/doctor/room/page.tsx), [hành trình](frontend/app/journey/page.tsx), [API phòng](backend/rooms_api.py) |
| Quản lý bệnh viện | `/hospital` | Tạo và sửa khoa, bác sĩ, giờ khám, tình trạng sẵn sàng | [Quản lý danh mục](frontend/app/hospital/page.tsx) |
| Quản trị | `/admin`, `/admin/rooms` | Theo dõi tải, xuất CSV, quản trị quyền; tạo phòng và mở ca thường quy chỉ ở legacy | [Báo cáo](frontend/app/admin/page.tsx), [phòng và ca](frontend/app/admin/RoomShifts.tsx) |
| Chỉ đường | `/clinic-2d`, `/clinic-2d/classic` | Tìm phòng và chỉ đường 2D hoặc 3D nhiều tầng | [Danh mục và đồ thị](frontend/lib/clinic2d-data.ts), [cảnh 3D](frontend/app/clinic-2d/clinic3d/ClinicSceneR3F.tsx), [SVG 2D](frontend/app/clinic-2d/Clinic2DClient.tsx) |
| Dữ liệu lịch sử | Bốn tệp CSV, `GET /demo/overview` | Kiểm tra, nhập, tổng hợp chỉ số chất lượng | [Công cụ nhập](backend/import_demo_data.py), [mô hình demo](backend/models/demo.py) |

**Thành phần dùng chung:** [api.ts](frontend/lib/api.ts) chọn địa chỉ API, [auth.ts](frontend/lib/auth.ts) quản lý phiên người bệnh và nhân viên, [fetch-state.ts](frontend/lib/fetch-state.ts) phân biệt lỗi mạng, quá hạn và lỗi HTTP, [rooms.ts](frontend/lib/rooms.ts) đóng gói yêu cầu điều phối. [Từ điển giao diện](frontend/lib/i18n.tsx) hỗ trợ sáu ngôn ngữ; [danh mục bản đồ](frontend/lib/clinic2d-i18n.ts) có tên gốc tiếng Việt và nhãn rút gọn tiếng Anh. Không phải mọi tên phòng đều được dịch sang Hindi.

### 3.3. Ranh giới mã nguồn và cách sửa an toàn

Backend vẫn là **một ứng dụng triển khai chung**. Mũi tên dưới đây là phụ thuộc trong mã của luồng hàng đợi, không phải các dịch vụ mạng.

```mermaid
flowchart TD
    H[main.py · HTTP theo khoa] --> E[queue_eta.py · dựng trạng thái phòng]
    H --> S[queue_queries.py · SQLAlchemy]
    R[rooms_api.py · HTTP theo phòng] --> S
    E --> S
    E --> O[operations.py · kiểm tra ca]
    E --> P[domain/queue_policy.py]
    S --> P
    S --> DB[models · database]
    E --> T[domain/hospital_time.py]
    DB --> T
    R --> T
    H --> T
```

- **Đổi cách xếp hàng:** sửa [quy tắc thuần](backend/domain/queue_policy.py), giữ [thứ tự SQL](backend/queue_queries.py) tương ứng. [Bộ kiểm thử](backend/tests/test_queue_policy.py) đối chiếu thứ tự, kiểm tra ETA và chặn phụ thuộc ngược vào router. [Bộ đọc](backend/queue_eta.py) chỉ truyền dữ liệu vào hàm tính; không giữ phiên DB trong domain.
- **Đổi quy ước ngày:** [hospital_time](backend/domain/hospital_time.py) nhận thời điểm UTC không kèm múi giờ hoặc thời điểm có múi giờ. Ngày ICT bắt đầu lúc 17:00 UTC hôm trước. Kiểm tra [biên ngày](backend/tests/test_hospital_time.py) cùng lịch hẹn, báo cáo và cấp số.
### 3.4. Ai chịu trách nhiệm ghi dữ liệu?

```mermaid
flowchart LR
    A[operations_api.py] --> S[staff_commands.py]
    S -->|Ca khẩn đã xác nhận| R[room_commands.py]
    B[rooms_api.py] -->|Phòng và ca| R
    R --> L[room_store.py]
    B -->|Phân phòng và sự kiện| L
    C[care.py] -->|Nhả phòng| L
    M[main.py] --> V[visit_commands.py]
    V --> P[operations.py]
    S --> P
    R --> P
```

| Điểm vào | Nơi xử lý ghi | Điều phải giữ khi sửa |
|---|---|---|
| Phòng, lập ca, bàn giao, nhận ca | [room_commands](backend/room_commands.py) | Kiểm quyền, ghi nhật ký theo chính sách, cập nhật phiên bản và dữ liệu trong cùng phiên DB. Ca chồng giờ bị từ chối và hoàn tác bước tăng phiên bản. |
| Gán nhân viên, ngoại lệ quản trị | [operations_api](backend/operations_api.py) → [staff_commands](backend/staff_commands.py) | Kiểm phiên bản hồ sơ và phạm vi khoa. Ngoại lệ cần xác nhận lại PIN, lý do, giới hạn thời gian và dùng cùng lệnh tạo ca; không phát quyền lâu dài. |
| Chuyển trạng thái theo khoa | [visit_commands](backend/visit_commands.py) | Cập nhật có điều kiện theo trạng thái cũ. Khi kết thúc, đóng phân công đang mở trong chính giao dịch đổi trạng thái. |
| Cận lâm sàng, phân công và sự kiện phòng | [care](backend/care.py), [rooms_api](backend/rooms_api.py) → [room_store](backend/room_store.py) | Store khóa, đọc hoặc tăng phiên bản nhưng **không tự commit**. Giao dịch ngoài quyết định thành công hay hoàn tác. |

[Kiểm thử ranh giới](backend/tests/test_command_boundaries.py) chặn sáu handler đã tách truy cập DB trực tiếp và chặn các module ghi gọi ngược router. Phần tiếp nhận, chuyển phòng, sự kiện khám và một số thao tác theo khoa vẫn quản lý giao dịch trong router. Các module lệnh hiện vẫn dùng SQLAlchemy và lỗi HTTP; chúng không phải domain thuần.

<a id="use-case"></a>

## 4. Tác nhân và ca sử dụng

### 4.1. Tác nhân và phạm vi quyền

Sơ đồ dưới đây mô tả **V2 (`QL_OPERATIONS_V2=1`)**. Mỗi mũi tên là trách nhiệm có thể được giao, không phải quyền mặc định. Một nhân viên có thể kiêm nhiệm nếu có đúng chức năng, khoa và ca.

```mermaid
flowchart LR
    Guest[Khách] --> Public([K05, K06: Xem tải khoa và tìm đường])
    Patient[Người bệnh] --> Self([K01, K03: Lấy số, theo dõi, hủy phiếu])
    Patient --> Journey([UC07: Hành trình gia đình và QR])
    Staff[Nhân viên] --> Journey
    Staff --> Queue([K02, K04: Gọi và xếp lại hàng])
    Staff --> Rooms([UC01 đến UC04: Tiếp nhận, phân phòng và khám])
    Staff --> Steps([UC05, UC06: Nhận ca và xử lý chỉ định])
    Staff --> Load([UC08: Theo dõi tải phòng])
    Staff --> Refer([UC10: Chuyển chuyên khoa khi đang khám])
    Staff --> Plan([UC11: Kế hoạch sau khám])
    Staff --> Pharmacy([UC12: Xác nhận cấp thuốc])
    Patient --> Reminder([UC13: Đặt lịch tái khám])
    Hospital[Quản lý bệnh viện] --> Load
    Hospital --> Catalog([Q01: Quản lý khoa và bác sĩ])
    Hospital --> Setup([UC09, UC05: Tạo phòng và lập ca])
    Hospital --> Scope([Phân công khoa và chức năng])
    Admin[Quản trị viên] --> Security([Tài khoản, thẻ 3D và nhật ký])
    Admin --> Reports([Q02: Phân tích và xuất báo cáo])
    Admin -.->|Xác nhận PIN và lý do| Emergency([Ngoại lệ lập ca])
```

| Tác nhân | Phạm vi khi áp dụng V2 |
|---|---|
| Khách chưa đăng nhập | Tra cứu khoa, bác sĩ và lịch khám qua `/departments`, `/doctors`, `/opds`. |
| Người bệnh (`patient`) | Đăng nhập qua kênh đã cấu hình, truy cập lượt thuộc tài khoản đã xác minh, tự đăng ký và hủy khi trạng thái cho phép. |
| Nhân viên (`staff`) | `intake` tiếp nhận, `dispatch` điều phối, `queue` gọi, `priority` ưu tiên, `doctor` khám và kết thúc, `clinical` trả kết quả, `pharmacy` cấp thuốc, `shift` nhận ca và báo hiệu. |
| Quản lý bệnh viện (`hospital`) | Quản lý danh mục, hồ sơ nhân viên, phòng và ca trong phạm vi; không gọi hoặc hoàn tất thay bác sĩ. |
| Quản trị viên (`admin`) | Tài khoản, quyền nghiệp vụ, quyền vào phòng 3D, phân tích và nhật ký. Tạo ca khẩn qua `/operations/exception` có lưu vết. Thẻ 3D không cấp quyền khám. |

**Chế độ cũ:** `0` dùng quyền theo vai trò; `prepare` cho phép ghi phân công nhưng chưa cưỡng chế V2. Xem mục 7.3 và [operations.py](backend/operations.py). Với V2, UI đọc `/operations/me`, API kiểm tra lại từng thao tác. `403` cần kiểm tra quyền, `409` cần tải lại dữ liệu trước khi xác nhận. Khi dùng PIN, ba vai trò nội bộ bắt đầu bằng `POST /auth/staff-login`; nếu có thử thách MFA, phải xác minh tiếp.
Xem [xác thực và phân quyền](backend/auth.py), [hàng đợi theo khoa](backend/main.py) và [điều phối theo phòng](backend/rooms_api.py).

### 4.2. Phiếu khám và bản ghi phân phòng

- **Phiếu khám** đại diện cho một lượt khám (`patient_id`). Số thứ tự (`token_number`) bắt đầu từ 1, tăng theo khoa và ngày bệnh viện.
- **Phân phòng** tạo một bản ghi phân công (`assignment_id`) liên kết lượt khám với phòng và ca. Phân phòng không cấp thêm số thứ tự.
- Tự đăng ký qua `POST /patients` đưa lượt khám thẳng vào hàng đợi khoa (`waiting`), không tự tạo bản ghi phân phòng. Quầy vẫn thấy lượt `waiting` hôm nay chưa có phân công nếu thuộc phạm vi và không bị giữ để làm xét nghiệm.
- Tiếp nhận qua `POST /rooms/visits` cấp số ngay nhưng lượt khám còn chờ phân phòng (`awaiting_assignment`).
- Chuyển phòng đóng phân công cũ và tạo phân công mới. Người bệnh giữ nguyên `patient_id` và `token_number`.
- Chuyển **chuyên khoa** giữ `patient_id` nhưng cấp số theo khoa đích. Đi xét nghiệm giữ cả ID và số, không phải chuyển phòng chờ.

### 4.3. Ca sử dụng điều phối và hành trình khám

[Đặc tả UC01–UC13](docs/USE-CASES.md) trình bày các luồng chính và ngoại lệ. Bảng dưới dùng quyền V2 ở trên. Xem [mục 7](#huong-dan) để thực hành trên V2.

| Mã | Tác vụ | Điều kiện trước | Kết quả |
|---|---|---|---|
| UC01 | Tiếp nhận tại quầy | Nhân viên có `intake` chọn dịch vụ, xác nhận nếu thêm người thân; cần thêm `priority` để đặt ưu tiên khác `regular`. | `POST /rooms/visits` cấp số ở trạng thái `awaiting_assignment`. |
| UC02 | Đề xuất và phân phòng | Phiếu trong `/rooms/awaiting`, không phải lượt đang đi xét nghiệm, phòng đủ điều kiện và phiên bản còn khớp. | `POST /rooms/assignments` tạo phân công đang hiệu lực và đưa phiếu vào hàng chờ của phòng. |
| UC03 | Đánh giá ưu tiên, gọi và khám | Phiếu đang chờ có phân công hiệu lực, phòng chưa giữ lượt khác. | `POST /rooms/visits/{patient_id}/events` ghi nhận gọi, khám và kết thúc lượt. Phải xử lý hết chỉ định chờ trước khi hoàn tất. |
| UC04 | Chuyển phòng | Phiếu còn `waiting`, phòng đích khác phòng hiện tại và nhận được dịch vụ. | `POST /rooms/assignments/transfer` chuyển phiếu sang hàng chờ đích, giữ số và đóng phân công nguồn. Quầy chủ động phát loa sau khi xác minh lại. |
| UC05 | Lập và nhận ca | Quản lý lập ca đích danh qua `POST /rooms/shifts`, thời gian hợp lệ và không chồng ca cùng phòng. | `POST /rooms/shifts/{shift_id}/check-in` ghi nhận nhân viên đã có mặt. |
| UC06 | Chỉ định và xét nghiệm | `doctor` chỉ định, `clinical` trả kết quả. `/care` yêu cầu đang khám hôm nay và không còn bước chờ. | Gửi tới `p202`, `p205` hoặc `p304` giữ phân công đang hiệu lực nếu có. Lượt ở `awaiting_assignment` với `visit_step=care_pending`, không vào danh sách phân phòng. Nếu còn chỉ định thì tiếp tục giữ; sau kết quả cuối, về `waiting` ở khoa cũ, giữ phòng nếu đã có phân công. |
| UC07 | Hành trình gia đình và QR | Người bệnh chọn lượt thuộc tài khoản đã xác minh. Nhân viên xác minh QR trong phạm vi được cấp. | `/journey?visit={id}` hiển thị lịch sử. `GET /rooms/my-transfers` báo đổi phòng cho cả gia đình. QR người bệnh chỉ cấp cho lượt còn hoạt động hôm nay, có hạn 120 giây. |
| UC08 | Theo dõi tải phòng | Người xem có vai trò `staff`, `hospital` hoặc `admin`. | `GET /rooms/snapshot` trả về tải và thời gian chờ ước tính, `/rooms/stream` cung cấp cập nhật trực tiếp. Khi quá tải, nhân viên điều phối tại `/reception` xem gợi ý ở `/rooms/transfer-suggestions` rồi xác nhận theo UC04. |
| UC09 | Khai báo phòng và xem quyền | Quản lý cung cấp thông tin phòng hợp lệ. | `POST /rooms` tạo phòng và dịch vụ. Cần lập và nhận ca trước khi phân lượt. Xem khả năng thao tác tại `/rooms/permission-matrix`. |
| UC10 | Chuyển chuyên khoa khi đang khám | `staff` chọn khoa khác đang hoạt động cho lượt `consulting` hôm nay, không còn chỉ định chờ. | `POST /care/{patient_id}/send` đóng phân công nếu có, ghi lịch sử và đưa cùng lượt vào `waiting` với số của khoa đích. Không dùng thao tác trả kết quả. |
| UC11 | Lập kế hoạch sau khám | `staff` trên `/doctor`, lượt đang khám hôm nay, không còn bước chờ, chưa có kế hoạch. | `POST /aftercare/visits/{patient_id}` lưu mã tham chiếu đơn đã ký ở hệ thống ngoài và/hoặc ngày, khoa tái khám. Nhập chi tiết từng thuốc theo đơn đã ký. Kết thúc khám là thao tác riêng. |
| UC12 | Nhà thuốc | `staff` đối chiếu người và đơn ngoài cho lượt đã hoàn tất. | `GET /aftercare/pharmacy` liệt kê đơn chờ. Nhập lại đúng mã khi giao thuốc và gửi `POST /aftercare/visits/{patient_id}/dispense` để chuyển `pending` → `dispensed` một lần. |
| UC13 | Đặt lịch tái khám | Người đã xác thực chọn đúng thành viên trong `GET /aftercare/mine`. | Chọn giờ theo khoa, đặt/đổi/hủy chỗ, tải `.ics`. Lễ tân xác nhận đã đến, đăng ký lượt khám mới riêng. |

### 4.4. Ca sử dụng theo khoa và quản lý

| Mã | Tác vụ | Điều kiện trước | Kết quả hoặc ngoại lệ |
|---|---|---|---|
| K01 | Tự đăng ký | Thông tin đăng ký khớp phiên người bệnh, khoa nhận đăng ký. | Nhận số mức thường. Sai định danh trả `403`, xung đột gia đình trả `409` (không phải lúc nào cũng có `detail.patient_id`). |
| K02 | Gọi lượt kế tiếp | Nhân viên chọn khoa, không có lượt đang được gọi hoặc đang khám trong khoa hôm nay. | `PUT /patients/call-next` gọi lượt đứng đầu hoặc thông báo hàng đợi trống. |
| K03 | Theo dõi và hủy | Người bệnh sở hữu phiếu. | Xem `/patients/{patient_id}/queue-status`. `PUT /patients/{patient_id}/cancel` chỉ cho hủy khi `waiting` hoặc `called`. |
| K04 | Xếp lại hàng | Phiếu `skipped` hoặc `cancelled`, khoa còn hoạt động, còn chỗ trong nhóm gia đình, không trùng tên và khoa không bận. | `PUT /patients/{patient_id}/requeue` giữ số nếu cùng ngày, cấp số mới nếu khác ngày. Không tự khôi phục phân công cũ. |
| K05 | Tra cứu tải khoa | Không cần đăng nhập. | Xem giờ khám, số người chờ và thời gian ước tính tại `/opds`. |
| K06 | Tìm đường | Chọn phòng trong danh mục bản đồ. | Nhận lộ trình đến phòng đã chọn và xem thông tin phòng mà không tạo lượt khám. |
| Q01 | Quản lý danh mục | `hospital` đăng nhập đúng phạm vi. | Cập nhật danh mục qua `/hospital/departments` và `/hospital/doctors`. |
| Q02 | Tổng hợp báo cáo | `admin` đăng nhập. | Xem `/admin/analytics` hoặc tải dữ liệu trong ngày qua `/admin/export/today.csv`. |

### 4.5. Trạng thái lượt khám

```mermaid
stateDiagram-v2
    [*] --> awaiting_assignment : Tiếp nhận tại quầy
    [*] --> waiting : Tự đăng ký
    awaiting_assignment --> waiting : Phân phòng
    consulting --> awaiting_assignment : Đi xét nghiệm
    awaiting_assignment --> waiting : Trả kết quả về khoa cũ
    consulting --> waiting : Chuyển chuyên khoa
    awaiting_assignment --> cancelled : Hủy tại quầy
    waiting --> waiting : Chuyển phòng
    waiting --> called : Gọi
    called --> consulting : Bắt đầu khám
    consulting --> completed : Hoàn tất
    called --> absent : Ghi nhận vắng tại phòng
    called --> skipped : Bỏ qua
    waiting --> cancelled : Hủy
    called --> cancelled : Hủy
    skipped --> waiting : Xếp lại theo khoa
    cancelled --> waiting : Xếp lại theo khoa
    completed --> [*]
    absent --> [*]
```

Sơ đồ thể hiện các nhánh chính. Nhân viên còn có thể ghi nhận `skip`, `absent` hoặc `cancel` tại phòng khi phiếu đang `waiting` hoặc `consulting`.
Trong luồng sự kiện theo phòng, khi lượt khám hoàn tất, bị bỏ qua, vắng hoặc bị hủy, phân công đang hiệu lực sẽ đóng. Nếu còn chỉ định `pending`, sự kiện `complete` tại phòng trả `409`.

**Ai xác nhận khám xong?** Nhân viên phụ trách có chức năng `doctor`, đang trực đúng phòng nếu khám theo phòng. Phải bắt đầu khám trước khi hoàn tất. Trả kết quả, cấp thuốc và kết thúc khám là ba thao tác riêng. Không tự kết thúc khi hết thời gian.

```mermaid
sequenceDiagram
    actor P as Người bệnh
    participant Q as Quầy
    participant A as API
    participant D as Phòng khám
    participant L as Cận lâm sàng
    P->>A: Đăng ký, nhận mã lượt và số khoa
    Q->>A: Đọc danh sách chờ và tình trạng phòng
    Q->>A: Phân phòng kèm phiên bản
    alt Xung đột
        A-->>Q: 409 · đọc lại rồi xác nhận
    else Phân công thành công
        A-->>P: SSE báo thay đổi, phiếu đọc lại
        Q->>A: Gọi lượt đầu hàng khi phòng sẵn sàng
        D->>A: Bắt đầu khám khi người bệnh có mặt
        opt Có xét nghiệm
            D->>A: Tạo chỉ định và giữ liên kết với phòng
            loop Từng bước trong chuỗi
                L->>A: Trả kết quả đúng bước
            end
            Q->>A: Chỉ phân phòng nếu chưa có phân công và cần khám theo phòng
            D->>A: Gọi và bắt đầu khám lại
        end
        D->>A: Xác nhận hoàn tất khi hết chỉ định chờ
        P->>A: Đọc trạng thái cuối
    end
```

### 4.6. Quy tắc ưu tiên và điều phối

1. Gọi kế tiếp theo khoa và danh sách hàng đợi phòng cùng xếp **cấp cứu** trước, rồi **người cao tuổi hoặc thai phụ** (đồng hạng), **tái khám**, cuối cùng **thông thường**. Cùng mức ưu tiên thì số nhỏ hơn đứng trước; trùng cả số giữa các khoa thì so `patient_id` tăng dần.
   Người bệnh chỉ được bỏ qua `priority`, gửi `null` hoặc `regular`. Chỉ `staff` có thể sửa ưu tiên lượt `waiting` hôm nay với `expected_priority` khớp.
2. Phòng phải hoạt động, hỗ trợ dịch vụ và có ca đang mở đúng giờ, đã nhận ca và cho phép nhận thêm lượt. Hệ thống gợi ý phòng đủ điều kiện có thời gian chờ ước tính thấp nhất. Nhân viên xác nhận phân công.
3. Nếu không có phòng phù hợp, phiếu tiếp tục chờ phân phòng. Nếu phiên bản phòng thay đổi, API trả `409`. Nhân viên cần lấy lại thông tin phòng trước khi xác nhận lại.
4. Mỗi phòng chỉ giữ một lượt `called` hoặc `consulting` tại một thời điểm. Khác với thao tác gọi theo khoa, hai phòng khác nhau có thể gọi độc lập.

<a id="du-lieu"></a>

## 5. Cơ sở dữ liệu

Từ điển dưới đây giới thiệu các bảng chính được khai báo trong mã Python, không phải kết quả truy vấn một DB đang chạy. Mỗi hàng trong `patients` đại diện cho **một lượt khám**, không phải hồ sơ bệnh nhân dùng chung cho nhiều lần khám. Khi chuyển phòng, lượt khám giữ nguyên số thứ tự và có thêm bản ghi phân phòng.

### 5.1. Lưu trữ và khởi tạo

- [Cấu hình kết nối](backend/database.py) đọc `DATABASE_URL`. Khi `APP_ENV=production`, ứng dụng yêu cầu PostgreSQL và trình điều khiển `psycopg2`, không tự chuyển sang SQLite.
- Khi phát triển cục bộ, nếu không cấu hình kết nối, ứng dụng dùng SQLite tại `backend/queueless.db`. SQLite bật `PRAGMA foreign_keys=ON` trên mỗi kết nối. Trên Vercel, tệp SQLite dự phòng nằm ở `/tmp/queueless.db`, không phù hợp để lưu lâu dài.
- Khi khởi động, [main.py](backend/main.py) gọi `Base.metadata.create_all()` để tạo bảng còn thiếu, sau đó chạy `ensure_schema()` và `ensure_indexes()` trước khi khởi tạo dữ liệu ban đầu.
- Với cơ sở dữ liệu cũ, các hàm trên bổ sung một số cột, điền giá trị còn thiếu và tạo chỉ mục. Chúng không áp dụng lại toàn bộ `CHECK` cho bảng đã có. Dữ liệu trùng có thể khiến một số chỉ mục duy nhất bị bỏ qua.

### 5.2. Sơ đồ quan hệ (ERD)

Sơ đồ thể hiện 33 khóa ngoại (FK) trong ORM. Nhãn là cột của bảng bên phải, tham chiếu khóa chính bên trái. Khóa đích là `id`, trừ hai liên kết từ `aftercare` dùng `patient_id`. Phía trái `|o` cho phép FK nhận `NULL`, `||` yêu cầu có bản ghi cha. Phía phải `o|` nghĩa là tối đa một bản ghi con, `o{` là không giới hạn số bản ghi con.

```mermaid
erDiagram
    departments ||--o{ doctors : department_id
    departments ||--o{ opd_schedules : department_id
    doctors ||--o{ opd_schedules : doctor_id
    departments |o--o{ users : department_id
    users ||--o| staff_profiles : user_id
    doctors |o--o| staff_profiles : doctor_id
    users ||--o| portal_access : user_id
    rooms ||--o{ room_services : room_id
    rooms ||--o{ room_shifts : room_id
    users |o--o{ room_shifts : assigned_user_id
    users |o--o{ room_shifts : pending_user_id
    users |o--o{ room_shifts : checked_in_by
    rooms ||--o| room_states : room_id
    rooms ||--o{ room_staff_assignments : room_id
    users |o--o{ room_staff_assignments : user_id
    patients ||--o{ assignments : patient_id
    rooms ||--o{ assignments : room_id
    room_shifts |o--o{ assignments : shift_id
    rooms |o--o{ room_events : room_id
    patients ||--o{ room_events : patient_id
    assignments |o--o{ room_events : assignment_id
    patients ||--o{ clinical_steps : patient_id
    rooms |o--o{ clinical_steps : room_id
    assignments |o--o{ clinical_steps : assignment_id
    patients ||--o{ care_handoffs : patient_id
    care_handoffs ||--o| care_sequences : handoff_id
    patients ||--o| aftercare : patient_id
    aftercare ||--o{ aftercare_medicines : patient_id
    aftercare ||--o| follow_up_appointments : patient_id
    users ||--o| staff_challenges : user_id
    users ||--o| staff_enrollments : user_id
    departments |o--o{ demo_staff : department_id
    demo_staff ||--o{ demo_staff_shifts : staff_id
    auth_ip_hits
    demo_import_meta
    demo_service_weekly
    demo_visits
    member_cards
    operation_audit
    patient_email_links
    patient_otp_challenges
    revoked_sessions
    staff_login_attempts
```

**Liên kết nghiệp vụ không có FK:** `patients.department` và `rooms.department_code` lưu chuỗi nhận diện khoa. `doctors.room_number` không bắt buộc khớp `rooms.code`. `operation_audit.actor_id` không có FK đến `users`. Trong `room_staff_assignments`, chỉ `user_id` tham chiếu `users`, không phải `employee_code` hay `staff_name`.

### 5.3. Từ điển bảng

Tên bảng liên kết đến tệp khai báo ORM. Hai cột `patient_id` và `position` cùng tạo khóa chính ghép của `aftercare_medicines`. Trong `staff_challenges`, cột SQL `sms_sid` ứng với thuộc tính ORM `sms_proof`.

**Danh mục và tiếp nhận**

| Bảng | Chức năng | Khóa chính | Các cột còn lại |
|---|---|---|---|
| [departments](backend/models/department.py) | Danh mục khoa | `id` | `code`, `name`, `description`, `is_active` |
| [doctors](backend/models/doctor.py) | Bác sĩ và trạng thái sẵn sàng | `id` | `name`, `specialization`, `room_number`, `is_available`, `availability_version`, `department_id` |
| [opd_schedules](backend/models/opd_schedule.py) | Lịch khám ngoại trú | `id` | `department_id`, `doctor_id`, `timing`, `is_active` |
| [patients](backend/models/patient.py) | Lượt khám và số thứ tự | `id` | `name`, `age`, `phone`, `department`, `token_number`, `token_day`, `status`, `symptoms`, `priority`, `created_at`, `intake_key`, `called_at`, `consulted_at`, `completed_at`, `visit_step` |

**Tài khoản và vận hành**

| Bảng | Chức năng | Khóa chính | Các cột còn lại |
|---|---|---|---|
| [users](backend/models/user.py) | Tài khoản nội bộ | `id` | `employee_code`, `pin_hash`, `role`, `name`, `department_id`, `is_active` |
| [staff_profiles](backend/operations.py) | Quyền nghiệp vụ và liên kết bác sĩ | `user_id` | `doctor_id`, `capabilities`, `revision` |
| [portal_access](backend/models/user.py) | Quyền vào phòng trên bản đồ 3D | `user_id` | `rooms`, `revision` |
| [member_cards](backend/models/user.py) | Thẻ bản đồ của tài khoản gia đình | `key_id` | `phone`, `rooms` |
| [operation_audit](backend/operations.py) | Nhật ký thao tác quản trị | `id` | `actor_id`, `action`, `target`, `reason`, `created_at` |

**Phòng và điều phối**

| Bảng | Chức năng | Khóa chính | Các cột còn lại |
|---|---|---|---|
| [rooms](backend/models/room_twin.py) | Thông tin và tọa độ phòng | `id` | `code`, `name`, `name_vi`, `name_en`, `zone`, `category`, `doctor_display`, `hours_display`, `services_display`, `department_code`, `map_x`, `map_y`, `is_active`, `created_at` |
| [room_services](backend/models/room_twin.py) | Dịch vụ và thời lượng dự kiến | `id` | `room_id`, `service_code`, `avg_minutes` |
| [room_shifts](backend/models/room_twin.py) | Ca trực, phân ca và điểm danh | `id` | `room_id`, `assigned_user_id`, `pending_user_id`, `checked_in_by`, `staff_name`, `open_at`, `close_at`, `accepts_new`, `status`, `checked_in_at`, `last_signal_at`, `created_at` |
| [room_states](backend/models/room_twin.py) | Phiên bản trạng thái phòng | `id` | `room_id`, `version`, `updated_at` |
| [room_staff_assignments](backend/models/room_twin.py) | Phân công nhân viên theo phòng | `id` | `room_id`, `staff_name`, `employee_code`, `user_id`, `role`, `created_at` |
| [assignments](backend/models/room_twin.py) | Lịch sử phân phòng cho lượt khám | `id` | `patient_id`, `room_id`, `shift_id`, `status`, `reason`, `idempotency_key`, `assigned_at`, `closed_at` |
| [room_events](backend/models/room_twin.py) | Nhật ký sự kiện của lượt khám | `id` | `room_id`, `patient_id`, `assignment_id`, `type`, `idempotency_key`, `created_at` |
| [clinical_steps](backend/models/room_twin.py) | Chỉ định và kết quả thực hiện | `id` | `patient_id`, `room_id`, `assignment_id`, `type`, `note`, `status`, `created_at`, `completed_at`, `completed_by` |

**Chuyển khoa và sau khám**

| Bảng | Chức năng | Khóa chính | Các cột còn lại |
|---|---|---|---|
| [care_handoffs](backend/care.py) | Lịch sử chuyển và trả lượt khám | `id` | `patient_id`, `source`, `number`, `target`, `created_at`, `sent_by`, `returned_at`, `returned_by` |
| [care_sequences](backend/care.py) | Thứ tự các phòng còn phải đến | `handoff_id` | `remaining` |
| [aftercare](backend/aftercare.py) | Kế hoạch sau khám | `patient_id` | `token_number`, `department`, `rx_ref`, `pharmacy_status`, `follow_up_date`, `follow_up_department`, `created_at`, `created_by`, `dispensed_at`, `dispensed_by` |
| [aftercare_medicines](backend/aftercare.py) | Từng dòng thuốc trong đơn | `patient_id`, `position` | `name`, `strength`, `instructions`, `quantity`, `unit` |
| [follow_up_appointments](backend/appointments.py) | Lịch tái khám | `patient_id` | `day`, `department`, `slot`, `checked_at`, `checked_by` |

**Xác thực và giới hạn truy cập**

| Bảng | Chức năng | Khóa chính | Các cột còn lại |
|---|---|---|---|
| [revoked_sessions](backend/auth.py) | Phiên đã thu hồi | `session_id` | `expires` |
| [staff_login_attempts](backend/auth.py) | Lần thử đăng nhập nội bộ | `id` | `bucket`, `expires_at`, `pending` |
| [staff_challenges](backend/staff_mfa.py) | Yêu cầu xác thực đa yếu tố | `user_id` | `key`, `issued`, `attempts`, `last_step`, `revision`, `factor_tag`, `sms_sid`, `used` |
| [staff_enrollments](backend/staff_mfa.py) | Đăng ký yếu tố xác thực | `user_id` | `fingerprint`, `sealed` |
| [patient_email_links](backend/pg_otp.py) | Liên kết email bệnh nhân | `key` | `binding`, `generation` |
| [patient_otp_challenges](backend/pg_otp.py) | Yêu cầu OTP bệnh nhân | `key` | `generation`, `proof`, `destination`, `sid`, `ready`, `checking`, `attempts`, `failures`, `issued`, `expires` |
| [auth_ip_hits](backend/pg_otp.py) | Lượt truy cập theo nhóm IP | `id` | `bucket`, `expires` |

**Dữ liệu minh họa**

| Bảng | Chức năng | Khóa chính | Các cột còn lại |
|---|---|---|---|
| [demo_visits](backend/models/demo.py) | Lượt khám lịch sử | `id` | `patient_ref`, `name`, `age`, `arrival_date`, `departure_date`, `service`, `satisfaction` |
| [demo_service_weekly](backend/models/demo.py) | Nhu cầu và năng lực theo tuần | `id` | `week`, `month`, `service`, `available_beds`, `patients_request`, `patients_admitted`, `patients_refused`, `patient_satisfaction`, `staff_morale`, `event` |
| [demo_staff](backend/models/demo.py) | Nhân sự mẫu | `id` | `staff_ref`, `name`, `role`, `service`, `department_id` |
| [demo_staff_shifts](backend/models/demo.py) | Tình trạng có mặt theo tuần | `id` | `staff_id`, `week`, `present` |
| [demo_import_meta](backend/models/demo.py) | Thông tin lần nhập | `id` | `key`, `value` |

### 5.4. Ràng buộc và chỉ mục

- **Cấp số:** `age` từ 1 đến 120, `token_number` lớn hơn 0. `uq_patients_dept_day_token` bảo đảm bộ (`department`, `token_day`, `token_number`) duy nhất khi `token_day` khác `NULL`. Ngày cấp số tính theo IST (UTC+05:30), còn `created_at` lưu theo UTC không kèm múi giờ. Khi chuyển khoa, `care_handoffs` lưu khoa và số nguồn để tránh cấp lại số đó trong ngày.
- **Chống ghi lặp:** `uq_patients_intake_key` ngăn trùng `intake_key` khác `NULL`. `assignments.idempotency_key` cũng duy nhất khi có giá trị, còn `room_events.idempotency_key` chỉ có chỉ mục tra cứu, không có ràng buộc duy nhất.
- **Hàng đợi:** `patients.status` nhận `waiting`, `awaiting_assignment`, `called`, `consulting`, `completed`, `skipped`, `cancelled` hoặc `absent`. `priority` nhận `emergency`, `elderly`, `pregnant`, `follow_up` hoặc `regular`.
- **Điều phối:** `uq_assignments_one_active_per_patient` chỉ áp dụng khi `status = 'active'`. Một lượt có thể có nhiều bản ghi `closed` nhưng tối đa một bản ghi `active`. `room_states.room_id` duy nhất và `version` không âm.
- **Phòng và ca:** `uq_room_services_room_service` ngăn trùng cặp (`room_id`, `service_code`). Ca có trạng thái `open` hoặc `closed` và phải có `close_at > open_at`. [API điều phối](backend/rooms_api.py) kiểm tra ca trùng giờ và chặn hoàn tất lượt khám khi còn bước `pending` chưa chuyển sang `done`.
- **Tra cứu:** `ix_patients_dept_status_created_token` hỗ trợ lọc hàng đợi theo khoa, trạng thái và thời gian. `ix_assignments_room_status_time` hỗ trợ tra cứu phân công theo phòng, trạng thái và thời điểm phân phòng.

### 5.5. Thời hạn lưu và dữ liệu demo

- Khi khởi động, backend lên lịch dọn lượt khám cũ theo `PATIENT_RETENTION_DAYS` (mặc định 90 ngày, đặt `0` để tắt). Việc này không xóa các bảng lịch sử demo.
- [Công cụ nhập demo](backend/import_demo_data.py) có thể tạo cả số chờ trong `patients` cho ngày hiện tại. Dùng `--no-live-queue` nếu chỉ muốn nhập lịch sử. Chỉ chạy trên cơ sở dữ liệu thử nghiệm có thể xóa bỏ, không dùng dữ liệu bệnh nhân thật.

<a id="cai-dat"></a>

## 6. Cài đặt và chạy cục bộ

Dùng Git, Python 3.11 hoặc 3.12 (các bản trong CI), Node.js 22 và npm. Các ví dụ dùng Bash trên Linux, macOS hoặc WSL. Nếu đã có mã nguồn, mở **hai terminal tại thư mục chứa README này** và bỏ qua bước clone.

```bash
git clone --branch tien-feature https://github.com/D-AN-ML-ADVANCE/-N-MLOPS.git QueueLess
cd QueueLess
```

### 6.1. Terminal A: API và SQLite

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
export APP_ENV=development
export DATABASE_URL=sqlite:///./queueless-demo.db
export OTP_DEBUG=true
export QL_OPERATIONS_V2=0
python -m uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

Các lệnh trên chọn riêng `backend/queueless-demo.db` để không ghi vào `queueless.db` mặc định. Chỉ bật `OTP_DEBUG` trong môi trường phát triển cô lập. Dùng số giả; không đưa API này ra Internet. Cấu hình trong shell được ưu tiên hơn tệp `backend/.env` (xem [cấu hình mẫu](backend/.env.example)). Không dùng nguyên URL PostgreSQL minh họa trong file mẫu.

**PowerShell:** thay `python3 -m venv .venv` và `source ...` bằng `py -3.12 -m venv .venv` và `.\.venv\Scripts\Activate.ps1`. Thay bốn lệnh `export` bằng:

```powershell
$env:APP_ENV = "development"
$env:DATABASE_URL = "sqlite:///./queueless-demo.db"
$env:OTP_DEBUG = "true"
$env:QL_OPERATIONS_V2 = "0"
```

Sau khi API khởi động, thử [kiểm tra kết nối DB](http://127.0.0.1:8000/health), [danh sách khoa](http://127.0.0.1:8000/opds) và [Swagger UI](http://127.0.0.1:8000/docs). Với SQLite mới, API trả về 6 khoa ban đầu: `general`, `cardiology`, `dental`, `orthopedics`, `neurology`, `gastro`. Chưa cần nhập CSV.

### 6.2. Terminal B: giao diện web

```bash
cd frontend
npm ci
npm run dev
```

Mở [http://127.0.0.1:3000](http://127.0.0.1:3000). Khi chạy đúng cặp cổng `3000` và `8000` trên localhost, không cần cấu hình thêm. Nếu đổi máy chủ hoặc cổng, đặt hai dòng sau trong `frontend/.env.local` theo [file mẫu](frontend/.env.local.example), rồi khởi động lại Next.js:

```dotenv
NEXT_PUBLIC_API_URL=http://127.0.0.1:8000
NEXT_PUBLIC_SITE_URL=http://127.0.0.1:3000
```

Cài gói trong `frontend/`, không nhầm với `package.json` ở gốc dành cho công cụ kiểm thử. Khi xong, nhấn `Ctrl+C` ở cả hai terminal. Tệp SQLite vẫn được giữ cho lần chạy sau.

### 6.3. Tài khoản thử và phiên đăng nhập

Trên DB phát triển mới, kiểm tra mã khởi tạo và PIN trong cấu hình cục bộ của người vận hành. Các biến `*_CODE` và `*_PIN` chỉ khởi tạo tài khoản còn thiếu. Đổi biến trên Render không đặt lại PIN của tài khoản đã có. Xem [đăng nhập nội bộ](#dang-nhap).

Nếu bản thử cho phép OTP điện thoại và bật `OTP_DEBUG` trong môi trường cô lập, có thể chọn +91 và số giả `0000000000`. Dùng `dev_code` từ phản hồi yêu cầu OTP nếu được trả về. Với bản chỉ dùng email, đăng ký bằng **hộp thư thử** theo [mục 7.1](#lay-ve). Không dùng thông tin xác thực thật cho bản trình diễn.

<a id="huong-dan"></a>

## 7. Hướng dẫn sử dụng theo vai trò

Hướng dẫn nội bộ dưới đây theo **Operations V2**. Người bệnh không cần được cấp quyền nghiệp vụ. Nếu có nhiều người cùng thử, dùng các hồ sơ trình duyệt khác nhau. Hai tab cùng hồ sơ có thể dùng chung phiên đăng nhập. Giờ bệnh viện là ICT (UTC+7).

[Người bệnh](#lay-ve) · [Lễ tân](#le-tan) · [Quản trị](#phan-quyen) · [Ca trực](#ca-truc) · [Khám bệnh](#kham) · [Sau khám](#sau-kham) · [3D](#ban-do) · [Demo](#demo) · [Gỡ lỗi](#go-loi)

<a id="lay-ve"></a>

### 7.1. Người bệnh và gia đình: lấy số, xem phòng và nhận thông báo (UC01, UC07)

1. Từ trang chủ, mở **Thời gian chờ** (`/opds`) để xem khoa và tình hình tiếp nhận. Trở về trang chủ, chọn lấy số hoặc đăng nhập **Bệnh nhân**.
2. Tại `/verify`, nhập email bạn có thể mở ngay. Chọn **Gửi mã OTP**. Mở thư, nhập 6 chữ số mới nhất và xác minh. Nếu giao diện yêu cầu số điện thoại, chọn đúng mã quốc gia và làm theo kênh xác minh đang hiển thị.
3. Nếu đã lấy số ở quầy, chọn **Tra cứu số thứ tự** (`/check-token`) bằng đúng thông tin đã cung cấp. **Thấy vé đang hoạt động thì mở vé đó**, không đăng ký lại.
4. Nếu chưa có vé, vào `/register`, nhập họ tên, tuổi, chọn khoa và điền lý do khám nếu cần. Kiểm tra thông tin rồi bấm lấy số một lần. Nếu không rõ nên chọn khoa nào, hỏi quầy tiếp nhận P203.
5. Mở vé ở `/queue/{id}`. Đối chiếu tên người khám, khoa, số thứ tự, trạng thái, phòng và tầng. Có thể in phiếu hoặc mở QR để nhân viên kiểm tra. Khi QR hết hạn, mở mã mới. Quét QR không tự gọi khám.

<details>
<summary>Ảnh minh họa: xác minh email và lấy vé trên điện thoại</summary>

![Nhập email và mã xác thực](docs/guide/auth.png)

![Đăng ký khám và nhận vé số 1, chưa được phân phòng](docs/guide/form.png)

</details>

| Trên vé hiện gì? | Bạn nên làm gì? |
|---|---|
| Đang chờ phân phòng, chưa có mã phòng | Chờ thông báo hoặc đưa vé cho quầy kiểm tra. Đừng tự chọn phòng trống trên bản đồ. |
| Chờ ngoài P101 | Đi đến P101 và chờ gọi. Số người phía trước bằng 0 vẫn chưa phải lệnh vào phòng. |
| Đổi P101 → B01 | Mở tuyến mới, kiểm tra **B01, tầng 2**. Vé cũ vẫn là vé đang dùng. |
| Đã gọi | Kiểm tra đúng khoa, số và phòng rồi đến cửa phòng theo hướng dẫn của nhân viên. |
| Có chỉ định P202, P205 hoặc P304 | Đọc bước hiện tại. Sau khi thực hiện, theo dõi thông báo quay lại khoa hoặc đi tiếp. |
| Đã hoàn tất | Mở lịch sử, xem kế hoạch sau khám và [đặt lịch tái khám](#sau-kham) nếu có. |

**Gia đình:** chỉ dùng chung thông tin đăng nhập khi người được đăng ký đồng ý. Chọn **Đăng ký người thân**, nhập đúng tên từng người. Trước khi mở QR, xem chỉ định hoặc hủy vé, chọn lại đúng thành viên trong danh sách vé đang hoạt động. Người kiểm soát hộp thư dùng chung có thể xem vé gắn với hộp thư đó.

**Xem lại đường đi của vé:** mở liên kết lịch sử phòng trên phiếu (`/journey?visit={id}`). Nếu nhập thủ công, dùng **ID lượt khám**, không dùng số thứ tự. Khi không còn nhu cầu khám, chỉ bấm **Hủy** nếu vé cho phép và xác nhận đúng người. Nếu lỡ lượt, báo quầy kiểm tra khả năng đưa lại vào hàng.

<a id="le-tan"></a>

### 7.2. Lễ tân: tiếp nhận, phân phòng và gọi lượt (UC01–UC04, UC07–UC08)

Đăng nhập **Nhân viên → Quầy tiếp đón** (`/reception`). Tài khoản phụ trách cả quầy cần [Bộ lễ tân](#phan-quyen) đúng khoa. Chỉ cấp thêm quyền ưu tiên cho người được giao sàng lọc.

1. **Tìm trước khi cấp.** Mở **Phiếu chờ**, chọn dịch vụ, tìm theo tên, `#số vé` hoặc `ID 123`. Kiểm tra bộ lọc **Chỉ khoa đang chọn**. Nếu người bệnh có QR, dùng chức năng quét để đối chiếu. Không tạo vé mới vì chưa thấy họ ở phòng bác sĩ.
2. **Chưa có vé:** nhập họ tên, tuổi, email hoặc số điện thoại theo biểu mẫu, dịch vụ và mức ưu tiên được phép. Với người thân, xác nhận sự đồng ý chia sẻ. Chọn **Cấp số thứ tự** và kiểm tra vé xuất hiện trong danh sách chờ phân phòng.
3. **Phân phòng:** chọn vé ở danh sách hoặc tại ô **Chọn vé cho phòng** trên thẻ phòng. Đọc số người chờ, số đang gọi, số đang khám và thời gian dự kiến. Chọn phòng đủ điều kiện rồi bấm **Phân vào đây**. Đối chiếu số và phòng đích trên nút trước khi bấm. Gợi ý của hệ thống không tự phân người bệnh.
4. **Kiểm tra kết quả:** vé rời danh sách chờ phân phòng và xuất hiện trong hàng của phòng. Người bệnh thấy phòng đích. Nếu số người chờ giảm ngay sau lần gọi, kiểm tra cả dòng **Đang gọi** và **Đang khám**.
5. **Gọi:** tại **Gọi số tiếp theo**, kiểm tra phòng và vé đầu hàng. Khi phòng cho phép, bấm **Gọi số** một lần. Sau khi bác sĩ kết thúc lượt trước, tìm dòng **Bác sĩ đã khám xong**. Chỉ chuyển sang lượt mới khi quầy thấy trạng thái **Đã gọi**.

![P101 chưa nhận ca và P101 sẵn sàng với vé số 1 đã chọn](docs/guide/gate.png)

**Khi một phòng quá tải:** vào **Mức tải phòng theo thời gian thực** (`/reception/twin`), lọc theo khoa. So sánh thời gian chờ thay vì chỉ đếm số vé. Trở lại quầy, chọn gợi ý chuyển hoặc chọn **Xem lượt để chuyển → Chuyển phòng…**. Kiểm tra phòng nguồn, lượt còn chờ, phòng đích cùng dịch vụ và lý do chuyển. Xác nhận, đối chiếu vé tại đích rồi dùng **Phát loa** nếu cần. Nếu không phát được, đọc thông báo hiển thị, không đọc tên hoặc bệnh sử.

![Cùng vé số 1 đổi từ P101 sang B01 và nhận thông báo tuyến mới](docs/guide/moved.png)

> [!IMPORTANT]
> **Phân phòng** dành cho vé chưa có phòng. **Chuyển phòng** dành cho vé đã có phòng và vẫn đang chờ. Không chuyển một vé đang được gọi hoặc đang khám để giải phóng phòng. Nếu hai quầy cùng sửa và nhận lỗi `409`, tải lại, kiểm tra phòng hiện tại rồi mới quyết định có cần thao tác nữa không.

<a id="phan-quyen"></a>

### 7.3. Quản trị viên: cấp tài khoản và quyền nghiệp vụ (UC09)

1. Mở `/admin` → **Tài khoản**. Tìm theo tên hoặc mã trước khi cấp mới. Chọn **Cấp tài khoản** hoặc **Tạo tài khoản bằng mã kích hoạt** tùy cấu hình, nhập họ tên và chọn **Nhân viên** hoặc **Quản lý bệnh viện**. Không dùng chung tài khoản giữa hai người trực.
2. Chọn **Mời qua email** nếu có email công việc, hoặc **Tạo tài khoản bằng mã kích hoạt** để chuyển mã riêng. Kiểm tra trạng thái **Chờ kích hoạt**. Có thể gửi lại hoặc hủy lời mời. Hướng dẫn người nhận [kích hoạt](#kich-hoat) trước khi thử PIN.
3. Với tài khoản nhân viên, mở **Quyền nghiệp vụ**. Chọn khoa, bộ quyền và hồ sơ bác sĩ nếu có quyền khám. Bấm **(!)** bên cạnh từng quyền để xem tác dụng, đối tượng nên cấp và không nên cấp.
4. Mỗi bộ mới **thay thế** lựa chọn trước. Chỉnh thêm từng ô nếu cần, kiểm tra số quyền đã chọn rồi bấm **Lưu**. Mở lại đúng tài khoản để kiểm tra. Nhân viên làm mới màn hình và kiểm tra chức năng của mình.

| Bộ chọn trên giao diện | Quyền được chọn | Dùng cho |
|---|---|---|
| Bộ lễ tân | `intake`, `dispatch`, `queue` | Cấp số, phân hoặc chuyển phòng và gọi tại quầy |
| Bác sĩ trực | `doctor`, `shift`, `queue` | Nhận ca và khám. Phải chọn đúng hồ sơ bác sĩ cùng khoa |
| Điều phối | `dispatch`, `queue` | Chuyển và gọi lượt có sẵn, không cấp số mới |
| Sàng lọc | `intake`, `priority` | Tiếp nhận và đánh giá ưu tiên, không tự có quyền điều phối |
| Cận lâm sàng | `clinical`, `shift` | Nhận ca và xử lý chỉ định |
| Dược | `pharmacy`, `shift` | Nhận ca và xác nhận giao thuốc |
| Chỉ trực ca | `shift` | Nhận ca, báo hiệu, không được khám hoặc cấp thuốc |
| Bỏ chọn tất cả | Không chọn quyền nào | Xóa lựa chọn trước khi cấu hình lại. Không thay cho khóa tài khoản |

![Chọn bộ quyền và xem chú thích cho từng chức năng](docs/guide/rights.png)

- **Quyền vào phòng 3D** chỉ mở thêm cửa trong mô hình. Chọn phòng bổ sung theo mã rồi xác nhận. Với thẻ gia đình, tra đúng mã `MB-` trước khi sửa. Quyền 3D không cho phép đọc bệnh án, phân phòng hay khám.
- **Cấp lại PIN:** xác minh người nhận trước, nhập PIN quản trị của bạn để xác nhận. Giao PIN mới qua kênh riêng. PIN cũ mất hiệu lực, Authenticator không đổi. **Cấp mã kích hoạt** là thao tác khác: vô hiệu thông tin cũ và chuyển tài khoản về chờ kích hoạt.
- **Khi nhân viên nghỉ:** phối hợp bàn giao các ca đang trực và đã lên lịch, sau đó khóa tài khoản và kiểm tra nhật ký. Không cấp quyền quản trị để xử lý lỗi thiếu quyền ở quầy.
- **Ca khẩn cấp:** nếu được phép xử lý ngoại lệ, mở **Ngoại lệ: tạo một ca khẩn cấp**, chọn phòng, người trực, thời gian, nhập lý do và xác nhận bằng PIN quản trị. Ca phải bắt đầu trong 24 giờ tới, dài tối đa 12 giờ. Hệ thống ghi nhật ký và báo cho quản lý. Không dùng để mở chồng ca.
- **Báo cáo:** vào `/admin`, chọn số liệu hôm nay, điểm nghẽn, lưu lượng theo giờ, từng khoa hoặc lịch sử. Kiểm tra thời điểm cập nhật trước khi xuất CSV. Tệp xuất có thể chứa dữ liệu cá nhân. Chỉ gửi cho người có thẩm quyền.

Tham chiếu: [các bộ quyền](frontend/components/PermissionPresets.tsx) · [kiểm tra quyền tại API](backend/operations_api.py).

Nếu có cảnh báo **Chưa thực thi V2**, lưu phân công chưa có nghĩa là quyền mới đã được áp dụng. Nhờ người vận hành kiểm tra `QL_OPERATIONS_V2` và `/operations/me`. Chế độ `prepare` ghi phân công, còn `1` mới thực thi chính sách. Không thay đổi chế độ chỉ để vượt lỗi quyền.

<a id="ca-truc"></a>

### 7.4. Quản lý bệnh viện và người trực: mở, nhận, bàn giao ca (UC05, UC08, UC09)

1. **Quản lý** vào `/hospital`. Chọn khoa hoặc thêm khoa khi được phép. Thêm bác sĩ, kiểm tra chuyên môn, phòng và giờ khám. Đổi trạng thái sẵn sàng khi cần. Trạng thái bác sĩ không thay cho việc nhận ca tại phòng.
2. Mở phần phân công nhân viên. Chọn đúng mã nhân sự, kiểm tra khoa, chức năng và liên kết bác sĩ. Nếu người cần gán nằm ngoài phạm vi khoa, chuyển cho quản lý có phạm vi phù hợp. Không chọn người trùng tên để thay thế.
3. Trong **Phòng điều phối và ca trực → Mở ca trực mới**, đối chiếu danh mục, chọn phòng và nhân viên trực có quyền `shift`. Nhập ngày giờ mở và đóng theo ICT, kể cả ngày hôm sau nếu qua đêm. Bật nhận lượt mới nếu phù hợp rồi chọn **Mở ca trực**.
4. **Người được phân công** đăng nhập cổng nhân viên, vào `/doctor` → **Ca của tôi** → **Nhận ca** trong khung giờ. Kiểm tra đúng mã phòng, sau đó **Gửi tín hiệu** khi cần cập nhật tình trạng. Lễ tân kiểm tra lại thẻ phòng.
5. **Đổi người trực:** quản lý chọn người kế nhiệm → **Bàn giao và dừng nhận mới**. Nếu chưa có người thay, chọn tạm dừng. Người mới phải vào **Ca của tôi → Nhận ca**. Quầy chỉ tiếp tục phân khi phòng cho phép nhận lượt.

**Danh mục phòng khám khi bật đồng bộ bản đồ:**

| Khoa | Tầng 1 | Phòng cùng dịch vụ ở tầng 2 |
|---|---|---|
| Nội tổng hợp | P101 | B01, B02, B03 |
| Tim mạch | P102 | B04, B05, B06 |
| Thần kinh | P104 | B13, B14, B15 |
| Tiêu hóa | P105 | B16, B21, B22 |
| Chấn thương chỉnh hình | P306 | B23, B24, B29 |
| Răng Hàm Mặt | P403 | B30, B31, B32 |

Nguồn: [danh mục phòng của API](backend/room_catalog.py). Phòng có trên bản đồ chưa chắc đang nhận lượt. Không tạo mã tùy ý để thay thế một phòng đã có. Ở chế độ cũ, `/admin/rooms` là trang quản trị ca. Với V2, quản lý phụ trách ca thường quy, không nhờ admin nhận ca thay.

<a id="kham"></a>

### 7.5. Bác sĩ và kỹ thuật viên: khám và chuyển chặng (UC03, UC06, UC10)

| Lượt nằm ở đâu? | Màn hình cần dùng |
|---|---|
| Đã phân vào phòng | `/doctor/room` → **Phòng của tôi** → chọn đúng mã phòng. Kiểm tra người đang trong phòng và hàng chờ tại đây. |
| Chưa phân phòng, khám theo khoa | `/doctor` → chọn khoa. Nếu được giao gọi theo khoa, chọn lượt kế tiếp hoặc gọi đích danh khi được phép. Không gọi lại một lượt đã có phòng từ danh sách khoa. |

1. Nếu lượt đầu chưa được gọi và phòng cho phép, chọn **Gọi ngay**. Nếu hiện **Chờ lễ tân gọi**, để quầy gọi. Đối chiếu số đã gọi và người đến khám. Khi người bệnh có mặt, bấm **Bắt đầu khám**. Nếu vắng, dùng chức năng bỏ qua khi được phép. Khi họ trở lại, kiểm tra điều kiện đưa lại vào hàng thay vì cấp số trùng.
2. **Có chỉ định tại phòng:** theo dõi danh sách bước của lượt. Người có quyền thực hiện xác nhận từng bước. Không bấm kết thúc khi còn bước chưa xong.
3. **Cần chuyển đi làm dịch vụ:** trên bảng bác sĩ, chọn dịch vụ và xác nhận. Người bệnh xem điểm đến trên vé. Kỹ thuật viên mở danh sách cận lâm sàng ở `/doctor`, đối chiếu đúng vé và bước, rồi xác nhận trả kết quả sau khi thực hiện. Hệ thống ghi nhận trạng thái, không lưu nội dung kết quả xét nghiệm.
4. Sau bước cuối, vé trở về hàng của khoa gốc. Nếu đã có phân công, vé giữ liên kết với phòng cũ. Lễ tân chỉ phân phòng nếu vé chưa có phòng và cần khám theo phòng. Khi được gọi lại, bác sĩ xác nhận bắt đầu khám trước khi tiếp tục. **Chuyển chuyên khoa** là thao tác riêng: chọn khoa đích đang hoạt động và xác nhận. ID lượt được giữ, số thứ tự theo khoa đích.
5. Nếu có đơn hoặc lịch hẹn, [lập kế hoạch sau khám](#sau-kham) **trước khi hoàn tất**. Bấm **Kết thúc khám và trả phòng trống**, xác nhận và kiểm tra người bệnh không còn trong phòng. Quầy gọi số tiếp theo. Không bấm gọi liên tiếp khi lượt trước chưa kết thúc.

![Quầy thấy B01 đã khám xong và gọi số 2, sau đó thẻ phòng hiện CALLED](docs/guide/next.png)

<a id="sau-kham"></a>

### 7.6. Sau khám: đơn thuốc và lịch hẹn (UC11–UC13)

1. **Bác sĩ:** trên `/doctor`, mở kế hoạch của lượt đang khám khi không còn chỉ định chờ. Nhập mã tham chiếu đơn đã ký bên ngoài và chi tiết từng thuốc nếu có. Chọn ngày, khoa tái khám nếu cần. Kiểm tra rồi lưu. Lưu kế hoạch không tự kết thúc khám.
2. **Nhà thuốc:** sau khi lượt hoàn tất, vào `/doctor` → danh sách đơn chờ. Đối chiếu người nhận và đơn đã ký. Nhập lại đúng mã đơn lúc giao thuốc rồi xác nhận. Kiểm tra trạng thái đã cấp, không xác nhận lần hai.
3. **Người bệnh:** trang chủ → **Sau khám · Riêng tư** → chọn đúng người và lượt đã hoàn tất. Đọc kế hoạch. Nếu được hẹn tái khám, chọn giờ còn trống và xác nhận. Kiểm tra giờ đã đặt trước khi tải lịch `.ics`. Tải lịch không giữ chỗ.
4. **Đổi hoặc hủy:** mở lại lịch hẹn, chọn khung giờ khác hoặc hủy và kiểm tra kết quả. Nếu người khác vừa đặt giờ đó, tải lại các giờ trống. **Đúng ngày hẹn**, lễ tân vào `/reception`, đối chiếu lịch và xác nhận đã đến. Việc cấp số cho lượt khám mới là bước riêng.

<a id="ban-do"></a>

### 7.7. Bản đồ 3D và 2D: từ cửa chính đến phòng khám

1. Mở **Bản đồ phòng khám · 3D** (`/clinic-2d`). Nhập mã, chẳng hạn `P203`, nhấn Enter hoặc chọn kết quả. Xem tên phòng, tầng và từng chặng. Nếu đã có vé, ưu tiên mở đường đi từ chính vé để tránh chọn nhầm phòng cùng khoa.
2. Chọn **Tổng quan** để kéo xoay và thu phóng. Chuyển sang **Đi bộ** để đi theo tuyến. Trên máy tính, đặt tiêu điểm vào cảnh, dùng `W A S D` hoặc phím mũi tên để di chuyển và chuột để nhìn quanh. Trên điện thoại, dùng cần điều khiển và vuốt để nhìn quanh.
3. Với phòng ở tầng 2 như B01, chọn **Chọn tầng** → **Thang máy** → **2**. Nếu ở xa, nhân vật đi đến sảnh trước. Mở sơ đồ tầng, chọn mã phòng rồi **Đi đến**. Xe lăn dùng thang máy. Thang bộ chỉ đi đến tầng liền kề.
4. Đến cửa, đọc bảng số và kiểm tra vé. Khi được phép, chọn **Mở cửa** rồi **Vào phòng**. Nếu cửa bị chặn, kiểm tra đúng vé đang chọn hoặc quyền phòng 3D. Không xin quyền khám chỉ để mở cửa mô phỏng.
5. **Tra vé ngay trong 3D:** đến gần quầy hoặc máy lấy số tại P203. Chạm thiết bị → **Tra cứu số thứ tự**. Nếu chưa đăng nhập, xác minh email ngay trong hộp thoại. Đọc số vé, khoa và trạng thái từng lượt. Chọn **Làm mới** để cập nhật. Đóng hộp thoại để trở về cảnh. **Lấy số mới** là thao tác đăng ký khác với tra cứu.

![Quầy tiếp nhận P203 và hướng dẫn đường đi trên bản đồ 3D](docs/guide/map3.png)

| Phím khi cảnh có tiêu điểm | Tác dụng |
|---|---|
| `1`, `2` | Chuyển sang Tổng quan hoặc Đi bộ khi không mở hộp chọn tầng |
| `G`, `Esc` | Bắt đầu hoặc dừng tự đi đến phòng đã chọn ở tầng 1. Esc hủy đường đi hoặc đóng bảng đang mở. |
| `T` | Chọn tầng trong chế độ đi bộ |
| `V`, `M`, `L` | Đổi góc nhìn, đổi cách dùng chuột, khóa hoặc mở khóa góc nhìn |
| `E`, `F` | Tương tác với vật trước mặt, ngồi hoặc đứng lên ở vị trí phù hợp |

**Bản đồ không tải được?** Chuyển sang **2D** (`/clinic-2d/classic`). Tìm phòng, chọn trên danh sách hoặc mặt bằng, rồi xem đường từ A đến B. **Lượt khám mẫu**, thời tiết, nhân vật và ghế chờ trong 3D chỉ để trải nghiệm. Đi đến cửa hoặc ngồi ghế không xác nhận có mặt ở viện và không thay đổi số thứ tự.

<details>
<summary>Khi mất kết nối ở quầy ảo</summary>

![Vé cũ được ẩn khi mất mạng, Thử lại lấy dữ liệu mới ngay trong cảnh](docs/guide/offline.png)

Nếu hiện lỗi kết nối, bấm **Thử lại** sau khi có mạng. Không coi bảng trống khi lỗi là bằng chứng rằng vé đã bị hủy. Nếu vẫn lỗi, mở `/check-token` hoặc hỏi quầy.

</details>

<a id="demo"></a>

### 7.8. Thực hành theo báo cáo V5: một vé qua ba phòng

Dùng dữ liệu giả trong môi trường thử. Chuẩn bị hai phòng Nội tổng hợp **P101 và B01** có ca đã nhận, một lễ tân, bác sĩ phụ trách, kỹ thuật viên và hai lượt cùng khoa. Các số 1 và 2 dưới đây là ví dụ.

| Bước | Người thao tác | Điều cần kiểm tra ở màn hình khác |
|---|---|---|
| 1 | Người bệnh lấy số 1 | Lễ tân thấy phiếu chờ, phòng chưa có người chờ |
| 2 | Lễ tân phân P101, chuyển sang B01 trước khi gọi | Cùng vé số 1 đổi đích sang tầng 2, không sinh vé mới |
| 3 | Bác sĩ trực tại B01 gọi số 1 và bắt đầu khám | Vé báo B01 đang khám. Quầy chưa gọi được số kế tiếp vào B01 |
| 4 | Bác sĩ chỉ định P202, kỹ thuật viên xác nhận hoàn thành | Vé chỉ đường đến P202 rồi trở lại khoa gốc |
| 5 | Bác sĩ tại B01 gọi lại số 1 và tiếp tục khám. Quầy phân số 2 vào B01 | Người thứ hai chờ ngoài phòng. Kiểm tra số 1 vẫn là lượt cũ |
| 6 | Bác sĩ hoàn tất số 1, lễ tân chọn gọi số 2 | B01 hiện đang gọi số 2, lượt đầu chuyển sang hoàn tất |

![Vé số 1 khi đang khám tại B01, đi P202 và trở về khoa](docs/guide/lab.png)

<a id="go-loi"></a>

### 7.9. Khi màn hình không giống hướng dẫn

| Dấu hiệu | Xử lý trước khi thử lại |
|---|---|
| Bị từ chối ngay ở ô PIN | Kiểm tra cổng, mã và PIN mới nhất. Đừng nhập mã Authenticator vào ô PIN. Nếu đang chờ kích hoạt, hoàn tất kích hoạt trước. |
| Đúng PIN nhưng OTP bị từ chối | Kiểm tra đúng mục trong Authenticator, bật ngày giờ tự động và đợi mã mới. Nếu phiên xác thực hết hạn, đăng nhập lại từ đầu. |
| Không nhận thư | Kiểm tra thư rác, địa chỉ và đúng cổng. Với nhân viên, mã tài khoản phải khớp email đã xác minh. Đồng hồ đếm ngược không xác nhận thư đã đến. Chờ nút **Gửi lại mã**, dùng thư mới nhất. |
| Phòng trống nhưng nút phân bị mờ | Kiểm tra quyền `dispatch`, khoa, vé chưa phân, dữ liệu mới và trạng thái nhận lượt. Nếu **Chưa xác nhận**, người trực cần **Nhận ca**. Nếu **Đã đóng**, quản lý kiểm tra khung giờ và người trực. |
| Mở ca báo trùng giờ | Tìm ca theo mã phòng và số ca trong thông báo. Đối chiếu múi giờ. Dùng ca hiện có, bàn giao hoặc chọn giờ không trùng. |
| Có người chờ nhưng không gọi được | Quầy cần cả `dispatch` và `queue`. Kiểm tra đúng hàng phòng, lượt đầu hàng, ca trực và lượt đang gọi hoặc khám. Không dùng nút gọi theo khoa để lấy vé đã phân phòng. |
| Không thể kết thúc khám | Kiểm tra đúng bác sĩ, đúng phòng, lượt đã bắt đầu khám và các bước còn mở. Tải lại trước khi xác nhận. Không cấp vé mới để thay lượt đang xử lý. |
| `403` hoặc `409` | `403`: kiểm tra quyền, khoa, ca và chủ vé. `409`: có dữ liệu thay đổi hoặc xung đột. Đọc trạng thái mới trước khi gửi lại. |

Trên máy dùng chung, đăng xuất cả phiên người bệnh và phiên nội bộ trước khi bàn giao. [Về đầu hướng dẫn](#huong-dan) · [Xem chi tiết API](#api)

<a id="api"></a>

## 8. API và luồng giao tiếp

Ở môi trường phát triển, [Swagger UI](http://127.0.0.1:8000/docs) cho phép nhập yêu cầu thử. [OpenAPI JSON](http://127.0.0.1:8000/openapi.json) liệt kê đường dẫn của bản đang chạy. Bảng mô tả quyền legacy trừ dòng ghi rõ V2. Khi bật V2, áp dụng phân công ở mục 7.3 thay cho quyền thao tác rộng của legacy. Trong mục này, mọi đường dẫn đều tính từ **gốc API**, không phải máy chủ giao diện.

| Nhóm | Yêu cầu tiêu biểu | Quyền và kết quả |
|---|---|---|
| Sức khỏe dịch vụ | `GET /live`, `GET /health`, `GET /ready` | Kiểm tra tiến trình, kết nối DB và khả năng phục vụ |
| Tra cứu công khai | `GET /opds`, `GET /departments`, `GET /doctors` | Không cần phiên ứng dụng, trả danh mục hoặc tải tổng hợp |
| Xác thực | `POST /auth/request-otp`, `POST /auth/verify-otp`, `POST /auth/staff-login` | Xác minh OTP trả `patient_token`, đăng nhập nội bộ trả `access_token` hoặc `challenge_id` để tiếp tục qua `POST /auth/staff-verify` |
| Phiên | `POST /auth/logout`, `GET /operations/me` | Đăng xuất phiên Bearer hiện tại hoặc đọc quyền nội bộ |
| Email và Firebase | `POST /auth/email/request`, `POST /auth/email/verify`, `POST /auth/email/login/request`, `POST /auth/email/login/verify`, `POST /auth/firebase` | Hai API đầu cần phiên người bệnh để liên kết email. Trong chế độ chỉ email, dùng email để đăng nhập hoặc đăng ký. Với cấu hình khác, đăng nhập qua email đã liên kết hoặc xác minh Firebase bằng `phone` và `id_token` |
| Kênh xác minh | `GET /auth/otp-options` | Kiểm tra chế độ thử và các kênh được cấu hình trước khi yêu cầu mã |
| Phiếu cá nhân | `POST /patients`, `GET /patients/{patient_id}`, `GET /patients/{patient_id}/queue-status` | Phiên người bệnh gắn với định danh đã xác minh; chỉ tra cứu phiếu thuộc quyền của mình |
| Gia đình | `GET /patients/mine/active` | Phiên người bệnh trả danh sách lượt đang hoạt động hôm nay của tài khoản đã xác minh |
| Lịch sử | `GET /patients/mine/history` | Tối đa 20 lượt cũ hoặc không còn hoạt động, không cấp quyền vào phòng |
| Ưu tiên | `PATCH /patients/{patient_id}/priority` | Chỉ `staff`, ví dụ `{"expected_priority":"regular","priority":"follow_up"}` |
| Bàn bác sĩ | `GET /patients`, `PUT /patients/call-next?department=general`, `PUT /patients/{patient_id}/consult`, `PUT /patients/{patient_id}/complete` | Nhân viên hoặc quản trị viên đọc hàng, gọi, khám và kết thúc |
| Ca và phòng | `POST /rooms`, `POST /rooms/shifts`, `POST /rooms/shifts/{shift_id}/check-in` | Quản trị viên tạo phòng và ca, nhân viên có thể nhận ca |
| Hồ sơ và ca V2 | `GET /operations/directory`, `PUT /operations/staff/{user_id}`, `POST /rooms/shifts/{shift_id}/handover` | Quản lý cập nhật hồ sơ với `revision`, đề cử người nhận ca bằng `assigned_user_id` |
| Điều phối | `POST /rooms/visits`, `GET /rooms/awaiting`, `POST /rooms/assignments`, `POST /rooms/assignments/transfer` | Nhân viên hoặc quản trị viên tiếp nhận và điều phối |
| Tải phòng | `GET /rooms/snapshot`, `GET /rooms/stream` | Các vai trò nội bộ lấy trạng thái hiện tại hoặc nhận cập nhật SSE |
| Chỉ định | `POST /rooms/visits/{patient_id}/clinical/orders`, `POST /rooms/clinical/{step_id}/complete` | Nhân viên hoặc quản trị viên tạo và xác nhận bước đã thực hiện |
| Chuyển lượt | `POST /care/{patient_id}/send`, `GET /care/pending`, `POST /care/steps/{step_id}/return` | Chỉ `staff`. Dùng `step_id` từ danh sách xét nghiệm, không dùng ID của `clinical_steps` |
| Cảnh báo phòng | `GET /rooms/my-transfers` | Phiên OTP, các lượt đang chờ hoặc được gọi trong gia đình |
| Đơn ngoài và tái khám | `POST /aftercare/visits/{patient_id}`, `GET /aftercare/pharmacy`, `POST /aftercare/visits/{patient_id}/dispense` | `staff` lập kế hoạch và xác nhận cấp thuốc; người đã xác thực xem qua `GET /aftercare/mine` |
| Đặt lịch | `GET` và `POST /aftercare/visits/{patient_id}/slots` | Chủ phiếu xem và giữ chỗ. Ví dụ đặt lần đầu `{"expected":null,"time":"09:00"}` nếu có giờ này. Khi đổi hoặc hủy, `expected` là giờ đang giữ, `time` bằng `null` để hủy |
| Đến tái khám | `GET /aftercare/appointments`, `POST /aftercare/visits/{patient_id}/check-in` | Nhân viên xác nhận đúng ngày, ví dụ `{"time":"09:00"}` |
| Hành trình và QR cá nhân | `GET /rooms/visits/{patient_id}/journey`, `GET /rooms/visits/{patient_id}/ticket` | Hành trình cho chủ phiếu hoặc `staff`/`admin`. Chỉ chủ phiếu lấy ticket, mã không chứa số điện thoại |
| Xác minh QR | `GET /rooms/visits/{patient_id}/qr`, `POST /rooms/visits/qr/verify` | `staff` hoặc `admin` gửi `payload` và `signature` để xác minh. QR nội bộ từ `/qr` có số điện thoại, không chia sẻ công khai |
| Danh mục | `GET /hospital/overview`, `POST /hospital/departments`, `POST /hospital/doctors` | Quản lý bệnh viện hoặc quản trị viên |
| Báo cáo | `GET /admin/analytics`, `GET /admin/export/today.csv`, `GET /demo/overview` | Quản trị viên; phân biệt dữ liệu vận hành và lịch sử demo |

### 8.1. Ví dụ tự đăng ký

Kiểm tra API trong một terminal khác trước khi thử tạo phiếu:

```bash
curl --fail --silent --show-error http://127.0.0.1:8000/health
curl --fail --silent --show-error http://127.0.0.1:8000/opds
```

Với yêu cầu cần xác thực, gửi `Authorization: Bearer <token>`. Ví dụ dưới đây dành cho chế độ xác minh điện thoại, không dùng cho bản chỉ đăng nhập bằng email. Đây là thân JSON của `POST /patients` sau khi xác thực thành công đúng số điện thoại. Thay `<token>` bằng `patient_token`, không dùng mã OTP làm token.

```json
{
  "name": "Demo",
  "age": 30,
  "phone": "+84900000000",
  "department": "general"
}
```

Để thêm người thân, gửi tên khác, tuổi tương ứng, cùng số và `"additional_member": true`. Nếu gửi lại cùng tên và tuổi mà không yêu cầu thêm người, `409` có thể kèm `detail.patient_id`. Nếu thiếu ID, đọc `detail.message` và tải lại `/patients/mine/active`.

Ví dụ `staff` chuyển lượt `#7` đang khám ở `general` qua `POST /care/{patient_id}/send`: `{"expected_department":"general","expected_token":7,"target":"cardiology"}`. Đổi `target` thành `p202` nếu muốn gửi đi xét nghiệm thay vì chuyển khoa. Dùng số thực tế của lượt, không dùng ID thay cho `expected_token`.

```mermaid
sequenceDiagram
    actor P as Người bệnh
    participant W as Giao diện
    participant A as FastAPI
    participant D as Cơ sở dữ liệu
    P->>W: Nhập số điện thoại
    W->>A: POST /auth/request-otp
    A-->>W: Phản hồi yêu cầu OTP
    P->>W: Nhập mã xác minh
    W->>A: POST /auth/verify-otp
    A-->>W: patient_token
    W->>A: GET /patients/mine/active với Bearer
    A-->>W: Danh sách lượt hôm nay
    P->>W: Xác nhận đăng ký mới hoặc thêm thành viên
    W->>A: POST /patients kèm Bearer
    A->>D: Kiểm tra lượt đang hoạt động trong ngày
    alt Đăng ký hợp lệ
        A->>D: Cấp số và lưu lượt chờ
        D-->>A: ID và số thứ tự
        A-->>W: 201 và phiếu mới
    else Xung đột gia đình
        A-->>W: 409 và lý do, có thể kèm ID
    end
    opt Đã có ID hợp lệ
        W->>A: GET /patients/{patient_id}/queue-status
        A-->>W: Trạng thái, vị trí và thời gian ước tính
        W-->>P: Hiển thị phiếu
        W->>A: GET /patients/{patient_id}/updates với Bearer
        A-->>W: SSE ready, sau đó refresh khi có thay đổi
        W->>A: Đọc lại trạng thái phiếu
    end
```

Đây là tình huống gửi biểu mẫu, kể cả khi một thẻ trình duyệt khác vừa đăng ký thành công. Nếu đã tìm thấy lượt ngay sau xác thực, UI có thể mở thẳng phiếu cũ. Với `GET /patients/by-phone/{phone}`, khi tìm thấy lượt, phản hồi ẩn danh chỉ có thông tin hạn chế như `id`, `phone` và `requires_verification`. Biết ID không thay thế xác thực.

### 8.2. Hai luồng SSE và cảnh báo đổi phòng

Gửi `Authorization: Bearer <token>` qua `fetch`, không đặt JWT trong URL. Thêm `frames=1` vào query khi thử để kết thúc sau khung đầu.

- [Phiếu cá nhân](backend/ticket_stream.py): `GET /patients/{patient_id}/updates` trả `data: ready`, kiểm tra lại mỗi 2 giây, gửi `data: refresh` nếu thay đổi, nếu không gửi chú thích heartbeat. Tối đa 60 khung, không gửi hồ sơ. Trang phiếu vẫn tải lại mỗi 5 giây khi đang theo dõi và tải sớm khi nhận `refresh`.
- [Tải phòng](backend/rooms_api.py): `GET /rooms/stream?service=general` trả snapshot JSON khoảng 5 giây/lần, tối đa 120 khung kể cả khi `frames=0`. Khi mất luồng, lấy lại `GET /rooms/snapshot?service=general`.
- `GET /rooms/my-transfers` là truy vấn định kỳ riêng, không phải SSE. Không suy ra việc đổi phòng chỉ từ tín hiệu `refresh`.

### 8.3. Xử lý ghi đồng thời và lỗi

- **Phân phòng:** lấy `room_version` từ snapshot mới nhất. Gửi `patient_id`, `room_id`, `expected_room_version` và `idempotency_key`. Dùng lại cùng khóa nếu gửi lại **cùng một thao tác** do mất phản hồi.
- **Chuyển phòng:** gửi `patient_id`, `to_room_id`, `expected_from_version` và `expected_to_version`. API còn nhận `reason` và `idempotency_key`. Khi có xung đột, đọc lại cả hai phòng trước khi quyết định.

| HTTP | Cần kiểm tra | Xử lý ở giao diện |
|---|---|---|
| `401` | Thiếu phiên, phiên hết hạn, token không hợp lệ | Xác thực lại đúng cổng và đúng tài khoản |
| `403` | Sai quyền, khoa, ca hoặc chủ phiếu | Làm mới quyền và kiểm tra phạm vi, không tự đăng xuất vì lỗi chính sách V2 |
| `404` | ID hoặc tài nguyên không tồn tại | Đối chiếu ID lượt với URL, không lấy số thứ tự thay ID |
| `409` | Trùng lượt, khoa/phòng bận, sai phiên bản hoặc còn chỉ định chờ | Đọc `detail`, mở phiếu cũ nếu trùng hoặc tải lại trạng thái trước khi thao tác |
| `422` | Dữ liệu không đúng schema | Xem vị trí trường lỗi trong `detail`, sửa biểu mẫu |
| `429` | Quá giới hạn yêu cầu | Dừng gửi lặp, đợi hết khoảng giới hạn |
| `503` hoặc lỗi mạng | Dịch vụ chưa sẵn sàng hoặc không kết nối được | Kiểm tra `/health`, đối chiếu lần cập nhật cuối và thử lại |

<a id="du-lieu-mau"></a>

## 9. Dữ liệu mẫu và báo cáo lịch sử

**Không cần nhập CSV để thực hành theo mục 7.** Nếu muốn xem lịch sử ở `/admin`, dừng API cục bộ và dùng một DB demo riêng có thể xóa bỏ. Từ thư mục gốc, với môi trường Python ở mục 6:

```bash
cd backend
source .venv/bin/activate
export APP_ENV=development
export DATABASE_URL=sqlite:///./queueless-demo.db
python import_demo_data.py --no-live-queue
```

Khởi động lại API với cùng `DATABASE_URL`, đăng nhập quản trị viên, xem phần lịch sử và so sánh với `GET /demo/overview`. [Ảnh minh họa trên trang quản trị](demo-dataset-admin-verified.png).

**Kết quả nhập thử từ [bốn tệp CSV](backend/demo_data) trên SQLite riêng:**

| Nguồn | Dòng đầu vào | Dòng nhận | Đích và cách hiểu |
|---|---:|---:|---|
| `patients.csv` | 1.000 | 1.000 | `demo_visits`: lượt lịch sử, không phải số đang chờ |
| `services_weekly.csv` | 208 | 208 | `demo_service_weekly`: 4 dịch vụ × 52 tuần |
| `staff.csv` | 110 | 110 | `demo_staff`: 18 bác sĩ, 69 điều dưỡng, 23 trợ lý điều dưỡng |
| `staff_schedule.csv` | 6.552 | 5.720 | `demo_staff_shifts`: 832 dòng bị loại vì 16 tên không khớp danh mục |

Có 77 dòng lệch vai trò hoặc dịch vụ. Công cụ dùng thông tin nhân sự từ `staff.csv` khi ghép theo tên, không trừ 77 dòng lần nữa. Tùy chọn `--no-live-queue` không tạo lượt chờ mới nhưng vẫn có thể thêm khoa và bác sĩ. Lần thử trên DB riêng tạo 4 khoa, 18 bác sĩ và 0 lượt chờ.

Nếu bỏ `--no-live-queue`, công cụ còn tạo mặc định 6 lượt cho mỗi dịch vụ, có thể điều chỉnh bằng `--live-per-service N`. Không dùng tùy chọn đặt lại dữ liệu trên DB cần giữ. Không bỏ qua cơ chế chặn nhập vào môi trường production hoặc tệp vận hành `queueless.db`.

<a id="kiem-thu"></a>

## 10. Kiểm thử và tiêu chí nghiệm thu

### 10.1. Lệnh kiểm tra

Chạy từng khối từ thư mục gốc sau khi cài đặt theo mục 6. [Bộ test API](backend/tests) dùng [cấu hình SQLite tạm](backend/tests/conftest.py), không cần khởi động Uvicorn thủ công.

```bash
cd backend
source .venv/bin/activate
python -m pip install -r requirements-dev.txt
APP_ENV=test QL_OPERATIONS_V2=0 python -m pytest tests -q
```

PyYAML đã có trong [requirements-dev.txt](backend/requirements-dev.txt). Dùng bản sao không chứa bí mật hoặc cấu hình nhà cung cấp thật.

[Bộ kiểm thử PostgreSQL](backend/tests_pg/README.md) chạy riêng, có thao tác xóa và tạo lại cấu trúc dữ liệu. Chỉ đặt `QL_TEST_POSTGRES_URL` trỏ tới một DB thử nghiệm có thể hủy, không trỏ tới DB dùng chung hoặc production.

```bash
cd frontend
./node_modules/.bin/tsc --noEmit
./node_modules/.bin/eslint app components lib
npm run build
```

Xem thêm [kiểm thử trình duyệt](tests), [workflow CI](.github/workflows/ci.yml) và [tài liệu CI/CD](docs/ci-cd/README.md). Workflow CI khai báo sự kiện pull request hướng tới `main`, push vào `main` và chạy thủ công. Không coi việc đẩy nhánh tính năng là bằng chứng CI đã chạy.

### 10.2. Nghiệm thu theo hành vi

| Thử nghiệm | Cách kiểm tra | Điều kiện đạt |
|---|---|---|
| Tự phục vụ | Làm kịch bản A trên DB mới, gửi cùng yêu cầu đăng ký hai lần trước khi gọi | Lần đầu `201`, lần sau `409`; chỉ một lượt và lượt đó đi qua `waiting → called → consulting → completed` |
| Gia đình và QR | Thêm người thứ hai, thử trùng tên và quét lại mã đã hết hạn | Có hai ID riêng, trùng tên trả `409`, mã hết hạn không hợp lệ |
| Sau khám | Thử UC11–UC13 với hai thành viên, một lượt chỉ nhắc tái khám | Nhà thuốc chỉ thấy lượt hoàn tất có đơn chờ. Mã sai hoặc cấp lần hai trả `409`. Kiểm tra tệp ICS riêng tư không chứa thông tin nhận diện hay mã đơn và không tạo lượt. |
| Chuyển lượt | Thử UC06 và UC10 trên hai lượt đang khám, gửi lại yêu cầu cũ | Giữ ID, trả kết quả giữ số gốc, chuyển khoa cấp số theo đích, yêu cầu cũ trả `409` |
| Phân phòng | Làm kịch bản B, thử trước và sau khi nhận ca | Phòng chưa đủ điều kiện không được gợi ý. Sau khi phân và khám xong, hành trình vẫn truy được |
| Xung đột | Hai phiên cùng đọc một phiên bản phòng, phiên thứ nhất thay đổi hàng, phiên thứ hai dùng phiên bản cũ | Từ chối thao tác cũ, không gán một người cho hai phòng cùng lúc |
| Giới hạn quyền | Đăng nhập `hospital`, thử gọi lượt; dùng phiên người bệnh khác để đọc phiếu | Không cho thao tác trái quyền, không lộ nội dung phiếu |
| Phục hồi | Sau khi `/opds` đã hiển thị dữ liệu, ngắt API, chờ lần tải kế rồi bật lại | Có cảnh báo dữ liệu cũ, có thể làm mới; lần tải đầu lỗi phải có cách thử lại |
| Bản đồ | Tìm P203, đổi vùng, chọn phòng, thu phóng trên desktop và điện thoại | Đúng phòng, có chỉ đường, không tràn trang; có thể dùng bản 2D thay cho 3D |
| V2 | Hai nhân viên tranh nhận ca, bàn giao khi còn lượt, thử thao tác sai khoa | Chỉ đúng người được nhận, không nhận mới khi chờ bàn giao, không mất lượt cũ |
| ICT | Tạo dữ liệu thử ngay trước và tại 17:00 UTC | Hai ngày bệnh viện khác nhau, CSV dùng `registered_at_ict` |
| SSE | Thay đổi trạng thái rồi ngắt stream nhưng giữ API | Phiếu tải lại khi có `refresh` và vẫn cập nhật qua polling khi mất stream |

<a id="van-hanh"></a>

## 11. Triển khai và vận hành

### 11.1. Frontend tĩnh và API riêng

[render.yaml](render.yaml) mô tả PostgreSQL 16, dịch vụ API Python và một dịch vụ web Node.js. Blueprint chạy 2 worker Uvicorn, mỗi worker có pool 3 kết nối và tối đa 2 kết nối bổ sung (tổng tối đa 10 mỗi instance). Đây là cấu hình trong repo, không xác nhận trạng thái hệ thống đang chạy. Blueprint chưa tự cấp MFA hoặc bật V2. Khi dùng Cloudflare Pages thay cho dịch vụ web Node.js, xuất tĩnh giao diện và chỉ định URL API ngay lúc build:

```bash
cd frontend
npm ci
STATIC_EXPORT=true \
NEXT_PUBLIC_API_URL=https://queueless-api-tpwt.onrender.com \
NEXT_PUBLIC_SITE_URL=https://queueless-hospital.pages.dev \
npm run build
```

1. Kiểm tra thư mục `frontend/out/`. Đưa **nội dung bản xuất** lên dự án Pages `queueless-hospital`, không tải mã nguồn, `.env` hay DB lên Pages. Các biến `NEXT_PUBLIC_*` được đưa vào mã trình duyệt, không dùng để lưu bí mật.
2. Giữ [quy tắc chuyển tiếp](frontend/public/_redirects) `/queue/* /queue/active 200`. Khi mở trực tiếp `/queue/42`, Pages phục vụ trang tĩnh chung còn client đọc ID số từ URL. Kiểm tra cả thao tác tải lại tab, không chỉ điều hướng từ trang đăng ký.
3. Cập nhật `FRONTEND_ORIGINS` phía API để cho phép đúng nguồn của giao diện, gồm `https://queueless-hospital.pages.dev` nếu dùng địa chỉ trên. Tách nhiều nguồn bằng dấu phẩy. Kiểm tra từ trình duyệt, không chỉ bằng curl.
4. Xác minh trang chủ, `/opds`, một phiếu hợp lệ và đường dẫn không tồn tại. Địa chỉ trong lệnh build là đích cấu hình, không đảm bảo truy cập công khai. Nếu Pages chuyển hướng `302` tới Cloudflare Access thì cần quyền truy cập theo chính sách của chủ dự án.

### 11.2. Cấu hình và giới hạn bảo mật

| Thiết lập | Yêu cầu vận hành |
|---|---|
| `APP_ENV=production`, `DATABASE_URL` | Dùng PostgreSQL, sao lưu và kiểm tra khôi phục trước thay đổi schema. API ẩn `/docs` và `/openapi.json` ở chế độ này. |
| `AUTH_SECRET`, `ADMIN_PIN`, `HOSPITAL_PIN`, `STAFF_PIN` | Dùng khóa ký ngẫu nhiên dài, tối thiểu 16 ký tự, và PIN riêng khác giá trị mẫu. Quản lý bằng kho bí mật của môi trường triển khai. |
| `OTP_DEBUG=false` | Không trả mã thử. Cấu hình nhà cung cấp theo vùng (SMS, WhatsApp, Firebase hoặc email tùy cấu hình), kiểm tra `/auth/otp-options` và thử nhận mã trước khi mở đăng ký. |
| `OTP_REQUEST_IP_LIMIT`, `OTP_VERIFY_IP_LIMIT` | Mặc định tối đa 10 yêu cầu gửi và 30 lần xác minh theo IP trong 600 giây. Với PostgreSQL, thử thách OTP người bệnh và giới hạn IP dùng [kho chung](backend/pg_otp.py). SQLite dùng bộ nhớ tiến trình, chỉ chạy một worker. |
| `STAFF_MFA_STORE` | Production bắt buộc MFA. Với `env`, cấp `STAFF_MFA_JSON` chứa cấu hình riêng cho từng mã. Với `database`, cấp `STAFF_MFA_KEY` đồng nhất và đăng ký từng tài khoản. Thiếu cấu hình hợp lệ có thể trả `503` dù PIN đúng. |
| `TRUST_PROXY_HEADERS` | Để `false` khi chạy trực tiếp. Chỉ bật khi proxy tin cậy kiểm soát tiêu đề chuyển tiếp IP. |
| `PATIENT_RETENTION_DAYS` | Mặc định 90 ngày. Đối chiếu yêu cầu lưu trữ của đơn vị trước khi sử dụng. |

Không đưa `.env`, JWT, OTP, PIN thật, số điện thoại, dữ liệu khám hoặc CSV xuất từ hệ thống thật vào Git, ảnh chụp hay nhật ký công khai. Cần rà soát quyền, nhật ký truy cập, lưu trữ dữ liệu và quy trình nghiệp vụ trước khi áp dụng ngoài môi trường thử nghiệm.

### 11.3. Chuyển phiên bản và giờ bệnh viện

1. Dừng ghi, sao lưu nhất quán và thử khôi phục sang DB độc lập. Không dùng chung DB với schema quyền PR #11. Với DB cũ UTC+05:30, theo [quy trình ICT](docs/ICT-CUTOVER.md) trên **bản sao** trước. Từ `backend/`, cấp `QL_PREFLIGHT_URL` cho `python ict_preflight.py` và `QL_MIGRATION_URL` cho `python migrate_ict.py` (mặc định rollback). Rà soát trùng số, lịch hẹn và ca qua ngày. Không tự đánh lại số.
2. Đồng bộ API, frontend và CSV. Mốc thời gian lưu UTC, ngày bệnh viện tính theo ICT. Kiểm tra lại số lượng sau chuyển đổi và chạy thử lại để xác nhận `changed=0`. Không cộng thêm 7 giờ cho dữ liệu đã hiển thị ICT.
3. Chuẩn bị nhân sự với `prepare` trên mọi worker. Chỉ bật `1` sau khi kiểm thử phân quyền, ca và MFA trên staging. Kiểm tra `/ready` và `/operations/me`. Quay về legacy có thể mở rộng quyền, không coi đây là cách xử lý lỗi đăng nhập.
4. Với proxy SSE, giữ HTTP/1.1, tắt buffering, nén và cache trên hai luồng. Không ghi tiêu đề Authorization vào log. [Cấu hình Nginx thử nghiệm](tests/queue-nginx.conf) không thay thế TLS cho dịch vụ công khai.

### 11.4. Xử lý sự cố

| Hiện tượng | Cách kiểm tra và khắc phục |
|---|---|
| Trang mở được nhưng không có danh sách khoa | Kiểm tra `/health` rồi `/opds` trên máy chủ API. Nếu API phản hồi nhưng trình duyệt chặn, kiểm tra CORS. Nếu URL API đã đổi, build lại frontend. |
| Không thấy mã OTP khi chạy local | Xác nhận terminal khởi chạy Uvicorn đã đặt `APP_ENV=development` và `OTP_DEBUG=true`, rồi khởi động lại. Không bật debug trên dịch vụ công khai. |
| Đăng nhập bằng PIN thất bại | Kiểm tra đúng cổng, mã nhân viên và DB đã dùng. PIN trong DB cũ không được ghi đè lúc khởi động. |
| Quầy không thấy phòng phù hợp | Kiểm tra mã dịch vụ, phòng đang hoạt động, khoảng thời gian ca, đã nhận ca và cờ cho phép nhận lượt. Tải lại snapshot nếu vừa thay đổi ca. |
| Không thể hoàn tất lượt ở phòng | Kiểm tra trạng thái hiện tại, phòng đang giữ phân công và các bước chỉ định còn `pending`. |
| Không thấy biểu đồ lịch sử sau khi nhập | So sánh `DATABASE_URL` của lệnh nhập và của API; với SQLite, kiểm tra cả thư mục chạy lệnh. |
| 3D không hiển thị | Kiểm tra hỗ trợ WebGL của trình duyệt hoặc dùng `/clinic-2d/classic`. |

**Tài liệu liên quan:** [Đề cương học thuật](PROJECT_SYNOPSIS.md) trình bày bối cảnh và phương pháp. Khi có khác biệt, đối chiếu với mã nguồn của phiên bản đang chạy.

**Giấy phép:** Dự án sử dụng giấy phép MIT. Tài sản Kenney có thông tin CC0 riêng: [nội thất](frontend/public/clinic3d/models/kenney-furniture/CC0-LICENSE.txt) và [thiên nhiên](frontend/public/clinic3d/models/kenney-nature/CC0-LICENSE.txt).
