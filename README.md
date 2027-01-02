# QueueLess | Quản lý hàng đợi và điều phối khám ngoại trú

**QueueLess** giúp người bệnh xem tình hình từng khoa, lấy số và theo dõi lượt khám. Nhân viên có thể gọi theo khoa hoặc phân người bệnh vào từng phòng đang có ca trực. Quản lý bệnh viện cấu hình khoa, bác sĩ, lịch khám; quản trị viên theo dõi tải và xuất báo cáo.

**Muốn chạy thử?** Xem [cài đặt](#cai-dat), sau đó làm theo [kịch bản lấy số và gọi khám](#huong-dan). Muốn trình bày đồ án, bắt đầu từ [kiến trúc](#kien-truc), [ca sử dụng](#use-case) và [sơ đồ dữ liệu](#du-lieu). Xem [đặc tả UC01–UC13](docs/USE-CASES.md) để tra điều kiện và luồng ngoại lệ.

> **Phạm vi bản mẫu:** Chỉ dùng dữ liệu giả khi trình diễn. Số phút chờ là ước tính theo quy tắc, không phải giờ hẹn hay kết luận y khoa. Danh mục bản đồ minh họa không phải bảng điều phối trực tiếp. Kênh OTP phụ thuộc cấu hình triển khai.

| Mục lục | Nội dung |
|---|---|
| [1. Bài toán](#bai-toan) | Mục tiêu, thuật ngữ và ranh giới hệ thống |
| [2. Kiến trúc](#kien-truc) | Các tầng, luồng dữ liệu, cập nhật trạng thái |
| [3. Phân rã chức năng](#phan-ra) | Trách nhiệm từng module, màn hình và mã nguồn |
| [4. Tác nhân và ca sử dụng](#use-case) | Phân quyền, điều kiện, kết quả và trạng thái |
| [5. Cơ sở dữ liệu](#du-lieu) | ERD, từ điển 22 bảng, khóa và vòng đời dữ liệu |
| [6. Cài đặt](#cai-dat) | Khởi chạy local, cấu hình, tài khoản mẫu |
| [7. Hướng dẫn sử dụng](#huong-dan) | Hai kịch bản xuyên suốt, quản lý và bản đồ |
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

**Ví dụ:** URL `/queue/42` mở lượt có `patients.id = 42`. Phiếu có thể mang số `#7` ở khoa Nội tổng quát nhưng đang đứng thứ 3 vì còn 2 lượt chờ trước. Nếu lượt này được phân vào P901, P901 là mã phòng chứ không phải mã phiếu. JWT dùng đăng nhập cũng không phải số thứ tự.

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
| Người bệnh (`patient`) | Đăng nhập qua kênh đã cấu hình, truy cập lượt thuộc số đã xác minh, tự đăng ký và hủy khi trạng thái cho phép. |
| Nhân viên (`staff`) | `intake` tiếp nhận, `dispatch` điều phối, `queue` gọi, `priority` ưu tiên, `doctor` khám và kết thúc, `clinical` trả kết quả, `pharmacy` cấp thuốc, `shift` nhận ca và báo hiệu. |
| Quản lý bệnh viện (`hospital`) | Quản lý danh mục, hồ sơ nhân viên, phòng và ca trong phạm vi; không gọi hoặc hoàn tất thay bác sĩ. |
| Quản trị viên (`admin`) | Tài khoản, quyền vào phòng 3D, phân tích và nhật ký. Tạo ca khẩn qua `/operations/exception` có lưu vết. Thẻ 3D không cấp quyền khám. |

**Chế độ cũ:** `0` dùng quyền theo vai trò; `prepare` cho phép ghi phân công nhưng chưa cưỡng chế V2. Xem mục 7.3 và [operations.py](backend/operations.py). Với V2, UI đọc `/operations/me`, API kiểm tra lại từng thao tác. `403` cần kiểm tra quyền, `409` cần tải lại dữ liệu trước khi xác nhận. Ba vai trò nội bộ bắt đầu bằng `POST /auth/staff-login`; nếu có thử thách MFA, phải xác minh tiếp.
Xem [xác thực và phân quyền](backend/auth.py), [hàng đợi theo khoa](backend/main.py) và [điều phối theo phòng](backend/rooms_api.py).

### 4.2. Phiếu khám và bản ghi phân phòng

- **Phiếu khám** đại diện cho một lượt khám (`patient_id`). Số thứ tự (`token_number`) bắt đầu từ 1, tăng theo khoa và ngày bệnh viện.
- **Phân phòng** tạo một bản ghi phân công (`assignment_id`) liên kết lượt khám với phòng và ca. Phân phòng không cấp thêm số thứ tự.
- Tự đăng ký qua `POST /patients` đưa lượt khám thẳng vào hàng đợi khoa (`waiting`), không tự tạo bản ghi phân phòng. Quầy vẫn thấy lượt `waiting` hôm nay chưa có phân công nếu thuộc phạm vi và không bị giữ để làm xét nghiệm.
- Tiếp nhận qua `POST /rooms/visits` cấp số ngay nhưng lượt khám còn chờ phân phòng (`awaiting_assignment`).
- Chuyển phòng đóng phân công cũ và tạo phân công mới. Người bệnh giữ nguyên `patient_id` và `token_number`.
- Chuyển **chuyên khoa** giữ `patient_id` nhưng cấp số theo khoa đích. Đi xét nghiệm giữ cả ID và số, không phải chuyển phòng chờ.

### 4.3. Ca sử dụng điều phối và hành trình khám

[Đặc tả UC01–UC13](docs/USE-CASES.md) trình bày các luồng chính và ngoại lệ. Bảng dưới dùng quyền V2 ở trên. Xem mục 7 nếu chạy thử legacy.

| Mã | Tác vụ | Điều kiện trước | Kết quả |
|---|---|---|---|
| UC01 | Tiếp nhận tại quầy | Nhân viên có `intake` chọn dịch vụ, xác nhận nếu thêm người thân; cần thêm `priority` để đặt ưu tiên khác `regular`. | `POST /rooms/visits` cấp số ở trạng thái `awaiting_assignment`. |
| UC02 | Đề xuất và phân phòng | Phiếu trong `/rooms/awaiting`, không phải lượt đang đi xét nghiệm, phòng đủ điều kiện và phiên bản còn khớp. | `POST /rooms/assignments` tạo phân công đang hiệu lực và đưa phiếu vào hàng chờ của phòng. |
| UC03 | Đánh giá ưu tiên, gọi và khám | Phiếu đang chờ có phân công hiệu lực, phòng chưa giữ lượt khác. | `POST /rooms/visits/{patient_id}/events` ghi nhận gọi, khám và kết thúc lượt. Phải xử lý hết chỉ định chờ trước khi hoàn tất. |
| UC04 | Chuyển phòng | Phiếu còn `waiting`, phòng đích khác phòng hiện tại và nhận được dịch vụ. | `POST /rooms/assignments/transfer` chuyển phiếu sang hàng chờ đích, giữ số và đóng phân công nguồn. Quầy chủ động phát loa sau khi xác minh lại. |
| UC05 | Lập và nhận ca | Quản lý lập ca đích danh qua `POST /rooms/shifts`, thời gian hợp lệ và không chồng ca cùng phòng. | `POST /rooms/shifts/{shift_id}/check-in` ghi nhận nhân viên đã có mặt. |
| UC06 | Chỉ định và xét nghiệm | `doctor` chỉ định, `clinical` trả kết quả. `/care` yêu cầu đang khám hôm nay và không còn bước chờ. | Gửi tới `p202`, `p205` hoặc `p304` đóng phân công hiện tại nếu có. Lượt ở `awaiting_assignment` với `visit_step=care_pending`, không vào danh sách phân phòng. Nếu còn chỉ định thì tiếp tục giữ; sau kết quả cuối, về `waiting` ở khoa cũ, không tự lấy lại phòng. |
| UC07 | Hành trình gia đình và QR | Người bệnh chọn lượt thuộc số đã xác minh. Nhân viên xác minh QR trong phạm vi được cấp. | `/journey?visit={id}` hiển thị lịch sử. `GET /rooms/my-transfers` báo đổi phòng cho cả gia đình. QR người bệnh chỉ cấp cho lượt còn hoạt động hôm nay, có hạn 120 giây. |
| UC08 | Theo dõi tải phòng | Người xem có vai trò `staff`, `hospital` hoặc `admin`. | `GET /rooms/snapshot` trả về tải và thời gian chờ ước tính, `/rooms/stream` cung cấp cập nhật trực tiếp. Khi quá tải, nhân viên điều phối tại `/reception` xem gợi ý ở `/rooms/transfer-suggestions` rồi xác nhận theo UC04. |
| UC09 | Khai báo phòng và xem quyền | Quản lý cung cấp thông tin phòng hợp lệ. | `POST /rooms` tạo phòng và dịch vụ. Cần lập và nhận ca trước khi phân lượt. Xem khả năng thao tác tại `/rooms/permission-matrix`. |
| UC10 | Chuyển chuyên khoa khi đang khám | `staff` chọn khoa khác đang hoạt động cho lượt `consulting` hôm nay, không còn chỉ định chờ. | `POST /care/{patient_id}/send` đóng phân công nếu có, ghi lịch sử và đưa cùng lượt vào `waiting` với số của khoa đích. Không dùng thao tác trả kết quả. |
| UC11 | Lập kế hoạch sau khám | `staff` trên `/doctor`, lượt đang khám hôm nay, không còn bước chờ, chưa có kế hoạch. | `POST /aftercare/visits/{patient_id}` lưu mã tham chiếu đơn đã ký ở hệ thống ngoài và/hoặc ngày, khoa tái khám. Nhập chi tiết từng thuốc theo đơn đã ký. Kết thúc khám là thao tác riêng. |
| UC12 | Nhà thuốc | `staff` đối chiếu người và đơn ngoài cho lượt đã hoàn tất. | `GET /aftercare/pharmacy` liệt kê đơn chờ. Nhập lại đúng mã khi giao thuốc và gửi `POST /aftercare/visits/{patient_id}/dispense` để chuyển `pending` → `dispensed` một lần. |
| UC13 | Đặt lịch tái khám | Người đã xác thực chọn đúng thành viên trong `GET /aftercare/mine`. | Chọn giờ theo khoa, đặt/đổi/hủy chỗ, tải `.ics`. Lễ tân xác nhận đã đến, đăng ký lượt khám mới riêng. |

### 4.4. Ca sử dụng theo khoa và quản lý

| Mã | Tác vụ | Điều kiện trước | Kết quả hoặc ngoại lệ |
|---|---|---|---|
| K01 | Tự đăng ký | Số điện thoại khớp phiên người bệnh, khoa nhận đăng ký. | Nhận số mức thường. Sai số trả `403`, xung đột gia đình trả `409` (không phải lúc nào cũng có `detail.patient_id`). |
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
        D->>A: Gọi rồi bắt đầu khám
        opt Có xét nghiệm
            D->>A: Tạo chỉ định và nhả phòng
            loop Từng bước trong chuỗi
                L->>A: Trả kết quả đúng bước
            end
            Q->>A: Phân lại nếu tiếp tục khám theo phòng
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

Từ điển dưới đây thống kê 34 bảng được khai báo trong mã Python, không phải kết quả truy vấn một DB đang chạy. Mỗi hàng trong `patients` đại diện cho **một lượt khám**, không phải hồ sơ bệnh nhân dùng chung cho nhiều lần khám. Khi chuyển phòng, lượt khám giữ nguyên số thứ tự và có thêm bản ghi phân phòng.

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

### 6.3. Tài khoản và phiên đăng nhập

| Cổng | Đường dẫn | Dữ liệu thử trên DB phát triển mới | Sau khi đăng nhập |
|---|---|---|---|
| Người bệnh | `/login/patient` hoặc `/verify` | Chọn Ấn Độ (+91), số giả 10 chữ số, ví dụ `0000000000`; dùng mã 6 chữ số từ trường `dev_code` trong phản hồi yêu cầu OTP | Đăng ký hoặc mở lại phiếu |
| Nhân viên | `/login/staff` | `DR-101`, PIN `123456` | `/doctor` |
| Quản lý bệnh viện | `/login/hospital` | `HOSP-001`, PIN `123456` | `/hospital` |
| Quản trị viên | `/login/admin` | `ADM-001`, PIN `123456` | `/admin` |

**PIN mẫu không phải OTP.** OTP được tạo theo yêu cầu, có hiệu lực 5 phút, tối đa 5 lần thử; phải chờ 30 giây để gửi lại. API còn giới hạn theo IP. Người dùng nội bộ phải vào đúng cổng; ở legacy, một phiên `admin` có thể mở các màn hình được cấp quyền mà không cần đăng nhập lại bằng cổng khác.

**Số điện thoại:** API giữ 10 chữ số của Ấn Độ (có hoặc không có `+91`). Số di động Việt Nam gửi dạng `+84` bỏ số 0 đầu, ví dụ `+84900000000`. Không gửi 10 chữ số nội địa Việt Nam trực tiếp vì API sẽ hiểu là số Ấn Độ. Xem [quy tắc từng vùng](backend/phone_numbers.py).

Các mã trên chỉ là mặc định khi chưa đặt biến `*_CODE`/`*_PIN` khác. Backend chỉ tạo tài khoản khi mã nhân viên chưa tồn tại. Đổi PIN trong biến môi trường rồi khởi động lại không thay PIN của bản ghi đã có.

<a id="huong-dan"></a>

## 7. Hướng dẫn sử dụng theo vai trò

**Hai kịch bản dùng legacy (`QL_OPERATIONS_V2=0`), không cấu hình MFA ở local.** Với V2, thay người thực hiện theo mục 7.3. “Hôm nay” bắt đầu lúc 00:00 ICT (UTC+07:00), tức 17:00 UTC ngày trước, không theo múi giờ máy khách.

Dùng hai hồ sơ trình duyệt khác nhau để mô phỏng nhiều nhân viên. Các tab trong cùng hồ sơ chia sẻ phiên cổng nội bộ. Tên nút trong hướng dẫn theo giao diện tiếng Anh. Đường dẫn bắt đầu bằng `/` trong phần này là đường dẫn **web**, không phải địa chỉ API.

### 7.1. Kịch bản A: người bệnh tự lấy số, bác sĩ gọi theo khoa

| Bước | Ai và ở đâu | Thao tác | Kết quả cần thấy |
|---|---|---|---|
| 1 | Người bệnh, `/opds` | Xem **General Medicine**, giờ khám, số đang phục vụ và số người chờ | Dữ liệu tổng hợp, không có tên hay triệu chứng người bệnh |
| 2 | Người bệnh, `/` | Chọn **Get my token**, chọn +91, nhập `0000000000`, yêu cầu và nhập OTP thử nghiệm | Lần đầu chuyển sang `/register`; đã có lượt đang hoạt động thì chọn lượt cần xem |
| 3 | Người bệnh, `/register` | Nhập tên giả, tuổi 30, chọn **General Medicine**, bấm **Get My Token** | Mở `/queue/{id}`, trạng thái `waiting`. Ghi lại ID trên URL và số thứ tự trên phiếu |
| 4 | Nhân viên, `/doctor` | Chọn đúng khoa rồi bấm **Call Next Patient** | Nếu không có lượt ưu tiên hơn, phiếu vừa tạo chuyển thành `called` |
| 5 | Nhân viên, `/doctor` | Khi người bệnh vào phòng, chọn **Start Consultation**, sau đó **Complete Consultation & Free Room** | `consulting` → `completed`, có thể gọi lượt tiếp theo |
| 6 | Người bệnh, `/check-token` | Nhập lại số điện thoại; xác thực OTP nếu trình duyệt chưa có phiên hợp lệ | Mở lại thông tin lượt khám, ưu tiên lượt còn hoạt động trong ngày |

- **Muốn in hoặc hủy:** mở trang phiếu. Với lượt còn đủ điều kiện, chọn **Cancel token**, đọc hộp xác nhận. **Keep waiting** hoặc `Esc` đóng hộp và không hủy lượt.
- **Không có mặt khi được gọi:** nhân viên có thể chọn **Skip Patient (No Show)**. Khi người bệnh quay lại, chọn **Requeue** nếu quy tắc ở mục 4 cho phép.
- **Mất mạng:** nếu thấy **Older data**, xem thời điểm cập nhật cuối rồi chọn **Refresh now**. Khi chưa nhận được dữ liệu nào, chọn **Retry**. Không suy diễn lỗi kết nối thành hàng chờ trống.

### 7.2. Kịch bản B: tiếp nhận tại quầy, phân phòng và theo dõi hành trình

Kịch bản này bắt đầu bằng **một lượt mới tại quầy**. Không tạo lại lượt A để đưa vào phòng. Dùng `general` ở tất cả các bước và một số điện thoại giả khác.

1. **Quản trị viên**, sau khi đăng nhập, mở `/admin/rooms`. Nhập mã phòng chưa tồn tại, ví dụ `P901`, tên phòng, dịch vụ General Medicine và 8 phút/lượt. Chọn **Create room**.
2. Chọn P901, nhập người trực, đặt giờ mở trước hiện tại và giờ đóng sau hiện tại. Bật nhận lượt mới, bấm **Open shift**, sau đó **Check in latest shift** ngay trong màn hình này. Một phòng chỉ được khai báo nhưng chưa có ca hợp lệ thì chưa thể nhận người bệnh.
3. **Nhân viên**, mở `/reception`. Nhập tên giả, tuổi 24, chọn +91, số `0000000001`, dịch vụ và mức ưu tiên. Chọn **Issue token**. Lượt mới xuất hiện ở danh sách chờ phân phòng.
4. Chọn lượt vừa tạo, kiểm tra số chờ và thời gian ước tính, chọn **Send here** tại P901. Quan sát `/reception/twin` để xem tải phòng thay đổi.
5. **Thử chuyển phòng (UC08 → UC04):** tạo thêm P902 cùng dịch vụ và ca hợp lệ. Khi phòng quá tải, dùng gợi ý tại `/reception` để lọc phòng nguồn và điền phòng đích. Chọn đúng lượt `waiting`, so sánh thời gian chờ và chọn lý do: quá tải (`overload`), đóng phòng (`closed`), người bệnh yêu cầu (`request`) hoặc khác (`other`). Chỉ chuyển khi quầy xác nhận.
   - Trên phiếu chuyển, bấm **Phát loa** để kiểm tra lại số, trạng thái chờ và phân công đích. Nếu không xác minh được thì dừng. Nếu hợp lệ, `SpeechSynthesis` chỉ đọc số thứ tự, phòng cũ và phòng mới. Nếu trình duyệt không phát được, nhân viên đọc câu hiển thị.
6. **Bác sĩ**, mở `/doctor/room`, chọn phòng đang giữ lượt. Bấm **Call Now** → **Start consultation**. Nếu tạo chỉ định tại phòng (UC06A), đánh dấu từng bước đã thực hiện trước khi chọn **Complete & free room**.
7. **Nhân viên hoặc người bệnh có phiên phù hợp** mở `/journey`, nhập **ID lượt khám**. Có thể dùng `/journey?visit=42` nếu ID thật là 42. Kiểm tra lịch sử các lần phân công, chuyển phòng và sự kiện; không nhập số thứ tự thay cho ID.

**Thử các nhánh khác trên lượt mới:**

Chỉ dùng số chung khi có sự đồng ý: người xác minh được số có thể quản lý mọi phiếu gắn với số đó. [Hướng dẫn vé gia đình và bàn giao](docs/family-handoffs.md) giải thích giới hạn này. Quét QR chỉ xác minh phiếu, không đổi trạng thái.

- **Gia đình và QR (UC07):** từ phiếu, thêm người thân có tên khác. Chọn đúng người trên `/queue/{id}`, đưa QR cho nhân viên quét tại `/reception`. Khi mã hết hạn, dùng mã mới. Một số có tối đa 5 lượt hoạt động trong ngày, tính cả lượt tại quầy. Tên được chuẩn hóa khoảng trắng, Unicode và chữ hoa/thường.
- **Cảnh báo đổi phòng (UC07):** khi thẻ trình duyệt đang hiển thị, kiểm tra `/rooms/my-transfers` mỗi 6 giây cho mọi lượt hôm nay cùng số đã xác thực, còn `waiting` hoặc `called` và có phân công mới hiệu lực. Đóng thông báo chỉ ẩn lần chuyển đó trong thẻ hiện tại. Có thể mở đường đi trên bản đồ 3D nếu có phòng đích.
- **Xét nghiệm (UC06B):** tại `/doctor`, dùng tài khoản `staff`, bắt đầu khám như kịch bản A. Thay vì hoàn tất, gửi đến P202. Kiểm tra danh sách chờ kết quả, xác nhận trả kết quả, rồi gọi lại ở khoa ban đầu. Hệ thống ghi nhận việc trả, không lưu kết quả xét nghiệm. Luồng này độc lập với bước chỉ định tại `/doctor/room`.
- **Chuyển khoa (UC10):** khi đang khám tại `general`, chọn một chuyên khoa đang mở, chẳng hạn `cardiology`, rồi xác nhận. Mở hàng đợi khoa đích và đối chiếu ID trên phiếu. Số được cấp theo hàng mới nên có thể trùng giá trị số cũ.

**Sau khám (UC11–UC13):** khi lượt còn `consulting`, bác sĩ lập kế hoạch với mã đơn ngoài hoặc thông tin tái khám, sau đó hoàn tất khám. Nhà thuốc đối chiếu đúng mã đơn chờ trước khi xác nhận cấp. Gia đình chọn đúng lượt đã hoàn tất để xem kế hoạch. Tải lịch ICS chỉ tạo lời nhắc. Muốn giữ chỗ phải chọn giờ còn trống và xác nhận đặt lịch. Đúng ngày hẹn, quầy xác nhận đến theo giờ đã đặt, không tự cấp số mới.

### 7.3. Quản lý bệnh viện và quản trị viên

- **`/hospital`:** chọn **Add department** để tạo khoa hoặc chọn khoa hiện có. Thêm bác sĩ bằng **Add doctor**, khai báo chuyên môn, phòng và giờ khám. Đổi trạng thái sẵn sàng/nghỉ rồi kiểm tra `/opds`. Mã khoa tự tạo không tự động xuất hiện trên mọi biểu mẫu: [schema đăng ký](backend/schemas/patient.py) và danh sách chọn dịch vụ của UI có tập mã riêng.
- **`/admin`:** so sánh số tiếp nhận, đang chờ, đang khám và đã hoàn tất trong ngày. Xem phân bố theo khoa và các cảnh báo quá tải. **Export today (CSV)** xuất danh sách lượt trong ngày, có dữ liệu cá nhân. Khu vực lịch sử dùng nguồn ở [mục 9](#du-lieu-mau).
- **`/admin/rooms`:** chỉ `admin` mở trang này. Ở legacy, quản trị viên tạo phòng và ca, API cho `staff` hoặc `admin` nhận ca. Cả ba vai trò nội bộ có thể mở `/reception/twin`, dữ liệu vẫn chịu kiểm tra quyền phía API.

**[Operations V2](docs/OPERATIONS-V2.md):** kiểm tra `GET /operations/me` sau đăng nhập. Khi `QL_OPERATIONS_V2` trống hoặc bằng `0`, hệ thống dùng quyền legacy. Với `prepare`, quản lý đã có thể **ghi thật** hồ sơ phân công nhưng chưa áp chính sách V2. Với `1`, kiểm tra `enabled`, khoa, chức năng và ca thay vì suy quyền từ tên cổng:

1. `admin` cấp hoặc khóa tài khoản, quản lý thẻ 3D. `hospital` vào `/hospital` gán nhân viên theo ID, khoa, chức năng và hồ sơ bác sĩ tương ứng, tạo phòng và lập ca đích danh. Admin chỉ tạo ca ngoại lệ bằng PIN và lý do qua `POST /operations/exception`.
2. Nhân viên có `shift` xem `GET /rooms/shifts/mine`, kiểm tra `actions.check_in` rồi nhận đúng ca trong khoảng từ giờ mở đến trước giờ đóng. Khi bàn giao, dừng nhận mới cho tới khi người kế nhiệm xác nhận.
3. Phân công `intake` tiếp nhận, `priority` ưu tiên, `dispatch` điều phối, `queue` gọi lượt, `doctor` khám và lập chỉ định, `clinical` thực hiện hoặc trả kết quả, `pharmacy` cấp thuốc. Kiểm tra cả khoa và ca trực khi thao tác tại phòng. Không dùng Admin thay nhân viên.

### 7.4. Tìm đường trên bản đồ 3D và 2D

| Nhu cầu | Cách làm |
|---|---|
| Tìm quầy tiếp nhận | Mở `/clinic-2d`, gõ `P203` rồi nhấn `Enter`. Kiểm tra tên, vị trí, dịch vụ và đường đi trong bảng chi tiết. |
| Xem toàn tầng hoặc đi bộ | Chọn **Overview** hoặc **Walk**; khi vùng bản đồ có tiêu điểm, dùng `1` hoặc `2`. Kéo để xoay, dùng cuộn hoặc nút thu phóng ở chế độ tổng quan. |
| Dùng máy không hỗ trợ WebGL | Mở `/clinic-2d/classic`. Chọn phòng trên SVG hoặc danh sách, phóng to để đọc nhãn. A là điểm xuất phát và B là đích. |
| Theo một lộ trình mẫu | Trên bản đồ 3D, dùng **Walk the journey** hoặc chọn từng chặng. Đây là đường đi minh họa, không phải lịch sử cá nhân trong `/journey`. |

Thẻ vào phòng 3D không cấp quyền đọc hồ sơ hay khám bệnh. Khi có phiên bệnh nhân, chọn đúng lượt để lấy quyền theo phiếu. Trên máy dùng chung, đăng xuất cả hai phiên trước khi bàn giao. Xem [quyền phòng](docs/PORTAL-ACCESS.md).

Cả hai bản đồ dùng [đồ thị hành lang](frontend/lib/clinic2d-data.ts). Thuật toán Dijkstra tìm đường ngắn nhất qua các nút hành lang, trục nối và cửa phòng; điểm xuất phát phụ thuộc khu thường hoặc cấp cứu. Bản 2D vẽ đường động trên lớp SVG riêng để không vẽ lại toàn bộ sơ đồ mỗi khung hình. Bản 3D dựng cảnh theo yêu cầu và dùng chung hình học cho các vật thể lặp lại. **Tạo P901 ở quầy không tự thêm P901 vào danh mục 48 phòng.**

<a id="api"></a>

## 8. API và luồng giao tiếp

Ở môi trường phát triển, [Swagger UI](http://127.0.0.1:8000/docs) cho phép nhập yêu cầu thử. [OpenAPI JSON](http://127.0.0.1:8000/openapi.json) liệt kê đường dẫn của bản đang chạy. Bảng mô tả quyền legacy trừ dòng ghi rõ V2. Khi bật V2, áp dụng phân công ở mục 7.3 thay cho quyền thao tác rộng của legacy. Trong mục này, mọi đường dẫn đều tính từ **gốc API**, không phải máy chủ giao diện.

| Nhóm | Yêu cầu tiêu biểu | Quyền và kết quả |
|---|---|---|
| Sức khỏe dịch vụ | `GET /live`, `GET /health`, `GET /ready` | Kiểm tra tiến trình, kết nối DB và khả năng phục vụ |
| Tra cứu công khai | `GET /opds`, `GET /departments`, `GET /doctors` | Không cần phiên ứng dụng, trả danh mục hoặc tải tổng hợp |
| Xác thực | `POST /auth/request-otp`, `POST /auth/verify-otp`, `POST /auth/staff-login` | Xác minh OTP trả `patient_token`, đăng nhập nội bộ trả `access_token` hoặc `challenge_id` để tiếp tục qua `POST /auth/staff-verify` |
| Phiên | `POST /auth/logout`, `GET /operations/me` | Đăng xuất phiên Bearer hiện tại hoặc đọc quyền nội bộ |
| Email và Firebase | `POST /auth/email/request`, `POST /auth/email/verify`, `POST /auth/email/login/request`, `POST /auth/email/login/verify`, `POST /auth/firebase` | Hai API đầu cần phiên người bệnh để liên kết email. Đăng nhập qua email đã liên kết hoặc xác minh Firebase bằng `phone` và `id_token` |
| Kênh xác minh | `GET /auth/otp-options` | Kiểm tra chế độ thử và các kênh được cấu hình trước khi yêu cầu mã |
| Phiếu cá nhân | `POST /patients`, `GET /patients/{patient_id}`, `GET /patients/{patient_id}/queue-status` | Phiên người bệnh gắn với số điện thoại; chỉ tra cứu phiếu thuộc quyền của mình |
| Gia đình | `GET /patients/mine/active` | Phiên người bệnh trả danh sách lượt đang hoạt động hôm nay của số đã xác minh |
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

Với yêu cầu cần xác thực, gửi `Authorization: Bearer <token>`. Ví dụ dưới đây là thân JSON của `POST /patients` sau khi xác thực thành công đúng số điện thoại. Thay `<token>` bằng `patient_token`, không dùng mã OTP làm token.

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
| `401` | Thiếu phiên, phiên hết hạn, token không hợp lệ | Xác thực lại đúng cổng và đúng số điện thoại |
| `403` | Sai quyền, khoa, ca hoặc chủ phiếu | Làm mới quyền và kiểm tra phạm vi, không tự đăng xuất vì lỗi chính sách V2 |
| `404` | ID hoặc tài nguyên không tồn tại | Đối chiếu ID lượt với URL, không lấy số thứ tự thay ID |
| `409` | Trùng lượt, khoa/phòng bận, sai phiên bản hoặc còn chỉ định chờ | Đọc `detail`, mở phiếu cũ nếu trùng hoặc tải lại trạng thái trước khi thao tác |
| `422` | Dữ liệu không đúng schema | Xem vị trí trường lỗi trong `detail`, sửa biểu mẫu |
| `429` | Quá giới hạn yêu cầu | Dừng gửi lặp, đợi hết khoảng giới hạn |
| `503` hoặc lỗi mạng | Dịch vụ chưa sẵn sàng hoặc không kết nối được | Kiểm tra `/health`, đối chiếu lần cập nhật cuối và thử lại |

<a id="du-lieu-mau"></a>

## 9. Dữ liệu mẫu và báo cáo lịch sử

**Không cần nhập CSV để chạy hai kịch bản ở mục 7.** Nếu muốn xem lịch sử ở `/admin`, dừng API cục bộ và dùng một DB demo riêng có thể xóa bỏ. Từ thư mục gốc, với môi trường Python ở mục 6:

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
| Đăng nhập bằng PIN mẫu thất bại | Kiểm tra đúng cổng, mã nhân viên và DB đã dùng. PIN trong DB cũ không được ghi đè lúc khởi động. |
| Quầy không thấy phòng phù hợp | Kiểm tra mã dịch vụ, phòng đang hoạt động, khoảng thời gian ca, đã nhận ca và cờ cho phép nhận lượt. Tải lại snapshot nếu vừa thay đổi ca. |
| Không thể hoàn tất lượt ở phòng | Kiểm tra trạng thái hiện tại, phòng đang giữ phân công và các bước chỉ định còn `pending`. |
| Không thấy biểu đồ lịch sử sau khi nhập | So sánh `DATABASE_URL` của lệnh nhập và của API; với SQLite, kiểm tra cả thư mục chạy lệnh. |
| 3D không hiển thị | Kiểm tra hỗ trợ WebGL của trình duyệt hoặc dùng `/clinic-2d/classic`. |

**Tài liệu liên quan:** [Đề cương học thuật](PROJECT_SYNOPSIS.md) trình bày bối cảnh và phương pháp. Khi có khác biệt, đối chiếu với mã nguồn của phiên bản đang chạy.

**Giấy phép:** Dự án sử dụng giấy phép MIT. Tài sản Kenney có thông tin CC0 riêng: [nội thất](frontend/public/clinic3d/models/kenney-furniture/CC0-LICENSE.txt) và [thiên nhiên](frontend/public/clinic3d/models/kenney-nature/CC0-LICENSE.txt).
