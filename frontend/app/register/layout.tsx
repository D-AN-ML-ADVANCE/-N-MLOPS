import type { Metadata } from "next";

// Route metadata. The page itself is a client component, so it cannot export
// metadata; this server layout segment supplies it. Canonical is set here
// because app/layout.tsx's "/" canonical would otherwise be inherited.
export const metadata: Metadata = {
  title: "Đăng ký khám",
  description: "Đăng ký khám · QueueLess",
  openGraph: {
    title: "Đăng ký khám",
    description: "Đăng ký khám · QueueLess",
    url: "/register",
  },
  alternates: {
    canonical: "/register",
  },
};

export default function RegisterLayout({ children }: { children: React.ReactNode }) {
  return children;
}
