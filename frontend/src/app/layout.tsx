import { Splash } from "@/components/Splash";
import type { Metadata, Viewport } from "next";
// Fonts are bundled locally (no build-time network call to Google Fonts).
import "@fontsource-variable/inter";
import "@fontsource-variable/plus-jakarta-sans";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";

export const metadata: Metadata = {
  title: "BriefReady: turn incomplete client requests into clear, editable briefs",
  description:
    "Verify client project scope with exact quotes, conditional wording detection, readiness checks, and a client reply loop before development starts.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#154233",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-paper-canvas font-sans text-ink-900 antialiased">
        <Splash />
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-forest-800 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
        >
          Skip to main content
        </a>
        {children}
      </body>
    </html>
  );
}
