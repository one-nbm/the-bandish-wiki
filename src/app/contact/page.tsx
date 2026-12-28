import React from "react";
import type { Metadata } from "next";
import { ComingSoonPage } from "@/components/ComingSoonPage";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Contact & Feedback (Coming Soon) | The Bandish Wiki",
  description: "Coming soon — Contact & Feedback for The Bandish Wiki.",
  robots: {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false },
  },
};

export default function ContactPage() {
  return <ComingSoonPage pageKey="contact" />;
}
