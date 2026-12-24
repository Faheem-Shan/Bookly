"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  HiOutlineViewGrid,
  HiOutlineDocumentAdd,
  HiOutlineClipboardList,
  HiOutlineShoppingCart,
  HiOutlineUsers,
  HiOutlineTag
} from 'react-icons/hi';
import { FiLogOut, FiMenu, FiX } from 'react-icons/fi';
import { FaChartBar } from "react-icons/fa";
import { useAuth } from '@/context/AuthContext';
import toast from 'react-hot-toast';
import logoImg from '@/assets/images/logo.png';
import ThemeToggle from "@/components/common/ThemeToggle";

const navItems = [
  { name: 'Dashboard', path: '/admin', icon: HiOutlineViewGrid, exact: true },
  { name: 'Add Book', path: '/admin/product-form', icon: HiOutlineDocumentAdd },
  { name: 'Book Catalog', path: '/admin/products', icon: HiOutlineClipboardList },
  { name: 'Orders', path: '/admin/orders', icon: HiOutlineShoppingCart },
  { name: 'Categories', path: '/admin/categories', icon: HiOutlineTag },
  { name: 'Users', path: '/admin/users', icon: HiOutlineUsers },
  { name: 'Sales Reports', path: '/admin/order-stats', icon: FaChartBar },
];

const AdminSidebar = () => {
  const router = useRouter();
  const pathname = usePathname();
  const { logout, user } = useAuth();
  const [isHovered, setIsHovered] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false); // phones: the menu slides in over the page
  const expanded = isHovered || drawerOpen;

  const handleLogout = () => {
    logout();
    toast.success("Logged out successfully!");
    router.replace('/');
  };

  // Same matching as react-router's NavLink: exact for `end`, otherwise the path or a sub-path
  const isActive = (path: string, exact?: boolean) =>
    exact ? pathname === path : pathname === path || pathname.startsWith(`${path}/`);

  return (
    <>
    {/* PHONES: a slim top bar with a menu button instead of a sidebar */}
    <div className="md:hidden flex items-center gap-3 h-14 px-3 bg-white border-b border-gray-100 shrink-0">
      <button
        type="button"
        onClick={() => setDrawerOpen(true)}
        aria-label="Open admin menu"
        aria-expanded={drawerOpen}
        className="p-2 -ml-1 rounded-lg text-gray-700 hover:bg-gray-100"
      >
        <FiMenu className="h-6 w-6" />
      </button>
      <Link href="/admin" className="flex items-center gap-2">
        <img src={logoImg.src} alt="" className="h-7 w-7 object-contain" />
        <span className="font-semibold text-lg text-gray-900">Bookl<span className="text-blue-600">y.</span> <span className="text-sm text-gray-500">Admin</span></span>
      </Link>
    </div>

    {drawerOpen && (
      <div className="md:hidden fixed inset-0 z-40 bg-[rgb(0_0_0/0.4)]" onClick={() => setDrawerOpen(false)} aria-hidden="true" />
    )}

    <aside
      // Expands on hover only on wider screens; on a phone a tap would leave it open over the page
      onMouseEnter={() => setIsHovered(window.matchMedia('(min-width: 768px)').matches)}
      onMouseLeave={() => setIsHovered(false)}
      onKeyDown={(e) => e.key === 'Escape' && setDrawerOpen(false)}
      className={`h-screen bg-white border-r border-gray-100 shadow-sm flex-col flex-shrink-0 select-none transition-all duration-300 ease-in-out ${
        drawerOpen ? 'flex fixed inset-y-0 left-0 z-50 w-56' : 'hidden md:flex z-30'
      } ${isHovered ? 'md:w-56' : 'md:w-20'}`}
    >
      {/* BRAND / LOGO HEADER */}
      <div className="relative h-20 px-4 border-b border-gray-100 flex items-center justify-start overflow-hidden">
        {drawerOpen && (
          <button type="button" onClick={() => setDrawerOpen(false)} aria-label="Close admin menu" className="md:hidden absolute right-3 p-2 rounded-lg text-gray-500 hover:bg-gray-100">
            <FiX className="h-5 w-5" />
          </button>
        )}
        <Link href="/admin" onClick={() => setDrawerOpen(false)} className="flex items-center gap-3 w-full">
          <img src={logoImg.src} alt="Bookly" className="h-8 w-8 object-contain flex-shrink-0 mx-2" />
          <div className={`transition-all duration-300 overflow-hidden whitespace-nowrap ${
            expanded ? 'opacity-100 max-w-xs' : 'opacity-0 max-w-0 pointer-events-none'
          }`}>
            <span className="font-semibold text-xl text-gray-900 tracking-tight">
              Bookl<span className="text-blue-600">y.</span>
            </span>
            <span className="block text-xs font-bold text-gray-400 uppercase tracking-widest leading-none mt-0.5">
              Admin Portal
            </span>
          </div>
        </Link>
      </div>

      {/* NAVIGATION LINKS */}
      <div className="flex-1 px-3 py-6 overflow-y-auto space-y-1.5 scrollbar-thin overflow-x-hidden">
        <p className={`px-3 text-xs font-bold text-gray-400 uppercase tracking-wider mb-2 whitespace-nowrap transition-all duration-200 ${
          expanded ? 'opacity-100' : 'opacity-0 h-0 overflow-hidden mb-0'
        }`}>
          Management
        </p>

        {navItems.map((item) => (
          <Link
            key={item.name}
            href={item.path}
            onClick={() => setDrawerOpen(false)}
            title={!expanded ? item.name : undefined}
            className={`flex items-center gap-3.5 px-3.5 py-3 rounded-xl font-bold text-base transition-all duration-200 ${
              isActive(item.path, item.exact)
                ? 'bg-rose-500 text-white shadow-md shadow-rose-500/20'
                : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
            }`}
          >
            <item.icon className="h-5 w-5 flex-shrink-0" />
            <span className={`whitespace-nowrap transition-all duration-300 overflow-hidden ${
              expanded ? 'opacity-100 max-w-xs' : 'opacity-0 max-w-0 pointer-events-none'
            }`}>
              {item.name}
            </span>
          </Link>
        ))}
      </div>

      {/* FOOTER USER & LOGOUT */}
      <div className="p-3 border-t border-gray-100 bg-gray-50/50 space-y-2 overflow-hidden">
        <div className={`px-2 py-1 transition-all duration-300 whitespace-nowrap overflow-hidden ${
          expanded ? 'opacity-100 max-w-xs' : 'opacity-0 max-w-0 h-0 py-0'
        }`}>
          <p className="text-sm font-medium text-gray-900 truncate">{user?.username || "Administrator"}</p>
          <p className="text-xs text-gray-500 font-medium">Logged in as Admin</p>
        </div>

        <ThemeToggle
          className="flex items-center gap-3 px-3.5 py-2.5 w-full rounded-xl font-bold text-sm hover:bg-gray-100"
          labelClassName={`whitespace-nowrap transition-all duration-300 overflow-hidden ${expanded ? 'opacity-100 max-w-xs' : 'opacity-0 max-w-0'}`}
        />

        <button
          onClick={handleLogout}
          title={!expanded ? "Logout" : undefined}
          className="flex items-center gap-3 px-3.5 py-2.5 w-full rounded-xl text-red-600 font-bold text-sm hover:bg-red-50 hover:text-red-700 transition-colors"
        >
          <FiLogOut className="h-5 w-5 flex-shrink-0" />
          <span className={`whitespace-nowrap transition-all duration-300 overflow-hidden ${
            expanded ? 'opacity-100 max-w-xs' : 'opacity-0 max-w-0 pointer-events-none'
          }`}>
            Logout
          </span>
        </button>
      </div>
    </aside>
    </>
  );
};

export default AdminSidebar;
