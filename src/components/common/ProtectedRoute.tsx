"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import type { Role } from "@/types";

// Shows its children only to a signed-in user with one of the allowed roles. Others go to
// /login (not signed in) or / (wrong role). The server still checks every request.
export default function ProtectedRoute({ allowedRoles, children }: { allowedRoles: Role[]; children: ReactNode }) {
  const { user, ready } = useAuth();
  const router = useRouter();
  const allowed = !!user && allowedRoles.includes(user.role);

  useEffect(() => {
    if (!ready) return;
    if (!user) router.replace("/login");
    else if (!allowed) router.replace("/");
  }, [ready, user, allowed, router]);

  if (!ready || !allowed) return null;
  return <>{children}</>;
}
