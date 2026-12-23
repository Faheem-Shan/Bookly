import React, { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import api from "../api/axios";

const VerifyEmail = () => {
  const [searchParams] = useSearchParams();
  const [state, setState] = useState({ loading: true, success: false, message: "" });

  useEffect(() => {
    const uid = searchParams.get("uid");
    const token = searchParams.get("token");

    if (!uid || !token) {
      setState({ loading: false, success: false, message: "Invalid verification link." });
      return;
    }

    api.get("auth/verify-email/", { params: { uid, token } })
      .then((response) => {
        setState({ loading: false, success: true, message: response.data.message });
      })
      .catch((error) => {
        setState({
          loading: false,
          success: false,
          message: error.response?.data?.error || "This verification link is invalid or expired.",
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
          <Link to="/login" className="inline-block rounded-lg bg-slate-900 px-5 py-3 text-sm font-medium text-white">
            Go to Login
          </Link>
        )}
      </div>
    </section>
  );
};

export default VerifyEmail;
