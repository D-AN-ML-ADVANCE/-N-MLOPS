import type { Metadata } from "next";

const emailOnly = process.env.NEXT_PUBLIC_EMAIL_ONLY === "true";

// Route metadata. The page itself is a client component, so it cannot export
// metadata; this server layout segment supplies it. Canonical is set here
// because app/layout.tsx's "/" canonical would otherwise be inherited.
export const metadata: Metadata = {
  title: "Check Your Token",
  description: emailOnly
    ? "Verify your email to view your OPD tokens and live queue position."
    : "Look up an existing OPD token with your mobile number and see its live position, or " +
      "register for a new token if this is your first visit.",
  openGraph: {
    title: "Check Your Token",
    description: emailOnly
      ? "Verify your email to view your OPD tokens and live queue position."
      : "Look up an existing OPD token with your mobile number and see its live position, or " +
      "register for a new token if this is your first visit.",
    url: "/check-token",
  },
  alternates: {
    canonical: "/check-token",
  },
};

export default function CheckTokenLayout({ children }: { children: React.ReactNode }) {
  return children;
}
