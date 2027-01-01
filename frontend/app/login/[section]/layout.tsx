import type { Metadata } from "next";

const emailOnly = process.env.NEXT_PUBLIC_EMAIL_ONLY === "true";

// Route metadata for /login/<section>. The page is a client component, so the
// server layout segment supplies metadata per section. Titles stay unique per
// section so the four sign-in pages never share a <title>.
const ROLE_META: Record<string, { title: string; description: string }> = {
  patient: {
    title: "Patient Sign In",
    description: emailOnly
      ? "Sign in with a code sent to your email to see your OPD tokens, queue position and wait estimate."
      : "Sign in with your mobile number and a one-time password to open your own OPD token, queue position and wait estimate.",
  },
  staff: {
    title: "Staff Sign In",
    description:
      "Staff sign-in with an employee code and PIN to call, consult, complete or skip patients in the live OPD queue.",
  },
  hospital: {
    title: "Hospital Sign In",
    description:
      "Hospital sign-in with an employee code and PIN to manage departments, specialists, OPD hours and desk registration.",
  },
  admin: {
    title: "Admin Sign In",
    description:
      "Admin sign-in to the QueueLess operator console: queue state, visit records and the data behind the public board.",
  },
};

const FALLBACK = {
  title: "Sign In",
  description: "Sign in to QueueLess to open the section your role is allowed to see.",
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ section: string }>;
}): Promise<Metadata> {
  const { section } = await params;
  const meta = ROLE_META[section] ?? FALLBACK;
  const url = `/login/${section}`;

  return {
    robots: { index: false, follow: false },
    title: meta.title,
    description: meta.description,
    openGraph: {
      title: meta.title,
      description: meta.description,
      url,
    },
    alternates: {
      canonical: url,
    },
  };
}

export default function LoginSectionLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
