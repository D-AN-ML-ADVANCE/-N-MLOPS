import type { Metadata } from "next";

// Route metadata for /login/<section>. The page is a client component, so the
// server layout segment supplies metadata per section. Titles stay unique per
// section so the four sign-in pages never share a <title>.
const ROLE_META: Record<string, { title: string; description: string }> = {
  patient: {
    title: "Đăng nhập người khám",
    description: "Đăng nhập theo vai trò trên QueueLess.",
  },
  reception: {
    title: "Đăng nhập lễ tân",
    description: "Đăng nhập theo vai trò trên QueueLess.",
  },
  staff: {
    title: "Đăng nhập nhân viên",
    description: "Đăng nhập theo vai trò trên QueueLess.",
  },
  hospital: {
    title: "Đăng nhập quản lý bệnh viện",
    description: "Đăng nhập theo vai trò trên QueueLess.",
  },
  admin: {
    title: "Đăng nhập quản trị",
    description: "Đăng nhập theo vai trò trên QueueLess.",
  },
};

const FALLBACK = {
  title: "Đăng nhập",
  description: "Đăng nhập theo vai trò trên QueueLess.",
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
