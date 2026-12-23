import type { Metadata } from "next";
import Clinic2DClient from "../Clinic2DClient";

export const metadata: Metadata = {
  title: "Bản đồ phòng khám 2D",
  description:
    "Bản đồ 2D nhẹ tầng 1 bệnh viện: 48 khoa phòng, tìm phòng theo tên hoặc mã, lọc theo khu vực và tình trạng, xem đường đi từ cổng chính. Dành cho máy yếu, mạng chậm và trình đọc màn hình.",
  openGraph: {
    title: "Bản đồ phòng khám 2D",
    description:
      "Bản đồ 2D nhẹ tầng 1 bệnh viện: 48 khoa phòng, tìm phòng theo tên hoặc mã, lọc theo khu vực và tình trạng, xem đường đi từ cổng chính. Dành cho máy yếu, mạng chậm và trình đọc màn hình.",
    url: "/clinic-2d/classic",
    siteName: "QueueLess",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Bản đồ phòng khám 2D",
    description:
      "Bản đồ 2D nhẹ tầng 1 bệnh viện: 48 khoa phòng, tìm phòng theo tên hoặc mã, lọc theo khu vực và tình trạng, xem đường đi từ cổng chính. Dành cho máy yếu, mạng chậm và trình đọc màn hình.",
  },
  alternates: {
    canonical: "/clinic-2d/classic",
  },
};

export default function Clinic2DClassicPage() {
  return <Clinic2DClient />;
}
