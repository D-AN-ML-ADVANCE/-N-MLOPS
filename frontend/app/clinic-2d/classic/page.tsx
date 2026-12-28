import type { Metadata } from "next";
import Clinic2DClient from "../Clinic2DClient";

export const metadata: Metadata = {
  title: "2D Clinic Map — Floor 1",
  description:
    "Lightweight 2D map of the hospital's first floor: 48 clinics and service rooms, search by name or code, filter by zone and status, and see the walking route from the main entrance. Built for low-end devices, slow networks and screen readers.",
  openGraph: {
    title: "2D Clinic Map — Floor 1",
    description:
      "Lightweight 2D map of the hospital's first floor: 48 clinics and service rooms, search by name or code, filter by zone and status, and see the walking route from the main entrance. Built for low-end devices, slow networks and screen readers.",
    url: "/clinic-2d/classic",
    siteName: "QueueLess",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "2D Clinic Map — Floor 1",
    description:
      "Lightweight 2D map of the hospital's first floor: 48 clinics and service rooms, search by name or code, filter by zone and status, and see the walking route from the main entrance. Built for low-end devices, slow networks and screen readers.",
  },
  alternates: {
    canonical: "/clinic-2d/classic",
  },
};

export default function Clinic2DClassicPage() {
  return <Clinic2DClient />;
}
