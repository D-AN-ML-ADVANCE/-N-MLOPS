import type { Metadata } from "next";
import Clinic3DClient from "./Clinic3DClient";

export const metadata: Metadata = {
  title: "3D Clinic Map — Floor 1",
  description:
    "Explore 48 clinics and service rooms on the hospital's first floor in 3D. Step inside a room or find your way from the main entrance.",
};

export default function Clinic3DPage() {
  return <Clinic3DClient />;
}
