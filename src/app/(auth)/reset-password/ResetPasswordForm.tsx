"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import toast from "react-hot-toast";
import { errorData } from "@/services/api";
import * as authService from "@/services/auth.service";

export default function ResetPasswordForm() {
    const searchParams = useSearchParams();
    const router = useRouter();

    const uid = searchParams.get("uid");
    const token = searchParams.get("token");

    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [loading, setLoading] = useState(false);

    const handleReset = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();

        if (!uid || !token) {
            toast.error("Invalid or expired reset link.");
            return;
        }

        if (newPassword !== confirmPassword) {
            toast.error("Passwords do not match!");
            return;
        }

        setLoading(true);
        try {
            await authService.resetPassword(uid, token, newPassword);
            toast.success("Password reset successful! Please login.");
            router.push("/login");
        } catch (err) {
            const error = errorData(err)?.error;
            if (Array.isArray(error)) {
                toast.error(String(error[0]));
            } else {
                toast.error((typeof error === "string" && error) || "Link expired or invalid request.");
            }
        } finally {
            setLoading(false);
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
                        Set new password
                    </h2>
                    <p className="text-sm text-gray-500 mb-8">
                        Choose a new password to finish resetting your account.
                    </p>

                    <form onSubmit={handleReset} className="space-y-6">
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                New Password
                            </label>
                            <input
                                type="password"
                                placeholder="Enter new password"
                                className="w-full p-3 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-[#B9A6FF] focus:border-transparent transition"
                                value={newPassword}
                                onChange={(e) => setNewPassword(e.target.value)}
                                required
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                Confirm New Password
                            </label>
                            <input
                                type="password"
                                placeholder="Confirm new password"
                                className="w-full p-3 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-[#B9A6FF] focus:border-transparent transition"
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                                required
                            />
                        </div>

                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full py-3 rounded-lg text-white font-medium transition-colors disabled:cursor-not-allowed"
                            style={{ backgroundColor: loading ? "#A99BD6" : "#6B54C4" }}
                            onMouseEnter={(e) => {
                                if (!loading) e.currentTarget.style.backgroundColor = "#5A45AD";
                            }}
                            onMouseLeave={(e) => {
                                if (!loading) e.currentTarget.style.backgroundColor = "#6B54C4";
                            }}
                        >
                            {loading ? "Resetting..." : "Reset Password"}
                        </button>

                        <p className="text-center text-sm">
                            <Link href="/login" className="hover:underline font-medium" style={{ color: "#6B54C4" }}>
                                ← Back to Login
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
                        Almost back on the shelf.
                    </p>
                    <p className="text-[#C9BEEF] text-xs tracking-wide mt-3">
                        Every story starts on the shelf.
                    </p>
                </div>
            </div>
        </section>
    );
}
