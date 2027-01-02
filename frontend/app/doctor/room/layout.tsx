import type { Metadata } from "next";

// Route metadata. The page itself is a client component, so it cannot export
// metadata; this server layout segment supplies it. Canonical is set here
// because /doctor/room would otherwise inherit the /doctor segment canonical.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  title: "Doctor Room Console | QueueLess",
  description:
    "Staff-only room console: call the next patient, consult, complete, or skip tokens for " +
      "one logical dispatch room.",
  openGraph: {
    title: "Doctor Room Console | QueueLess",
    description:
      "Staff-only room console: call the next patient, consult, complete, or skip tokens for " +
      "one logical dispatch room.",
    url: "/doctor/room",
  },
  alternates: {
    canonical: "/doctor/room",
  },
};

export default function DoctorRoomLayout({ children }: { children: React.ReactNode }) {
  return children;
}
