import type { Metadata } from "next";

// Route metadata. The page itself is a client component, so it cannot export
// metadata; this server layout segment supplies it. Canonical is set here
// because /doctor/room would otherwise inherit the /doctor segment canonical.
export const metadata: Metadata = {
  title: "Điều hành phòng khám",
  description: "Điều hành phòng khám · QueueLess",
  openGraph: {
    title: "Điều hành phòng khám",
    description: "Điều hành phòng khám · QueueLess",
    url: "/doctor/room",
  },
  alternates: {
    canonical: "/doctor/room",
  },
};

export default function DoctorRoomLayout({ children }: { children: React.ReactNode }) {
  return children;
}
