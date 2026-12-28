import type { Metadata } from "next";
import Clinic2DClient from "./Clinic2DClient";

export const metadata: Metadata = {
  title: "Bản đồ phòng khám 2D",
  description:
    "Bản đồ 2D tương tác tầng 1 bệnh viện: 48 khoa phòng, tìm phòng và xem đường đi từ cổng chính.",
};

export default function Clinic2DPage() {
  return <Clinic2DClient />;
}
