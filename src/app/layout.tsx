import type { Metadata, Viewport } from "next";
import { Heebo, Rubik } from "next/font/google";
import "./globals.css";

const heebo = Heebo({
  variable: "--font-heebo",
  subsets: ["hebrew", "latin"],
});

const rubik = Rubik({
  variable: "--font-rubik",
  subsets: ["hebrew", "latin"],
  weight: ["500", "600", "700"],
});

export const metadata: Metadata = {
  title: "MyCalTracker",
  description: "מעקב קלוריות, חלבון ומטרות כושר",
  appleWebApp: {
    capable: true,
    title: "MyCal",
    // Not "black-translucent": in the home-screen app iOS then makes the page one
    // status-bar height short, leaving an empty strip under the bottom nav.
    // "default" keeps the page below the status bar, which iOS fills with the
    // theme-color (matches the background in light and dark).
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Stops iOS from auto-zooming (and shifting the layout) when a small input is
  // focused. iOS still allows pinch-zoom regardless.
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f5f2" },
    { media: "(prefers-color-scheme: dark)", color: "#0e0f12" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="he" dir="rtl" className={`${heebo.variable} ${rubik.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
