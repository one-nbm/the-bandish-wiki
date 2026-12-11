import type { Metadata, Viewport } from "next";
import { Google_Sans_Flex, Noto_Sans_Devanagari } from "next/font/google";
import { ThemeProvider } from "./ThemeProvider";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { GoogleAnalytics } from '@next/third-parties/google';
import AuthButton from "@/components/AuthButton";
import Navbar from "@/components/Navbar";
import SmoothScrolling from "@/components/SmoothScrolling";
import { BookTransitionProvider } from "@/components/BookTransitionContext";
import { ToastProvider } from "@/components/ToastProvider";
import { PreferencesProvider } from "@/components/PreferencesProvider";
import { GlobalPlayerProvider } from "@/components/GlobalPlayerProvider";
import ModalBackdropStage from "@/components/ModalBackdropStage";
import "./globals.css";

const googleSans = Google_Sans_Flex({
  variable: "--font-google-sans",
  subsets: ["latin"],
  axes: ["ROND", "wdth"],
  adjustFontFallback: false,
});

const notoDevanagari = Noto_Sans_Devanagari({
  variable: "--font-noto-devanagari",
  subsets: ["devanagari"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});


export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: {
    template: "%s | The Bandish Wiki",
    default: "The Bandish Wiki",
  },
  applicationName: "The Bandish Wiki",
  description: "An open-source catalogue of Hindustani classical bandishes and raags.",
  metadataBase: new URL("https://bandish-wiki.vercel.app"),
  openGraph: {
    title: "The Bandish Wiki",
    description: "An open-source catalogue of Hindustani classical bandishes and raags.",
    url: "https://bandish-wiki.vercel.app",
    siteName: "The Bandish Wiki",
    locale: "en_US",
    type: "website",
  },
  verification: {
    google: 'XLcf67BKg90PNoJCHeQ_7W8xBeEvNm1VNWDz2bj1K88',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Google+Sans+Flex:ROND,wdth,wght@0..100,25..151,100..1000&display=swap"
        />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Rounded:opsz,wght,FILL,GRAD@24,400,0,0&display=swap"
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem("wiki-theme");var d=t==="dark"||((!t||t==="system")&&window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches);if(d){document.documentElement.classList.add("dark");document.documentElement.style.colorScheme="dark";}else{document.documentElement.classList.remove("dark");document.documentElement.style.colorScheme="light";}}catch(e){}})();`,
          }}
        />
      </head>

      <body
        suppressHydrationWarning
        className={`${googleSans.variable} ${notoDevanagari.variable} font-sans min-h-screen flex flex-col antialiased relative overflow-x-clip bg-m3-surface dark:bg-m3-surface-dark text-gray-900 dark:text-white transition-colors duration-300`}
        style={{ fontVariationSettings: '"ROND" 50' }}
      >
        {/* ADDED: The ThemeProvider to fix the Dark Mode state across pages! */}
        <ThemeProvider>
          <ToastProvider>
            <PreferencesProvider>
              <GlobalPlayerProvider>
                <SmoothScrolling>
                  <ModalBackdropStage>
                    <Navbar>
                      <AuthButton />
                    </Navbar>

                    <BookTransitionProvider>
                      {children}
                    </BookTransitionProvider>
                  </ModalBackdropStage>
                  <SpeedInsights />
                </SmoothScrolling>
              </GlobalPlayerProvider>
            </PreferencesProvider>
          </ToastProvider>
        </ThemeProvider>
        <GoogleAnalytics gaId="G-XELFB1P2TX" />
      </body>
    </html>
  );
}