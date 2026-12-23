import type { Metadata } from "next";

// The page owns title + description. This segment adds the canonical URL and
// the Open Graph identity that the page-level metadata block does not set.
// It also wraps /clinic-2d/classic, whose own page metadata overrides both
// fields (a deeper segment wins), so that route keeps its own canonical.
export const metadata: Metadata = {
  openGraph: {
    title: "Bản đồ phòng khám 3D",
    description:
      "Bản đồ 3D tương tác tầng 1 bệnh viện: 48 khoa phòng, xem tổng quan, đi bộ trong phòng và tìm đường từ cổng chính.",
    url: "/clinic-2d",
    siteName: "QueueLess",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Bản đồ phòng khám 3D",
    description:
      "Bản đồ 3D tương tác tầng 1 bệnh viện: 48 khoa phòng, xem tổng quan, đi bộ trong phòng và tìm đường từ cổng chính.",
  },
  alternates: {
    canonical: "/clinic-2d",
  },
};

export default function Clinic2DLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
