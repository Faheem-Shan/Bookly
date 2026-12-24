"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import AdminSidebar from "./AdminSidebar";
import AdminHeader from "./AdminHeader";
import { useAuth } from "@/context/AuthContext";
import { errorData } from "@/services/api";
import { getDashboard } from "@/services/admin.service";

// Admin page frame: sidebar on the left, header and page on the right. Holds the phone drawer state.
// Two-factor login is required for admins: without it they are sent to set it up first.
export default function AdminShell({ children }: { children: ReactNode }) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { user, logout } = useAuth();
  const router = useRouter();
  const needsSetup = !!user && !user.two_factor_enabled;

  useEffect(() => {
    if (needsSetup) {
      router.replace("/two-factor-setup");
      return;
    }
    // A session from before 2FA was turned on can't open admin pages: sign in again with the code
    getDashboard().catch(async (err) => {
      if (errorData(err)?.code !== "two_factor_required") return;
      await logout();
      toast("Please sign in again with your authenticator code.");
      router.replace("/login");
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needsSetup]);

  if (needsSetup) return null;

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
