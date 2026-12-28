import type { Metadata } from "next";

// Route metadata. The page itself is a client component, so it cannot export
// metadata; this server layout segment supplies it. Canonical is set here
// because app/layout.tsx's "/" canonical would otherwise be inherited.
// A deeper segment wins, so /reception/twin no longer inherits /reception.
export const metadata: Metadata = {
  title: "Bản sao số khu khám",
  description: "Bản sao số khu khám · QueueLess",
  openGraph: {
    title: "Bản sao số khu khám",
    description: "Bản sao số khu khám · QueueLess",
    url: "/reception/twin",
  },
  alternates: {
    canonical: "/reception/twin",
  },
};

export default function ReceptionTwinLayout({ children }: { children: React.ReactNode }) {
  return children;
}
