"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import ProtectedRoute from "@/components/common/ProtectedRoute";
import TwoFactorSetup from "@/components/admin/TwoFactorSetup";
import { useAuth } from "@/context/AuthContext";
import * as authService from "@/services/auth.service";

// Every admin must turn on two-factor login before using the admin panel; this is where they do it
function SetupStep() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // Already on (an older session that skipped the code): sign in again with the code
    authService.getTwoFactorStatus()
      .then(async ({ enabled }) => {
        if (!enabled) return setReady(true);
        await logout();
        toast("Please sign in again with your authenticator code.");
        router.replace("/login");
      })
      .catch(() => setReady(true));
    // once on open (logout is a new function on every render)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const signOut = async () => {
    await logout();
    router.replace("/login");
  };

  return (
    <section className="min-h-screen bg-cream flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-lg bg-white rounded-2xl border border-gray-100 shadow-sm p-6 sm:p-8">
        <p className="text-sm font-medium text-blue-600">Bookly admin</p>
        <h1 className="text-2xl font-semibold text-gray-900 mt-1">Set up two-factor authentication</h1>
        <p className="text-sm text-gray-500 mt-1 mb-6">
          Admin accounts need a code from your phone at every sign-in{user ? `, ${user.username}` : ""}. It takes a minute.
        </p>
        {ready ? <TwoFactorSetup onDone={() => router.replace("/admin")} /> : <p className="text-sm text-gray-500">Loading…</p>}
        <button type="button" onClick={signOut} className="mt-6 w-full text-sm text-gray-500 hover:underline">
          Sign out
        </button>
      </div>
    </section>
  );
}

export default function TwoFactorSetupPage() {
  return (
    <ProtectedRoute allowedRoles={["admin"]}>
      <SetupStep />
    </ProtectedRoute>
  );
}
