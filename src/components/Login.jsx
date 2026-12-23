// import React, { useState, useContext } from 'react';
// import { useNavigate, Link } from 'react-router-dom';
// import { AuthContext } from '../context/AuthContext';
// import toast from 'react-hot-toast';

// const Login = () => {
//   const [email, setEmail] = useState('');
//   const [password, setPassword] = useState('');
//   const { login } = useContext(AuthContext);
//   const navigate = useNavigate();

//   const handleSubmit = async (e) => {
//     e.preventDefault();

//     if (!email || !password) {
//       toast.error('Please fill all fields!');
//       return;
//     }

//     const result = await login(email, password);

//     if (!result.success) {
//       toast.error(result.message);
//       return;
//     }

//     const user = result.user;

//     // Block check
//     if (user.isBlocked) {
//       toast.error("Your account has been blocked by admin!");
//       return;
//     }

//     toast.success("Logged in successfully!");

//     // Role based navigation
//     if (user.role === "admin") {
//       navigate("/admin", { replace: true });
//     } else {
//       navigate("/", { replace: true });
//     }
//   };

//   return (
//     <section className="flex justify-center items-center min-h-screen bg-gray-100">
//       <div className="w-full max-w-sm bg-white p-8 rounded-xl shadow-xl">
//         <h2 className="text-3xl font-bold text-center mb-6 text-secondary">
//           Login
//         </h2>

//         <form onSubmit={handleSubmit} className="space-y-6">
//           <div>
//             <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
//             <input
//               type="email"
//               value={email}
//               onChange={(e) => setEmail(e.target.value)}
//               className="w-full p-3 border rounded-lg focus:ring-secondary focus:border-secondary outline-none"
//               placeholder="Enter Email"
//               required
//             />
//           </div>

//           <div>
//             <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
//             <input
//               type="password"
//               value={password}
//               onChange={(e) => setPassword(e.target.value)}
//               className="w-full p-3 border rounded-lg focus:ring-secondary focus:border-secondary outline-none"
//               placeholder="Enter Password"
//               required
//             />
//           </div>

//           <button
//             type="submit"
//             className="w-full py-3 rounded-lg text-white bg-secondary hover:bg-opacity-90 transition-all shadow-md shadow-secondary/50"
//           >
//             Login
//           </button>

//           <p className="text-center text-sm">
//             Don’t have an account?{" "}
//             <Link to="/signup" className="text-secondary hover:underline">Sign up</Link>
//           </p>
//         </form>
//       </div>
//     </section>
//   );
// };

// export default Login;


// import React, { useState, useContext } from "react";
// import { useNavigate, Link } from "react-router-dom";
// import { AuthContext } from "../context/AuthContext";
// import toast from "react-hot-toast";
// import logo from "../assets/images/logo.png";

// const Login = () => {
//   const [username, setUsername] = useState("");   
//   const [password, setPassword] = useState("");

//   const { login } = useContext(AuthContext);
//   const navigate = useNavigate();

//   const handleSubmit = async (e) => {
//     e.preventDefault();

//     if (!username || !password) {
//       toast.error("Please fill all fields!");
//       return;
//     }

//     const result = await login(username, password); 

//     if (!result.success) {
//       toast.error(result.message);
//       return;
//     }

//     toast.success("Logged in successfully!");

//     // Role based navigation (Django field names)
//     if (result.user?.role === "admin") {
//       navigate("/admin", { replace: true });
//     } else {
//       navigate("/", { replace: true });
//     }
//   };

//   return (
//     <section className="flex justify-center items-center min-h-screen bg-gray-100">
//       <div className="w-full max-w-sm bg-white p-8 rounded-xl shadow-xl">
//         <Link to="/" className="flex justify-center mb-4">
//           <img src={logo} alt="Bookly" className="h-14 w-auto" />
//         </Link>
//         <h2 className="text-3xl font-bold text-center mb-6 text-secondary">
//           Login
//         </h2>

//         <form onSubmit={handleSubmit} className="space-y-6">
//           <div>
//             <label className="block text-sm font-medium text-gray-700 mb-1">
//               Username
//             </label>
//             <input
//               type="text"
//               value={username}
//               onChange={(e) => setUsername(e.target.value)}
//               className="w-full p-3 border rounded-lg"
//               placeholder="Enter username"
//               required
//             />
//           </div>

//           <div>
//             <label className="block text-sm font-medium text-gray-700 mb-1">
//               Password
//             </label>
//             <input
//               type="password"
//               value={password}
//               onChange={(e) => setPassword(e.target.value)}
//               className="w-full p-3 border rounded-lg"
//               placeholder="Enter password"
//               required
//             />
//             <div className="flex justify-end mt-1">
//             <Link 
//               to="/forgot-password" 
//               className="text-xs text-secondary hover:underline font-medium"
//             >
//               Forgot Password?
//             </Link>
//           </div>
//           </div>

//           <button
//             type="submit"
//             className="w-full py-3 rounded-lg text-white bg-secondary"
//           >
//             Login
//           </button>

//           <p className="text-center text-sm">
//             Don’t have an account?{" "}
//             <Link to="/signup" className="text-secondary hover:underline">
//               Sign up
//             </Link>
//           </p>
//         </form>
//       </div>
//     </section>
//   );
// };

// export default Login;

import React, { useState, useContext } from "react";
import { useNavigate, Link } from "react-router-dom";
import { AuthContext } from "../context/AuthContext";
import toast from "react-hot-toast";

const Login = () => {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  const { login } = useContext(AuthContext);
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!username || !password) {
      toast.error("Please fill all fields!");
      return;
    }

    const result = await login(username, password);

    if (!result.success) {
      toast.error(result.message);
      return;
    }

    toast.success("Logged in successfully!");

    // Role based navigation (Django field names)
    if (result.user?.role === "admin") {
      navigate("/admin", { replace: true });
    } else {
      navigate("/", { replace: true });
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
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full p-3 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-[#B9A6FF] focus:border-transparent transition"
                placeholder="Enter password"
                required
              />
              <div className="flex justify-end mt-1">
                <Link
                  to="/forgot-password"
                  className="text-xs hover:underline font-medium"
                  style={{ color: "#6B54C4" }}
                >
                  Forgot Password?
                </Link>
              </div>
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
              Don't have an account?{" "}
              <Link to="/signup" className="hover:underline font-medium" style={{ color: "#6B54C4" }}>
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
};

export default Login;