import type { Metadata } from "next";

// Route metadata. The page itself is a client component, so it cannot export
// metadata; this server layout segment supplies it. Canonical is set here
// because /admin/rooms would otherwise inherit the /admin segment canonical.
export const metadata: Metadata = {
  title: "Phòng và ca trực",
  description: "Phòng và ca trực · QueueLess",
  openGraph: {
    title: "Phòng và ca trực",
    description: "Phòng và ca trực · QueueLess",
    url: "/admin/rooms",
  },
  alternates: {
    canonical: "/admin/rooms",
  },
};

export default function AdminRoomsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
