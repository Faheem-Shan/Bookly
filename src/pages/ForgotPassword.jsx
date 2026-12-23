// import React, { useState } from 'react';
// import { Link } from 'react-router-dom';
// import api from '../api/axios';
// import toast from 'react-hot-toast';

// const ForgotPassword = () => {
//     const [email, setEmail] = useState('');
//     const [loading, setLoading] = useState(false);

//     const handleSubmit = async (e) => {
//         e.preventDefault();
//         setLoading(true);
//         try {
//             // Backend route: /api/auth/forgot-password/ (accounts/urls.py)
//             await api.post('auth/forgot-password/', { email });
//             toast.success("Reset link sent! Please check your email inbox.");
//         } catch (err) {
//             // Handles errors if the email doesn't exist in your database
//             toast.error(err.response?.data?.error || "User not found or server error");
//         } finally {
//             setLoading(false);
//         }
//     };

//     return (
//         <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
//             <div className="max-w-md w-full space-y-8 bg-white p-10 rounded-xl shadow-lg border border-gray-100">
//                 <div className="text-center">
//                     <h2 className="text-3xl font-extrabold text-gray-900">Forgot Password?</h2>
//                     <p className="mt-2 text-sm text-gray-600">
//                         Enter your email address and we'll send you a link to reset your password.
//                     </p>
//                 </div>

//                 <form className="mt-8 space-y-6" onSubmit={handleSubmit}>
//                     <div className="rounded-md shadow-sm">
//                         <label htmlFor="email-address" className="block text-sm font-medium text-gray-700 mb-1">
//                             Email Address
//                         </label>
//                         <input
//                             id="email-address"
//                             name="email"
//                             type="email"
//                             autoComplete="email"
//                             required
//                             className="appearance-none rounded-md relative block w-full px-3 py-3 border border-gray-300 placeholder-gray-400 text-gray-900 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
//                             placeholder="Enter your registered email"
//                             value={email}
//                             onChange={(e) => setEmail(e.target.value)}
//                         />
//                     </div>

//                     <div>
//                         <button
//                             type="submit"
//                             disabled={loading}
//                             className={`group relative w-full flex justify-center py-3 px-4 border border-transparent text-sm font-bold rounded-md text-white transition-all ${
//                                 loading ? 'bg-blue-400 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-700'
//                             }`}
//                         >
//                             {loading ? 'Processing...' : 'Send Reset Link'}
//                         </button>
//                     </div>

//                     <div className="text-center mt-4">
//                         <Link to="/login" className="text-sm font-semibold text-blue-600 hover:text-blue-500 transition-colors">
//                             ← Back to Login
//                         </Link>
//                     </div>
//                 </form>
//             </div>
//         </div>
//     );
// };

// export default ForgotPassword;

import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/axios';
import toast from 'react-hot-toast';

const ForgotPassword = () => {
    const [email, setEmail] = useState('');
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        try {
            // Backend route: /api/auth/forgot-password/ (accounts/urls.py)
            await api.post('auth/forgot-password/', { email });
            toast.success("If an account exists with this email, a reset link has been sent.");
        } catch (err) {
            // Handles errors if the email doesn't exist in your database
            toast.error(err.response?.data?.error || "User not found or server error");
        } finally {
            setLoading(false);
        }
    };

    return (
        <section className="min-h-screen flex flex-col md:flex-row font-[Inter,sans-serif]">
            <link
                rel="stylesheet"
                href="https://fonts.googleapis.com/css2?family=Fraunces:ital,wght@0,500;0,600;1,500&family=Inter:wght@400;500;600&display=swap"
            />

            {/* Left panel — the form */}
            <div
                className="flex-1 flex items-center justify-center px-6 py-12 order-2 md:order-1"
                style={{ backgroundColor: "#FAF8F4" }}
            >
                <div className="w-full max-w-sm">
                    <Link
                        to="/"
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
                        Enter your email address and we'll send you a link to reset your password.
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
                            {loading ? 'Sending...' : 'Send Reset Link'}
                        </button>

                        <p className="text-center text-sm">
                            {/* <Link to="/login" className="hover:underline font-medium" style={{ color: "#6B54C4" }}>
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
                        We'll help you find your way back.
                    </p>
                    <p className="text-[#C9BEEF] text-xs tracking-wide mt-3">
                        Every story starts on the shelf.
                    </p>
                </div>
            </div>
        </section>
    );
};

export default ForgotPassword;