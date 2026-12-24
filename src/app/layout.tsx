import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import AppShell from "@/components/layout/AppShell";
import "swiper/css";
import "swiper/css/navigation";
import "swiper/css/pagination";
import "./globals.css";

export const metadata: Metadata = {
  title: "Bookstore",
  icons: { icon: "/favicon.jpg" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
