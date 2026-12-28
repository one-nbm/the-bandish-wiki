import React from "react";
import type { Metadata } from "next";
import { ComingSoonPage } from "@/components/ComingSoonPage";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Our Mission (Coming Soon) | The Bandish Wiki",
  description: "Coming soon — Our Mission on The Bandish Wiki.",
  robots: {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false },
  },
};

export default function MissionPage() {
  return <ComingSoonPage pageKey="mission" />;
}
