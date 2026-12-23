// import React, { useState } from 'react';
// import { useSearchParams, useNavigate } from 'react-router-dom';
// import api from '../api/axios';
// import toast from 'react-hot-toast';

// const ResetPassword = () => {
//     const [searchParams] = useSearchParams();
//     const navigate = useNavigate();
    
//     // We get the email from the URL link we sent in the email
//     const email = searchParams.get('email');
    
//     const [newPassword, setNewPassword] = useState('');
//     const [confirmPassword, setConfirmPassword] = useState('');

//     const handleReset = async (e) => {
//         e.preventDefault();
//         if (newPassword !== confirmPassword) {
//             return toast.error("Passwords do not match!");
//         }

//         try {
//             // This will hit your Django "Reset" endpoint
//             await api.post('auth/reset-password/', { email, new_password: newPassword });
//             toast.success("Password reset successful! Please login.");
//             navigate('/login');
//         } catch (err) {
//             toast.error("Link expired or invalid request.");
//         }
//     };

//     return (
//         <div className="min-h-screen flex items-center justify-center bg-gray-50">
//             <form onSubmit={handleReset} className="p-8 bg-white shadow-xl rounded-xl w-full max-w-md">
//                 <h2 className="text-2xl font-bold mb-6 text-gray-800 text-center">Set New Password</h2>
//                 <div className="space-y-4">
//                     <input 
//                         type="password" 
//                         placeholder="New Password" 
//                         className="w-full p-3 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
//                         onChange={(e) => setNewPassword(e.target.value)}
//                         required
//                     />
//                     <input 
//                         type="password" 
//                         placeholder="Confirm New Password" 
//                         className="w-full p-3 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
//                         onChange={(e) => setConfirmPassword(e.target.value)}
//                         required
//                     />
//                     <button className="w-full bg-blue-600 text-white py-3 rounded-lg font-bold hover:bg-blue-700 transition-colors">
//                         Reset Password
//                     </button>
//                 </div>
//             </form>
//         </div>
//     );
// };

// export default ResetPassword;

// import React, { useState } from 'react';
// import { useSearchParams, useNavigate, Link } from 'react-router-dom';
// import api from '../api/axios';
// import toast from 'react-hot-toast';

// const ResetPassword = () => {
//     const [searchParams] = useSearchParams();
//     const navigate = useNavigate();

//     // We get the email from the URL link we sent in the email
//     const email = searchParams.get('email');

//     const [newPassword, setNewPassword] = useState('');
//     const [confirmPassword, setConfirmPassword] = useState('');
//     const [loading, setLoading] = useState(false);

//     const handleReset = async (e) => {
//         e.preventDefault();
//         if (newPassword !== confirmPassword) {
//             return toast.error("Passwords do not match!");
//         }

//         setLoading(true);
//         try {
//             // This will hit your Django "Reset" endpoint
//             await api.post('auth/reset-password/', { email, new_password: newPassword });
//             toast.success("Password reset successful! Please login.");
//             navigate('/login');
//         } catch (err) {
//             toast.error("Link expired or invalid request.");
//         } finally {
//             setLoading(false);
//         }
//     };

//     return (
//         <section className="min-h-screen flex flex-col md:flex-row font-[Inter,sans-serif]">
//             <link
//                 rel="stylesheet"
//                 href="https://fonts.googleapis.com/css2?family=Fraunces:ital,wght@0,500;0,600;1,500&family=Inter:wght@400;500;600&display=swap"
//             />

//             {/* Left panel — the form */}
//             <div
//                 className="flex-1 flex items-center justify-center px-6 py-12 order-2 md:order-1"
//                 style={{ backgroundColor: "#FAF8F4" }}
//             >
//                 <div className="w-full max-w-sm">
//                     <Link
//                         to="/"
//                         className="inline-flex items-center gap-2 mb-8 w-fit"
//                         style={{ color: "#221935" }}
//                     >
//                         <span
//                             className="text-2xl tracking-tight"
//                             style={{ fontFamily: "'Fraunces', serif", fontWeight: 600 }}
//                         >
//                             Bookly.
//                         </span>
//                     </Link>

//                     <h2
//                         className="text-3xl mb-1"
//                         style={{ fontFamily: "'Fraunces', serif", fontWeight: 600, color: "#221935" }}
//                     >
//                         Set new password
//                     </h2>
//                     <p className="text-sm text-gray-500 mb-8">
//                         Choose a new password to finish resetting your account.
//                     </p>

//                     <form onSubmit={handleReset} className="space-y-6">
//                         <div>
//                             <label className="block text-sm font-medium text-gray-700 mb-1">
//                                 New Password
//                             </label>
//                             <input
//                                 type="password"
//                                 placeholder="Enter new password"
//                                 className="w-full p-3 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-[#B9A6FF] focus:border-transparent transition"
//                                 value={newPassword}
//                                 onChange={(e) => setNewPassword(e.target.value)}
//                                 required
//                             />
//                         </div>

//                         <div>
//                             <label className="block text-sm font-medium text-gray-700 mb-1">
//                                 Confirm New Password
//                             </label>
//                             <input
//                                 type="password"
//                                 placeholder="Confirm new password"
//                                 className="w-full p-3 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-[#B9A6FF] focus:border-transparent transition"
//                                 value={confirmPassword}
//                                 onChange={(e) => setConfirmPassword(e.target.value)}
//                                 required
//                             />
//                         </div>

//                         <button
//                             type="submit"
//                             disabled={loading}
//                             className="w-full py-3 rounded-lg text-white font-medium transition-colors disabled:cursor-not-allowed"
//                             style={{ backgroundColor: loading ? "#A99BD6" : "#6B54C4" }}
//                             onMouseEnter={(e) => {
//                                 if (!loading) e.currentTarget.style.backgroundColor = "#5A45AD";
//                             }}
//                             onMouseLeave={(e) => {
//                                 if (!loading) e.currentTarget.style.backgroundColor = "#6B54C4";
//                             }}
//                         >
//                             {loading ? 'Resetting...' : 'Reset Password'}
//                         </button>

//                         <p className="text-center text-sm">
//                             <Link to="/login" className="hover:underline font-medium" style={{ color: "#6B54C4" }}>
//                                 ← Back to Login
//                             </Link>
//                         </p>
//                     </form>
//                 </div>
//             </div>

//             {/* Right panel — background image */}
//             <div className="relative w-full md:w-[50%] min-h-[220px] md:min-h-screen order-1 md:order-2 overflow-hidden bg-[#1B1330]">
//                 <img
//                     src="/images/bk.jpg"
//                     alt="Path through the mountains, leading to a story"
//                     className="absolute inset-0 w-full h-full object-cover"
//                 />

//                 <div
//                     className="absolute inset-0 pointer-events-none"
//                     style={{
//                         background:
//                             "linear-gradient(180deg, rgba(27,19,48,0.15) 0%, rgba(27,19,48,0.05) 40%, rgba(27,19,48,0.7) 100%)",
//                     }}
//                 />

//                 <div className="absolute bottom-10 left-8 right-8 md:bottom-14 md:left-12 md:right-12 pointer-events-none">
//                     <p
//                         className="text-[#F4EFE3] text-2xl md:text-3xl leading-snug max-w-[360px]"
//                         style={{ fontFamily: "'Fraunces', serif", fontStyle: "italic", fontWeight: 500 }}
//                     >
//                         Almost back on the shelf.
//                     </p>
//                     <p className="text-[#C9BEEF] text-xs tracking-wide mt-3">
//                         Every story starts on the shelf.
//                     </p>
//                 </div>
//             </div>
//         </section>
//     );
// };

// export default ResetPassword;

import React, { useState } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import api from '../api/axios';
import toast from 'react-hot-toast';

const ResetPassword = () => {
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();

    // These come from the reset link in the email: ?uid=xxx&token=xxx
    const uid = searchParams.get('uid');
    const token = searchParams.get('token');

    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [loading, setLoading] = useState(false);

    const handleReset = async (e) => {
        e.preventDefault();

        if (!uid || !token) {
            return toast.error("Invalid or expired reset link.");
        }

        if (newPassword !== confirmPassword) {
            return toast.error("Passwords do not match!");
        }

        setLoading(true);
        try {
            await api.post('auth/reset-password/', {
                uid,
                token,
                new_password: newPassword,
            });
            toast.success("Password reset successful! Please login.");
            navigate('/login');
        } catch (err) {
        const error = err.response?.data?.error;

        if (Array.isArray(error)) {
            // Django password validators return a list
            toast.error(error[0]);
        } else {
            toast.error(error || "Link expired or invalid request.");
        }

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
                            {loading ? 'Resetting...' : 'Reset Password'}
                        </button>

                        <p className="text-center text-sm">
                            <Link to="/login" className="hover:underline font-medium" style={{ color: "#6B54C4" }}>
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
};

export default ResetPassword;