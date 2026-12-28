import type { Metadata } from "next";

// The page owns title + description. This segment adds the canonical URL and
// the Open Graph identity that the page-level metadata block does not set.
// It also wraps /clinic-2d/classic, whose own page metadata overrides both
// fields (a deeper segment wins), so that route keeps its own canonical.
export const metadata: Metadata = {
  openGraph: {
    title: "Bản đồ phòng khám 2D",
    description:
      "Bản đồ 2D tương tác tầng 1 bệnh viện: 48 khoa phòng, tìm phòng và xem đường đi từ cổng chính.",
    url: "/clinic-2d",
    siteName: "QueueLess",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Bản đồ phòng khám 2D",
    description:
      "Bản đồ 2D tương tác tầng 1 bệnh viện: 48 khoa phòng, tìm phòng và xem đường đi từ cổng chính.",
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
