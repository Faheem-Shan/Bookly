"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { errorMessage } from "@/services/api";
import * as authService from "@/services/auth.service";

interface VerifyState {
  loading: boolean;
  success: boolean;
  message: string;
}

export default function VerifyEmailStatus() {
  const searchParams = useSearchParams();
  const [state, setState] = useState<VerifyState>({ loading: true, success: false, message: "" });

  useEffect(() => {
    const uid = searchParams.get("uid");
    const token = searchParams.get("token");

    if (!uid || !token) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setState({ loading: false, success: false, message: "Invalid verification link." });
      return;
    }

    authService.verifyEmail(uid, token)
      .then((data) => {
        setState({ loading: false, success: true, message: data.message });
      })
      .catch((error) => {
        setState({
          loading: false,
          success: false,
          message: errorMessage(error, "This verification link is invalid or expired."),
        });
      });
  }, [searchParams]);

  return (
    <section className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-md rounded-xl bg-white p-8 text-center shadow-sm">
        <h1 className="mb-3 text-2xl font-semibold text-gray-900">
          {state.loading ? "Verifying your email..." : state.success ? "Email verified" : "Verification failed"}
        </h1>
        {!state.loading && <p className="mb-6 text-sm text-gray-600">{state.message}</p>}
        {!state.loading && (
          <Link href="/login" className="inline-block rounded-lg bg-slate-900 px-5 py-3 text-sm font-medium text-white">
            Go to Login
          </Link>
        )}
      </div>
    </section>
  );
}
