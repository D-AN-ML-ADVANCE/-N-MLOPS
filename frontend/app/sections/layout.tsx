import type { Metadata } from "next";

// Route metadata. The page itself is a client component, so it cannot export
// metadata; this server layout segment supplies it. Canonical is set here
// because app/layout.tsx's "/" canonical would otherwise be inherited.
export const metadata: Metadata = {
  title: "Chọn vai trò",
  description: "Chọn vai trò · QueueLess",
  openGraph: {
    title: "Chọn vai trò",
    description: "Chọn vai trò · QueueLess",
    url: "/sections",
  },
  alternates: {
    canonical: "/sections",
  },
};

export default function SectionsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
