import type { Metadata } from "next";
import { Geist } from "next/font/google";
import { LanguageProvider } from "@/lib/i18n";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin", "vietnamese"],
});

// Coordinator-granted narrow exception for UI-FOUNDATION (round 2, item 1):
// strip trailing slash / empty env exactly like app/robots.ts + app/sitemap.ts.
// metadataBase: new URL("") throws, and a trailing slash yields double-slash
// canonical/OG URLs. Rest of layout.tsx remains UI-HOME lane, untouched.
const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://queueless-web-4i0a.onrender.com")
  .replace(/\/+$/, "");

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "QueueLess · Đăng ký và điều phối khám bệnh",
    template: "%s | QueueLess",
  },
  description: "Đăng ký khám, tra cứu hàng chờ và xem đường đến phòng khám · QueueLess",
  applicationName: "QueueLess",
  // Home canonical. Next replaces (does not deep-merge) `alternates`, so every
  // other route declares its own canonical in its segment layout and never
  // inherits this one (app/not-found.tsx is the one exception; robots.txt
  // already keeps error URLs out of crawl paths).
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "QueueLess · Đăng ký và điều phối khám bệnh",
    description: "Đăng ký khám, tra cứu hàng chờ và xem đường đến phòng khám · QueueLess",
    url: "/",
    siteName: "QueueLess",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "QueueLess · Đăng ký và điều phối khám bệnh",
    description: "Đăng ký khám, tra cứu hàng chờ và xem đường đến phòng khám · QueueLess",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="vi"
      style={{ colorScheme: "light" }}
      className={`${geistSans.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <LanguageProvider>{children}</LanguageProvider>
      </body>
    </html>
  );
}
