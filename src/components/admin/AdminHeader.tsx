"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { FiBell, FiChevronDown, FiExternalLink, FiLogOut, FiMenu, FiSettings } from "react-icons/fi";
import toast from "react-hot-toast";
import logoImg from "@/assets/images/logo.png";
import ThemeToggle from "@/components/common/ThemeToggle";
import { useAuth } from "@/context/AuthContext";
import { getDashboard } from "@/services/admin.service";
import type { DashboardStats } from "@/types";

// Closes a dropdown on Escape or a click outside it
function useDismiss(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && close();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);
  return ref;
}

const plural = (n: number, noun: string, rest: string) => `${noun}${n === 1 ? "" : "s"} ${rest}`;

// Admin bell: things that need attention now, counted by the server (dashboard stats)
function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const pathname = usePathname();
  const ref = useDismiss(open, () => setOpen(false));

  useEffect(() => {
    getDashboard().then(setStats).catch(() => setStats(null));
  }, [pathname]); // refresh on every admin page change

  const alerts = stats
    ? [
        { count: stats.pendingOrders, text: plural(stats.pendingOrders, "pending order", "to confirm"), href: "/admin/orders" },
        { count: stats.paidOrders, text: plural(stats.paidOrders, "paid order", "to process"), href: "/admin/orders" },
        { count: stats.refundsDue, text: plural(stats.refundsDue, "refund", "due"), href: "/admin/orders" },
        { count: stats.outOfStock, text: plural(stats.outOfStock, "book", "out of stock"), href: "/admin/products" },
      ].filter((a) => a.count > 0)
    : [];
  const total = alerts.reduce((sum, a) => sum + a.count, 0);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={total ? `Notifications (${total})` : "Notifications"}
        aria-expanded={open}
        className="relative p-2 rounded-lg text-gray-600 hover:bg-gray-100"
      >
        <FiBell className="h-5 w-5" />
        {total > 0 && (
          <span className="absolute top-0.5 right-0.5 min-w-4 h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-semibold flex items-center justify-center">
            {total > 99 ? "99+" : total}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-72 bg-white border border-gray-100 rounded-xl shadow-xl z-50 overflow-hidden">
          <p className="px-4 py-3 text-sm font-semibold text-gray-900 border-b border-gray-100">Needs attention</p>
          {alerts.length === 0 ? (
            <p className="px-4 py-6 text-sm text-gray-500 text-center">All caught up.</p>
          ) : (
            <ul className="py-1">
              {alerts.map((a) => (
                <li key={a.text}>
                  <Link
                    href={a.href}
                    onClick={() => setOpen(false)}
                    className="flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50"
                  >
                    <span className="min-w-7 text-center rounded-md bg-rose-50 text-rose-700 font-semibold py-0.5">{a.count}</span>
                    {a.text}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

// Profile menu: who is signed in, a link to the shop, and logout
function ProfileMenu() {
  const [open, setOpen] = useState(false);
  const { user, logout } = useAuth();
  const router = useRouter();
  const ref = useDismiss(open, () => setOpen(false));
  const name = user?.username || "Admin";

  const handleLogout = () => {
    logout();
    toast.success("Logged out successfully!");
    router.replace("/");
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex items-center gap-2 pl-1 pr-2 py-1 rounded-lg hover:bg-gray-100"
      >
        <span className="h-8 w-8 rounded-full bg-slate-900 text-white text-sm font-semibold flex items-center justify-center">
          {name.charAt(0).toUpperCase()}
        </span>
        <span className="hidden sm:inline text-sm font-medium text-gray-800 max-w-28 truncate">{name}</span>
        <FiChevronDown className="hidden sm:inline h-4 w-4 text-gray-500" />
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-52 bg-white border border-gray-100 rounded-xl shadow-xl z-50 overflow-hidden py-1">
          <div className="px-4 py-2.5 border-b border-gray-100">
            <p className="text-sm font-semibold text-gray-900 truncate">{name}</p>
            <p className="text-xs text-gray-500">Administrator</p>
          </div>
          <Link href="/admin/settings" onClick={() => setOpen(false)} className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50">
            <FiSettings className="h-4 w-4" /> Settings
          </Link>
          <Link href="/" onClick={() => setOpen(false)} className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50">
            <FiExternalLink className="h-4 w-4" /> Live store
          </Link>
          <button onClick={handleLogout} className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 border-t border-gray-100">
            <FiLogOut className="h-4 w-4" /> Logout
          </button>
        </div>
      )}
    </div>
  );
}

// Admin top bar: menu button and logo on phones; bell, theme and profile on every screen
export default function AdminHeader({ onMenu }: { onMenu: () => void }) {
  return (
    <header className="h-14 md:h-16 shrink-0 flex items-center justify-between gap-3 px-3 sm:px-4 md:px-8 bg-white border-b border-gray-100">
      <div className="flex items-center gap-2 md:hidden">
        <button type="button" onClick={onMenu} aria-label="Open admin menu" className="p-2 -ml-1 rounded-lg text-gray-700 hover:bg-gray-100">
          <FiMenu className="h-6 w-6" />
        </button>
        <Link href="/admin" className="flex items-center gap-2">
          <img src={logoImg.src} alt="" className="h-7 w-7 object-contain" />
          <span className="font-semibold text-lg text-gray-900">Bookl<span className="text-blue-600">y.</span></span>
        </Link>
      </div>

      <div className="ml-auto flex items-center gap-1 sm:gap-2">
        <NotificationBell />
        <ThemeToggle className="p-2 rounded-lg hover:bg-gray-100" />
        <ProfileMenu />
      </div>
    </header>
  );
}
