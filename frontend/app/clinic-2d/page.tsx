import type { Metadata } from "next";
import Clinic2DClient from "./Clinic2DClient";

export const metadata: Metadata = {
  title: "Bản đồ phòng khám 2D",
  description:
    "Sơ đồ mặt bằng 2D tầng 1 bệnh viện: 48 khoa phòng, tìm phòng khám, xem bác sĩ, giờ khám và tìm đường từ cổng chính.",
};

export default function Clinic2DPage() {
  return <Clinic2DClient />;
}
