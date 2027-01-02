import type { Metadata } from "next";

// Route metadata. The page itself is a client component, so it cannot export
// metadata; this server layout segment supplies it. Canonical is set here
// because /admin/rooms would otherwise inherit the /admin segment canonical.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  title: "Rooms & Shifts | QueueLess",
  description:
    "Staff-only admin dispatch setup: room schedules, shift windows, and room availability " +
      "for the OPD flow.",
  openGraph: {
    title: "Rooms & Shifts | QueueLess",
    description:
      "Staff-only admin dispatch setup: room schedules, shift windows, and room availability " +
      "for the OPD flow.",
    url: "/admin/rooms",
  },
  alternates: {
    canonical: "/admin/rooms",
  },
};

export default function AdminRoomsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
