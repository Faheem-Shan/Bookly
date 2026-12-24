"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { useAuth } from "@/context/AuthContext";
import { errorMessage } from "@/services/api";
import * as authService from "@/services/auth.service";
import PasswordInput from "@/components/common/PasswordInput";
import type { User } from "@/types";

export default function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const { login, verifyTwoFactor } = useAuth();
  const [needsVerification, setNeedsVerification] = useState(false);
  // Admin two-factor step: set after a correct password, until the code is accepted
  const [ticket, setTicket] = useState("");
  const [code, setCode] = useState("");
  const [checking, setChecking] = useState(false);
  const [resending, setResending] = useState(false);
  const router = useRouter();

  const handleResend = async () => {
    setResending(true);
    try {
      const data = await authService.resendVerification(username);
      toast.success(data.message, { duration: 6000 });
    } catch (err) {
      toast.error(errorMessage(err, "Couldn't send the link. Please try again later."));
    } finally {
      setResending(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!username || !password) {
      toast.error("Please fill all fields!");
      return;
    }

    const result = await login(username, password);

    if ("twoFactorTicket" in result) {
      setTicket(result.twoFactorTicket);
      return;
    }
    if (!result.success) {
      toast.error(result.message);
      setNeedsVerification(result.message.toLowerCase().includes("verify your email"));
      return;
    }
    goToHome(result.user);
  };

  // Admins without two-factor login are sent to set it up first (it is required for admins)
  const goToHome = (user: User) => {
    toast.success("Logged in successfully!");
    if (user.role !== "admin") router.replace("/");
    else router.replace(user.two_factor_enabled ? "/admin" : "/two-factor-setup");
  };

  const handleCode = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setChecking(true);
    const result = await verifyTwoFactor(ticket, code);
    setChecking(false);
    if (result.success) return goToHome(result.user);
    if ("message" in result) {
      toast.error(result.message);
      if (result.message.toLowerCase().includes("log in again")) setTicket("");  // ticket expired
    }
    setCode("");
  };

  return (
    <section className="min-h-screen flex flex-col md:flex-row font-[Inter,sans-serif]">

      {/* Left panel — the form */}
      <div
        className="flex-1 flex items-center justify-center px-6 py-12 order-2 md:order-1 bg-cream"
      >
        <div className="w-full max-w-sm">
          <Link
            href="/"
            className="inline-flex items-center gap-2 mb-8 w-fit text-slate-900"
          >
            <span
              className="text-2xl tracking-tight"
              style={{ fontFamily: "'Fraunces', serif", fontWeight: 600 }}
            >
              Bookly.
            </span>
          </Link>

          <h2
            className="text-3xl mb-1 text-slate-900"
            style={{ fontFamily: "\'Fraunces\', serif", fontWeight: 600 }}
          >
            {ticket ? "Two-step check" : "Login"}
          </h2>
          <p className="text-sm text-gray-500 mb-8">
            {ticket ? "One more step to keep the admin panel safe." : "Sign in to keep browsing your shelf."}
          </p>

          {ticket ? (
          <form onSubmit={handleCode} className="space-y-6">
            <div>
              <label htmlFor="two-factor-code" className="block text-sm font-medium text-gray-700 mb-1">
                Authentication code
              </label>
              <input
                id="two-factor-code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                maxLength={20}
                className="w-full p-3 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-300 focus:border-transparent transition tracking-widest text-lg"
                placeholder="123456"
                required
              />
              <p className="mt-2 text-xs text-gray-500">
                Open your authenticator app and enter the 6-digit code for Bookly Admin. Lost your phone? Enter one of your recovery codes instead.
              </p>
            </div>
            <button
              type="submit"
              disabled={checking}
              className="w-full py-3 rounded-lg text-white font-medium transition-colors bg-blue-600 hover:bg-blue-700 disabled:opacity-60"
            >
              {checking ? "Checking..." : "Verify and sign in"}
            </button>
            <button type="button" onClick={() => { setTicket(""); setCode(""); }} className="w-full text-sm text-gray-600 hover:underline">
              Back to login
            </button>
          </form>
          ) : (
          <form onSubmit={handleSubmit} className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Username
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full p-3 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-300 focus:border-transparent transition"
                placeholder="Enter username"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Password
              </label>
              <PasswordInput
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full p-3 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-300 focus:border-transparent transition"
                placeholder="Enter password"
                required
              />
              <div className="flex justify-end mt-1">
                <Link
                  href="/forgot-password"
                  className="text-xs hover:underline font-medium text-blue-600"
                >
                  Forgot Password?
                </Link>
              </div>
              {needsVerification && (
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={resending}
                  className="mt-2 text-xs font-medium hover:underline disabled:opacity-60 text-blue-600"
                >
                  {resending ? "Sending..." : "Didn't get the email? Resend verification link"}
                </button>
              )}
            </div>

            <button
              type="submit"
              className="w-full py-3 rounded-lg text-white font-medium transition-colors bg-blue-600 hover:bg-blue-700"
            >
              Login
            </button>

            <p className="text-center text-sm text-gray-600">
              Don&apos;t have an account?{" "}
              <Link href="/signup" className="hover:underline font-medium text-blue-600">
                Sign up
              </Link>
            </p>
          </form>
          )}
        </div>
      </div>

      {/* Right panel — background image */}
      <div className="relative w-full md:w-[50%] min-h-[220px] md:min-h-screen order-1 md:order-2 overflow-hidden bg-[#113b2b] keep-light">
        <img
          src="/images/bk.jpg"
          alt="Path through the mountains, leading to a story"
          className="absolute inset-0 w-full h-full object-cover"
        />

        {/* Gradient overlay so text stays legible over the footage */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              "linear-gradient(180deg, rgba(10,36,25,0.15) 0%, rgba(10,36,25,0.05) 40%, rgba(10,36,25,0.7) 100%)",
          }}
        />

        <div className="absolute bottom-10 left-8 right-8 md:bottom-14 md:left-12 md:right-12 pointer-events-none">
          <p
            className="text-[#F4EFE3] text-2xl md:text-3xl leading-snug max-w-[360px]"
            style={{ fontFamily: "'Fraunces', serif", fontStyle: "italic", fontWeight: 500 }}
          >
            Welcome back, reader.
          </p>
          <p className="text-[#d6eadf] text-xs tracking-wide mt-3">
            Every story starts on the shelf.
          </p>
        </div>
      </div>
    </section>
  );
}
