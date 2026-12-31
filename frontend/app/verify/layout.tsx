import type { Metadata } from "next";

// Route metadata. The page itself is a client component, so it cannot export
// metadata; this server layout segment supplies it. Canonical is set here
// because app/layout.tsx's "/" canonical would otherwise be inherited.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  title: "Verify Your Mobile",
  description:
    "Verify your mobile number with a one-time password to open your own token, queue position " +
      "and leave-the-queue actions.",
  openGraph: {
    title: "Verify Your Mobile",
    description:
      "Verify your mobile number with a one-time password to open your own token, queue position " +
      "and leave-the-queue actions.",
    url: "/verify",
  },
  alternates: {
    canonical: "/verify",
  },
};

export default function VerifyLayout({ children }: { children: React.ReactNode }) {
  return children;
}
