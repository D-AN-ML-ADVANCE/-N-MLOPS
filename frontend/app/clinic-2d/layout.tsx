import type { Metadata } from "next";

// The page owns title + description. This segment adds the canonical URL and
// the Open Graph identity that the page-level metadata block does not set.
// It also wraps /clinic-2d/classic, whose own page metadata overrides both
// fields (a deeper segment wins), so that route keeps its own canonical.
export const metadata: Metadata = {
  openGraph: {
    title: "3D Clinic Map — Floor 1",
    description:
      "Explore 48 clinics and service rooms on the hospital's first floor in 3D. Step inside a room or find your way from the main entrance.",
    url: "/clinic-2d",
    siteName: "QueueLess",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "3D Clinic Map — Floor 1",
    description:
      "Explore 48 clinics and service rooms on the hospital's first floor in 3D. Step inside a room or find your way from the main entrance.",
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
