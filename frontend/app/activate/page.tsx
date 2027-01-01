import type { Metadata } from "next";
import ActivationForm from "./ActivationForm";

export const metadata: Metadata = {
  title: "Activate account",
  alternates: { canonical: "/activate" },
  robots: { index: false, follow: false },
};

export default function Page() {
  return <ActivationForm />;
}
