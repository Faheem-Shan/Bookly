import type { ReactNode } from "react";
import ProtectedRoute from "@/components/common/ProtectedRoute";

// Cart, checkout, orders and wishlist: signed-in customers only
export default function CustomerLayout({ children }: { children: ReactNode }) {
  return <ProtectedRoute allowedRoles={["user"]}>{children}</ProtectedRoute>;
}
