import type { Metadata } from "next";
import Clinic3DClient from "./Clinic3DClient";

export const metadata: Metadata = {
  title: "3D Clinic Map — Floor 1",
  description:
    "Interactive 3D map of the hospital's first floor: 48 clinics and service rooms, take an overview, walk into a room, and find your way from the main entrance.",
};

export default function Clinic3DPage() {
  return <Clinic3DClient />;
}
