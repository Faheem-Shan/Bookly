// import React, { useState } from 'react';
// import { useNavigate, Link } from 'react-router-dom';
// import toast from 'react-hot-toast';

// const API_URL = 'http://localhost:3000/users';

// const Signup = () => {
//   const [formData, setFormData] = useState({
//     name: '',
//     email: '',
//     password: ''
//   });
//   const navigate = useNavigate();

//   // Update input values
//   const handleChange = (e) => {
//     setFormData({ ...formData, [e.target.name]: e.target.value });
//   };

//   // Handle Signup
//   const handleSubmit = async (e) => {
//     e.preventDefault();

//     // Basic validation
//     if (!formData.name || !formData.email || !formData.password) {
//       toast.error('Please fill all fields!');
//       return;
//     }

//     try {
//       // Fetch existing users to check if email already used
//       const res = await fetch(API_URL);
//       const users = await res.json();

//       const emailExists = users.some(
//         (user) => user.email.toLowerCase() === formData.email.toLowerCase()
//       );

//       if (emailExists) {
//         toast.error('Email already in use!');
//         return;
//       }

//       // Create new user with default fields
//       const newUser = {
//         ...formData,
//         role: 'user',
//         isBlocked: false,
//         cart: []
//       };

//       // Add to database
//       const response = await fetch(API_URL, {
//         method: 'POST',
//         headers: { 'Content-Type': 'application/json' },
//         body: JSON.stringify(newUser)
//       });

//       if (response.ok) {
//         toast.success('Account created successfully!');
//         navigate('/login');
//       } else {
//         toast.error('Failed to create account');
//       }
//     } catch (error) {
//       toast.error('Something went wrong');
//       console.error(error);
//     }
//   };

//   return (
//     <section className="max-padd-container py-12 bg-gray-50">
//       <div className="max-w-md mx-auto bg-white p-6 rounded-lg shadow-md">
//         <h2 className="text-2xl font-bold mb-6 text-center">Sign Up</h2>

//         <form onSubmit={handleSubmit} className="space-y-4">
//           <div>
//             <label className="block text-sm font-medium text-gray-700">Name</label>
//             <input
//               type="text"
//               name="name"
//               value={formData.name}
//               onChange={handleChange}
//               className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-200"
//               required
//             />
//           </div>

//           <div>
//             <label className="block text-sm font-medium text-gray-700">Email</label>
//             <input
//               type="email"
//               name="email"
//               value={formData.email}
//               onChange={handleChange}
//               className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-200"
//               required
//             />
//           </div>

//           <div>
//             <label className="block text-sm font-medium text-gray-700">Password</label>
//             <input
//               type="password"
//               name="password"
//               value={formData.password}
//               onChange={handleChange}
//               className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-200"
//               required
//             />
//           </div>

//           <button
//             type="submit"
//             className="w-full bg-blue-600 text-white py-2 rounded-md hover:bg-blue-700 transition"
//           >
//             Create Account
//           </button>

//           <p className="text-center text-sm mt-2">
//             Already have an account?{' '}
//             <Link to="/login" className="text-blue-600 hover:underline">
//               Login
//             </Link>
//           </p>
//         </form>
//       </div>
//     </section>
//   );
// };

// export default Signup;

// import React, { useState } from "react";
// import { useNavigate, Link } from "react-router-dom";
// import toast from "react-hot-toast";
// import api from "../api/axios";

// const Signup = () => {
//   const [formData, setFormData] = useState({
//     username: "",
//     email: "",
//     password: "",
//   });

//   const navigate = useNavigate();

//   const handleChange = (e) => {
//     setFormData({ ...formData, [e.target.name]: e.target.value });
//   };

//   const handleSubmit = async (e) => {
//     e.preventDefault();

//     try {
//       await api.post("auth/register/", formData);
//       toast.success("Account created successfully!");
//       navigate("/login");
//     } catch (err) {
//       toast.error(
//         err.response?.data?.detail || "Registration failed"
//       );
//     }
//   };

//   return (
//     <section className="max-padd-container py-12">
//       <div className="max-w-md mx-auto bg-white p-6 rounded-lg shadow">
//         <h2 className="text-2xl font-bold mb-6 text-center">Sign Up</h2>

//         <form onSubmit={handleSubmit} className="space-y-4">
//           <input
//             name="username"
//             placeholder="Username"
//             onChange={handleChange}
//             className="w-full p-3 border rounded"
//             required
//           />

//           <input
//             type="email"
//             name="email"
//             placeholder="Email"
//             onChange={handleChange}
//             className="w-full p-3 border rounded"
//             required
//           />

//           <input
//             type="password"
//             name="password"
//             placeholder="Password"
//             onChange={handleChange}
//             className="w-full p-3 border rounded"
//             required
//           />

//           <button className="w-full bg-blue-600 text-white py-2 rounded">
//             Create Account
//           </button>

//           <p className="text-center text-sm">
//             Already have an account?{" "}
//             <Link to="/login" className="text-blue-600">
//               Login
//             </Link>
//           </p>
//         </form>
//       </div>
//     </section>
//   );
// };

// export default Signup;

import React, { useState, useRef } from "react";
import { useNavigate, Link } from "react-router-dom";
import toast from "react-hot-toast";
import { Check, X, Loader2 } from "lucide-react";
import api from "../api/axios";

const Signup = () => {
  const [formData, setFormData] = useState({
    username: "",
    email: "",
    password: "",
  });

  // "idle" | "checking" | "available" | "taken"
  const [usernameStatus, setUsernameStatus] = useState("idle");
  const debounceRef = useRef(null);

  const navigate = useNavigate();

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData({ ...formData, [name]: value });

    if (name === "username") {
      checkUsername(value);
    }
  };

  const checkUsername = (value) => {
    // clear any pending check
    if (debounceRef.current) clearTimeout(debounceRef.current);

    const trimmed = value.trim();

    if (trimmed.length < 3) {
      setUsernameStatus("idle");
      return;
    }

    setUsernameStatus("checking");

    debounceRef.current = setTimeout(async () => {
      try {
        const res = await api.get("auth/check-username/", { params: { username: trimmed } });
        setUsernameStatus(res.data?.available ? "available" : "taken");
      } catch {
        // fail silently on check — don't block typing, just reset to idle
        setUsernameStatus("idle");
      }
    }, 500); // 500ms debounce
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (usernameStatus === "taken") {
      toast.error("That username is already taken");
      return;
    }

    try {
      await api.post("auth/register/", formData);
      toast.success("Account created. Check your email to verify it before logging in.");
      navigate("/login");
    } catch (err) {
      // DRF returns field errors, e.g. {"password": ["This password is too common."]}
      const data = err.response?.data;
      const fieldMessage =
        data && typeof data === "object"
          ? Object.values(data).flat().find((msg) => typeof msg === "string")
          : null;
      toast.error(data?.detail || data?.error || fieldMessage || "Registration failed");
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
                      : "border-gray-300 focus:ring-[#B9A6FF]"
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
                className="w-full p-3 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-[#B9A6FF] focus:border-transparent transition"
                placeholder="Enter email"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Password
              </label>
              <input
                type="password"
                name="password"
                onChange={handleChange}
                className="w-full p-3 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-[#B9A6FF] focus:border-transparent transition"
                placeholder="Enter password"
                required
              />
            </div>

            <button
              type="submit"
              className="w-full py-3 rounded-lg text-white font-medium transition-colors"
              style={{ backgroundColor: "#6B54C4" }}
              onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "#5A45AD")}
              onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "#6B54C4")}
            >
              Create Account
            </button>

            <p className="text-center text-sm text-gray-600">
              Already have an account?{" "}
              <Link to="/login" className="hover:underline font-medium" style={{ color: "#6B54C4" }}>
                Login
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
            Your next favorite book starts here.
          </p>
          <p className="text-[#C9BEEF] text-xs tracking-wide mt-3">
            Every story starts on the shelf.
          </p>
        </div>
      </div>
    </section>
  );
};

export default Signup;