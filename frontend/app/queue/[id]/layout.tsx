import type { Metadata } from "next";

// Route metadata for /queue/<id>. `generateStaticParams` in page.tsx only
// exports id="active", so this is the token dashboard. The page itself is a
// client component and cannot export metadata; this server segment does it.
export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const isActive = id === "active";
  const title = isActive ? "My Queue Status" : "Queue Status";
  const description = isActive
    ? "Your live token: number, position in the OPD queue, estimated wait, and a single action to leave the queue."
    : "Live token number, position in the OPD queue and estimated wait, with an action to leave the queue if you no longer need it.";
  const url = `/queue/${id}`;

  return {
    robots: { index: false, follow: false },
    title,
    description,
    openGraph: {
      title,
      description,
      url,
    },
    alternates: {
      canonical: url,
    },
  };
}

export default function QueueTokenLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
