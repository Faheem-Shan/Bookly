"use client";

import { useState, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { Check, X, Loader2 } from "lucide-react";
import { errorData } from "@/services/api";
import * as authService from "@/services/auth.service";
import PasswordInput from "@/components/common/PasswordInput";

type UsernameStatus = "idle" | "checking" | "available" | "taken";

export default function SignupPage() {
  const [formData, setFormData] = useState<authService.RegisterData>({
    username: "",
    email: "",
    password: "",
    confirm_password: "",
  });

  // "idle" | "checking" | "available" | "taken"
  const [usernameStatus, setUsernameStatus] = useState<UsernameStatus>("idle");
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const router = useRouter();

  const passwordRules = [
    { label: "At least 8 characters", met: formData.password.length >= 8 },
    { label: "Not only numbers", met: formData.password.length > 0 && !/^\d+$/.test(formData.password) },
  ];
  const passwordsMatch = formData.password === formData.confirm_password;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData({ ...formData, [name]: value });

    if (name === "username") {
      checkUsername(value);
    }
  };

  const checkUsername = (value: string) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);

    const trimmed = value.trim();
    if (trimmed.length < 3) {
      setUsernameStatus("idle");
      return;
    }

    setUsernameStatus("checking");

    debounceRef.current = setTimeout(async () => {
      try {
        const data = await authService.checkUsername(trimmed);
        setUsernameStatus(data?.available ? "available" : "taken");
      } catch {
        setUsernameStatus("idle");
      }
    }, 500); // 500ms debounce
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (usernameStatus === "taken") {
      toast.error("That username is already taken");
      return;
    }

    if (formData.password !== formData.confirm_password) {
      toast.error("The two passwords don't match");
      return;
    }

    try {
      await authService.register(formData);
      toast.success("Account created. Check your email to verify it before logging in.");
      router.push("/login");
    } catch (err) {
      const data = errorData(err);
      const fieldMessage =
        data && typeof data === "object"
          ? Object.values(data).flat().find((msg): msg is string => typeof msg === "string")
          : null;
      const detail = typeof data?.detail === "string" ? data.detail : undefined;
      const error = typeof data?.error === "string" ? data.error : undefined;
      toast.error(detail || error || fieldMessage || "Registration failed");
    }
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
            Create Account
          </h2>
          <p className="text-sm text-gray-500 mb-8">
            Join Bookly and start building your shelf.
          </p>

          <form onSubmit={handleSubmit} className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Username
              </label>
              <div className="relative">
                <input
                  type="text"
                  name="username"
                  value={formData.username}
                  onChange={handleChange}
                  className={`w-full p-3 pr-10 border rounded-lg outline-none focus:ring-2 focus:border-transparent transition ${
                    usernameStatus === "taken"
                      ? "border-red-400 focus:ring-red-200"
                      : usernameStatus === "available"
                      ? "border-green-400 focus:ring-green-200"
                      : "border-gray-300 focus:ring-blue-300"
                  }`}
                  placeholder="Enter username"
                  autoComplete="off"
                  required
                />

                {/* Status icon inside the input */}
                <div className="absolute right-3 top-1/2 -translate-y-1/2">
                  {usernameStatus === "checking" && (
                    <Loader2 size={16} className="animate-spin text-gray-400" />
                  )}
                  {usernameStatus === "available" && (
                    <span className="flex items-center justify-center w-4 h-4 rounded-full bg-green-500">
                      <Check size={11} className="text-white" strokeWidth={3} />
                    </span>
                  )}
                  {usernameStatus === "taken" && (
                    <span className="flex items-center justify-center w-4 h-4 rounded-full bg-red-500">
                      <X size={11} className="text-white" strokeWidth={3} />
                    </span>
                  )}
                </div>
              </div>

              {usernameStatus === "taken" && (
                <p className="text-xs text-red-500 mt-1">Username already taken</p>
              )}
              {usernameStatus === "available" && (
                <p className="text-xs text-green-600 mt-1">Username available</p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Email
              </label>
              <input
                type="email"
                name="email"
                onChange={handleChange}
                className="w-full p-3 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-300 focus:border-transparent transition"
                placeholder="Enter email"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Password
              </label>
              <PasswordInput
                name="password"
                onChange={handleChange}
                className="w-full p-3 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-300 focus:border-transparent transition"
                placeholder="Enter password"
                required
              />
              {/* Live hints for the rules the browser can check; the server checks all of them */}
              {formData.password && (
                <ul className="mt-2 space-y-1 text-xs">
                  {passwordRules.map((rule) => (
                    <li key={rule.label} className={`flex items-center gap-1.5 ${rule.met ? "text-green-600" : "text-gray-500"}`}>
                      {rule.met ? <Check size={13} strokeWidth={3} /> : <X size={13} strokeWidth={3} />}
                      {rule.label}
                    </li>
                  ))}
                  <li className="text-gray-400">Common passwords, or ones like your username or email, are refused.</li>
                </ul>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Confirm Password
              </label>
              <PasswordInput
                name="confirm_password"
                onChange={handleChange}
                className={`w-full p-3 border rounded-lg outline-none focus:ring-2 focus:border-transparent transition ${
                  !formData.confirm_password
                    ? "border-gray-300 focus:ring-blue-300"
                    : passwordsMatch
                    ? "border-green-400 focus:ring-green-200"
                    : "border-red-400 focus:ring-red-200"
                }`}
                placeholder="Re-enter password"
                required
              />
              {formData.confirm_password && (
                <p className={`text-xs mt-1 ${passwordsMatch ? "text-green-600" : "text-red-500"}`}>
                  {passwordsMatch ? "Passwords match" : "Passwords don't match"}
                </p>
              )}
            </div>

            <button
              type="submit"
              className="w-full py-3 rounded-lg text-white font-medium transition-colors bg-blue-600 hover:bg-blue-700"
            >
              Create Account
            </button>

            <p className="text-center text-sm text-gray-600">
              Already have an account?{" "}
              <Link href="/login" className="hover:underline font-medium text-blue-600">
                Login
              </Link>
            </p>
          </form>
        </div>
      </div>

      {/* Right panel — background image */}
      <div className="relative w-full md:w-[50%] min-h-[220px] md:min-h-screen order-1 md:order-2 overflow-hidden bg-[#113b2b] keep-light">
        <img
          src="/images/bk.jpg"
          alt="Path through the mountains, leading to a story"
          className="absolute inset-0 w-full h-full object-cover"
        />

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
            Your next favorite book starts here.
          </p>
          <p className="text-[#d6eadf] text-xs tracking-wide mt-3">
            Every story starts on the shelf.
          </p>
        </div>
      </div>
    </section>
  );
}
