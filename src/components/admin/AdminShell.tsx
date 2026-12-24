"use client";

import { useState, type ReactNode } from "react";
import AdminSidebar from "./AdminSidebar";
import AdminHeader from "./AdminHeader";

// Admin page frame: sidebar on the left, header and page on the right. Holds the phone drawer state.
export default function AdminShell({ children }: { children: ReactNode }) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <div className="admin-panel flex h-screen w-screen bg-slate-50 overflow-hidden">
      <AdminSidebar drawerOpen={drawerOpen} onClose={() => setDrawerOpen(false)} />
      <div className="flex-1 min-w-0 flex flex-col">
        <AdminHeader onMenu={() => setDrawerOpen(true)} />
        <main className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 md:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
