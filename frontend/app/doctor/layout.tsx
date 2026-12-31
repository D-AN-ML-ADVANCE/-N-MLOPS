import type { Metadata } from "next";

// Route metadata. The page itself is a client component, so it cannot export
// metadata; this server layout segment supplies it. Canonical is set here
// because app/layout.tsx's "/" canonical would otherwise be inherited.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  title: "Doctor Console",
  description:
    "Staff-only console for the live OPD queue: call the next patient, start and complete a " +
      "consultation, hold or skip a token.",
  openGraph: {
    title: "Doctor Console",
    description:
      "Staff-only console for the live OPD queue: call the next patient, start and complete a " +
      "consultation, hold or skip a token.",
    url: "/doctor",
  },
  alternates: {
    canonical: "/doctor",
  },
};

export default function DoctorLayout({ children }: { children: React.ReactNode }) {
  return children;
}
