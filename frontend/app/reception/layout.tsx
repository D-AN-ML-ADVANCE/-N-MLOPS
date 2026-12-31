import type { Metadata } from "next";

// Route metadata. The page itself is a client component, so it cannot export
// metadata; this server layout segment supplies it. Canonical is set here
// because app/layout.tsx's "/" canonical would otherwise be inherited.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  title: "Reception Desk",
  description:
    "Staff-only reception desk: issue tokens, assign rooms, transfer or cancel visits, and " +
      "watch the live waiting list.",
  openGraph: {
    title: "Reception Desk",
    description:
      "Staff-only reception desk: issue tokens, assign rooms, transfer or cancel visits, and " +
      "watch the live waiting list.",
    url: "/reception",
  },
  alternates: {
    canonical: "/reception",
  },
};

export default function ReceptionLayout({ children }: { children: React.ReactNode }) {
  return children;
}
