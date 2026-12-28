import type { Metadata } from "next";

// Route metadata. The page itself is a client component, so it cannot export
// metadata; this server layout segment supplies it. Canonical is set here
// because app/layout.tsx's "/" canonical would otherwise be inherited.
export const metadata: Metadata = {
  title: "Xác thực số điện thoại",
  description: "Xác thực số điện thoại · QueueLess",
  openGraph: {
    title: "Xác thực số điện thoại",
    description: "Xác thực số điện thoại · QueueLess",
    url: "/verify",
  },
  alternates: {
    canonical: "/verify",
  },
};

export default function VerifyLayout({ children }: { children: React.ReactNode }) {
  return children;
}
