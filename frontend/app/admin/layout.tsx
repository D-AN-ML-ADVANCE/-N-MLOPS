import type { Metadata } from "next";

// Route metadata. The page itself is a client component, so it cannot export
// metadata; this server layout segment supplies it. Canonical is set here
// because app/layout.tsx's "/" canonical would otherwise be inherited.
export const metadata: Metadata = {
  title: "Tổng quan quản trị",
  description: "Tổng quan quản trị · QueueLess",
  openGraph: {
    title: "Tổng quan quản trị",
    description: "Tổng quan quản trị · QueueLess",
    url: "/admin",
  },
  alternates: {
    canonical: "/admin",
  },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return children;
}
