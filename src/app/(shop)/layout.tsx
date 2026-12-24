import type { ReactNode } from "react";
import Header from "@/components/layout/Header";

// Store pages share the header; the auth pages and the admin panel don't
export default function ShopLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <Header />
      {children}
    </>
  );
}
