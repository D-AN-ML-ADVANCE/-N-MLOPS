import SessionBar from "@/components/SessionBar";
import type { Metadata } from "next";
import { Geist } from "next/font/google";
import RoomAlerts from "@/components/RoomAlerts";
import { LanguageProvider } from "@/lib/i18n";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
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
    default: "QueueLess — Smart Hospital Queue & OPD Flow",
    template: "%s | QueueLess",
  },
  description:
    "Real-time OPD queues, priority-aware digital tokens, and live wait times for hospital outpatients.",
  applicationName: "QueueLess",
  // Home canonical. Next replaces (does not deep-merge) `alternates`, so every
  // other route declares its own canonical in its segment layout and never
  // inherits this one (app/not-found.tsx is the one exception; robots.txt
  // already keeps error URLs out of crawl paths).
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "QueueLess — Smart Hospital Queue & OPD Flow",
    description:
      "Know the queue before you arrive: live OPD boards, priority-aware digital tokens, and real-time wait estimates for hospital outpatients.",
    url: "/",
    siteName: "QueueLess",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "QueueLess — Smart Hospital Queue & OPD Flow",
    description:
      "Know the queue before you arrive: live OPD boards, priority-aware digital tokens, and real-time wait estimates.",
  },
};

// No inline color-scheme here: globals.css declares `color-scheme` on :root
// for light and dark, so pinning it inline would lock every route to light.
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en" suppressHydrationWarning
      className={`${geistSans.variable} h-full antialiased`}
    >
      <head>
        {/* Resolve before paint on static exports; never interpolate user input. */}
        <script dangerouslySetInnerHTML={{ __html: `(function(){var r=document.documentElement,p;try{p=localStorage.getItem('ql.theme')}catch{}if(p!=='dark'&&p!=='light')p='system';r.dataset.preference=p;r.dataset.theme=p==='system'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):p})()` }} />
      </head>
      <body className="min-h-full flex flex-col">
        <LanguageProvider><SessionBar /><RoomAlerts />{children}</LanguageProvider>
      </body>
    </html>
  );
}
