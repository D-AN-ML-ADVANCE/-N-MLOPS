/**
 * Data + routing for the interactive 2D clinic map (/clinic-2d).
 * Pure module (no React): room catalog, floor-plan geometry and a
 * corridor-graph shortest path from the main entrance to any room.
 * Coordinates are SVG units (viewBox 0 0 1200 856). Scale: 1px = 0.18m.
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
export const FLOOR_H = 856;
const COL_X = [265, 390, 515, 640, 765, 890];
const ROOM_W = 114;
const ROW_Y = [60, 186, 312, 438, 564, 690];
const ROOM_H = 92;
/** Horizontal corridor lanes (just below each row of rooms). */
export const LANE_Y = ROW_Y.map((y) => y + ROOM_H + 12);
const GAP_X = [272, 385, 510, 635, 760, 885, 1002];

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
  return { x: 206, y: ROW_Y[row] + ROOM_H / 2 };
}
function eastRect(row: number) {
  return { x: 1025, y: ROW_Y[row], w: 155, h: ROOM_H };
}
function eastDoor(row: number) {
  return { x: 1019, y: ROW_Y[row] + ROOM_H / 2 };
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
  ["p203", "P203", "Tiếp đón & Đăng ký", "Reception & Registration", ["Tiếp đón", "& Đăng ký"], "main", "hanhchinh", "—", "24/7", ["Đăng ký khám bệnh", "Phát số thứ tự", "Hướng dẫn thủ tục"], true, 3, 5],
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
  ["p003", "P003", "Phòng truyền dịch", "IV Infusion Room", ["Phòng", "truyền dịch"], "west", "dichvu", "ĐD. Trần Mỹ Duyên", "07:00–17:00", ["Truyền dịch theo chỉ định bác sĩ", "Theo dõi dấu sinh tồn"], true, 2, 0],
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

function toRoom(raw: Raw, rect: ClinicRoom["rect"], door: ClinicRoom["door"]): ClinicRoom {
  const [id, code, nameVi, nameEn, labelLines, zone, category, doctor, hours, services, open, queueNow, waitMins] = raw;
  return {
    id, code, nameVi, nameEn, labelLines, zone, category, doctor, hours, services,
    open, queueNow, waitMins, rect, door,
    keywords: [normalizeVi(nameVi), normalizeVi(nameEn), code.toLowerCase(), normalizeVi(doctor), ...services.map(normalizeVi)],
  };
}

export const CLINIC_ROOMS: ClinicRoom[] = [
  ...RAW_MAIN.map((raw, i) => toRoom(raw, mainRect(i % 6, Math.floor(i / 6)), mainDoor(i % 6, Math.floor(i / 6)))),
  ...RAW_WEST.map((raw, i) => toRoom(raw, westRect(i), westDoor(i))),
  ...RAW_EAST.map((raw, i) => toRoom(raw, eastRect(i), eastDoor(i))),
];

export const roomById = (id: string) => CLINIC_ROOMS.find((r) => r.id === id);

export function searchRooms(query: string, zone: ClinicZone | "all", category: ClinicCategory | "all"): ClinicRoom[] {
  const terms = normalizeVi(query.trim()).split(/\s+/).filter(Boolean);
  const inScope = CLINIC_ROOMS.filter((r) => {
    if (zone !== "all" && r.zone !== zone) return false;
    if (category !== "all" && r.category !== category) return false;
    return true;
  });
  if (terms.length === 0) return inScope;
  // Multi-term AND match, ranked: exact room code first, then code prefix,
  // then Vietnamese name, then any other field (English name, doctor, service).
  const scored = inScope
    .map((r) => {
      let score = 0;
      for (const term of terms) {
        const code = r.code.toLowerCase();
        if (code === term) score += 100;
        else if (code.includes(term)) score += 40;
        else if (normalizeVi(r.nameVi).includes(term)) score += 20;
        else if (r.keywords.some((k) => k.includes(term))) score += 5;
        else return null;
      }
      return { r, score };
    })
    .filter((x): x is { r: ClinicRoom; score: number } => x !== null);
  scored.sort((a, b) => b.score - a.score);
  return scored.map((x) => x.r);
}

// --- Corridor routing (Dijkstra over lane / spine / door nodes) ------------
export const ENTRANCE_POINT = { x: 697, y: 818 };
export const ER_ENTRANCE_POINT = { x: 1188, y: 484 };
const PX_TO_M = 0.18;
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
  // West spine x=232 and East spine x=1017 (nodes at lanes + room centers)
  const roomCys = ROW_Y.map((y) => y + ROOM_H / 2);
  const westYs = [...new Set([...LANE_Y, ...roomCys])].sort((a, b) => a - b);
  const eastYs = [...new Set([...LANE_Y, ...roomCys])].sort((a, b) => a - b);
  westYs.forEach((y) => addNode(`w${y}`, 232, y));
  eastYs.forEach((y) => addNode(`e${y}`, 1017, y));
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
  addEdge("entrance", "g5-3");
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

function buildSteps(points: Pt[], room: ClinicRoom): string[] {
  const steps: string[] = [];
  if (points.length < 2) return [`Đến ${room.nameVi} (${room.code}).`];
  const segLen = (i: number) => Math.round(dist(points[i], points[i + 1]) * PX_TO_M);
  const d0x = points[1].x - points[0].x;
  const d0y = points[1].y - points[0].y;
  steps.push(
    `Xuất phát tại ${routeOriginLabel(room)}, đi ${dirWord(d0x, d0y)} khoảng ${segLen(0)} m.`,
  );
  for (let i = 1; i < points.length - 1; i++) {
    const px = points[i].x - points[i - 1].x, py = points[i].y - points[i - 1].y;
    const cx = points[i + 1].x - points[i].x, cy = points[i + 1].y - points[i].y;
    const cross = px * cy - py * cx;
    const dot = px * cx + py * cy;
    const horiz = Math.abs(py) < 0.5 && Math.abs(cy) < 0.5;
    const vert = Math.abs(px) < 0.5 && Math.abs(cy) < 0.5;
    const turn = dot < -1 ? "Quay đầu" : horiz && vert ? (cross > 0 ? "Rẽ phải" : "Rẽ trái") : "Đi tiếp";
    steps.push(`${turn} tại nút giao, đi tiếp khoảng ${segLen(i)} m.`);
  }
  steps.push(`Đến nơi — ${room.nameVi} (${room.code}). Cửa phòng ngay tại điểm dừng trên sơ đồ.`);
  return steps;
}

export function buildRoute(roomId: string): RouteResult | null {
  const room = roomById(roomId);
  if (!room) return null;
  buildGraph();
  const start = room.category === "capcuu" ? "erOutside" : "entrance";
  const target = `door-${room.id}`;
  // Dijkstra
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
  if (!prev.has(target) && target !== start) return null;
  const ids: string[] = [];
  let cur: string | undefined = target;
  while (cur) { ids.push(cur); if (cur === start) break; cur = prev.get(cur); }
  ids.reverse();
  const rawPoints = ids.map((id) => nodeCoord.get(id)!);
  // Simplify collinear points
  const points: Pt[] = [];
  rawPoints.forEach((p, i) => {
    if (i === 0 || i === rawPoints.length - 1) { points.push(p); return; }
    const a = rawPoints[i - 1], b = rawPoints[i + 1];
    const collinear =
      (Math.abs(a.x - b.x) < 0.5 && Math.abs(b.x - p.x) < 0.5) ||
      (Math.abs(a.y - b.y) < 0.5 && Math.abs(b.y - p.y) < 0.5);
    if (!collinear) points.push(p);
  });
  let pxTotal = 0;
  for (let i = 0; i < rawPoints.length - 1; i++) pxTotal += dist(rawPoints[i], rawPoints[i + 1]);
  const meters = Math.round(pxTotal * PX_TO_M);
  return {
    points,
    steps: buildSteps(points, room),
    meters,
    minutes: Math.max(1, Math.round(meters / WALK_M_PER_MIN)),
    originLabel: routeOriginLabel(room),
  };
}
