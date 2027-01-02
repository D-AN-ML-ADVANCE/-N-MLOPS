# Tương tác trên bản đồ phòng khám 3D

Bản đồ giúp người dùng tìm phòng và đến đúng điểm dịch vụ. Một vật có thể **chặn bước nhưng không nhận nhấp**, hoặc nhận nhấp mà không chặn bước. Hình dáng thật của thiết bị không có nghĩa là người dùng có thể vận hành nó.

## Đi liên tầng và nghỉ ở vườn

**Đổi tầng nhanh:** trong chế độ Đi bộ, bấm **Chọn tầng** ở thanh dưới hoặc nhấn **T** khi khung 3D có tiêu điểm. Chọn thang máy hoặc thang bộ, rồi bấm số tầng hoặc phím **1**, **2**, **3** trong hộp thoại. Nếu ở xa, hệ thống sẽ đi bộ đến sảnh trước khi đổi tầng. Có thể hủy lúc đang đi hoặc trong lúc chuyển tầng. Không dùng thang bộ với xe lăn. Phím **G** vẫn là tự đi tới phòng khám ở tầng 1.

Để tự khám phá, chọn **Thang máy** hoặc **Thang bộ** dưới khung nhìn để đi đến sảnh thang. Khi ở gần có thể bấm trực tiếp vào mô hình. Chọn tầng, hoặc Hủy để ở lại. Thang bộ chỉ tới tầng liền kề; thang máy đi thẳng 1–3 và dùng được với xe lăn. Mô phỏng đổi cao độ sau thời gian di chuyển, không điều khiển thiết bị thật hay mô phỏng từng bước chân trên bậc.

- **Tầng 1**: bản đồ khám hiện hữu. **Vườn 1** và **Vườn 2** có hai ghế mỗi vườn. Chọn vườn để tự đi tới, hoặc nhấn bồn cây gần đó. Chọn ghế rồi Đứng lên để trở lại điểm đứng. Không qua hàng cây hoặc xuyên thân thang.
- Khi ở gần, chạm trực tiếp vào cửa thang hoặc các bậc thang để mở bảng, hoặc dùng nút ↕ trong khung nhìn. Enter mở bảng thang máy khi khung đi bộ có tiêu điểm. Escape đóng bảng. Trong sảnh tầng trên, chọn mã trong **Sơ đồ tầng → Đi đến** hoặc bấm biển phòng; chọn thang để quay về.
- **Tầng 2 – khám và dự phòng:** B01 Nội tổng hợp, B02 Tim mạch, B03 Nhi khoa, B04 Cơ xương khớp, B05 Lấy mẫu, B06 Siêu âm, B07 Phục hồi chức năng, B08 Phòng đọc. B01–B07 là không gian dự phòng trong mô hình, không phải phòng đang nhận bệnh. Chưa có lịch trực hoặc phân công trên hệ thống hàng đợi; không thay thế địa điểm được bệnh viện chỉ định.
- **Tầng 3 – nội bộ và kỹ thuật:** C01 Giao ban, C02 Đào tạo, C03 Điều phối trực, C04 Thư viện y khoa, C05–C06 Ký túc xá bác sĩ nội trú, C07 Kỹ thuật tòa nhà, C08 Vườn trong nhà. Tuyến công cộng dừng trước cửa C01–C07, không mở khu nội bộ. Đây là giới hạn di chuyển của mô hình, không phải xác thực nhân sự.
- **Tầng trên** có bản đồ nhỏ theo vị trí thật của nhân vật, đường tự đi màu xanh ngọc và điểm thang màu vàng. Mỗi cửa có hai ghế, dùng nút Ngồi 01/02 rồi Đứng lên để quay lại. Chỗ ngồi là mô phỏng, không thay đổi thứ tự khám.
- **Lối hai chiều trong mô hình:** hai lối ngang ở sảnh rộng 2,5 m; hành lang giữa hai hàng ghế còn 2,84 m; lối hẹp nhất ở mép sàn trên rộng 2,25 m. Kiểm thử cả hai chiều bằng `node tests/clinic-clearance.cjs`. Không dùng kích thước mô phỏng để chứng nhận công trình.
- **Cùng mặt sàn 58 × 37,8 m**: tầng 2 và 3 có ba hành lang dọc, mỗi tầng 36 phòng. B09–B36 và C09–C36 xen kẽ tiện ích công cộng với phòng dự phòng hoặc phòng nội bộ. Đây là không gian 3D; việc tạo phòng không tự cấp quyền nhận bệnh.
- **Đi đến** chỉ đưa tới cửa. Chọn **Mở cửa**, chờ cửa nâng hết rồi chọn **Vào phòng**. B08/B09 có sách, B11 có máy tra cứu, B12 có giường và máy tính. C08 là vườn, C09–C12 có cùng nhóm tiện ích. Chạm vật dụng hoặc chọn nút tương ứng; đứng dậy trước khi ra hành lang.
- Đổi tầng không ghi nhận khám hoặc thay đổi hàng đợi. Đi tới tiện ích dừng tuyến tự động hiện tại; về tầng 1 để tiếp tục chỉ đường phòng khám. Tổng quan trở về bản đồ chính.

## Chỗ chờ, thời tiết và giao lưu

- **Chờ ngoài cửa:** 45 phòng có cửa, mỗi phòng hai ghế 01/02 ở một bên lối vào. Đi bộ đến đúng mốc rồi chọn ghế; Đứng lên trả về điểm đã đứng. Không ép người dùng xe lăn chuyển sang ghế. Ba khu mở P203, P303, P404 không có cặp ghế cửa; P303 có các dãy chờ riêng. Ghế chỉ mô phỏng chỗ cho hai người chờ gần cửa, không giữ chỗ, xác nhận đến khám hay thay đổi thứ tự gọi. Thứ tự của khoa không nhất thiết là thứ tự của phòng.
- **Xem trước:** chọn thành phố, kéo thanh giờ hoặc phát lần lượt tối đa 24 giờ tới, đặt lại để về hiện tại. Ngày/đêm theo giờ và cờ ban ngày của Open-Meteo, không phải vị trí GPS. Khi thiếu dự báo theo giờ chỉ hiện quan sát hiện có.
- **Tiện nghi mô phỏng:** từ 28°C làm mát, dưới 16°C sưởi, còn lại thông gió; từ 35°C hoặc gặp bão/tuyết thì tăng cường. Kính bao bốn phía tầng trệt (68 tấm), thu hẹp phạm vi mở tự động khi sưởi, làm mát, mưa hoặc tăng cường. Kính không chặn tuyến đường. Không điều khiển thiết bị thật.
- **Giao lưu ẩn danh:** tự bật khi muốn, hiển thị số người khác và ba cử chỉ chung toàn bản đồ. Không truyền vị trí, phòng, tài khoản hay nội dung tự do. Làm mới khoảng 3 giây/lần, rời khi ẩn trang. Phiên hết hạn sau 15 giây không cập nhật; dữ liệu nằm trong bộ nhớ từng tiến trình API, không đồng bộ giữa các máy chủ.

## Mốc đến phòng trong 3D

Vòng vàng đánh dấu vị trí cần tới trên sàn và bản đồ nhỏ. Dùng chân nhân vật hoặc xe lăn, không dùng vị trí camera. Với 45 phòng có cửa, đích cách mặt cửa 0,8 m ra phía ngoài, bán kính 0,55 m. P203, P303 và P404 dùng điểm tập trung trong sảnh bán kính 0,85 m. Mở xem trước, đổi phòng, xoay camera hoặc nhấp vào biển không đủ để xác nhận. Đi bộ vào vùng đích hoặc để Auto đi hết chặng.

Vòng chuyển xanh khi đã tới; nếu đi lạc, dùng **Về mốc** để trở lại điểm chuẩn, hướng về đúng cửa. Chỉ giữ một mốc trong phiên đi bộ hiện tại. Đổi phòng, đổi vé, xem một vị trí khác, trở về tổng quan hoặc tải lại trang sẽ xóa mốc. Không lưu GPS, không xác nhận có mặt tại bệnh viện và không gửi yêu cầu thay đổi lượt khám.

## Tương tác 3D tại điểm xem nhanh

Dưới khung 3D ngoài toàn màn hình, mở **Tương tác 3D**. Chọn điểm để đặt nhân vật cạnh vật thể. Chạm vật trong cảnh hoặc nhấn **E** khi đã nhắm đúng. Không cần tài khoản; không ghi hồ sơ hoặc thay đổi hàng đợi.

- **Xe chuyển viện**: tại bãi P604, chọn bệnh viện giả định → lên xe → khởi hành → đến nơi → bàn giao. Chuyển động nằm trong bảng mô phỏng, không điều xe thật. Đóng hoặc Esc để thoát.
- **Tủ đồ**: tủ 01 ở P203 và các tủ đầu giường. Cất ba lô ảo, khóa, mở khóa và lấy lại. Trạng thái riêng theo vị trí trong phiên của tab nếu bộ nhớ trình duyệt hoạt động. Không lưu vật thật hoặc dữ liệu cá nhân. Tủ hồ sơ không phải tủ cá nhân.
- **Giường**: dùng phòng nghỉ B12 hoặc C12 để thử nằm và đứng dậy. Không có đường tắt tới giường hồi sức P603. Ghế chờ ở P303 dùng F để ngồi hoặc đứng.
- Chạy `python tests/asset-actions.py URL` bằng Playwright để kiểm thử màn hình 390 và 1280 px.

## Lối tránh nhau và lựa chọn hành trình

- Mặt bằng dùng 0,05 m/đơn vị. Khoảng cách giữa hai trục tường hẹp nhất 45 đơn vị; trừ độ dày tường 0,12 m còn 2,13 m. Các hàng có khoảng trống 46 đơn vị. Đây là kích thước mô phỏng hành lang, không phải bề rộng từng cửa hoặc chứng nhận xây dựng.
- Chạy `node tests/clinic-clearance.cjs` để quét 85 lối với hai hình tròn bán kính 0,34 m cách nhau 0,20 m ở mép, so với tường và đồ đạc. Kiểm tra thêm hai lối xuất phát đến 48 điểm đích bằng bộ tìm đường thật.
- Chọn một trong 16 kịch bản ở **Chọn tuyến mẫu**. Nút **Xem chi tiết** cạnh **Auto mẫu** mở danh sách các điểm theo đúng thứ tự, kèm việc cần làm ở mỗi điểm. Bấm **Thu gọn** để đóng; đọc chi tiết không khởi động Auto. Chọn **Auto mẫu** để đi thử. 12 tuyến bổ sung gồm tim mạch, hô hấp, nhi, sản phụ khoa, chấn thương chỉnh hình, nội tiết, mắt, tai mũi họng, răng hàm mặt, chuyển nội tổng quát sang tim mạch, khám sức khỏe và tiêu hóa. Khám thường có thể kết thúc sau bác sĩ (4 điểm) hoặc có đơn (5 điểm). Chẩn đoán hình ảnh đi P101 → P205 → P101 rồi kết thúc (6 điểm). Mẫu BHYT đi P404 → P203 → P204 → P303 → P101 → P202 → P101 → P405 (8 điểm). Lượt quay lại bác sĩ là một bước mới, không quay vòng tới xét nghiệm.
- Với vé đã xác minh, nếu chưa được phân phòng lúc bắt đầu, Auto gợi ý quầy P203 cho trạng thái awaiting_assignment hoặc sảnh P303 nếu đang xếp hàng mà chưa có phòng. Đây không phải phân phòng của bệnh viện. Trong lúc điều phối lại, người đã ở phòng khám chờ xác nhận đích mới. Chỉ định phòng chức năng ưu tiên hơn các gợi ý chung. Không dùng lịch trình mẫu để suy ra xét nghiệm, thuốc hoặc kết quả.

## Gọi số và tự dẫn theo lượt khám

- Dải số chạy trên bản đồ và màn hình 3D tại P203, P303, P404, các dãy khoa và trước phòng khám (khi đi bộ) dùng chung dữ liệu công khai từ /opds. Chỉ hiện tên khoa, số thứ tự và mã phòng; không ghép tên, số điện thoại hoặc mã hồ sơ. Không suy đoán mã phòng từ tên hiển thị. Khi chưa có lượt gọi, dải chạy có thể hiện số người chờ theo khoa.
- Bảng hỏi lại sau 15 giây khi tab đang hiện, ngừng dùng dữ liệu sau 30 giây không làm mới hoặc khi lỗi. Màn hình có nhiều số luân phiên mỗi 3,5 giây. Dùng nút tạm dừng để đọc danh sách tĩnh; trong Cài đặt 3D có tùy chọn chuyển động và bảng hướng dẫn. Tôn trọng chế độ giảm chuyển động.
- **Auto mẫu** đi theo các điểm của kịch bản đã chọn, không gắn vào hồ sơ. **Auto theo vé** dùng lượt đã chọn của tài khoản đã xác minh. Đến nơi thì chờ chỉ định; không tự xác nhận đã đến, đã khám, đã xét nghiệm hoặc nhận thuốc. Đổi phòng khám cần xác nhận. Sự kiện điều phối chỉ kích hoạt tải lại; đích phải được máy chủ xác nhận.
- Có thể đi tiếp đến P202, P205 hoặc P304 theo chỉ định, quay lại phòng đã phân, rồi đến P405 nếu còn đơn chờ nhận. Chỉ kết thúc khi kiểm tra được trạng thái hoàn tất. Dừng khi đổi lượt, mất kết nối, chuyển tab hoặc người dùng tự điều khiển. Không có đường hợp lệ thì không dịch chuyển xuyên tường.

## Công trình, cửa cuốn và thời tiết

- **Tòa nhà** xem mặt tiền, cửa kính và mái; dùng thang trong chế độ Đi bộ để lên tầng.
- **Cửa cuốn đóng mặc định** ở cả ba tầng. Biển chỉ hiển thị số và thông tin phòng. Không dùng số gọi công khai làm quyền vào. P702 là kho hồ sơ nội bộ; để thử mở cửa, chọn P405 hoặc B08.
- Chọn thành phố hoặc tắt thời tiết trên bản đồ. Mặc định theo vùng hiển thị, không định vị GPS. Trình duyệt gửi tọa độ thành phố trực tiếp tới [Open-Meteo](https://open-meteo.com/) mà không gửi URL bản đồ hay thông tin bệnh nhân. Nguồn nhận IP kết nối. Điều kiện hiện tại là [dữ liệu mô hình](https://open-meteo.com/en/docs) 15 phút, không phải cảm biến tại viện. Đồng hồ UTC là thời điểm dữ liệu. Khi lỗi, cảnh trung tính và nút thử lại; không dùng dữ liệu này để quyết định lâm sàng.
- Dữ liệu thời tiết [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) chuyển thành biểu tượng, độ sáng và hiệu ứng ngoài trời. API miễn phí chỉ dùng cho bản demo phi thương mại theo [điều khoản](https://open-meteo.com/en/terms); trước khi triển khai thương mại phải thiết lập dịch vụ có giấy phép phù hợp.
- Chạy `python tests/environment-browser.py BASE_URL` để kiểm thử dữ liệu mô phỏng hoặc thêm `--live` để kiểm tra API thời tiết thật.

## Điều khiển trong chế độ Đi bộ

Trỏ chuột vào bản đồ hoặc đặt tiêu điểm trên bản đồ để dùng phím tắt. Trên màn hình cảm ứng, dùng các nút tương ứng.

| Phím | Thao tác |
|---|---|
| **V** | Đổi giữa góc nhìn thứ nhất và góc nhìn thứ ba để thấy nhân vật của mình. |
| **G** | Chọn phòng rồi nhấn **G** để **Tự đi** đến phòng đó. Nhấn **G** lần nữa để **Dừng**. **Esc** hoặc tự điều khiển di chuyển cũng hủy Tự đi. |
| **F** | Hướng về dãy ghế chờ, ghế chờ rời hoặc ghế đá trong phạm vi 2,2 m để **Ngồi** hoặc hướng vào giường/bàn khám để **Nằm xuống**. Nhấn lại để **Đứng lên**. Không thể ngồi ghế khi bật **Xe lăn**. |
| **E** | **Tương tác** với vật đang được nhắm tới. Ví dụ, với ghế chờ, **E** mở bảng gọi số còn **F** cho nhân vật ngồi. |

Dừng Tự đi trước khi ngồi, tương tác hoặc đổi chế độ Xe lăn. Nếu đang ngồi, hãy đứng lên trước khi tự đi, tương tác hoặc bật Xe lăn.

Bật **Hiện gợi ý** để thấy dấu trên mục tiêu. Phím **E** ưu tiên vật gần, ở phía trước và không bị tường che. Tầm tính từ nhân vật đến tâm vật trên mặt sàn: 10 m với bảng gọi số, 4,5 m với máy lấy số và quầy đăng ký, 2,2 m với các vật khác. Nhấp hoặc chạm dùng cách tính riêng bên dưới.

Trong **Đồ họa và hiệu suất**, có thể chỉnh chất lượng, đổ bóng, giới hạn FPS (30, 60 hoặc không giới hạn) và hiện FPS. **Mật độ người** điều chỉnh số nhân vật mô phỏng, không phải số người đang chờ thực tế. Xem [thuật ngữ bản đồ](GLOSSARY.md).

## Hiện trạng và danh mục

Đối chiếu `frontend/app/clinic-2d/Clinic3DClient.tsx` và thư mục `clinic3d/` cùng cấp. `furnitureSpec.ts` định nghĩa 37 loại, không phải 37 vật luôn có mặt. Số lượng phụ thuộc phòng, chỗ trống và các chi tiết bổ sung của `furniture3d.tsx`. Cột **Chặn** ghi cờ `collider` mặc định khi đi bộ. Cột cuối mô tả hành động trong chế độ Đi bộ.

| Loại (`FurnitureKind`) | Chặn | Vai trò hiện tại | Khi chọn |
|---|---|---|---|
| `ticket` | Có | Máy lấy số | Chọn lấy số hoặc tra cứu, không tự cấp số |
| `checkin` | Có | Thân quầy và biển số 01–04 | Lấy số, tra cứu hoặc xem P203 |
| `calls` | Có | Bảng gọi số dẫn tới `/opds` | Mở bảng chờ, không gọi lượt |
| `queue`, `gate_post` | Có | Dây phân luồng, trụ cổng | Không nhận nhấp riêng |
| `gate_beam` | Không | Dầm và biển trên cao | Để người dùng đi bên dưới |
| `seat_bank` | Có | Dãy ghế chờ | Xem bảng gọi số, không đặt chỗ |
| `waiting_chair`, `doctor_chair` | Không | Ghế rời | Ghế chờ mở bảng gọi số, ghế bác sĩ không nhận nhấp |
| `reception_counter`, `desk` | Có | Quầy trong phòng và bàn làm việc, khác `checkin` | Xem thông tin phòng nếu có liên kết dịch vụ |
| `records_cabinet`, `drug_shelf`, `fridge` | Có | Tủ hồ sơ, kệ thuốc, tủ lạnh | Xem dịch vụ phòng. P405 có mục sau khám cho người đã xác minh; không cấp thuốc |
| `bed`, `exam_table`, `dental_chair`, `lab_bench` | Có | Giường, bàn khám, ghế nha, bàn xét nghiệm | Giường và bàn khám hỗ trợ nằm mô phỏng; ghế nha và bàn xét nghiệm chỉ giới thiệu chức năng phòng |
| `oxygen_tank`, `ventilator`, `cart` | Có | Bình ôxy, máy thở, xe đẩy đứng yên | Xem dịch vụ phòng, không điều chỉnh hoặc di chuyển |
| `ecg_monitor`, `iv_pole`, `iv_bag`, `bed_pillow` | Không | Màn hình và chi tiết cạnh giường | ECG mở thông tin phòng; gối, cọc và túi không nhận nhấp |
| `wheelchair` | Không | Xe lăn minh họa | Xem quầy P203 để hỏi hỗ trợ, không đặt xe |
| `bedside_table`, `personal_locker`, `cafe_table` | Có | Tủ đầu giường, tủ cá nhân và bàn cà phê | Hai loại tủ có mô phỏng cất đồ, bàn cà phê không nhận nhấp riêng |
| `projector`, `wall_screen`, `indoor_plant` | Không | Máy chiếu, màn treo, cây cảnh | Máy chiếu và màn treo mở thông tin phòng; cây cảnh không nhận nhấp |
| `tree_outdoor`, `street_light`, `bench_stone` | Có | Cây, đèn và ghế đá ngoài trời | Ghế đá mở bảng chờ; cây, đèn là mốc tĩnh |
| `car`, `ambulance` | Có | Xe đỗ tĩnh | Xe cấp cứu mở mô phỏng chuyển viện; không lái hay điều xe thật |
| `motorcycle` | Không | Xe máy minh họa | Không nhận nhấp riêng |

Trong chế độ Đi bộ, rê chuột trên cảnh để nhìn quanh. Phím **M** khi trỏ vào hoặc đặt tiêu điểm trên cảnh, hoặc nút chuột trên thanh công cụ máy tính, chuyển sang kéo để nhìn. Nút **Khóa góc nhìn** hoặc phím **L** trong vùng bản đồ ngăn cả rê lẫn kéo chuột xoay camera. Vẫn có thể nhấp vật thể và di chuyển. Nhấn **L** lần nữa để trở lại chế độ trước khi khóa. Cảm ứng vẫn vuốt để xoay. Mở bảng thì dừng di chuyển; Esc hoặc nút đóng trả lại bản đồ. Tổng quan vẫn dùng kéo để xoay.

Nhấp trái hoặc chạm vào thân vật hoặc biển, dịch dưới 6 px. Tầm chọn tính từ camera đến điểm giao: 10 m cho bảng gọi, 5 m cho máy và quầy đăng ký, 4 m cho các vật còn lại. Kiểm tra tường bằng hộp 3D và dùng vật thể được bắt gần nhất. Cây GLB không tham gia bắt tia. Không tự đăng ký hoặc gọi số khi rê chuột.

### Không gian, cửa và đường đi

- **Sàn và tường:** `sceneSpec.ts` quy đổi 1 px mặt bằng thành 0,05 m. `cameraRig.tsx` giới hạn vị trí trong biên và dùng `resolveMove` trên mặt phẳng XZ với bán kính 0,30 m khi đi bộ hoặc 0,34 m khi bật Xe lăn. Quét lần lượt X rồi Z tới mặt cản gần nhất trên từng bước nhỏ với hộp chữ nhật song song trục (AABB) cho phép trượt dọc tường. Hộp đồ vật đổi chiều rộng và sâu khi xoay 90°, bỏ qua vật không chặn và loại hộp giao vùng xuất phát được bảo vệ. Đây không phải va chạm theo từng tam giác hay mô phỏng trọng lực, đẩy, lăn hoặc leo trèo.
- **Phòng:** `scenery.tsx` dùng vùng chọn riêng theo chỉ số phòng. Nhấp với độ dịch dưới 6 px để chọn, nhấp đúp để phóng tới phòng. Nhãn, mã cửa, màu trạng thái, viền, nền sáng và cột đánh dấu giúp nhận biết phòng. Tường hạ thấp trong tổng quan chỉ để dễ nhìn. Nền đất, sân, hành lang, khung cửa, vòm trời, ánh sáng và bóng không phải nút dịch vụ.
- **Cửa:** tầng 1 dùng va chạm theo nan cuốn; tầng 2–3 dùng cùng vị trí cửa cho định tuyến và va chạm. Khu công cộng không cần lượt. Khu nhân viên không mở cho bệnh nhân. Phòng lâm sàng cần phản hồi riêng từ GET /rooms/visits/{id}/map-access khớp người bệnh, số, trạng thái và mã phòng. Chỉ lượt được gọi, đang khám hoặc có chỉ định chức năng đang hiệu lực mới được cấp mã. Đổi lượt, mất mạng hay thu hồi quyền không cấp thêm quyền vào; người bên trong có đường thoát. Đây là giới hạn của mô phỏng, không phải hệ thống khóa cửa thật.
- **Tuyến:** dải đường, mũi tên và mốc A/B không chặn bước hoặc nhận nhấp. Khi ẩn tuyến, có thể còn A nếu có điểm đầu. `WalkLocator` hỗ trợ định hướng, không đảm bảo tuyến thực địa không có chướng ngại hoặc phù hợp xe lăn.
- **GLB:** trong `frontend/public/clinic3d/models/`, chỉ `kenney-nature/tree_detailed.glb` được ánh xạ cho cây ngoài trời. `tree_default`, `plant_bush` và các tệp `kenney-furniture` (`bedDouble`, `bedSingle`, `bench`, `chairCushion`, `desk`, `lampWall`, `sideTable`) là tài nguyên dự trữ. Mô hình không tự tạo vùng nhấp hay thay đổi hộp va chạm.
- **Spark:** `ClinicSceneR3F.tsx` đặt `SPARK_ENABLED = false`. `sparkLayer.tsx` không tải thư viện hay `/clinic3d/splats.spz` khi tắt. Đây là lớp hình ảnh Gaussian splat tùy chọn, không phải nguồn dữ liệu phòng, tuyến hoặc va chạm.

## Căn cứ và phạm vi mô phỏng

- [ASSA ABLOY SL500/510/520/521, tr. 17](https://www.assaabloyentrance.com/master-blueprint/en/product-assets/automatic-doors/sliding-doors/sliding-door-operators/assa-abloy-sl500-operator/user-manual-assa-abloy-sl500-sl510-sl520-sl521-multi-3.pdf#page=17): tiếp cận từ hai phía và giữ mở khi có người. Ngoài mốc tiếp cận khoảng 1,5 m, các tham số trên do dự án chọn; không dùng để điều khiển cửa thật.
- [Rapier](https://rapier.rs/docs/user_guides/javascript/character_controller/): đối chiếu nguyên tắc di chuyển và trượt. Dự án giữ mô hình XZ riêng, không nạp thêm engine. [Three.js](https://threejs.org/docs/pages/Raycaster), [R3F Events](https://r3f.docs.pmnd.rs/api/events) và [Demand rendering](https://r3f.docs.pmnd.rs/advanced/scaling-performance): chọn theo vật gần nhất, kiểm tra tường cho cửa và đồ vật, ngừng yêu cầu khung hình khi ổn định.
- [Frimley Health](https://www.fhft.nhs.uk/patients-and-visitors/your-visit/outpatient-appointments) và [South Tees](https://www.southtees.nhs.uk/patients-visitors/appointments/outpatient-check-in-kiosks/): kiosk, lễ tân và bảng gọi có vai trò riêng. Ở đây chọn máy để lấy số hoặc quét mã mở `/verify`, **không xác nhận đã đến viện**. QR có [lề 4 mô-đun](https://www.qrcode.com/en/howto/code.html), không chứa thông tin phiên hay thay thế vé QR cá nhân. Bảng chờ phân biệt tải, trống, lỗi và đang gọi. Chỉ mở phòng khi khớp chính xác mã; nhãn kiểu “Room 204” không tự suy ra P204.

## Kế hoạch và kiểm tra hồi quy

Chạy `node tests/walk-routes.mjs` cho cả hai lối vào, 48 phòng và hai chế độ di chuyển; `python tests/walk-advanced.py http://127.0.0.1:8794` cho thao tác và hủy dẫn đường. Chạy thêm `node tests/door-physics.mjs` và `python tests/clinic-stations.py http://127.0.0.1:8794` (Playwright, Pillow, phụ thuộc frontend). Bài thứ hai dùng Chromium và phản hồi /opds giả lập để kiểm tra mất mạng mà không tác động phiên khám.

1. Tách xoay nhìn, kéo và chạm. Chạy `python tests/walk-speed-browser.py 8794` trên bản dựng cục bộ để kiểm tra tốc độ, Shift, joystick và độ rộng màn hình.
2. Kiểm tra quầy → máy → bảng gọi → ghế, đóng bảng, khóa di chuyển và chạm trên điện thoại bằng `python tests/walk-look-browser.py http://127.0.0.1:8794`.
3. Khi thêm thiết bị: khai báo kích thước, cờ chặn và hành động trong danh mục; kiểm tra tầm với, tường và đường ra cửa. Chỉ dùng dữ liệu và quyền có sẵn. Không dùng vị trí trong cảnh để cấp quyền nghiệp vụ.
