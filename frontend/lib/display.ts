// Translate built-in catalog values for display only. Keep editable API data intact.
const labels: Record<string, string> = {
  "System Administrator": "Quản trị viên hệ thống",
  "Hospital Manager": "Quản lý bệnh viện",
  "Duty Doctor": "Bác sĩ trực",
  "Attending Specialist": "Bác sĩ chuyên khoa",
  "Attending Doctor": "Bác sĩ phụ trách",
  "OPD Room": "Phòng khám",
  "Heart and cardiovascular care": "Khám và điều trị bệnh tim mạch",
  "Primary healthcare & diagnostics": "Khám ban đầu và chẩn đoán",
  "Bone, joint, and trauma care": "Khám xương khớp và chấn thương",
  "Oral health and dental surgery": "Chăm sóc và phẫu thuật răng miệng",
  "Brain, spine, and nerve disorders": "Bệnh lý não, cột sống và thần kinh",
  "Digestive and liver health": "Khám tiêu hóa và gan mật",
  Cardiologist: "Bác sĩ tim mạch",
  Physician: "Bác sĩ đa khoa",
  "Orthopedic Surgeon": "Bác sĩ chấn thương chỉnh hình",
  Dentist: "Bác sĩ nha khoa",
  Neurologist: "Bác sĩ thần kinh",
  Gastroenterologist: "Bác sĩ tiêu hóa",
};

export function displayLabel(value: string | null | undefined) {
  if (!value) return "—";
  if (Object.hasOwn(labels, value)) return labels[value];
  return value.replace(/^Dr\. /, "BS. ").replace(/^Room /, "Phòng ")
    .replace(/\b(\d{1,2})(:\d\d)? (AM|PM)\b/g, (_, h, mm, period) =>
      String(Number(h) % 12 + (period === "PM" ? 12 : 0)).padStart(2, "0") + (mm || ":00"));
}
