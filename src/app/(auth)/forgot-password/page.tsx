"use client";

import { useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { errorMessage } from "@/services/api";
import * as authService from "@/services/auth.service";

export default function ForgotPasswordPage() {
    const [email, setEmail] = useState("");
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setLoading(true);
        try {
            await authService.forgotPassword(email);
            toast.success("If an account exists with this email, a reset link has been sent.");
        } catch (err) {
            toast.error(errorMessage(err, "User not found or server error"));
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
                        Forgot password?
                    </h2>
                    <p className="text-sm text-gray-500 mb-8">
                        Enter your email address and we&apos;ll send you a link to reset your password.
                    </p>

                    <form onSubmit={handleSubmit} className="space-y-6">
                        <div>
                            <label htmlFor="email-address" className="block text-sm font-medium text-gray-700 mb-1">
                                Email Address
                            </label>
                            <input
                                id="email-address"
                                name="email"
                                type="email"
                                autoComplete="email"
                                required
                                className="w-full p-3 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-[#B9A6FF] focus:border-transparent transition"
                                placeholder="Enter your registered email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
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
                            {loading ? "Sending..." : "Send Reset Link"}
                        </button>

                        <p className="text-center text-sm">
                            {/* <Link href="/login" className="hover:underline font-medium" style={{ color: "#6B54C4" }}>
                                ← Back to Login
                            </Link> */}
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
                        We&apos;ll help you find your way back.
                    </p>
                    <p className="text-[#C9BEEF] text-xs tracking-wide mt-3">
                        Every story starts on the shelf.
                    </p>
                </div>
            </div>
        </section>
    );
}
