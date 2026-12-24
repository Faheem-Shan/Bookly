"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { useAuth } from "@/context/AuthContext";
import { errorMessage } from "@/services/api";
import * as authService from "@/services/auth.service";
import PasswordInput from "@/components/common/PasswordInput";

export default function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const { login } = useAuth();
  const [needsVerification, setNeedsVerification] = useState(false);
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

    if (!result.success) {
      toast.error(result.message);
      setNeedsVerification(result.message.toLowerCase().includes("verify your email"));
      return;
    }

    toast.success("Logged in successfully!");

    if (result.user?.role === "admin") {
      router.replace("/admin");
    } else {
      router.replace("/");
    }
  };

  return (
    <section className="min-h-screen flex flex-col md:flex-row font-[Inter,sans-serif]">

      {/* Left panel — the form */}
      <div
        className="flex-1 flex items-center justify-center px-6 py-12 order-2 md:order-1"
        style={{ backgroundColor: "#FAF8F4" }}
      >
        <div className="w-full max-w-sm">
          <Link
            href="/"
            className="inline-flex items-center gap-2 mb-8 w-fit"
            style={{ color: "#221935" }}
          >
            <span
              className="text-2xl tracking-tight"
              style={{ fontFamily: "'Fraunces', serif", fontWeight: 600 }}
            >
              Bookly.
            </span>
          </Link>

          <h2
            className="text-3xl mb-1"
            style={{ fontFamily: "'Fraunces', serif", fontWeight: 600, color: "#221935" }}
          >
            Login
          </h2>
          <p className="text-sm text-gray-500 mb-8">
            Sign in to keep browsing your shelf.
          </p>

          <form onSubmit={handleSubmit} className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Username
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full p-3 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-[#B9A6FF] focus:border-transparent transition"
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
                className="w-full p-3 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-[#B9A6FF] focus:border-transparent transition"
                placeholder="Enter password"
                required
              />
              <div className="flex justify-end mt-1">
                <Link
                  href="/forgot-password"
                  className="text-xs hover:underline font-medium"
                  style={{ color: "#6B54C4" }}
                >
                  Forgot Password?
                </Link>
              </div>
              {needsVerification && (
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={resending}
                  className="mt-2 text-xs font-medium hover:underline disabled:opacity-60"
                  style={{ color: "#6B54C4" }}
                >
                  {resending ? "Sending..." : "Didn't get the email? Resend verification link"}
                </button>
              )}
            </div>

            <button
              type="submit"
              className="w-full py-3 rounded-lg text-white font-medium transition-colors"
              style={{ backgroundColor: "#6B54C4" }}
              onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "#5A45AD")}
              onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "#6B54C4")}
            >
              Login
            </button>

            <p className="text-center text-sm text-gray-600">
              Don&apos;t have an account?{" "}
              <Link href="/signup" className="hover:underline font-medium" style={{ color: "#6B54C4" }}>
                Sign up
              </Link>
            </p>
          </form>
        </div>
      </div>

      {/* Right panel — background image */}
      <div className="relative w-full md:w-[50%] min-h-[220px] md:min-h-screen order-1 md:order-2 overflow-hidden bg-[#1B1330]">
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
              "linear-gradient(180deg, rgba(27,19,48,0.15) 0%, rgba(27,19,48,0.05) 40%, rgba(27,19,48,0.7) 100%)",
          }}
        />

        <div className="absolute bottom-10 left-8 right-8 md:bottom-14 md:left-12 md:right-12 pointer-events-none">
          <p
            className="text-[#F4EFE3] text-2xl md:text-3xl leading-snug max-w-[360px]"
            style={{ fontFamily: "'Fraunces', serif", fontStyle: "italic", fontWeight: 500 }}
          >
            Welcome back, reader.
          </p>
          <p className="text-[#C9BEEF] text-xs tracking-wide mt-3">
            Every story starts on the shelf.
          </p>
        </div>
      </div>
    </section>
  );
}
