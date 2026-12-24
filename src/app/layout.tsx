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

// Runs before the page paints, so a dark-theme visitor never sees a white flash
const themeScript = `try{var t=localStorage.getItem("theme");if(t==="dark"||(!t&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.classList.add("dark")}catch(e){}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
