import type { Metadata } from "next";

// Route metadata. The page itself is a client component, so it cannot export
// metadata; this server layout segment supplies it. Canonical is set here
// because app/layout.tsx's "/" canonical would otherwise be inherited.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  title: "Get Your Token",
  description:
    "Register for an OPD token: pick a department and priority, describe symptoms if you wish, " +
      "and get your queue position and wait estimate.",
  openGraph: {
    title: "Get Your Token",
    description:
      "Register for an OPD token: pick a department and priority, describe symptoms if you wish, " +
      "and get your queue position and wait estimate.",
    url: "/register",
  },
  alternates: {
    canonical: "/register",
  },
};

export default function RegisterLayout({ children }: { children: React.ReactNode }) {
  return children;
}
