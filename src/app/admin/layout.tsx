import type { ReactNode } from "react";
import ProtectedRoute from "@/components/common/ProtectedRoute";
import AdminSidebar from "@/components/admin/AdminSidebar";

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <ProtectedRoute allowedRoles={["admin"]}>
      <div className="flex h-screen w-screen bg-slate-50 overflow-hidden">
        {/* Hover-expanding sidebar (w-20 to w-64) */}
        <AdminSidebar />
        {/* Main content shrinks and expands with the sidebar */}
        <main className="flex-1 min-w-0 h-screen overflow-y-auto p-3 sm:p-4 md:p-8 lg:p-10 transition-all duration-300 ease-in-out">
          {children}
        </main>
      </div>
    </ProtectedRoute>
  );
}
