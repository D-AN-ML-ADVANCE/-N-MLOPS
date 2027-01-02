/**
 * Locale-aware display strings for the 2D/3D clinic directory (v125).
 *
 * The catalog (lib/clinic2d-data.ts) ships Vietnamese source text. English
 * is the only translated target here: the on-map labels cannot use
 * `room.nameEn` verbatim because a 114x92 SVG cell fits ~19 Latin chars per
 * line (measured, probe_v125_svg_budget), so ROOM_LABEL_EN holds authored
 * short lines that stay inside that budget.
 *
 * Every table key is the exact Vietnamese string from the catalog, so a
 * missing entry falls back to the Vietnamese text instead of rendering blank.
 * These are SVG/canvas map strings, not part of the shared i18n dictionary,
 * so lib/i18n.tsx keeps its en/hi key parity (v121 i18n gate).
 */

import {
  CATEGORY_LABELS, CLINIC_JOURNEYS, ZONE_LABELS, ROOM_NAMES,
  type ClinicCategory, type ClinicRoom, type ClinicZone,
} from "@/lib/clinic2d-data";

export const isEnLocale = (locale: string) => locale !== "vi";

// --- short on-map labels (1-2 lines, width-budget checked) ---------------
const ROOM_LABEL_EN: Record<string, string[]> = {
  P001: ["Vaccination", "& Prevention"],
  P002: ["Blood", "Collection"],
  P003: ["IV Infusion", "Room"],
  P004: ["Information", "Desk"],
  P005: ["Hospital", "Cafeteria"],
  P006: ["Call Center", "& Remote Support"],
  P101: ["Internal", "Medicine"],
  P102: ["Cardiology"],
  P103: ["Respiratory", "Medicine"],
  P104: ["Neurology", "& Stroke"],
  P105: ["Digestive", "Medicine"],
  P106: ["Lecture Hall", "& Training"],
  P201: ["Pediatrics"],
  P202: ["Laboratory", "(Lab)"],
  P203: ["Reception", "& Registration"],
  P204: ["Health Ins.", "(BHYT)"],
  P205: ["Diagnostic", "Imaging"],
  P206: ["General", "Surgery"],
  P301: ["Obstetrics", "& Gynecology"],
  P302: ["VIP Clinic", "On-demand"],
  P303: ["Main Waiting", "Hall"],
  P304: ["Ultrasound", "& Testing"],
  P305: ["Endoscopy"],
  P306: ["Orthopedics", "& Trauma"],
  P401: ["Ophthalmology"],
  P402: ["ENT (Ear,", "Nose, Throat)"],
  P403: ["Dental", "& Facial"],
  P404: ["Main Hall", "& Entrance"],
  P405: ["Hospital", "Pharmacy"],
  P406: ["Dermatology"],
  P501: ["Bone & Joint"],
  P502: ["Endocrinology", "& Diabetes"],
  P503: ["Trad. Medicine", "& Rehab"],
  P504: ["Mental Health", "Clinic"],
  P505: ["Nutrition", "Clinic"],
  P506: ["Pre-op &", "Anesthesia"],
  P601: ["Intensive Care", "Unit (ICU)"],
  P602: ["Operating", "Theatre"],
  P603: ["Recovery", "& Post-op"],
  P604: ["Emergency", "Room (ER)"],
  P605: ["Cardiac Care", "Unit (CCU)"],
  P606: ["Resuscitation", "Bay"],
  P701: ["Blood Bank"],
  P702: ["Medical", "Records"],
  P703: ["Sterile", "Supply"],
  P704: ["Infusion", "Suite"],
  P705: ["On-call", "Doctor"],
  P706: ["Health", "Screening"],
};

// --- services, hours, journey copy, relation reasons ---------------------
const TEXT_EN: Record<string, string> = {
  "06:00–20:00": "06:00–20:00",
  "06:00–21:00": "06:00–21:00",
  "06:30–11:00": "06:30–11:00",
  "06:30–17:00": "06:30–17:00",
  "07:00–16:30": "07:00–16:30",
  "07:00–17:00": "07:00–17:00",
  "07:00–20:00": "07:00–20:00",
  "07:00–21:00": "07:00–21:00",
  "07:30–16:30": "07:30–16:30",
  "08:00–17:00": "08:00–17:00",
  "24/7": "24/7",
  "24/7 — Hạn chế thăm người bệnh": "24/7 — Restricted visiting hours",
  "24/7 — Khu vực vô trùng": "24/7 — Sterile area",
  "24/7 — Trực ca": "24/7 — On-call shift",
  "Bàn làm việc ca": "Shift duty desk",
  "Bác sĩ chuyên khoa đầu ngành": "Lead specialist physician",
  "Bác sĩ chỉ định cận lâm sàng": "Doctor orders diagnostic tests",
  "Bác sĩ chỉ định truyền dịch; thay bằng phòng khám đúng chuyên khoa": "Doctor orders IV infusion; replace with the correct specialist clinic",
  "Bó bột, nẹp cố định": "Casting & splinting",
  "Bước cuối nếu có đơn thuốc": "Final step if a prescription is issued",
  "Bước cuối: phát thuốc theo đơn": "Final step: prescription dispensing",
  "Bước cuối: phát thuốc theo đơn (gồm thuốc BHYT)": "Final step: prescription dispensing (including BHYT medicines)",
  "Bảo hiểm y tế (BHYT)": "Health insurance (BHYT)",
  "CT Scanner": "CT scanner",
  "Ca truyền dài / theo dõi": "Long infusion / monitoring",
  "Camera an ninh, bảo vệ trực": "Security cameras, on-duty guards",
  "Chuyển tiếp nếu cần theo dõi tim mạch chuyên sâu": "Transfer if advanced cardiac monitoring is needed",
  "Châm cứu, xoa bóp": "Acupuncture & massage",
  "Chăm sóc hậu phẫu": "Post-operative care",
  "Chẩn đoán hình ảnh": "Diagnostic imaging",
  "Chỉ khi có đơn thuốc": "Only if a prescription is issued",
  "Chờ đến lượt vào phòng khám": "Wait for your turn at the clinic",
  "Chụp X-quang phổi": "Chest X-ray",
  "Cánh Tây — Dịch vụ khám": "West Wing — Outpatient services",
  "Cánh Đông — Cấp cứu & Phẫu thuật": "East Wing — Emergency & Surgery",
  "Cùng khu vực Cánh Tây": "Same area: West Wing",
  "Cùng khu vực Cánh Đông": "Same area: East Wing",
  "Cùng khu vực Tòa nhà chính": "Same area: Main Building",
  "Cùng nhóm cấp cứu & phẫu thuật": "Same group: emergency & surgery",
  "Cùng nhóm cận lâm sàng": "Same group: diagnostics",
  "Cùng nhóm dịch vụ bệnh viện": "Same group: hospital services",
  "Cùng nhóm hội trường & đào tạo": "Same group: lecture hall & training",
  "Cùng nhóm phòng khám chuyên khoa": "Same group: specialist clinics",
  "Cùng nhóm tiếp đón & hành chính": "Same group: reception & administration",
  "Cấp cứu & Phẫu thuật": "Emergency & Surgery",
  "Cấp cứu (ER) — lối Đông": "Emergency (ER) — East entrance",
  "Cấp cứu / Phẫu thuật": "Emergency / Surgery",
  "Cận lâm sàng & Chẩn đoán": "Diagnostics & Testing",
  "Cận lâm sàng / Xét nghiệm": "Diagnostics / Lab tests",
  "Cổng chính / sảnh vào": "Main gate / entrance lobby",
  "Dịch vụ bệnh viện": "Hospital services",
  "Dịch vụ máu, chế phẩm máu": "Blood & blood products services",
  "Ghế chờ cho bệnh nhân": "Patient waiting seats",
  "Gây mê nội soi": "Endoscopy anesthesia",
  "Gói khám sức khỏe định kỳ": "Periodic health check-up package",
  "Hướng dẫn thủ tục": "Procedure guidance",
  "Hấp vô khuẩn dụng cụ": "Steam sterilization of instruments",
  "Hỏi đường, hướng dẫn khoa phòng": "Directions & department guidance",
  "Hồi sức tim mạch (CCU)": "Coronary care unit (CCU)",
  "Hồi sức tim phổi (CPR)": "Cardiopulmonary resuscitation (CPR)",
  "Hồi sức tích cực (ICU)": "Intensive care unit (ICU)",
  "Hồi tỉnh & hậu phẫu": "Recovery & post-operative care",
  "Hỗ trợ người bệnh mới": "New patient support",
  "Hỗ trợ đăng ký khám từ xa": "Remote appointment registration support",
  "Hội thảo chuyên khoa": "Specialist seminars",
  "Hội trường & Đào tạo": "Lecture hall & Training",
  "Khám & nhổ răng": "Dental check-up & extraction",
  "Khám có BHYT": "Visit with BHYT",
  "Khám da, dị ứng": "Dermatology & allergy clinic",
  "Khám khớp, cột sống": "Joint & spine clinic",
  "Khám khớp, gout": "Joint & gout clinic",
  "Khám mắt, đo thị lực": "Eye exam & vision testing",
  "Khám ngoại khoa": "General surgery clinic",
  "Khám phụ khoa": "Gynecology clinic",
  "Khám thai / Sản phụ khoa": "Prenatal / OB-GYN visit",
  "Khám thai định kỳ": "Routine prenatal check-up",
  "Khám thai định kỳ / khám phụ khoa": "Routine prenatal / gynecology check-up",
  "Khám thường": "Regular visit",
  "Khám thần kinh": "Neurology clinic",
  "Khám tiêu hóa": "Gastroenterology clinic",
  "Khám trẻ em": "Pediatrics clinic",
  "Khám tâm lý, tâm thần kinh": "Psychology & psychiatry clinic",
  "Khám tổng quát": "General check-up",
  "Khám đái tháo đường": "Diabetes clinic",
  "Kê đơn kính thuốc": "Prescription glasses",
  "Luồng khám ngoại trú cơ bản: cổng chính, tiếp đón, phòng chờ, khám chuyên khoa rồi lấy thuốc tại nhà thuốc.": "Standard outpatient flow: main entrance, reception, waiting hall, specialist clinic, then collect medicines at the pharmacy.",
  "Lưu trữ hồ sơ điều trị": "Treatment record storage",
  "Lấy cao răng": "Teeth scaling",
  "Lấy máu xét nghiệm": "Blood sampling",
  "Lấy máu xét nghiệm buổi sáng": "Morning blood sampling",
  "Lấy máu đường huyết": "Blood glucose sampling",
  "Lối vào chính của bệnh viện": "Main hospital entrance",
  "MRI": "MRI scan",
  "Màn hình hiển thị số thứ tự": "Queue number display screen",
  "Máy tạo nhịp, bóng đối xung": "Pacemaker & intra-aortic balloon pump",
  "Nhà thuốc": "Pharmacy",
  "Như khám thường nhưng qua quầy Bảo hiểm y tế sau tiếp đón, và có thể làm xét nghiệm trước khi lấy thuốc.": "Like a regular visit but via the Health insurance counter after reception, and tests may be done before collecting medicines.",
  "Nội soi TMH": "ENT endoscopy",
  "Nội soi dạ dày": "Gastroscopy",
  "Nội soi đại tràng": "Colonoscopy",
  "Phát số thứ tự": "Queue number issuing",
  "Phát thuốc theo đơn": "Prescription dispensing",
  "Phòng chờ": "Waiting area",
  "Phòng chờ riêng": "Private waiting room",
  "Phòng khám chuyên khoa": "Specialist clinics",
  "Phòng lấy máu": "Blood collection room",
  "Phòng mổ / Phẫu thuật": "Operating room / Surgery",
  "Phòng sốc & hồi sức cấp cứu": "Shock room & emergency resuscitation",
  "Phòng truyền dịch": "IV infusion room",
  "Phòng truyền dịch mở rộng": "Extended IV infusion room",
  "Phẫu thuật cấp cứu": "Emergency surgery",
  "Phẫu thuật theo lịch": "Scheduled surgery",
  "Rửa tai, hút mũi": "Ear irrigation & nasal suction",
  "Sao chép hồ sơ theo yêu cầu": "Record copying on request",
  "Sau khám, người bệnh đi các phòng cận lâm sàng (xét nghiệm, chẩn đoán hình ảnh, siêu âm/thăm dò) rồi quay lại nhà thuốc.": "After the visit, patients go to the diagnostic rooms (lab tests, imaging, ultrasound/functional testing) then return to the pharmacy.",
  "Sau khám, truyền dịch tại phòng truyền dịch cánh Tây (P003) hoặc khu truyền dịch mở rộng (P704), rồi lấy thuốc nếu có đơn.": "After the visit, receive IV infusion at the West Wing infusion room (P003) or the extended infusion area (P704), then collect medicines if prescribed.",
  "Sinh hóa, miễn dịch": "Biochemistry & immunology",
  "Siêu âm & thăm dò chức năng": "Ultrasound & functional testing",
  "Siêu âm khớp": "Joint ultrasound",
  "Siêu âm sản": "Obstetric ultrasound",
  "Siêu âm sản theo chỉ định": "Obstetric ultrasound as ordered",
  "Siêu âm tim": "Echocardiography",
  "Siêu âm ổ bụng": "Abdominal ultrasound",
  "Suất ăn cho bệnh nhân và nhân viên": "Meals for patients and staff",
  "Sản phụ khoa": "OB-GYN",
  "Sản phụ khoa (P301) kết hợp siêu âm sản (P304) và xét nghiệm (P202) trong cùng một lượt khám thai.": "OB-GYN (P301) combined with obstetric ultrasound (P304) and lab tests (P202) in the same prenatal visit.",
  "Sổ tiêm chủng": "Vaccination record book",
  "Thanh toán viện phí": "Hospital fee payment",
  "Thay băng, cắt chỉ": "Dressing change & suture removal",
  "Theo dõi bệnh nhân nặng": "Critical patient monitoring",
  "Theo dõi bệnh nhân tim mạch": "Cardiac patient monitoring",
  "Theo dõi dấu sinh tồn": "Vital signs monitoring",
  "Theo dõi sau gây mê": "Post-anesthesia monitoring",
  "Theo dõi tăng trưởng": "Growth monitoring",
  "Thuốc BHYT": "BHYT-covered medicines",
  "Thở máy, lọc máu liên tục": "Mechanical ventilation & CRRT",
  "Tiêm chủng mở rộng": "Expanded immunization program",
  "Tiêm vắc-xin (trẻ em & người lớn)": "Vaccination (children & adults)",
  "Tiếp nhận cấp cứu ngoại viện": "Pre-hospital emergency intake",
  "Tiếp nhận thẻ BHYT": "BHYT card processing",
  "Tiếp nhận thẻ, tra cứu quyền lợi": "Card intake & benefits lookup",
  "Tiếp đón & Hành chính": "Reception & Administration",
  "Tiếp đón & đăng ký khám": "Reception & appointment registration",
  "Tiệt khuẩn dụng cụ": "Instrument sterilization",
  "Tra cứu quyền lợi": "Benefits lookup",
  "Truyền dịch": "IV infusion",
  "Truyền dịch ca dài": "Long-shift IV infusion",
  "Truyền dịch theo chỉ định bác sĩ": "IV infusion by doctor's order",
  "Trám răng, chỉnh nha": "Dental filling & orthodontics",
  "Trực ca đêm": "Night on-call shift",
  "Tuyến giáp, rối loạn hormon": "Thyroid & hormone disorders",
  "Tòa nhà chính": "Main Building",
  "Tư vấn chế độ ăn bệnh lý": "Therapeutic diet counseling",
  "Tư vấn dinh dưỡng bệnh lý": "Clinical nutrition counseling",
  "Tư vấn dùng thuốc": "Medication counseling",
  "Tư vấn gây mê": "Anesthesia counseling",
  "Tư vấn nội soi": "Endoscopy counseling",
  "Tư vấn phẫu thuật": "Surgical counseling",
  "Tư vấn phẫu thuật amidan": "Tonsil surgery counseling",
  "Tư vấn rối loạn lo âu, mất ngủ": "Anxiety & insomnia counseling",
  "Tư vấn sức khỏe": "Health counseling",
  "Tư vấn thay khớp": "Joint replacement counseling",
  "Tư vấn đặt lịch qua điện thoại": "Phone appointment booking",
  "Tầm soát ung thư cổ tử cung": "Cervical cancer screening",
  "Tập phục hồi chức năng": "Rehabilitation exercises",
  "Vào thẳng từ bãi xe cứu thương phía Đông": "Direct entry from the East ambulance bay",
  "Ví dụ: Nội tổng quát; thay bằng phòng khám đúng chuyên khoa": "Example: General internal medicine; replace with the correct specialist clinic",
  "Ví dụ: Nội tổng quát; thay bằng phòng khám đúng chuyên khoa của người bệnh": "Example: General internal medicine; replace with the patient's correct specialist clinic",
  "Vật lý trị liệu": "Physiotherapy",
  "X-quang": "X-ray",
  "Xét nghiệm (Lab)": "Laboratory tests (Lab)",
  "Xét nghiệm hòa hợp nhóm máu": "Blood group cross-matching test",
  "Xét nghiệm máu": "Blood test",
  "Xét nghiệm nước tiểu": "Urine test",
  "Xét nghiệm nấm da": "Fungal skin test",
  "Xét nghiệm phân": "Stool test",
  "Xử trí tuần hoàn": "Circulatory management",
  "Đi lối xe cứu thương phía Đông thẳng vào Cấp cứu (P604), không qua sảnh chính/tiếp đón; tiếp tục qua phòng sốc, phòng mổ, hồi tỉnh rồi ICU/CCU khi cần.": "Take the East ambulance entrance straight into Emergency (P604), bypassing the main lobby/reception; continue through the shock room, operating room, recovery, then ICU/CCU if needed.",
  "Điều trị hen, COPD": "Asthma & COPD treatment",
  "Điều trị mụn, sẹo": "Acne & scar treatment",
  "Điện não đồ": "Electroencephalography (EEG)",
  "Điện tim, điện não": "ECG & EEG",
  "Điện tâm đồ": "Electrocardiogram (ECG)",
  "Đo chức năng hô hấp": "Pulmonary function testing",
  "Đo huyết áp 24h": "24-hour blood pressure monitoring",
  "Đo huyết áp, xét nghiệm tổng quát": "Blood pressure check & general tests",
  "Đo huyết áp, đường huyết": "Blood pressure & blood glucose check",
  "Đo nhãn áp": "Intraocular pressure measurement",
  "Đào tạo nhân viên y tế": "Medical staff training",
  "Đánh giá chỉ số cơ thể": "Body metrics assessment",
  "Đánh giá nguy cơ đột quỵ": "Stroke risk assessment",
  "Đánh giá trước phẫu thuật": "Pre-operative assessment",
  "Đăng ký khám bệnh": "Patient registration",
  "Bàn lễ tân": "Reception desk",
  "Máy QR nhận vé": "QR ticket kiosks",
  "Sảnh xếp hàng lấy số": "Ticket queue",
  "Đăng ký rồi lấy máu buổi sáng tại phòng lấy máu cánh Tây (P002), mẫu về Lab (P202), kết quả xong lấy thuốc nếu có đơn.": "Register, then give a morning blood sample at the West Wing blood collection room (P002); samples go to the Lab (P202); after results, collect medicines if prescribed.",
  "Đồ uống, điểm tâm": "Drinks & snacks",
  "Ưu tiên 1 — vào thẳng": "Priority 1 — direct entry",
  "Ưu tiên không chờ lâu": "Priority: no long wait",
};

// --- static map copy (zone headers, entrance, ER bay, exits, lifts) ------
export interface MapCopy {
  zoneWest: string; zoneMain: string; zoneEast: string;
  gate: string; parking: string;
  bay1: string; bay2: string;
  exitWest: string; exitEast: string; lift: string; compass: string;
  motorbikeParking: string; carParking: string;
}

/**
 * English map copy. Every EN string was measured (probe_v125_backdrop_en,
 * probe_v125_backdrop_alts, probe_v125_westwing, probe_v125_parkinglot) to be
 * no wider than the Vietnamese original, so the 470-node backdrop layout and
 * the v96 bay geometry (x1012-1190 gap) do not move.
 */
const MAP_COPY_EN: MapCopy = {
  zoneWest: "WEST WING",
  zoneMain: "MAIN BUILDING",
  zoneEast: "EMERGENCY & SURGERY",
  gate: "★ MAIN GATE — HALL P404",
  parking: "Front parking · Bikes / cars",
  bay1: "AMBULANCE BAY",
  bay2: "Emergency entry (East) →",
  exitWest: "⇤ West fire exit",
  exitEast: "⇥ East fire exit",
  lift: "LIFT ↑↓",
  compass: "N",
  motorbikeParking: "MOTORBIKES",
  carParking: "CAR PARK",
};

/** Vietnamese originals: byte-identical to the pre-v125 hardcoded copy. */
const MAP_COPY_VI: MapCopy = {
  zoneWest: "CÁNH TÂY — DỊCH VỤ KHÁM",
  zoneMain: "TÒA NHÀ CHÍNH",
  zoneEast: "CẤP CỨU & PHẪU THUẬT",
  gate: "★ CỔNG CHÍNH — SẢNH P404",
  parking: "Bãi xe phía trước · Xe máy / ô tô",
  bay1: "BÃI XE CỨU THƯƠNG",
  bay2: "Lối vào cấp cứu (Đông) →",
  exitWest: "⇤ Lối thoát hiểm Tây",
  exitEast: "⇥ Lối thoát hiểm Đông",
  lift: "THANG ↑↓",
  compass: "B",
  motorbikeParking: "BÃI XE MÁY",
  carParking: "BÃI XE Ô TÔ",
};

export function mapCopyFor(locale: string): MapCopy {
  return isEnLocale(locale) ? MAP_COPY_EN : MAP_COPY_VI;
}

// --- room text -----------------------------------------------------------
/** Prefer the localized department name, retaining the original signage as a subtitle. */
export function roomNameFor(room: ClinicRoom, locale: string): string {
  return ROOM_NAMES[room.code]?.[locale] ?? (isEnLocale(locale) ? room.nameEn : room.nameVi);
}

/** The other language, shown as the secondary line under the room title. */
export function roomNameAltFor(room: ClinicRoom, locale: string): string {
  return isEnLocale(locale) ? room.nameVi : room.nameEn;
}

/** Short lines drawn inside the SVG cell / 3D sprite (max 2). */
export function roomLabelLinesFor(room: ClinicRoom, locale: string): string[] {
  if (!isEnLocale(locale)) return room.labelLines;
  const name = ROOM_NAMES[room.code]?.[locale];
  if (name) {
    // Use an authored short label rather than truncate a long word on a door.
    const limit = locale === "zh" ? 9 : 18;
    if (name.length <= limit) return [name];
    const split = name.lastIndexOf(" ", limit);
    if (split > 0 && name.length - split - 1 <= limit) return [name.slice(0, split), name.slice(split + 1)];
  }
  return ROOM_LABEL_EN[room.code] ?? [room.nameEn];
}

/** Doctor line: English drops the Vietnamese `BS. ` (doctor) prefix. */
export function doctorLabelFor(doctor: string, locale: string): string {
  if (!isEnLocale(locale)) return doctor;
  return doctor.startsWith("BS. ") ? doctor.slice(4) : doctor;
}

/** Translate one catalog string (service, hour range, journey text). */
export function textFor(value: string, locale: string): string {
  return (isEnLocale(locale) && TEXT_EN[value]) || value;
}

export function servicesFor(services: string[], locale: string): string[] {
  return isEnLocale(locale) ? services.map((s) => TEXT_EN[s] ?? s) : services;
}

/** Full zone label, e.g. "West Wing — Outpatient services". */
export function zoneLabelFor(zone: ClinicZone, locale: string): string {
  return textFor(ZONE_LABELS[zone], locale);
}

/** Full category label, e.g. "Diagnostics & Testing". */
export function categoryLabelFor(category: ClinicCategory, locale: string): string {
  return textFor(CATEGORY_LABELS[category], locale);
}

/** Short zone chip text: "West Wing" / "Main Building" / "Cấp cứu". */
export function zoneShortFor(zone: ClinicZone, locale: string): string {
  const local: Record<string, string[]> = {
    es: ["Ala oeste", "Ala este", "Edificio principal"], fr: ["Aile ouest", "Aile est", "Bâtiment principal"],
    zh: ["西翼", "东翼", "主楼"], hi: ["पश्चिमी विंग", "पूर्वी विंग", "मुख्य भवन"],
  };
  if (local[locale]) return local[locale][zone === "west" ? 0 : zone === "east" ? 1 : 2];
  if (isEnLocale(locale)) return zone === "west" ? "West Wing" : zone === "east" ? "East Wing" : "Main Building";
  return zone === "west" ? "Cánh Tây" : zone === "east" ? "Cấp cứu" : "Tòa chính";
}

/** Spoken/written long zone name used in chip titles and sr-only text. */
export function zoneLongFor(zone: ClinicZone, locale: string): string {
  if (isEnLocale(locale)) return zone === "west" ? "West Wing" : zone === "east" ? "Emergency and surgery" : "Main Building";
  return zone === "west" ? "Cánh Tây" : zone === "east" ? "Cấp cứu và phẩu thuật" : "Tòa nhà chính";
}

/** Short category chip text: the head of the full label before " &" / " (". */
export function categoryShortFor(category: ClinicCategory, locale: string): string {
  return categoryLabelFor(category, locale).split(" &")[0].split(" (")[0];
}

/** Long category name used in chip titles (keeps "(group)" disambiguation). */
export function categoryLongFor(category: ClinicCategory, locale: string): string {
  if (isEnLocale(locale)) {
    return category === "kham" ? "Specialist clinics" : category === "canlam" ? "Diagnostics" : category === "capcuu" ? "Emergency (group)" : category === "dichvu" ? "Hospital services" : category === "hanhchinh" ? "Administration" : "Training";
  }
  return category === "kham" ? "Khám chuyên khoa" : category === "canlam" ? "Cận lâm sàng" : category === "capcuu" ? "Cấp cứu (nhóm)" : category === "dichvu" ? "Dịch vụ" : category === "hanhchinh" ? "Hành chính" : "Đào tạo";
}

/** Journey catalogue in the active locale (titles, step roles, notes). */
export const journeysFor = (locale: string) =>
  isEnLocale(locale)
    ? CLINIC_JOURNEYS.map((j) => ({
        ...j,
        title: TEXT_EN[j.title] ?? j.title,
        description: TEXT_EN[j.description] ?? j.description,
        steps: j.steps.map((s) => ({
          ...s,
          role: TEXT_EN[s.role] ?? s.role,
          ...(s.note === undefined ? {} : { note: TEXT_EN[s.note] ?? s.note }),
        })),
      }))
    : CLINIC_JOURNEYS;

/** Relation reasons: some are built at call time (`Cùng dịch vụ: X`). */
const REASON_PREFIX_EN: [RegExp, string][] = [
  [/^Cùng bác sĩ phụ trách: /, "Same doctor: "],
  [/^Cùng dịch vụ: /, "Shared service: "],
  [/^Tên phòng có điểm chung: /, "Shared name word: "],
];

export function reasonFor(reason: string, locale: string): string {
  if (!isEnLocale(locale)) return reason;
  for (const [re, en] of REASON_PREFIX_EN) {
    if (re.test(reason)) return reason.replace(re, en);
  }
  return TEXT_EN[reason] ?? reason;
}

// --- route narration ----------------------------------------------------
const ORIGIN_EN: Record<string, string> = {
  "cổng chính (Sảnh P404)": "main entrance (Hall P404)",
  "bãi xe cứu thương phía Đông": "east ambulance bay",
};

const DIR_EN: [string, string][] = [
  ["sang phải (phía Đông)", "head right (east)"],
  ["sang trái (phía Tây)", "head left (west)"],
  ["xuống phía dưới (phía Nam)", "head down (south)"],
  ["lên phía trên (phía Bắc)", "head up (north)"],
];

const TURN_EN: [string, string][] = [
  ["Quay đầu tại nút giao, đi tiếp khoảng", "Turn around at the junction, continue about"],
  ["Rẽ phải tại nút giao, đi tiếp khoảng", "Turn right at the junction, continue about"],
  ["Rẽ trái tại nút giao, đi tiếp khoảng", "Turn left at the junction, continue about"],
  ["Đi tiếp tại nút giao, đi tiếp khoảng", "Continue at the junction, continue about"],
];

/**
 * Route steps are assembled in lib/clinic2d-data.ts as Vietnamese prose with
 * the room name interpolated. English maps the fixed phrases and swaps the
 * interpolated `nameVi (CODE)` for the room’s English name; the geometry is
 * untouched because the numbers come from the same builder.
 */
export function routeStepFor(step: string, room: ClinicRoom | null, locale: string): string {
  if (!isEnLocale(locale)) return step;
  let out = step;
  if (room) out = out.replaceAll(`${room.nameVi} (${room.code})`, `${roomNameFor(room, locale)} (${room.code})`);
  const m = /^Xuất phát tại (.+?), đi (.+?) khoảng (\d+) m\.$/.exec(out);
  if (m) {
    const origin = ORIGIN_EN[m[1]] ?? m[1];
    const dir = DIR_EN.find(([vi]) => vi === m[2]);
    return `Start at ${origin}, ${dir ? dir[1] : m[2]} about ${m[3]} m.`;
  }
  if (out.startsWith("Đến nơi — ")) {
    const head = out.slice("Đến nơi — ".length).replace(/\. Cửa phòng ngay tại điểm dừng trên sơ đồ\.$/, "");
    return `Arrive at ${head}. The room door is at the stop marker on the map.`;
  }
  if (out.startsWith("Đến ")) return `Go to ${out.slice(4)}`;
  if (out.startsWith("Bạn đang ở ")) return `You are at ${out.slice("Bạn đang ở ".length)}`;
  for (const [vi, en] of TURN_EN) out = out.replace(vi, en);
  return out;
}

/** Origin label for the A/B pill. */
export function routeOriginFor(originLabel: string, locale: string): string {
  return isEnLocale(locale) ? ORIGIN_EN[originLabel] ?? originLabel : originLabel;
}

/** Outpatient journey chain shown in the 3D header ("Gate → Reception → ..."). */
export function journeyChainFor(locale: string): string {
  return isEnLocale(locale)
    ? "Gate \u2192 Reception \u2192 Insurance \u2192 Waiting \u2192 Clinic \u2192 Diagnostics \u2192 Pharmacy"
    : "C\u1ed5ng \u2192 Ti\u1ebfp \u0111\u00f3n \u2192 BHYT \u2192 Ch\u1edd \u2192 Kh\u00e1m \u2192 C\u1eadn l\u00e2m s\u00e0ng \u2192 Nh\u00e0 thu\u1ed1c";
}

/** "Floor 1" vs "Tầng 1" for the location line. */
export function floorLabelFor(locale: string): string {
  const labels: Record<string, string> = { es: "Planta 1", fr: "Étage 1", zh: "1 楼", hi: "मंज़िल 1", vi: "Tầng 1" };
  return labels[locale] ?? "Floor 1";
}

/** Doctor placeholder when a room has none. */
export function roomFunctionFor(locale: string): string {
  return isEnLocale(locale) ? "Function room" : "Phòng chức năng";
}
