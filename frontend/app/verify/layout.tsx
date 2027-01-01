import type { Metadata } from "next";

const emailOnly = process.env.NEXT_PUBLIC_EMAIL_ONLY === "true";
const title = emailOnly ? "Verify Your Email" : "Verify Your Mobile";
const description = `Verify your ${emailOnly ? "email address" : "mobile number"} with a one-time password to open your own token, queue position and leave-the-queue actions.`;

// Route metadata. The page itself is a client component, so it cannot export
// metadata; this server layout segment supplies it. Canonical is set here
// because app/layout.tsx's "/" canonical would otherwise be inherited.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  title,
  description,
  openGraph: {
    title,
    description,
    url: "/verify",
  },
  alternates: {
    canonical: "/verify",
  },
};

export default function VerifyLayout({ children }: { children: React.ReactNode }) {
  return children;
}
