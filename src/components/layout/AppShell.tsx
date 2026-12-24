"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Toaster } from "react-hot-toast";
import { AuthProvider } from "@/context/AuthContext";
import { CartProvider } from "@/context/CartContext";
import BookAssistant from "@/components/common/BookAssistant";
import Footer from "@/components/layout/Footer";

// Pages that show no footer (besides the admin panel)
const NO_FOOTER = ["/login", "/signup", "/forgot-password", "/reset-password", "/cart", "/address", "/payment"];

export default function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isAdmin = pathname.startsWith("/admin");
  const showFooter = !isAdmin && !NO_FOOTER.includes(pathname);

  return (
    <AuthProvider>
      <CartProvider>
        <main className="min-h-screen flex flex-col">
          <Toaster position="bottom-right" toastOptions={{ duration: 3000 }} />
          {/* On phones, keep space under the content so the chat button never hides the last buttons (BS-020) */}
          <div className={`flex-1 ${isAdmin ? "" : "pb-20 sm:pb-0"}`}>{children}</div>
          {!isAdmin && <BookAssistant />}
          {showFooter && <Footer />}
        </main>
      </CartProvider>
    </AuthProvider>
  );
}
