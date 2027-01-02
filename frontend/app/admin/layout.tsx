import type { Metadata } from "next";

// Route metadata. The page itself is a client component, so it cannot export
// metadata; this server layout segment supplies it. Canonical is set here
// because app/layout.tsx's "/" canonical would otherwise be inherited.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  title: "Admin Dashboard",
  description:
    "Staff-only QueueLess console: live queue state per department, today's visit records, and " +
      "the operator tools behind the public board.",
  openGraph: {
    title: "Admin Dashboard",
    description:
      "Staff-only QueueLess console: live queue state per department, today's visit records, and " +
      "the operator tools behind the public board.",
    url: "/admin",
  },
  alternates: {
    canonical: "/admin",
  },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return children;
}
