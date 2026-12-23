import React, { useContext, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import logoImg from "../assets/images/logo.png";
import userImg from "../assets/images/user.png";
import { FaBars, FaBarsStaggered } from "react-icons/fa6";
import { RiUserLine } from "react-icons/ri";
import { TbHeart, TbShoppingBag } from "react-icons/tb";
import { HiOutlineSparkles } from "react-icons/hi";
import toast from "react-hot-toast";

import { AuthContext } from "../context/AuthContext";
import { CartContext } from "../context/CartContext";

const Header = () => {
  const [menuOpened, setMenuOpened] = useState(false);
  const [showProfile, setShowProfile] = useState(false); 

  const { user, logout } = useContext(AuthContext);
  const { cart, wishlist } = useContext(CartContext);

  const navigate = useNavigate();

  const handleLogout = () => {
    navigate("/", { replace: true });
    logout();
    toast.success("Logged out successfully!");
  };

  const navItems = [
    { to: "/", label: "Home" },
    { to: "/shop", label: "Shop" },
    { to: "/contact", label: "Contact" },
  ];

  const isAdmin = user && (user.role === "admin" || user.is_staff || user.is_superuser);
  const displayName = user?.first_name || user?.username || "Account";
  const profileImage = user?.avatar || userImg;

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md shadow-sm border-b border-gray-100">
      <div className="max-w-7xl mx-auto flex items-center justify-between px-6 py-3">

        {/* LOGO */}
        <Link to="/" className="flex items-center gap-2">
          <img src={logoImg} alt="Bookly" className="h-7" />
          <span className="text-xl font-semibold">
            Bookl<span className="text-blue-600">y.</span>
          </span>
        </Link>

        {/* NAV (DESKTOP) */}
        <nav className="hidden lg:flex gap-2 bg-gray-100/80 rounded-full px-2 py-1">
          {navItems.map(({ to, label }) => (
            <NavLink
              key={label}
              to={to}
              className={({ isActive }) =>
                `px-5 py-2 rounded-full text-sm transition ${
                  isActive
                    ? "bg-white shadow-sm font-semibold text-gray-900"
                    : "text-gray-600 hover:text-blue-600 font-medium"
                }`
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>

        {/* RIGHT ICONS */}
        <div className="flex items-center gap-4">

          {/* ADMIN SHORTCUT BADGE (Only for Admins) */}
          {isAdmin ? (
            <Link
              to="/admin"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-slate-900 hover:bg-black text-white text-xs font-bold transition-all shadow-sm active:scale-95"
            >
              <HiOutlineSparkles className="text-amber-400 text-sm" />
              <span>Admin Panel</span>
            </Link>
          ) : (
            /* NORMAL CUSTOMER: WISHLIST & CART */
            <>
              {/* WISHLIST */}
              <Link to={user ? "/wishlist" : "/login"} className="relative p-1 text-gray-700 hover:text-red-500 transition">
                <TbHeart className="text-2xl" />
                {user && wishlist?.length > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center shadow-sm">
                    {wishlist.length}
                  </span>
                )}
              </Link>

              {/* CART */}
              <Link to={user ? "/cart" : "/login"} className="relative p-1 text-gray-700 hover:text-blue-600 transition">
                <TbShoppingBag className="text-2xl" />
                {user && cart?.items?.length > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-blue-600 text-white text-[10px] font-bold flex items-center justify-center shadow-sm">
                    {cart.items.length}
                  </span>
                )}
              </Link>
            </>
          )}

          {/* USER PROFILE / LOGIN */}
          {user ? (
            <div
              className="relative hidden sm:block"
              onMouseEnter={() => setShowProfile(true)}
              onMouseLeave={() => setShowProfile(false)}
            >
              {/* PROFILE */}
              <div className="flex items-center gap-3 cursor-pointer py-1">
                <img
                  src={profileImage}
                  alt="Profile"
                  className="h-10 w-10 rounded-full object-cover ring-2 ring-blue-500/40"
                />
                <span className="max-w-28 truncate text-sm font-semibold text-slate-800">{displayName}</span>
              </div>

              {/* DROPDOWN */}
              {showProfile && (
                <div className="absolute right-0 top-full pt-1 z-50">
                  <div className="w-56 bg-white border border-gray-100 rounded-xl shadow-xl overflow-hidden py-1">
                    <div className="px-4 py-2.5 bg-gray-50/70 border-b border-gray-100">
                      <p className="font-bold text-sm text-gray-900 truncate">{displayName}</p>
                      <p className="text-xs text-gray-500 uppercase tracking-wider font-semibold mt-0.5">
                        {isAdmin ? "Administrator" : "Customer"}
                      </p>
                    </div>

                    <Link
                      to="/profile"
                      onClick={() => setShowProfile(false)}
                      className="block px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 hover:text-blue-600"
                    >
                      My Profile
                    </Link>

                    {isAdmin ? (
                      <Link
                        to="/admin"
                        onClick={() => setShowProfile(false)}
                        className="block px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 hover:text-blue-600"
                      >
                        Admin Dashboard
                      </Link>
                    ) : (
                      <Link
                        to="/my-orders"
                        onClick={() => setShowProfile(false)}
                        className="block px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 hover:text-blue-600"
                      >
                        My Orders
                      </Link>
                    )}

                    <button
                      onClick={handleLogout}
                      className="w-full text-left px-4 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-50 border-t border-gray-50"
                    >
                      Logout
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <Link
              to="/login"
              className="hidden sm:flex items-center gap-1.5 bg-blue-600 text-white px-4 py-1.5 rounded-full text-xs font-bold hover:bg-blue-700 shadow-sm transition"
            >
              <RiUserLine className="text-sm" />
              <span>Login</span>
            </Link>
          )}

          {/* MOBILE MENU TOGGLE */}
          <button
            className="lg:hidden text-2xl text-gray-700"
            onClick={() => setMenuOpened(!menuOpened)}
            aria-label="Toggle Navigation Menu"
          >
            {menuOpened ? <FaBarsStaggered /> : <FaBars />}
          </button>
        </div>
      </div>

      {/* MOBILE NAV */}
      {menuOpened && (
        <div className="lg:hidden bg-white border-t border-gray-100 p-4 shadow-lg">
          <div className="space-y-1">
            {navItems.map(({ to, label }) => (
              <NavLink
                key={label}
                to={to}
                onClick={() => setMenuOpened(false)}
                className="block py-2 px-3 text-sm font-semibold text-gray-700 hover:bg-gray-50 rounded-lg"
              >
                {label}
              </NavLink>
            ))}
          </div>

          <div className="mt-4 pt-3 border-t border-gray-100">
            {user ? (
              <div className="space-y-2">
                <div className="px-3 py-1">
                  <p className="text-xs font-bold text-gray-900">{user.username}</p>
                  <p className="text-[10px] text-gray-500 uppercase">{isAdmin ? "Admin" : "Customer"}</p>
                </div>
                <Link
                  to="/profile"
                  onClick={() => setMenuOpened(false)}
                  className="block px-3 py-2 text-xs font-bold text-gray-700 hover:bg-gray-100 rounded-lg"
                >
                  My Profile
                </Link>
                {isAdmin ? (
                  <Link
                    to="/admin"
                    onClick={() => setMenuOpened(false)}
                    className="block px-3 py-2 text-xs font-bold text-slate-900 bg-gray-100 rounded-lg"
                  >
                    Open Admin Dashboard
                  </Link>
                ) : (
                  <Link
                    to="/my-orders"
                    onClick={() => setMenuOpened(false)}
                    className="block px-3 py-2 text-xs font-bold text-gray-700 hover:bg-gray-100 rounded-lg"
                  >
                    My Orders
                  </Link>
                )}
                <button
                  onClick={handleLogout}
                  className="w-full text-left px-3 py-2 text-xs font-bold text-red-600 hover:bg-red-50 rounded-lg"
                >
                  Logout
                </button>
              </div>
            ) : (
              <Link
                to="/login"
                onClick={() => setMenuOpened(false)}
                className="block text-center py-2 px-3 bg-blue-600 text-white text-xs font-bold rounded-lg"
              >
                Login / Sign Up
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
};

export default Header;
