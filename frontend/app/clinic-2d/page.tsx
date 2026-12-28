import type { Metadata } from "next";
import Clinic3DClient from "./Clinic3DClient";

export const metadata: Metadata = {
  title: "Bản đồ phòng khám 3D",
  description:
    "Bản đồ 3D tương tác tầng 1 bệnh viện: 48 khoa phòng, xem tổng quan, đi bộ trong phòng và tìm đường từ cổng chính.",
};

export default function Clinic3DPage() {
  return <Clinic3DClient />;
}
