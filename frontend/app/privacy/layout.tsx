import type { Metadata } from "next";

const emailOnly = process.env.NEXT_PUBLIC_EMAIL_ONLY === "true";

// The page owns title + description. This segment adds the canonical URL and
// the Open Graph identity that the page-level metadata block does not set.
// Keep the copy here in sync with app/privacy/page.tsx.
export const metadata: Metadata = {
  openGraph: {
    title: "Privacy Policy",
    description: emailOnly
      ? "How QueueLess uses email for sign-in, links visits to a pseudonymous identifier and handles older records."
      : "How QueueLess handles patient mobile numbers and visit data: purpose, retention, and your rights.",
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
