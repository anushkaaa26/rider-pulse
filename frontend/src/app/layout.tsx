import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "RiderPulse — Hands-Free Hinglish Helmet Co-Pilot",
  description: "Voice-first last-mile co-pilot for Indian quick-commerce delivery riders.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased bg-zinc-950 text-zinc-50 min-h-screen">{children}</body>
    </html>
  );
}
