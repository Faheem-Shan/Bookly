"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import logoImg from "@/assets/images/logo.png";
import userImg from "@/assets/images/user.png";
import { FaBars, FaBarsStaggered } from "react-icons/fa6";
import { RiUserLine } from "react-icons/ri";
import { TbHeart, TbShoppingBag } from "react-icons/tb";
import { HiOutlineSearch, HiOutlineSparkles } from "react-icons/hi";
import toast from "react-hot-toast";
import ThemeToggle from "@/components/common/ThemeToggle";

import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";

// Book search from any page: goes to the shop with ?search=, which the shop page reads
function SearchBox({ className = "", autoFocus = false, onDone }: { className?: string; autoFocus?: boolean; onDone?: () => void }) {
  const [query, setQuery] = useState("");
  const router = useRouter();

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const q = query.trim();
    router.push(q ? `/shop?search=${encodeURIComponent(q)}` : "/shop");
    setQuery("");
    onDone?.();
  };

  return (
    <form onSubmit={submit} role="search" className={`relative ${className}`}>
      <HiOutlineSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search books or authors"
        aria-label="Search books"
        autoFocus={autoFocus}
        className="w-full rounded-full border border-gray-200 bg-gray-50 py-2 pl-9 pr-4 text-sm outline-none transition focus:border-blue-400 focus:bg-white focus:ring-2 focus:ring-blue-100"
      />
    </form>
  );
}

const Header = () => {
  const [menuOpened, setMenuOpened] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);

  // The account menu closes on Escape or a click outside it (it also opens on hover and on click)
  useEffect(() => {
    if (!showProfile) return;
    const onClick = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) setShowProfile(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowProfile(false);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [showProfile]);

  const { user, logout } = useAuth();
  const { cart, wishlist } = useCart();

  const router = useRouter();
  const pathname = usePathname();

  const handleLogout = () => {
    router.replace("/");
    logout();
    toast.success("Logged out successfully!");
  };

  const navItems = [
    { to: "/", label: "Home" },
    { to: "/shop", label: "Shop" },
    { to: "/contact", label: "Contact" },
  ];

  // Same matching as react-router's NavLink: "/" only matches exactly, others also match sub-paths
  const isActive = (to: string) => (to === "/" ? pathname === "/" : pathname === to || pathname.startsWith(`${to}/`));

  const isAdmin = user?.role === "admin";
  const cartCount = cart?.items?.reduce((acc, i) => acc + i.quantity, 0) ?? 0; // copies, as in the cart
  const displayName = user?.first_name || user?.username || "Account";
  const profileImage = userImg.src;

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md shadow-sm border-b border-gray-100">
      {/* Same width and side padding as the page content, so logo and profile line up with it */}
      <div className="max-padd-container flex h-16 items-center justify-between gap-4 md:grid md:grid-cols-[1fr_auto_1fr]">

        {/* LOGO */}
        <Link href="/" className="flex items-center gap-2 justify-self-start">
          <img src={logoImg.src} alt="Bookly" className="h-7" />
          <span className="text-xl font-semibold">
            Bookl<span className="text-blue-600">y.</span>
          </span>
        </Link>

        {/* NAV (DESKTOP) */}
        <nav className="hidden md:flex gap-1 lg:gap-2 bg-gray-100/80 rounded-full px-2 py-1">
          {navItems.map(({ to, label }) => (
            <Link
              key={label}
              href={to}
              className={`px-4 lg:px-5 py-2 rounded-full text-sm transition ${
                isActive(to)
                  ? "bg-white shadow-sm font-semibold text-gray-900"
                  : "text-gray-600 hover:text-blue-600 font-medium"
              }`}
            >
              {label}
            </Link>
          ))}
        </nav>

        {/* RIGHT ICONS */}
        <div className="flex items-center gap-4 justify-self-end">
          {/* SEARCH: a box on wide screens, a button that opens a search row below on smaller ones */}
          <SearchBox className="hidden xl:block w-56 2xl:w-64" />
          <button
            type="button"
            onClick={() => setSearchOpen((open) => !open)}
            aria-label={searchOpen ? "Close search" : "Search books"}
            aria-expanded={searchOpen}
            className="xl:hidden p-1 text-2xl text-gray-700 hover:text-blue-600 transition"
          >
            <HiOutlineSearch />
          </button>

          <ThemeToggle />

          {/* ADMIN SHORTCUT BADGE (Only for Admins) */}
          {isAdmin ? (
            <Link
              href="/admin"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-slate-900 hover:bg-black text-white text-xs font-bold transition-all shadow-sm active:scale-95"
            >
              <HiOutlineSparkles className="text-amber-400 text-sm" />
              <span>Admin Panel</span>
            </Link>
          ) : (
            /* NORMAL CUSTOMER: WISHLIST & CART */
            <>
              {/* WISHLIST */}
              <Link
                href={user ? "/wishlist" : "/login"}
                aria-label={user && wishlist?.length ? `Wishlist (${wishlist.length})` : "Wishlist"}
                className="relative p-1 text-gray-700 hover:text-red-500 transition"
              >
                <TbHeart className="text-2xl" />
                {user && wishlist?.length > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center shadow-sm">
                    {wishlist.length}
                  </span>
                )}
              </Link>

              {/* CART */}
              <Link
                href={user ? "/cart" : "/login"}
                aria-label={user && cartCount ? `Cart (${cartCount})` : "Cart"}
                className="relative p-1 text-gray-700 hover:text-blue-600 transition"
              >
                <TbShoppingBag className="text-2xl" />
                {user && cartCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-blue-600 text-white text-[10px] font-bold flex items-center justify-center shadow-sm">
                    {cartCount}
                  </span>
                )}
              </Link>
            </>
          )}

          {/* USER PROFILE / LOGIN */}
          {user ? (
            <div
              ref={profileRef}
              className="relative hidden sm:block"
              onMouseEnter={() => setShowProfile(true)}
              onMouseLeave={() => setShowProfile(false)}
            >
              {/* PROFILE: a real button, so touch and keyboard users can open the menu too */}
              <button
                type="button"
                onClick={() => setShowProfile(true)}
                aria-haspopup="menu"
                aria-expanded={showProfile}
                className="flex items-center gap-3 cursor-pointer py-1"
              >
                <img
                  src={profileImage}
                  alt=""
                  className="h-10 w-10 rounded-full object-cover ring-2 ring-blue-500/40"
                />
                <span className="hidden xl:inline max-w-28 truncate text-sm font-semibold text-slate-800">{displayName}</span>
              </button>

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
                      href="/profile"
                      onClick={() => setShowProfile(false)}
                      className="block px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 hover:text-blue-600"
                    >
                      My Profile
                    </Link>

                    {isAdmin ? (
                      <Link
                        href="/admin"
                        onClick={() => setShowProfile(false)}
                        className="block px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 hover:text-blue-600"
                      >
                        Admin Dashboard
                      </Link>
                    ) : (
                      <Link
                        href="/my-orders"
                        onClick={() => setShowProfile(false)}
                        className="block px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 hover:text-blue-600"
                      >
                        My Orders
                      </Link>
                    )}

                    {!isAdmin && (
                      <Link
                        href="/wishlist"
                        onClick={() => setShowProfile(false)}
                        className="block px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 hover:text-blue-600"
                      >
                        Wishlist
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
              href="/login"
              className="hidden sm:flex items-center gap-1.5 bg-blue-600 text-white px-4 py-1.5 rounded-full text-xs font-bold hover:bg-blue-700 shadow-sm transition"
            >
              <RiUserLine className="text-sm" />
              <span>Login</span>
            </Link>
          )}

          {/* MOBILE MENU TOGGLE */}
          <button
            className="md:hidden text-2xl text-gray-700"
            onClick={() => setMenuOpened(!menuOpened)}
            aria-label={menuOpened ? "Close menu" : "Open menu"}
            aria-expanded={menuOpened}
          >
            {menuOpened ? <FaBarsStaggered /> : <FaBars />}
          </button>
        </div>
      </div>

      {/* SEARCH ROW (screens narrower than lg) */}
      {searchOpen && (
        <div className="xl:hidden border-t border-gray-100 bg-white px-6 py-3">
          <SearchBox autoFocus onDone={() => setSearchOpen(false)} />
        </div>
      )}

      {/* MOBILE NAV */}
      {menuOpened && (
        <div className="md:hidden bg-white border-t border-gray-100 p-4 shadow-lg">
          <div className="space-y-1">
            {navItems.map(({ to, label }) => (
              <Link
                key={label}
                href={to}
                onClick={() => setMenuOpened(false)}
                aria-current={isActive(to) ? "page" : undefined}
                className={`block py-2 px-3 text-sm font-semibold rounded-lg ${
                  isActive(to) ? "bg-blue-50 text-blue-700" : "text-gray-700 hover:bg-gray-50"
                }`}
              >
                {label}
              </Link>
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
                  href="/profile"
                  onClick={() => setMenuOpened(false)}
                  className="block px-3 py-2 text-xs font-bold text-gray-700 hover:bg-gray-100 rounded-lg"
                >
                  My Profile
                </Link>
                {isAdmin ? (
                  <Link
                    href="/admin"
                    onClick={() => setMenuOpened(false)}
                    className="block px-3 py-2 text-xs font-bold text-slate-900 bg-gray-100 rounded-lg"
                  >
                    Open Admin Dashboard
                  </Link>
                ) : (
                  <Link
                    href="/my-orders"
                    onClick={() => setMenuOpened(false)}
                    className="block px-3 py-2 text-xs font-bold text-gray-700 hover:bg-gray-100 rounded-lg"
                  >
                    My Orders
                  </Link>
                )}
                {!isAdmin && (
                  <Link
                    href="/wishlist"
                    onClick={() => setMenuOpened(false)}
                    className="block px-3 py-2 text-xs font-bold text-gray-700 hover:bg-gray-100 rounded-lg"
                  >
                    Wishlist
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
                href="/login"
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
