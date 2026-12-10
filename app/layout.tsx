import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthSync } from "@/components/layout/AuthSync";
import { ServiceWorkerRegister } from "@/components/layout/ServiceWorkerRegister";
import { OfflineBanner } from "@/components/layout/OfflineBanner";
import "./globals.css";

// Fonts are bundled in app/fonts (SIL Open Font License, see the LICENSE files
// there) so the build never has to download them from Google Fonts.
const geistSans = localFont({
  src: "./fonts/Geist-Variable.woff2",
  variable: "--font-geist-sans",
  weight: "100 900",
});

const geistMono = localFont({
  src: "./fonts/GeistMono-Variable.woff2",
  variable: "--font-geist-mono",
  weight: "100 900",
  adjustFontFallback: false,
  fallback: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
});

const battambang = localFont({
  src: [
    { path: "./fonts/battambang-khmer-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/battambang-khmer-700-normal.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-battambang",
});

export const metadata: Metadata = {
  title: "PN Selection Cambodia",
  description: "Passerelles Numériques Cambodia — scholarship selection tracker",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Sel. Tracker",
  },
  icons: {
    apple: "/icons/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#004488",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${battambang.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <TooltipProvider>
          <AuthSync />
          <ServiceWorkerRegister />
          <OfflineBanner />
          {children}
          <Toaster />
        </TooltipProvider>
      </body>
    </html>
  );
}
