import type { Metadata } from "next";

// The page owns title + description. This segment adds the canonical URL and
// the Open Graph identity that the page-level metadata block does not set.
// Keep the copy here in sync with app/privacy/page.tsx.
export const metadata: Metadata = {
  openGraph: {
    title: "Privacy Policy",
    description:
      "How QueueLess handles patient mobile numbers and visit data: purpose, retention, and your rights.",
    url: "/privacy",
  },
  alternates: {
    canonical: "/privacy",
  },
};

export default function PrivacyLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
