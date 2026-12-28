import React from "react";
import type { Metadata } from "next";
import { ComingSoonPage } from "@/components/ComingSoonPage";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Terms of Use (Coming Soon) | The Bandish Wiki",
  description: "Coming soon — Terms of Use for The Bandish Wiki.",
  robots: {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false },
  },
};

export default function TermsPage() {
  return <ComingSoonPage pageKey="terms" />;
}
