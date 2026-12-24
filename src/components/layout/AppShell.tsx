"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Toaster } from "react-hot-toast";
import { AuthProvider } from "@/context/AuthContext";
import { CartProvider } from "@/context/CartContext";
import BookAssistant from "@/components/common/BookAssistant";
import Footer from "@/components/layout/Footer";

// The footer is for browsing and information pages (home, shop, book, contact, privacy, terms).
// Sign-in pages, checkout and the customer's own pages (profile, orders, wishlist) stay without it.
// Sign-in pages: no footer and no book assistant
const AUTH_PAGES = [
  "/login", "/signup", "/forgot-password", "/reset-password", "/verify-email", "/confirm-email", "/two-factor-setup",
];
const NO_FOOTER = [
  ...AUTH_PAGES,
  "/cart", "/address", "/payment",
  "/profile", "/my-orders", "/wishlist",
];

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
          {/* The assistant is for shoppers: store and customer pages only */}
          {!isAdmin && !AUTH_PAGES.includes(pathname) && <BookAssistant />}
          {showFooter && <Footer />}
        </main>
      </CartProvider>
    </AuthProvider>
  );
}
