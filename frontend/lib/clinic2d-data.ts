/**
 * Data + routing for the interactive 2D clinic map (/clinic-2d).
 * Pure module (no React): room catalog, floor-plan geometry and a
 * corridor-graph shortest path from the main entrance to any room.
 * Coordinates are SVG units (viewBox 0 0 1200 1120). Scale matches the Walk camera.
 */

export type ClinicCategory =
  | "kham" // phòng khám chuyên khoa
  | "canlam" // cận lâm sàng (xét nghiệm, chẩn đoán hình ảnh...)
  | "capcuu" // cấp cứu / phẫu thuật
  | "dichvu" // dịch vụ (tiêm chủng, lấy máu, nhà thuốc...)
  | "hanhchinh" // tiếp đón, bảo hiểm, phòng chờ, sảnh
  | "daotao"; // hội trường, đào tạo

export type ClinicFurniture =
  | "consult" | "bed" | "lab" | "imaging" | "dental" | "pharmacy"
  | "surgery" | "waiting" | "reception" | "classroom" | "infusion"
  | "vaccination" | "blood" | "rehab" | "psych" | "nutrition"
  | "bloodbank" | "archive" | "sterile" | "oncall" | "cafe"
  | "phoneshop" | "retail" | "atm" | "locker" | "kids" | "info"
  | "echo" | "endo" | "eye" | "ent" | "ortho" | "obgyn"
  | "emergency" | "office";

export type ClinicZone = "west" | "main" | "east";

export interface ClinicRoom {
  id: string;
  code: string;
  nameVi: string;
  nameEn: string;
  /** Short lines drawn inside the SVG room cell. */
  labelLines: string[];
  zone: ClinicZone;
  category: ClinicCategory;
  doctor: string;
  hours: string;
  services: string[];
  open: boolean;
  queueNow: number;
  waitMins: number;
  rect: { x: number; y: number; w: number; h: number };
  /** Door point on the corridor (route target). */
  door: { x: number; y: number };
  keywords: string[];
  /** Precomputed folded forms for search (no per-keystroke NFD work). */
  searchNameVi: string;
  searchNameWords: string[];
  searchKeywordWords: string[];
  searchKeywordSquashed: Set<string>;
}

/** Per-room furniture kind; client falls back to category defaults. */
export const ROOM_FURNITURE: Record<string, ClinicFurniture> = {
  p101: "consult", p102: "consult", p103: "consult", p104: "consult", p105: "consult",
  p201: "kids", p202: "lab", p203: "reception", p204: "info", p205: "imaging", p206: "office",
  p301: "obgyn", p302: "consult", p303: "waiting", p304: "echo", p305: "endo", p306: "ortho",
  p401: "eye", p402: "ent", p403: "dental", p404: "reception", p405: "pharmacy", p406: "consult",
  p501: "ortho", p502: "consult", p503: "rehab", p504: "psych", p505: "nutrition", p506: "consult",
  p701: "bloodbank", p702: "archive", p703: "sterile", p704: "infusion", p705: "oncall",
  p706: "consult", p001: "vaccination", p002: "blood", p003: "infusion", p004: "info",
  p601: "bed", p602: "surgery", p603: "bed", p604: "emergency",
  p005: "cafe", p006: "info", p605: "bed", p606: "emergency",
};

export const ZONE_LABELS: Record<ClinicZone, string> = {
  west: "Cánh Tây — Dịch vụ khám",
  main: "Tòa nhà chính",
  east: "Cánh Đông — Cấp cứu & Phẫu thuật",
};

export const CATEGORY_LABELS: Record<ClinicCategory, string> = {
  kham: "Phòng khám chuyên khoa",
  canlam: "Cận lâm sàng & Chẩn đoán",
  capcuu: "Cấp cứu & Phẫu thuật",
  dichvu: "Dịch vụ bệnh viện",
  hanhchinh: "Tiếp đón & Hành chính",
  daotao: "Hội trường & Đào tạo",
};

// --- Floor plan geometry ---------------------------------------------------
export const FLOOR_W = 1200;
export const FLOOR_H = 1120;
export const METRES_PER_UNIT = 0.05;
export const ENTRANCE_POINT = { x: 635, y: 1090 };

// Open pavilions south of the clinic. Door points mark the public aisle.
export const FORECOURT = {
  p303: { x: 235, y: 820, w: 260, h: 210 },
  p404: { x: 540, y: 820, w: 190, h: 210 },
  p203: { x: 775, y: 820, w: 260, h: 210 },
} as const;
export function isForecourt(id: string): id is keyof typeof FORECOURT {
  return Object.hasOwn(FORECOURT, id);
}

// Keep door x centres and map scale. The narrowest gap is 45 units:
// 2.25 m between wall centres, 2.13 m clear after 12 cm walls.
export const COL_X = [282, 407, 532, 657, 782, 907];
export const ROOM_W = 80;
export const ROW_Y = [60, 186, 312, 438, 564, 690];
export const ROOM_H = 80;
export const AISLE_H = ROW_Y[1] - ROW_Y[0] - ROOM_H;
export const EAST_X = 1032;
export const LANE_Y = ROW_Y.map(y => y + ROOM_H + AISLE_H / 2);
export const GAP_X = [...COL_X.map(x=>x-(COL_X[1]-COL_X[0]-ROOM_W)/2), (COL_X[5]+ROOM_W+EAST_X)/2];

function mainRect(col: number, row: number) {
  return { x: COL_X[col], y: ROW_Y[row], w: ROOM_W, h: ROOM_H };
}
function mainDoor(col: number, row: number) {
  return { x: COL_X[col] + ROOM_W / 2, y: LANE_Y[row] };
}
function westRect(row: number) {
  return { x: 20, y: ROW_Y[row], w: 180, h: ROOM_H };
}
function westDoor(row: number) {
  return { x: 222, y: ROW_Y[row] + ROOM_H / 2 };
}
function eastRect(row: number) {
  return { x: EAST_X, y: ROW_Y[row], w: 1180 - EAST_X, h: ROOM_H };
}
function eastDoor(row: number) {
  return { x: EAST_X - 22, y: ROW_Y[row] + ROOM_H / 2 };
}

type Raw = [
  id: string, code: string, nameVi: string, nameEn: string, labelLines: string[],
  zone: ClinicZone, category: ClinicCategory, doctor: string, hours: string,
  services: string[], open: boolean, queueNow: number, waitMins: number,
];

const RAW_MAIN: Raw[] = [
  // Row 1
  ["p101", "P101", "Nội tổng quát", "General Internal Medicine", ["Nội tổng", "quát"], "main", "kham", "BS. Nguyễn Văn An", "07:00–16:30", ["Khám tổng quát", "Đo huyết áp, đường huyết", "Tư vấn sức khỏe"], true, 6, 18],
  ["p102", "P102", "Tim mạch", "Cardiology", ["Tim mạch"], "main", "kham", "BS. Trần Thị Mai", "07:00–16:30", ["Điện tâm đồ", "Đo huyết áp 24h", "Siêu âm tim"], true, 4, 12],
  ["p103", "P103", "Hô hấp", "Respiratory Medicine", ["Hô hấp"], "main", "kham", "BS. Lê Hoàng Nam", "07:00–16:30", ["Đo chức năng hô hấp", "Chụp X-quang phổi", "Điều trị hen, COPD"], true, 3, 9],
  ["p104", "P104", "Thần kinh & Đột quỵ", "Neurology & Stroke", ["Thần kinh", "& Đột quỵ"], "main", "kham", "BS. Phạm Thu Hà", "07:00–16:30", ["Khám thần kinh", "Đánh giá nguy cơ đột quỵ", "Điện não đồ"], true, 2, 6],
  ["p105", "P105", "Tiêu hóa", "Gastroenterology", ["Tiêu hóa"], "main", "kham", "BS. Đỗ Minh Quân", "07:00–16:30", ["Khám tiêu hóa", "Tư vấn nội soi", "Xét nghiệm phân"], true, 5, 15],
  ["p106", "P106", "Hội trường & Đào tạo", "Lecture Hall & Training", ["Hội trường", "& Đào tạo"], "main", "daotao", "—", "08:00–17:00", ["Hội thảo chuyên khoa", "Đào tạo nhân viên y tế"], true, 0, 0],
  // Row 2
  ["p201", "P201", "Nhi khoa", "Pediatrics", ["Nhi khoa"], "main", "kham", "BS. Vũ Ngọc Linh", "07:00–16:30", ["Khám trẻ em", "Tiêm chủng mở rộng", "Theo dõi tăng trưởng"], true, 8, 24],
  ["p202", "P202", "Xét nghiệm (Lab)", "Laboratory", ["Xét nghiệm", "(Lab)"], "main", "canlam", "KTV. Bùi Văn Đức", "06:30–17:00", ["Xét nghiệm máu", "Xét nghiệm nước tiểu", "Sinh hóa, miễn dịch"], true, 7, 14],
  ["p203", "P203", "Tiếp đón & Đăng ký", "Reception & Registration", ["Tiếp đón", "& Đăng ký"], "main", "hanhchinh", "—", "24/7", ["Bàn lễ tân", "Máy QR nhận vé", "Sảnh xếp hàng lấy số", "Đăng ký khám bệnh", "Phát số thứ tự"], true, 3, 5],
  ["p204", "P204", "Bảo hiểm y tế (BHYT)", "Health Insurance (BHYT)", ["Bảo hiểm", "y tế (BHYT)"], "main", "hanhchinh", "—", "07:00–17:00", ["Tiếp nhận thẻ BHYT", "Tra cứu quyền lợi", "Thanh toán viện phí"], true, 4, 10],
  ["p205", "P205", "Chẩn đoán hình ảnh", "Diagnostic Imaging", ["Chẩn đoán", "hình ảnh"], "main", "canlam", "BS. Ngô Thanh Phong", "07:00–17:00", ["X-quang", "CT Scanner", "MRI"], true, 5, 14],
  ["p206", "P206", "Ngoại tổng quát", "General Surgery Clinic", ["Ngoại tổng", "quát"], "main", "kham", "BS. Hoàng Đức Anh", "07:00–16:30", ["Khám ngoại khoa", "Thay băng, cắt chỉ", "Tư vấn phẫu thuật"], true, 3, 9],
  // Row 3
  ["p301", "P301", "Sản phụ khoa", "Obstetrics & Gynecology", ["Sản phụ", "khoa"], "main", "kham", "BS. Đặng Thùy Dương", "07:00–16:30", ["Khám thai định kỳ", "Khám phụ khoa", "Tầm soát ung thư cổ tử cung"], true, 6, 18],
  ["p302", "P302", "Khám theo yêu cầu (VIP)", "VIP / On-demand Clinic", ["Khám VIP", "theo yêu cầu"], "main", "kham", "BS. Bùi Thanh Tùng", "07:00–17:00", ["Ưu tiên không chờ lâu", "Bác sĩ chuyên khoa đầu ngành", "Phòng chờ riêng"], true, 1, 5],
  ["p303", "P303", "Phòng chờ lớn", "Main Waiting Hall", ["Phòng chờ", "lớn"], "main", "hanhchinh", "—", "06:00–21:00", ["Ghế chờ cho bệnh nhân", "Màn hình hiển thị số thứ tự"], true, 0, 0],
  ["p304", "P304", "Siêu âm & Thăm dò chức năng", "Ultrasound & Functional Testing", ["Siêu âm &", "Thăm dò CN"], "main", "canlam", "BS. Phan Khánh Vy", "07:00–17:00", ["Siêu âm ổ bụng", "Siêu âm sản", "Điện tim, điện não"], true, 6, 16],
  ["p305", "P305", "Nội soi chẩn đoán", "Endoscopy", ["Nội soi", "chẩn đoán"], "main", "canlam", "BS. Trịnh Quốc Bảo", "07:00–16:30", ["Nội soi dạ dày", "Nội soi đại tràng", "Gây mê nội soi"], true, 2, 20],
  ["p306", "P306", "Chấn thương chỉnh hình", "Orthopedics & Trauma", ["Chấn thương", "chỉnh hình"], "main", "kham", "BS. Lâm Gia Huy", "07:00–16:30", ["Bó bột, nẹp cố định", "Khám khớp, cột sống", "Tư vấn thay khớp"], true, 4, 12],
  // Row 4
  ["p401", "P401", "Mắt", "Ophthalmology", ["Mắt"], "main", "kham", "BS. Huỳnh Minh Châu", "07:00–16:30", ["Khám mắt, đo thị lực", "Đo nhãn áp", "Kê đơn kính thuốc"], true, 3, 9],
  ["p402", "P402", "Tai Mũi Họng", "ENT (Ear, Nose, Throat)", ["Tai Mũi", "Họng"], "main", "kham", "BS. Dương Khánh Linh", "07:00–16:30", ["Nội soi TMH", "Rửa tai, hút mũi", "Tư vấn phẫu thuật amidan"], true, 5, 13],
  ["p403", "P403", "Răng Hàm Mặt", "Dental & Maxillofacial", ["Răng", "Hàm Mặt"], "main", "kham", "BS. Cao Nhật Minh", "07:00–17:00", ["Khám & nhổ răng", "Lấy cao răng", "Trám răng, chỉnh nha"], true, 4, 11],
  ["p404", "P404", "Sảnh chính & Cổng vào", "Main Hall & Entrance", ["Sảnh chính", "& Cổng vào"], "main", "hanhchinh", "—", "24/7", ["Lối vào chính của bệnh viện", "Camera an ninh, bảo vệ trực"], true, 0, 0],
  ["p405", "P405", "Nhà thuốc bệnh viện", "Hospital Pharmacy", ["Nhà thuốc", "bệnh viện"], "main", "dichvu", "DS. Võ Hồng Nhung", "07:00–21:00", ["Phát thuốc theo đơn", "Tư vấn dùng thuốc", "Thuốc BHYT"], true, 5, 8],
  ["p406", "P406", "Da liễu", "Dermatology", ["Da liễu"], "main", "kham", "BS. Đàm Phương Thảo", "07:00–16:30", ["Khám da, dị ứng", "Điều trị mụn, sẹo", "Xét nghiệm nấm da"], false, 0, 0],
  // Row 5
  ["p501", "P501", "Cơ xương khớp", "Musculoskeletal Clinic", ["Cơ xương", "khớp"], "main", "kham", "BS. Thạch Văn Sơn", "07:00–16:30", ["Khám khớp, gout", "Vật lý trị liệu", "Siêu âm khớp"], true, 2, 6],
  ["p502", "P502", "Nội tiết & Đái tháo đường", "Endocrinology & Diabetes", ["Nội tiết", "& Tiểu đường"], "main", "kham", "BS. Kiều Diễm My", "07:00–16:30", ["Khám đái tháo đường", "Tuyến giáp, rối loạn hormon", "Tư vấn dinh dưỡng bệnh lý"], true, 3, 9],
  ["p503", "P503", "Y học cổ truyền & Vật lý trị liệu", "Traditional Medicine & Rehab", ["Y học cổ truyền", "Vật lý trị liệu"], "main", "kham", "BS. Y sĩ Nguyễn Hữu Phúc", "07:00–16:30", ["Châm cứu, xoa bóp", "Tập phục hồi chức năng"], true, 2, 7],
  ["p504", "P504", "Sức khỏe tâm thần", "Mental Health Clinic", ["Sức khỏe", "tâm thần"], "main", "kham", "BS. Lương Bích Trâm", "07:00–16:30", ["Khám tâm lý, tâm thần kinh", "Tư vấn rối loạn lo âu, mất ngủ"], true, 1, 5],
  ["p505", "P505", "Dinh dưỡng & Tiết chế", "Nutrition Clinic", ["Dinh dưỡng", "& Tiết chế"], "main", "dichvu", "CN. Đinh Thu Hằng", "07:30–16:30", ["Tư vấn chế độ ăn bệnh lý", "Đánh giá chỉ số cơ thể"], true, 2, 6],
  ["p506", "P506", "Khám tiền phẫu & Gây mê", "Pre-operative & Anesthesia Clinic", ["Khám tiền phẫu", "& Gây mê"], "main", "kham", "BS. Hồ Tuấn Kiệt", "07:00–16:30", ["Đánh giá trước phẫu thuật", "Tư vấn gây mê"], false, 0, 0],
  ["p701", "P701", "Ngân hàng máu", "Blood Bank", ["Ngân hàng", "máu"], "main", "canlam", "KTV. Đỗ Kim Liên", "07:00–17:00", ["Dịch vụ máu, chế phẩm máu", "Xét nghiệm hòa hợp nhóm máu"], true, 1, 5],
  ["p702", "P702", "Lưu trữ hồ sơ", "Medical Records Archive", ["Lưu trữ", "hồ sơ"], "main", "hanhchinh", "—", "07:30–16:30", ["Lưu trữ hồ sơ điều trị", "Sao chép hồ sơ theo yêu cầu"], true, 0, 0],
  ["p703", "P703", "Tiệt khuẩn trung tâm", "Central Sterile Supply", ["Tiệt khuẩn", "trung tâm"], "main", "dichvu", "KTV. Bùi Văn Đức", "07:00–17:00", ["Hấp vô khuẩn dụng cụ", "Tiệt khuẩn dụng cụ"], true, 2, 4],
  ["p704", "P704", "Phòng truyền dịch mở rộng", "Extended Infusion Suite", ["Truyền dịch", "mở rộng"], "main", "dichvu", "ĐD. Trần Mỹ Duyên", "07:00–20:00", ["Truyền dịch ca dài", "Theo dõi dấu sinh tồn"], true, 4, 8],
  ["p705", "P705", "Phòng trực bác sĩ ca đêm", "On-call Doctor Room", ["Phòng trực", "bác sĩ"], "main", "hanhchinh", "—", "24/7 — Trực ca", ["Trực ca đêm", "Bàn làm việc ca"], true, 0, 0],
  ["p706", "P706", "Khám sức khỏe tổng quát", "Health Screening Center", ["Khám sức khỏe", "tổng quát"], "main", "kham", "BS. Trần Thị Mai", "07:00–16:30", ["Gói khám sức khỏe định kỳ", "Đo huyết áp, xét nghiệm tổng quát"], true, 5, 10],
];

const RAW_WEST: Raw[] = [
  ["p001", "P001", "Tiêm chủng & Phòng ngừa", "Vaccination", ["Tiêm chủng", "& Phòng ngừa"], "west", "dichvu", "ĐD. Phạm Ngọc Ân", "07:30–16:30", ["Tiêm vắc-xin (trẻ em & người lớn)", "Sổ tiêm chủng"], true, 3, 6],
  ["p002", "P002", "Phòng lấy máu", "Blood Collection", ["Phòng", "lấy máu"], "west", "canlam", "KTV. Đỗ Kim Liên", "06:30–11:00", ["Lấy máu xét nghiệm buổi sáng", "Lấy máu đường huyết"], true, 9, 10],
  ["p003", "P003", "Phòng truyền dịch", "IV Infusion Room", ["Phòng", "truyền dịch"], "west", "dichvu", "ĐD. Trần Mỹ Duyên", "07:00–17:00", ["Truyền dịch theo chỉ định bác sĩ", "Theo dõi dấu sinh tồn"], true, 2, 5],
  ["p004", "P004", "Bàn thông tin & Hướng dẫn", "Information Desk", ["Bàn thông tin", "& Hướng dẫn"], "west", "hanhchinh", "—", "06:00–21:00", ["Hỏi đường, hướng dẫn khoa phòng", "Hỗ trợ người bệnh mới"], true, 0, 0],
  ["p005", "P005", "Căn-tin bệnh viện", "Hospital Cafeteria", ["Căn-tin"], "west", "dichvu", "—", "06:00–20:00", ["Suất ăn cho bệnh nhân và nhân viên", "Đồ uống, điểm tâm"], true, 12, 5],
  ["p006", "P006", "Tổng đài & Hỗ trợ từ xa", "Call Center & Remote Support", ["Tổng đài", "& Hỗ trợ"], "west", "hanhchinh", "—", "06:00–21:00", ["Tư vấn đặt lịch qua điện thoại", "Hỗ trợ đăng ký khám từ xa"], true, 0, 0],
];

const RAW_EAST: Raw[] = [
  ["p601", "P601", "Hồi sức tích cực (ICU)", "Intensive Care Unit (ICU)", ["Hồi sức", "tích cực ICU"], "east", "capcuu", "BS. Đặng Quốc Cường", "24/7 — Hạn chế thăm người bệnh", ["Theo dõi bệnh nhân nặng", "Thở máy, lọc máu liên tục"], true, 0, 0],
  ["p602", "P602", "Phòng mổ / Phẫu thuật", "Operating Theatre", ["Phòng mổ", "Phẫu thuật"], "east", "capcuu", "GS. BS. Lê Văn Hùng", "24/7 — Khu vực vô trùng", ["Phẫu thuật theo lịch", "Phẫu thuật cấp cứu"], true, 0, 0],
  ["p603", "P603", "Hồi tỉnh & Hậu phẫu", "Recovery & Post-op", ["Hồi tỉnh", "& Hậu phẫu"], "east", "capcuu", "ĐD. Hoàng Yến Nhi", "24/7", ["Theo dõi sau gây mê", "Chăm sóc hậu phẫu"], true, 0, 0],
  ["p604", "P604", "Cấp cứu (ER)", "Emergency Room (ER)", ["Cấp cứu", "(ER)"], "east", "capcuu", "BS. Nguyễn Khánh Sơn", "24/7", ["Tiếp nhận cấp cứu ngoại viện", "Ưu tiên 1 — vào thẳng"], true, 0, 0],
  ["p605", "P605", "Đơn vị hồi sức tim mạch (CCU)", "Cardiac Care Unit (CCU)", ["Hồi sức", "tim mạch"], "east", "capcuu", "BS. Đặng Quốc Cường", "24/7 — Hạn chế thăm người bệnh", ["Theo dõi bệnh nhân tim mạch", "Máy tạo nhịp, bóng đối xung"], true, 0, 0],
  ["p606", "P606", "Phòng sốc & Hồi sức cấp cứu", "Resuscitation Bay", ["Phòng sốc", "hồi sức"], "east", "capcuu", "BS. Nguyễn Khánh Sơn", "24/7", ["Hồi sức tim phổi (CPR)", "Xử trí tuần hoàn"], true, 0, 0],
];

export function normalizeVi(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");
}

// Localized display names also serve as search aliases in every language.
export const ROOM_NAMES: Record<string, Record<string, string>> = {
  P101: { es: "Medicina interna", fr: "Médecine interne", zh: "普通内科", hi: "आंतरिक चिकित्सा" },
  P102: { es: "Cardiología", fr: "Cardiologie", zh: "心内科", hi: "हृदय रोग" },
  P103: { es: "Neumología", fr: "Pneumologie", zh: "呼吸内科", hi: "श्वसन रोग" },
  P104: { es: "Neurología e ictus", fr: "Neurologie et AVC", zh: "神经内科与卒中", hi: "न्यूरोलॉजी और स्ट्रोक" },
  P105: { es: "Gastroenterología", fr: "Gastro-entérologie", zh: "消化内科", hi: "पाचन रोग" },
  P106: { es: "Aula y formación", fr: "Salle de formation", zh: "报告厅与培训室", hi: "सभागार और प्रशिक्षण" },
  P201: { es: "Pediatría", fr: "Pédiatrie", zh: "儿科", hi: "बाल रोग" },
  P202: { es: "Laboratorio", fr: "Laboratoire", zh: "检验科", hi: "प्रयोगशाला" },
  P203: { es: "Recepción y registro", fr: "Accueil et admissions", zh: "接待与挂号", hi: "स्वागत और पंजीकरण" },
  P204: { es: "Seguro médico", fr: "Assurance maladie", zh: "医保服务", hi: "स्वास्थ्य बीमा" },
  P205: { es: "Imagen médica", fr: "Imagerie médicale", zh: "医学影像科", hi: "मेडिकल इमेजिंग" },
  P206: { es: "Cirugía general", fr: "Chirurgie générale", zh: "普通外科", hi: "सामान्य सर्जरी" },
  P301: { es: "Ginecología y obstetricia", fr: "Gynécologie et obstétrique", zh: "妇产科", hi: "स्त्री एवं प्रसूति रोग" },
  P302: { es: "Consulta privada", fr: "Consultation privée", zh: "特需门诊", hi: "विशेष क्लिनिक" },
  P303: { es: "Sala de espera", fr: "Salle d’attente", zh: "候诊大厅", hi: "प्रतीक्षा कक्ष" },
  P304: { es: "Ecografía y pruebas", fr: "Échographie et examens", zh: "超声与功能检查", hi: "अल्ट्रासाउंड और जाँच" },
  P305: { es: "Endoscopia", fr: "Endoscopie", zh: "内镜室", hi: "एंडोस्कोपी" },
  P306: { es: "Traumatología y ortopedia", fr: "Orthopédie et traumatologie", zh: "骨科与创伤科", hi: "हड्डी और चोट" },
  P401: { es: "Oftalmología", fr: "Ophtalmologie", zh: "眼科", hi: "नेत्र रोग" },
  P402: { es: "Otorrinolaringología", fr: "ORL", zh: "耳鼻喉科", hi: "कान नाक गला" },
  P403: { es: "Cirugía oral y dental", fr: "Soins bucco-dentaires", zh: "口腔颌面科", hi: "दंत एवं जबड़ा" },
  P404: { es: "Entrada principal", fr: "Entrée principale", zh: "正门大厅", hi: "मुख्य प्रवेश" },
  P405: { es: "Farmacia", fr: "Pharmacie", zh: "药房", hi: "फार्मेसी" },
  P406: { es: "Dermatología", fr: "Dermatologie", zh: "皮肤科", hi: "त्वचा रोग" },
  P501: { es: "Músculos y articulaciones", fr: "Appareil locomoteur", zh: "肌肉骨骼门诊", hi: "मांसपेशी और जोड़" },
  P502: { es: "Endocrinología y diabetes", fr: "Endocrinologie et diabète", zh: "内分泌与糖尿病", hi: "हार्मोन और मधुमेह" },
  P503: { es: "Medicina tradicional y rehabilitación", fr: "Médecine traditionnelle et rééducation", zh: "传统医学与康复", hi: "पारंपरिक चिकित्सा और पुनर्वास" },
  P504: { es: "Salud mental", fr: "Santé mentale", zh: "心理健康门诊", hi: "मानसिक स्वास्थ्य" },
  P505: { es: "Nutrición", fr: "Nutrition", zh: "营养门诊", hi: "पोषण" },
  P506: { es: "Preoperatorio y anestesia", fr: "Préanesthésie", zh: "术前与麻醉门诊", hi: "ऑपरेशन पूर्व और एनेस्थीसिया" },
  P701: { es: "Banco de sangre", fr: "Banque de sang", zh: "血库", hi: "ब्लड बैंक" },
  P702: { es: "Archivo clínico", fr: "Archives médicales", zh: "病案室", hi: "मेडिकल रिकॉर्ड" },
  P703: { es: "Esterilización central", fr: "Stérilisation centrale", zh: "消毒供应中心", hi: "केंद्रीय नसबंदी इकाई" },
  P704: { es: "Infusión prolongada", fr: "Perfusions longues", zh: "长时输液室", hi: "लंबी अवधि का इन्फ्यूजन" },
  P705: { es: "Médico de guardia", fr: "Médecin de garde", zh: "值班医生室", hi: "ड्यूटी डॉक्टर" },
  P706: { es: "Chequeo médico", fr: "Bilan de santé", zh: "体检中心", hi: "स्वास्थ्य जाँच" },
  P001: { es: "Vacunación", fr: "Vaccination", zh: "疫苗接种", hi: "टीकाकरण" },
  P002: { es: "Extracción de sangre", fr: "Prélèvements sanguins", zh: "采血室", hi: "रक्त संग्रह" },
  P003: { es: "Infusión intravenosa", fr: "Perfusion IV", zh: "静脉输液室", hi: "आईवी इन्फ्यूजन" },
  P004: { es: "Información", fr: "Renseignements", zh: "咨询台", hi: "सूचना केंद्र" },
  P005: { es: "Cafetería", fr: "Cafétéria", zh: "医院食堂", hi: "कैंटीन" },
  P006: { es: "Asistencia remota", fr: "Assistance à distance", zh: "电话与远程服务", hi: "दूरस्थ सहायता" },
  P601: { es: "Cuidados intensivos", fr: "Soins intensifs", zh: "重症监护室", hi: "गहन चिकित्सा" },
  P602: { es: "Quirófano", fr: "Bloc opératoire", zh: "手术室", hi: "ऑपरेशन कक्ष" },
  P603: { es: "Recuperación posoperatoria", fr: "Réveil postopératoire", zh: "术后恢复室", hi: "ऑपरेशन के बाद देखभाल" },
  P604: { es: "Urgencias", fr: "Urgences", zh: "急诊科", hi: "आपातकालीन कक्ष" },
  P605: { es: "Cuidados coronarios", fr: "Soins coronariens", zh: "心脏监护室", hi: "हृदय गहन देखभाल" },
  P606: { es: "Reanimación", fr: "Réanimation", zh: "抢救室", hi: "पुनर्जीवन कक्ष" },
};

function toRoom(raw: Raw, rect: ClinicRoom["rect"], door: ClinicRoom["door"]): ClinicRoom {
  const [id, code, nameVi, nameEn, labelLines, zone, category, doctor, hours, services, open, queueNow, waitMins] = raw;
  const keywords = [normalizeVi(nameVi), normalizeVi(nameEn), code.toLowerCase(), normalizeVi(doctor), ...services.map(normalizeVi)];
  keywords.push(...Object.values(ROOM_NAMES[code] ?? {}).map(normalizeVi));
  if (id === "p203") keywords.push("qr ticket kiosk", "ticket queue", "reception desk", "check in", "lay ve");
  if (isForecourt(id)) keywords.push("forecourt outdoor", "sanh ngoai");
  const searchNameVi = keywords[0];
  return {
    id, code, nameVi, nameEn, labelLines, zone, category, doctor, hours, services,
    open, queueNow, waitMins, rect, door,
    keywords,
    searchNameVi,
    searchNameWords: searchNameVi.split(/[^a-z0-9]+/),
    searchKeywordWords: keywords.flatMap((k) => k.split(/[^\p{L}\p{M}\p{N}]+/u)),
    searchKeywordSquashed: new Set(keywords.map((k) => k.replace(/[^\p{L}\p{M}\p{N}]+/gu, "-"))),
  };
}

export const CLINIC_ROOMS: ClinicRoom[] = [
  ...RAW_MAIN.map((raw, i) => {
    const id = raw[0];
    if (isForecourt(id)) {
      const rect = FORECOURT[id];
      return toRoom(raw, rect, { x: rect.x + rect.w / 2, y: 980 });
    }
    const row = Math.floor(i / 6);
    return toRoom(raw, mainRect(i % 6, row), mainDoor(i % 6, row));
  }),
  ...RAW_WEST.map((raw, i) => toRoom(raw, westRect(i), westDoor(i))),
  ...RAW_EAST.map((raw, i) => toRoom(raw, eastRect(i), eastDoor(i))),
];

export const roomById = (id: string) => CLINIC_ROOMS.find((r) => r.id === id);

export function searchRooms(query: string, zone: ClinicZone | "all", category: ClinicCategory | "all"): ClinicRoom[] {
  // Fold separators before matching prefixes and aliases against existing labels.
  const text = normalizeVi(query).replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim()
    .replace(/^(?:phong kham|khoa|department) /, "")
    .replace(/^(?:room|phong|sala|salle|诊室|कमरा) (?=p? ?\d)/, "")
    .replace(/\bp (\d+)\b/g, "p$1")
    .replace(/\becg\b/g, "dien tam do")
    .replace(/\bx ?ray\b/g, "x quang");
  const inScope = CLINIC_ROOMS.filter((r) => {
    if (zone !== "all" && r.zone !== zone) return false;
    if (category !== "all" && r.category !== category) return false;
    return true;
  });
  if (!text) return inScope;
  const terms = text.split(" ");
  const numericCode = /^\d+$/.test(text);
  // Multi-term AND match, ranked: exact room code first, then code prefix,
  // then Vietnamese name, then any other field (English name, doctor, service).
  // A short term (<3 chars) only counts via code or a whole name word, so e.g.
  // "nh" cannot match inside "nhan" (staff) and "er" only matches the ER room.
  // v104 perf: normalization (NFD strip) is precomputed once per room + per name
  // word set instead of re-running on every keystroke, and the phrase token is
  // computed once per query rather than once per room.
  const phrase = terms.length > 1 ? terms.join(" ") : null;
  const squashed = (s: string) => s.replace(/[^\p{L}\p{M}\p{N}]+/gu, "-");
  const phraseSquashed = phrase ? squashed(phrase) : null;
  const scored = inScope
    .map((r) => {
      const code = r.code.toLowerCase();
      // Bare digits search room numbers, not numbers in service descriptions.
      if (numericCode && !code.includes(text)) return null;
      let score = 0;
      for (const term of terms) {
        if (code === term || (numericCode && code === `p${term}`)) score += 100;
        else if (numericCode && code.startsWith(`p${term}`)) score += 60;
        else if (code.includes(term)) score += 40;
        else if (term.length >= 3
          ? r.searchNameVi.includes(term)
          : r.searchNameWords.includes(term)) score += 20;
        else if ((term.length >= 3 || /\p{Script=Han}/u.test(term)) && r.keywords.some((k) => k.includes(term))) score += 5;
        else if (r.searchKeywordWords.includes(term)) score += 5;
        else return null;
      }
      // Whole-phrase hit on a name/service (e.g. query "x quang" vs the exact
      // service "X-quang" of P205) outranks a room merely containing both words.
      if (phraseSquashed !== null) {
        // Exact whole-keyword match, as before (a Set keeps it O(1) instead of
        // re-squashing every keyword of every room on every keystroke).
        if (r.searchKeywordSquashed.has(phraseSquashed)) score += 10;
      }
      return { r, score };
    })
    .filter((x): x is { r: ClinicRoom; score: number } => x !== null);
  scored.sort((a, b) => b.score - a.score || a.r.code.localeCompare(b.r.code));
  return scored.map((x) => x.r);
}

// --- Corridor routing (Dijkstra over lane / spine / door nodes) ------------
export const ER_ENTRANCE_POINT = { x: 1188, y: 484 };

const WALK_M_PER_MIN = 80;

interface Pt { x: number; y: number }

const nodeCoord = new Map<string, Pt>();
const adjacency = new Map<string, string[]>();

function addNode(id: string, x: number, y: number) {
  nodeCoord.set(id, { x, y });
}
function addEdge(a: string, b: string) {
  if (!adjacency.has(a)) adjacency.set(a, []);
  if (!adjacency.has(b)) adjacency.set(b, []);
  adjacency.get(a)!.push(b);
  adjacency.get(b)!.push(a);
}

function buildGraph() {
  if (nodeCoord.size > 0) return;
  // Main lane intersections
  LANE_Y.forEach((y, li) => {
    GAP_X.forEach((x, gi) => addNode(`g${li}-${gi}`, x, y));
    for (let gi = 0; gi < GAP_X.length - 1; gi++) addEdge(`g${li}-${gi}`, `g${li}-${gi + 1}`);
  });
  for (let li = 0; li < LANE_Y.length - 1; li++) {
    GAP_X.forEach((_, gi) => addEdge(`g${li}-${gi}`, `g${li + 1}-${gi}`));
  }
  // West and east spines (nodes at lanes + room centers)
  const roomCys = ROW_Y.map((y) => y + ROOM_H / 2);
  const westYs = [...new Set([...LANE_Y, ...roomCys])].sort((a, b) => a - b);
  const eastYs = [...new Set([...LANE_Y, ...roomCys])].sort((a, b) => a - b);
  westYs.forEach((y) => addNode(`w${y}`, 232, y));
  eastYs.forEach((y) => addNode(`e${y}`, GAP_X[6], y));
  for (let i = 0; i < westYs.length - 1; i++) addEdge(`w${westYs[i]}`, `w${westYs[i + 1]}`);
  for (let i = 0; i < eastYs.length - 1; i++) addEdge(`e${eastYs[i]}`, `e${eastYs[i + 1]}`);
  LANE_Y.forEach((y, li) => {
    addEdge(`w${y}`, `g${li}-0`);
    addEdge(`g${li}-${GAP_X.length - 1}`, `e${y}`);
  });
  // Room doors
  for (const room of CLINIC_ROOMS) {
    const doorId = `door-${room.id}`;
    addNode(doorId, room.door.x, room.door.y);
    if (isForecourt(room.id)) continue;
    if (room.zone === "main") {
      const row = Math.floor(CLUSTER_INDEX(room.id));
      const sorted = GAP_X.map((x, gi) => ({ gi, d: Math.abs(x - room.door.x) })).sort((a, b) => a.d - b.d);
      addEdge(doorId, `g${row}-${sorted[0].gi}`);
      addEdge(doorId, `g${row}-${sorted[1].gi}`);
    } else if (room.zone === "west") {
      addEdge(doorId, `w${room.door.y}`);
    } else {
      addEdge(doorId, `e${room.door.y}`);
    }
  }
  // Entrances
  addNode("entrance", ENTRANCE_POINT.x, ENTRANCE_POINT.y);
  addEdge("entrance", "door-p404");
  addEdge("door-p404", "door-p303");
  addEdge("door-p404", "door-p203");
  addEdge("door-p404", "g5-3");
  addNode("erOutside", ER_ENTRANCE_POINT.x, ER_ENTRANCE_POINT.y);
  addNode("erCorner", ER_ENTRANCE_POINT.x, LANE_Y[3]);
  addEdge("erOutside", "erCorner");
  addEdge("erCorner", `e${LANE_Y[3]}`);
}

function CLUSTER_INDEX(id: string): number {
  const i = RAW_MAIN.findIndex((r) => r[0] === id);
  return i < 0 ? 0 : Math.floor(i / 6);
}

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

export interface RouteResult {
  points: Pt[];
  steps: string[];
  meters: number;
  minutes: number;
  /** Vietnamese label of the start point: main entrance or the east ambulance bay. */
  originLabel: string;
}

/** Start point label for a room: emergency rooms start at the east ambulance bay. */
export function routeOriginLabel(room: ClinicRoom): string {
  return room.category === "capcuu" ? "bãi xe cứu thương phía Đông" : "cổng chính (Sảnh P404)";
}

function dirWord(dx: number, dy: number): string {
  if (Math.abs(dx) >= Math.abs(dy)) return dx > 0 ? "sang phải (phía Đông)" : "sang trái (phía Tây)";
  return dy > 0 ? "xuống phía dưới (phía Nam)" : "lên phía trên (phía Bắc)";
}

function minutesFromMeters(meters: number): number {
  return meters <= 0 ? 0 : Math.max(1, Math.round(meters / WALK_M_PER_MIN));
}

/** Shared Dijkstra over the corridor graph between two node ids. */
function dijkstraPath(start: string, target: string): { rawPoints: Pt[]; pxTotal: number } | null {
  buildGraph();
  if (!nodeCoord.has(start) || !nodeCoord.has(target)) return null;
  if (start === target) return { rawPoints: [nodeCoord.get(start)!], pxTotal: 0 };
  const best = new Map<string, number>([[start, 0]]);
  const prev = new Map<string, string>();
  const visited = new Set<string>();
  for (;;) {
    let cur: string | null = null;
    let curD = Infinity;
    for (const [id, d] of best) {
      if (!visited.has(id) && d < curD) { cur = id; curD = d; }
    }
    if (cur === null) break;
    if (cur === target) break;
    visited.add(cur);
    const cp = nodeCoord.get(cur)!;
    for (const nb of adjacency.get(cur) ?? []) {
      const nd = curD + dist(cp, nodeCoord.get(nb)!);
      if (nd < (best.get(nb) ?? Infinity)) {
        best.set(nb, nd);
        prev.set(nb, cur);
      }
    }
  }
  if (!prev.has(target)) return null;
  const ids: string[] = [];
  let cur: string | undefined = target;
  while (cur) { ids.push(cur); if (cur === start) break; cur = prev.get(cur); }
  ids.reverse();
  const rawPoints = ids.map((id) => nodeCoord.get(id)!);
  let pxTotal = 0;
  for (let i = 0; i < rawPoints.length - 1; i++) pxTotal += dist(rawPoints[i], rawPoints[i + 1]);
  return { rawPoints, pxTotal };
}

function simplifyPoints(rawPoints: Pt[]): Pt[] {
  const points: Pt[] = [];
  rawPoints.forEach((p, i) => {
    if (i === 0 || i === rawPoints.length - 1) { points.push(p); return; }
    const a = rawPoints[i - 1], b = rawPoints[i + 1];
    const collinear =
      (Math.abs(a.x - b.x) < 0.5 && Math.abs(b.x - p.x) < 0.5) ||
      (Math.abs(a.y - b.y) < 0.5 && Math.abs(b.y - p.y) < 0.5);
    if (!collinear) points.push(p);
  });
  return points;
}

function buildSteps(points: Pt[], room: ClinicRoom, originLabel: string): string[] {
  const steps: string[] = [];
  if (points.length < 2) return [`Đến ${room.nameVi} (${room.code}).`];
  const segLen = (i: number) => Math.round(dist(points[i], points[i + 1]) * METRES_PER_UNIT);
  const d0x = points[1].x - points[0].x;
  const d0y = points[1].y - points[0].y;
  steps.push(
    `Xuất phát tại ${originLabel}, đi ${dirWord(d0x, d0y)} khoảng ${segLen(0)} m.`,
  );
  for (let i = 1; i < points.length - 1; i++) {
    const px = points[i].x - points[i - 1].x, py = points[i].y - points[i - 1].y;
    const cx = points[i + 1].x - points[i].x, cy = points[i + 1].y - points[i].y;
    const cross = px * cy - py * cx;
    const dot = px * cx + py * cy;
    const horizPrev = Math.abs(py) < 0.5, vertPrev = Math.abs(px) < 0.5;
    const horizNext = Math.abs(cy) < 0.5, vertNext = Math.abs(cx) < 0.5;
    const isTurn = (horizPrev && vertNext) || (vertPrev && horizNext);
    const turn = dot < -1 ? "Quay đầu" : isTurn ? (cross > 0 ? "Rẽ phải" : "Rẽ trái") : "Đi tiếp";
    if (segLen(i) === 0) continue; // sub-metre hop into the door (east/west rooms)
    steps.push(`${turn} tại nút giao, đi tiếp khoảng ${segLen(i)} m.`);
  }
  if (isForecourt(room.id)) return [...steps, `Đến ${room.nameVi} (${room.code}).`];
  steps.push(`Đến nơi — ${room.nameVi} (${room.code}). Cửa phòng ngay tại điểm dừng trên sơ đồ.`);
  return steps;
}

export function buildRoute(roomId: string): RouteResult | null {
  const room = roomById(roomId);
  if (!room) return null;
  buildGraph();
  const start = room.category === "capcuu" ? "erOutside" : "entrance";
  const found = dijkstraPath(start, `door-${room.id}`);
  if (!found) return null;
  const points = simplifyPoints(found.rawPoints);
  const meters = Math.round(found.pxTotal * METRES_PER_UNIT);
  return {
    points,
    steps: buildSteps(points, room, routeOriginLabel(room)),
    meters,
    minutes: minutesFromMeters(meters) || 1,
    originLabel: routeOriginLabel(room),
  };
}

/** Route from one room's door to another room's door along the corridor graph. */
export function routeBetweenRooms(fromId: string, toId: string): RouteResult | null {
  const from = roomById(fromId);
  const to = roomById(toId);
  if (!from || !to) return null;
  buildGraph();
  const originLabel = `${from.nameVi} (${from.code})`;
  if (from.id === to.id) {
    const p = { ...from.door };
    return {
      points: [p],
      steps: [`Bạn đang ở ${originLabel} — đã đến nơi: ${to.nameVi} (${to.code}).`],
      meters: 0,
      minutes: 0,
      originLabel,
    };
  }
  const found = dijkstraPath(`door-${from.id}`, `door-${to.id}`);
  if (!found) return null;
  const points = simplifyPoints(found.rawPoints);
  const meters = Math.round(found.pxTotal * METRES_PER_UNIT);
  return {
    points,
    steps: buildSteps(points, to, originLabel),
    meters,
    minutes: minutesFromMeters(meters),
    originLabel,
  };
}

/** Corridor walking distance in metres between two rooms (null if unknown/unreachable). */
export function getRoomDistanceMeters(fromId: string, toId: string): number | null {
  return routeBetweenRooms(fromId, toId)?.meters ?? null;
}

function clampLimit(limit: number | undefined, fallback: number): number {
  if (limit === undefined) return fallback;
  const n = Math.floor(limit);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** Rooms nearest to `roomId` by corridor distance (never straight-line Euclid). */
export function getNearestRooms(
  roomId: string,
  limit = 5,
): { room: ClinicRoom; meters: number; minutes: number }[] {
  const room = roomById(roomId);
  const n = room ? clampLimit(limit, 5) : 0;
  if (!room || n === 0) return [];
  return CLINIC_ROOMS.filter((r) => r.id !== room.id)
    .map((r) => {
      const meters = getRoomDistanceMeters(room.id, r.id);
      return meters === null ? null : { room: r, meters, minutes: minutesFromMeters(meters) };
    })
    .filter((x): x is { room: ClinicRoom; meters: number; minutes: number } => x !== null)
    .sort((a, b) => a.meters - b.meters || a.room.code.localeCompare(b.room.code))
    .slice(0, n);
}

const CATEGORY_RELATED_REASON: Record<ClinicCategory, string> = {
  kham: "Cùng nhóm phòng khám chuyên khoa",
  canlam: "Cùng nhóm cận lâm sàng",
  capcuu: "Cùng nhóm cấp cứu & phẫu thuật",
  dichvu: "Cùng nhóm dịch vụ bệnh viện",
  hanhchinh: "Cùng nhóm tiếp đón & hành chính",
  daotao: "Cùng nhóm hội trường & đào tạo",
};

const ZONE_RELATED_REASON: Record<ClinicZone, string> = {
  west: "Cùng khu vực Cánh Tây",
  main: "Cùng khu vực Tòa nhà chính",
  east: "Cùng khu vực Cánh Đông",
};

/** Generic name words that carry no specialty meaning on their own. */
const NAME_STOPWORDS = new Set([
  "phong", "kham", "va", "cua", "dich", "vu", "benh", "vien", "the", "cho", "trong", "ngoai",
]);

function significantNameTokens(room: ClinicRoom): Map<string, string> {
  const out = new Map<string, string>();
  for (const word of room.nameVi.split(/[^\p{L}\p{N}]+/u)) {
    if (!word) continue;
    const key = normalizeVi(word);
    if (key.length < 3 || NAME_STOPWORDS.has(key)) continue;
    if (!out.has(key)) out.set(key, word);
  }
  return out;
}

/**
 * Rooms related by real catalog data only, strongest signal first:
 * same doctor > exact shared service > shared significant name word >
 * same category > same zone. Sorted by score desc, then room code asc.
 */
export function getRelatedRooms(
  roomId: string,
  limit = 6,
): { room: ClinicRoom; reasons: string[]; score: number }[] {
  const room = roomById(roomId);
  const n = room ? clampLimit(limit, 6) : 0;
  if (!room || n === 0) return [];
  const myServices = new Set(room.services.map(normalizeVi));
  const myTokens = significantNameTokens(room);
  const myDoctor = normalizeVi(room.doctor.trim());
  const scored: { room: ClinicRoom; reasons: string[]; score: number }[] = [];
  for (const other of CLINIC_ROOMS) {
    if (other.id === room.id) continue;
    let score = 0;
    const reasons: string[] = [];
    if (myDoctor && myDoctor !== normalizeVi("—") && myDoctor === normalizeVi(other.doctor.trim())) {
      score += 100;
      reasons.push(`Cùng bác sĩ phụ trách: ${other.doctor}`);
    }
    const sharedServices = other.services.filter((s) => myServices.has(normalizeVi(s)));
    if (sharedServices.length > 0) {
      score += 40 + Math.min(20, 10 * (sharedServices.length - 1));
      reasons.push(`Cùng dịch vụ: ${sharedServices.slice(0, 2).join(", ")}`);
    }
    const otherTokens = significantNameTokens(other);
    const sharedTokens = [...myTokens.keys()].filter((k) => otherTokens.has(k));
    if (sharedTokens.length > 0) {
      score += Math.min(30, 15 * sharedTokens.length);
      const shown = sharedTokens.slice(0, 2).map((k) => otherTokens.get(k)!).join(", ");
      reasons.push(`Tên phòng có điểm chung: ${shown}`);
    }
    if (other.category === room.category) {
      score += 20;
      reasons.push(CATEGORY_RELATED_REASON[room.category]);
    }
    if (other.zone === room.zone) {
      score += 5;
      reasons.push(ZONE_RELATED_REASON[room.zone]);
    }
    if (score > 0) scored.push({ room: other, reasons, score });
  }
  scored.sort((a, b) => b.score - a.score || a.room.code.localeCompare(b.room.code));
  return scored.slice(0, n);
}

// --- Patient journeys (lane R2) --------------------------------------------
// Standard outpatient flow already described in CLINIC-2D-PLAN.md / footer:
//   Cổng chính P404 -> Tiếp đón P203 -> Bảo hiểm P204 (nếu cần) -> Phòng chờ P303
//   -> Phòng khám chuyên khoa -> Cận lâm sàng / Xét nghiệm -> Nhà thuốc P405.
// Emergency care uses the separate EAST ambulance entrance and never passes
// through the main hall (no P404/P203/P204/P303 in the emergency journey).
// Pure data + pure lookups only: no RAW/rect/door values are changed.

export type ClinicJourneyStep = { roomId: string; role: string; note?: string };

export type ClinicJourney = { id: string; title: string; description: string; steps: ClinicJourneyStep[] };

export const CLINIC_JOURNEYS: ClinicJourney[] = [
  {
    id: "kham-thuong",
    title: "Khám thường",
    description: "Luồng khám ngoại trú cơ bản: cổng chính, tiếp đón, phòng chờ, khám chuyên khoa rồi lấy thuốc tại nhà thuốc.",
    steps: [
      { roomId: "p404", role: "Cổng chính / sảnh vào" },
      { roomId: "p203", role: "Tiếp đón & đăng ký khám" },
      { roomId: "p303", role: "Phòng chờ", note: "Chờ đến lượt vào phòng khám" },
      { roomId: "p101", role: "Phòng khám chuyên khoa", note: "Ví dụ: Nội tổng quát; thay bằng phòng khám đúng chuyên khoa của người bệnh" },
      { roomId: "p405", role: "Nhà thuốc", note: "Bước cuối: phát thuốc theo đơn" },
    ],
  },
  {
    id: "kham-bhyt",
    title: "Khám có BHYT",
    description: "Như khám thường nhưng qua quầy Bảo hiểm y tế sau tiếp đón, và có thể làm xét nghiệm trước khi lấy thuốc.",
    steps: [
      { roomId: "p404", role: "Cổng chính / sảnh vào" },
      { roomId: "p203", role: "Tiếp đón & đăng ký khám" },
      { roomId: "p204", role: "Bảo hiểm y tế (BHYT)", note: "Tiếp nhận thẻ, tra cứu quyền lợi" },
      { roomId: "p303", role: "Phòng chờ" },
      { roomId: "p101", role: "Phòng khám chuyên khoa", note: "Ví dụ: Nội tổng quát; thay bằng phòng khám đúng chuyên khoa" },
      { roomId: "p202", role: "Xét nghiệm (Lab)" },
      { roomId: "p405", role: "Nhà thuốc", note: "Bước cuối: phát thuốc theo đơn (gồm thuốc BHYT)" },
    ],
  },
  {
    id: "can-lam-sang-xet-nghiem",
    title: "Cận lâm sàng / Xét nghiệm",
    description: "Sau khám, người bệnh đi các phòng cận lâm sàng (xét nghiệm, chẩn đoán hình ảnh, siêu âm/thăm dò) rồi quay lại nhà thuốc.",
    steps: [
      { roomId: "p404", role: "Cổng chính / sảnh vào" },
      { roomId: "p203", role: "Tiếp đón & đăng ký khám" },
      { roomId: "p303", role: "Phòng chờ" },
      { roomId: "p101", role: "Phòng khám chuyên khoa", note: "Bác sĩ chỉ định cận lâm sàng" },
      { roomId: "p202", role: "Xét nghiệm (Lab)" },
      { roomId: "p205", role: "Chẩn đoán hình ảnh" },
      { roomId: "p304", role: "Siêu âm & thăm dò chức năng" },
      { roomId: "p405", role: "Nhà thuốc", note: "Bước cuối nếu có đơn thuốc" },
    ],
  },
  {
    id: "san-phu-khoa-thai",
    title: "Khám thai / Sản phụ khoa",
    description: "Sản phụ khoa (P301) kết hợp siêu âm sản (P304) và xét nghiệm (P202) trong cùng một lượt khám thai.",
    steps: [
      { roomId: "p404", role: "Cổng chính / sảnh vào" },
      { roomId: "p203", role: "Tiếp đón & đăng ký khám" },
      { roomId: "p303", role: "Phòng chờ" },
      { roomId: "p301", role: "Sản phụ khoa", note: "Khám thai định kỳ / khám phụ khoa" },
      { roomId: "p304", role: "Siêu âm & thăm dò chức năng", note: "Siêu âm sản theo chỉ định" },
      { roomId: "p202", role: "Xét nghiệm (Lab)" },
      { roomId: "p405", role: "Nhà thuốc", note: "Bước cuối nếu có đơn thuốc" },
    ],
  },
  {
    id: "cap-cuu-phau-thuat",
    title: "Cấp cứu / Phẫu thuật",
    description: "Đi lối xe cứu thương phía Đông thẳng vào Cấp cứu (P604), không qua sảnh chính/tiếp đón; tiếp tục qua phòng sốc, phòng mổ, hồi tỉnh rồi ICU/CCU khi cần.",
    steps: [
      { roomId: "p604", role: "Cấp cứu (ER) — lối Đông", note: "Vào thẳng từ bãi xe cứu thương phía Đông" },
      { roomId: "p606", role: "Phòng sốc & hồi sức cấp cứu" },
      { roomId: "p602", role: "Phòng mổ / Phẫu thuật" },
      { roomId: "p603", role: "Hồi tỉnh & hậu phẫu" },
      { roomId: "p601", role: "Hồi sức tích cực (ICU)" },
      { roomId: "p605", role: "Hồi sức tim mạch (CCU)", note: "Chuyển tiếp nếu cần theo dõi tim mạch chuyên sâu" },
    ],
  },
  {
    id: "lay-mau-xet-nghiem",
    title: "Lấy máu xét nghiệm",
    description: "Đăng ký rồi lấy máu buổi sáng tại phòng lấy máu cánh Tây (P002), mẫu về Lab (P202), kết quả xong lấy thuốc nếu có đơn.",
    steps: [
      { roomId: "p404", role: "Cổng chính / sảnh vào" },
      { roomId: "p203", role: "Tiếp đón & đăng ký khám" },
      { roomId: "p303", role: "Phòng chờ" },
      { roomId: "p002", role: "Phòng lấy máu", note: "Lấy máu xét nghiệm buổi sáng" },
      { roomId: "p202", role: "Xét nghiệm (Lab)" },
      { roomId: "p405", role: "Nhà thuốc", note: "Chỉ khi có đơn thuốc" },
    ],
  },
  {
    id: "truyen-dich",
    title: "Truyền dịch",
    description: "Sau khám, truyền dịch tại phòng truyền dịch cánh Tây (P003) hoặc khu truyền dịch mở rộng (P704), rồi lấy thuốc nếu có đơn.",
    steps: [
      { roomId: "p404", role: "Cổng chính / sảnh vào" },
      { roomId: "p203", role: "Tiếp đón & đăng ký khám" },
      { roomId: "p303", role: "Phòng chờ" },
      { roomId: "p101", role: "Phòng khám chuyên khoa", note: "Bác sĩ chỉ định truyền dịch; thay bằng phòng khám đúng chuyên khoa" },
      { roomId: "p003", role: "Phòng truyền dịch" },
      { roomId: "p704", role: "Phòng truyền dịch mở rộng", note: "Ca truyền dài / theo dõi" },
      { roomId: "p405", role: "Nhà thuốc", note: "Chỉ khi có đơn thuốc" },
    ],
  },
];


/** Tie-break order when several journeys contain a room with equal specificity:
 *  the plain outpatient journey is the default for shared rooms, then the
 *  most distinctive clinical pathway (emergency, diagnostics, obstetrics,
 *  blood draw, infusion, BHYT variant). Deterministic; keep in sync with CLINIC_JOURNEYS ids. */
const JOURNEY_PRIORITY = [
  "kham-thuong",
  "cap-cuu-phau-thuat",
  "can-lam-sang-xet-nghiem",
  "san-phu-khoa-thai",
  "lay-mau-xet-nghiem",
  "truyen-dich",
  "kham-bhyt",
];

/**
 * Best journey for a room, with its neighbours in that journey.
 * Specificity logic (documented for root/UI), implemented as the
 * JOURNEY_PRIORITY tie-break below plus the journey catalogue itself:
 *   1. Each distinctive room appears as the defining clinical step of its
 *      own journey (P301 sản phụ khoa, P604 cấp cứu, P002 lấy máu) and in
 *      few/no other journeys, so that journey wins for it.
 *   2. Shared infrastructure rooms (P404/P203/P204/P303/P405) appear in
 *      almost every outpatient journey, so they resolve to the default
 *      plain journey `kham-thuong` (first in JOURNEY_PRIORITY).
 *   3. Rooms reused across journeys (e.g. P202 Lab, P304 siêu âm) resolve
 *      to the highest-priority containing journey (P202 -> cận lâm sàng:
 *      it outranks sản-phụ-khoa/lấy-máu/BHYT in JOURNEY_PRIORITY).
 * Returns null when the room is unknown or appears in no journey.
 */
export function getRoomJourney(
  roomId: string,
): { journey: ClinicJourney; index: number; previousRoomId?: string; nextRoomId?: string } | null {
  const candidates = CLINIC_JOURNEYS
    .map((journey) => ({ journey, index: journey.steps.findIndex((s) => s.roomId === roomId) }))
    .filter((c) => c.index >= 0);
  if (candidates.length === 0) return null;
  const priority = (id: string) => {
    const p = JOURNEY_PRIORITY.indexOf(id);
    return p < 0 ? JOURNEY_PRIORITY.length : p;
  };
  candidates.sort(
    (a, b) =>
      priority(a.journey.id) - priority(b.journey.id) ||
      a.journey.id.localeCompare(b.journey.id),
  );
  const { journey, index } = candidates[0];
  return {
    journey,
    index,
    previousRoomId: index > 0 ? journey.steps[index - 1].roomId : undefined,
    nextRoomId: index < journey.steps.length - 1 ? journey.steps[index + 1].roomId : undefined,
  };
}

export interface JourneyLegRoute {
  fromRoomId: string;
  toRoomId: string;
  points: Pt[];
  meters: number;
  /** round(meters / 80m/min); short inter-room hops may be 0 (unlike buildRoute which floors at 1). */
  minutes: number;
}

export interface RouteThroughRoomsResult {
  /** Sum of leg meters (each leg rounded to whole metres). */
  totalMeters: number;
  /** round(totalMeters / 80); computed from the total, so it may differ by 1 from the sum of leg minutes. */
  totalMinutes: number;
  legs: JourneyLegRoute[];
}

/**
 * Route through an ordered list of rooms door-to-door over the existing
 * corridor graph (shared dijkstraPath core with buildRoute/
 * routeBetweenRooms). Returns null if the list is empty, any roomId is
 * unknown, or any leg is unreachable. A single valid room yields zero
 * totals and no legs.
 */
export function routeThroughRooms(roomIds: string[]): RouteThroughRoomsResult | null {
  if (roomIds.length === 0) return null;
  if (roomIds.some((id) => !roomById(id))) return null;
  const legs: JourneyLegRoute[] = [];
  for (let i = 0; i < roomIds.length - 1; i++) {
    const found = dijkstraPath(`door-${roomIds[i]}`, `door-${roomIds[i + 1]}`);
    if (!found) return null;
    const meters = Math.round(found.pxTotal * METRES_PER_UNIT);
    legs.push({
      fromRoomId: roomIds[i],
      toRoomId: roomIds[i + 1],
      points: simplifyPoints(found.rawPoints),
      meters,
      minutes: Math.round(meters / WALK_M_PER_MIN),
    });
  }
  const totalMeters = legs.reduce((sum, leg) => sum + leg.meters, 0);
  return { totalMeters, totalMinutes: Math.round(totalMeters / WALK_M_PER_MIN), legs };
}
