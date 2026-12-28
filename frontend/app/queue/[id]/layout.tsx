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
  const title = isActive ? "Lượt khám của tôi" : "Thông tin hàng chờ";
  const description = "Theo dõi số thứ tự, thời gian chờ dự kiến và hủy lượt khám.";
  const url = `/queue/${id}`;

  return {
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
