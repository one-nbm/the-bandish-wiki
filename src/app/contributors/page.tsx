import React from "react";
import type { Metadata } from "next";
import { ComingSoonPage } from "@/components/ComingSoonPage";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Contributors (Coming Soon) | The Bandish Wiki",
  description: "Coming soon — Contributors to The Bandish Wiki.",
  robots: {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false },
  },
};

export default function ContributorsPage() {
  return <ComingSoonPage pageKey="contributors" />;
}
