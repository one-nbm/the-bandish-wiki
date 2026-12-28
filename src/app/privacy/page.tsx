import React from "react";
import type { Metadata } from "next";
import { ComingSoonPage } from "@/components/ComingSoonPage";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Privacy Policy (Coming Soon) | The Bandish Wiki",
  description: "Coming soon — Privacy Policy for The Bandish Wiki.",
  robots: {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false },
  },
};

export default function PrivacyPage() {
  return <ComingSoonPage pageKey="privacy" />;
}
