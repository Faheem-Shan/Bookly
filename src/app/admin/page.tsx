"use client";

import { useState, useEffect } from 'react';
import type { IconType } from 'react-icons';
import Link from 'next/link';
import toast from 'react-hot-toast';
import {
    FaUsers,
    FaBookOpen,
    FaShoppingCart,
    FaClipboardList,
    FaRupeeSign,
    FaPlus,
    FaChartLine,
    FaArrowRight,
    FaExclamationTriangle,
    FaBoxOpen,
    FaCheckCircle,
    FaTags
} from 'react-icons/fa';
import { getDashboard } from '@/services/admin.service';
import type { DashboardStats } from '@/types';

type BadgeType = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

interface StatCardProps {
    icon: IconType;
    title: string;
    value: string | number;
    subtitle?: string;
    badgeText?: string;
    badgeType?: BadgeType;
    iconBg: string;
    iconColor: string;
}

// Clean, balanced KPI Stat Card with medium sizing & sleek weight
const StatCard = ({ icon: Icon, title, value, subtitle, badgeText, badgeType = 'neutral', iconBg, iconColor }: StatCardProps) => {
    const badgeStyles: Record<BadgeType, string> = {
        success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        warning: 'bg-amber-50 text-amber-700 border-amber-200',
        danger: 'bg-rose-50 text-rose-700 border-rose-200',
        info: 'bg-blue-50 text-blue-700 border-blue-200',
        neutral: 'bg-gray-100 text-gray-600 border-gray-200',
    };

    return (
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-gray-100 shadow-sm hover:shadow transition-all duration-200 relative overflow-hidden group">
            <div className="flex items-start justify-between">
                <div>
                    <p className="text-xs sm:text-sm font-semibold text-gray-500 uppercase sm:tracking-wider">{title}</p>
                    <h3 className="text-xl sm:text-2xl font-bold text-gray-900 mt-1 sm:mt-1.5 tracking-tight">{value}</h3>
                    {subtitle && <p className="hidden sm:block text-sm text-gray-500 mt-0.5 font-normal">{subtitle}</p>}
                </div>
                <div className={`hidden sm:flex w-11 h-11 rounded-xl items-center justify-center ${iconBg} ${iconColor} transition-transform group-hover:scale-105 duration-200 shadow-sm flex-shrink-0`}>
                    <Icon className="text-lg" />
                </div>
            </div>

            {badgeText && (
                <div className="mt-3 sm:mt-4 pt-3 border-t border-gray-50 flex items-center">
                    <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${badgeStyles[badgeType]}`}>
                        {badgeText}
                    </span>
                </div>
            )}
        </div>
    );
};

export default function AdminDashboardPage() {
    const [stats, setStats] = useState<DashboardStats>({
        totalUsers: 0,
        totalProducts: 0,
        totalOrders: 0,
        deliveredOrders: 0,
        pendingOrders: 0,
        outOfStock: 0,
        totalRevenue: 0,
        recentOrders: [],
        outOfStockProducts: [],
    });
    const [loading, setLoading] = useState(true);

    const fetchDashboardStats = async () => {
        try {
            const data = await getDashboard();

            setStats({
                totalUsers: data.totalUsers || 0,
                totalProducts: data.totalProducts || 0,
                totalOrders: data.totalOrders || 0,
                deliveredOrders: data.deliveredOrders || 0,
                pendingOrders: data.pendingOrders || 0,
                outOfStock: data.outOfStock || 0,
                totalRevenue: data.totalRevenue || 0,
                recentOrders: data.recentOrders || [],
                outOfStockProducts: data.outOfStockProducts || [],
            });

        } catch (error) {
            toast.error("Failed to load dashboard statistics.");
            console.error("Dashboard Fetch Error:", error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        fetchDashboardStats();
    }, []);

    const getStatusBadge = (status: string) => {
        const s = (status || '').toUpperCase();
        switch (s) {
            case 'DELIVERED':
                return <span className="px-2.5 py-0.5 text-sm font-semibold rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">Delivered</span>;
            case 'SHIPPED':
                return <span className="px-2.5 py-0.5 text-sm font-semibold rounded-full bg-blue-50 text-blue-700 border border-blue-200">Shipped</span>;
            case 'PROCESSING':
                return <span className="px-2.5 py-0.5 text-sm font-semibold rounded-full bg-purple-50 text-purple-700 border border-purple-200">Processing</span>;
            case 'CANCELLED':
                return <span className="px-2.5 py-0.5 text-sm font-semibold rounded-full bg-rose-50 text-rose-700 border border-rose-200">Cancelled</span>;
            default:
                return <span className="px-2.5 py-0.5 text-sm font-semibold rounded-full bg-amber-50 text-amber-700 border border-amber-200">{status || 'Pending'}</span>;
        }
    };

    if (loading) {
        return (
            <div className="space-y-6">
                <div className="h-10 bg-gray-200 rounded-xl w-64 animate-pulse" />
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
                    {[1, 2, 3, 4].map(i => (
                        <div key={i} className="h-36 bg-white rounded-2xl border border-gray-100 animate-pulse" />
                    ))}
                </div>
            </div>
        );
    }

    const currentDate = new Date().toLocaleDateString('en-US', { 
        weekday: 'short', 
        month: 'short', 
        day: 'numeric', 
        year: 'numeric' 
    });

    return (
        <div className="space-y-6 max-w-7xl mx-auto">
            
            {/* ── Top Header Banner ───────────────────────────────────────────── */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
                <div>
                    <div className="flex items-center gap-2 mb-1">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            Live System
                        </span>
                        <span className="text-gray-300">•</span>
                        <span className="text-sm text-gray-500 font-medium">{currentDate}</span>
                    </div>
                    <h1 className="text-2xl font-bold text-gray-900 tracking-tight">
                        Admin Dashboard Overview
                    </h1>
                    <p className="text-sm md:text-base text-gray-500 mt-0.5">
                        Real-time overview of bookstore sales, orders, catalog & inventory.
                    </p>
                </div>

                <div className="flex items-center gap-2.5 flex-wrap">
                    <Link
                        href="/admin/product-form"
                        className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-black text-white text-sm font-semibold rounded-xl shadow-sm transition-all active:scale-95"
                    >
                        <FaPlus className="text-xs" /> Add New Book
                    </Link>
                    <a
                        href="/shop"
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-3.5 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-semibold rounded-xl transition-all"
                    >
                        Live Store ↗
                    </a>
                </div>
            </div>

            {/* ── 4 Main KPI Cards (Medium Clean Sizing) ──────────────────────── */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
                <StatCard
                    icon={FaRupeeSign}
                    title="Total Revenue"
                    value={`₹${Number(stats.totalRevenue).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                    subtitle="Gross sales across orders"
                    badgeText="Active Revenue"
                    badgeType="success"
                    iconBg="bg-emerald-50"
                    iconColor="text-emerald-600"
                />

                <StatCard
                    icon={FaShoppingCart}
                    title="Total Orders"
                    value={stats.totalOrders}
                    subtitle={`${stats.deliveredOrders} orders completed`}
                    badgeText={`${stats.deliveredOrders} Delivered`}
                    badgeType="info"
                    iconBg="bg-blue-50"
                    iconColor="text-blue-600"
                />

                <StatCard
                    icon={FaClipboardList}
                    title="Pending Orders"
                    value={stats.pendingOrders}
                    subtitle="Awaiting dispatch or verification"
                    badgeText={stats.pendingOrders > 0 ? `${stats.pendingOrders} Needs Attention` : "All Clear"}
                    badgeType={stats.pendingOrders > 0 ? "warning" : "success"}
                    iconBg="bg-amber-50"
                    iconColor="text-amber-600"
                />

                <StatCard
                    icon={FaUsers}
                    title="Accounts"
                    value={stats.totalUsers}
                    subtitle="Total registered accounts"
                    badgeText="Active Shoppers"
                    badgeType="neutral"
                    iconBg="bg-indigo-50"
                    iconColor="text-indigo-600"
                />
            </div>

            {/* ── Quick Action Hub ────────────────────────────────────────────── */}
            <div className="bg-white rounded-2xl p-6 border border-gray-100 shadow-sm">
                <div className="mb-4">
                    <h2 className="text-base font-bold text-gray-900">Quick Actions Hub</h2>
                    <p className="text-sm text-gray-500 mt-0.5">Shortcuts to manage your bookstore operations</p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
                    <Link
                        href="/admin/product-form"
                        className="flex flex-col items-center justify-center p-3 sm:p-5 rounded-2xl bg-gray-50/80 hover:bg-slate-900 hover:text-white group border border-gray-100 transition-all text-center shadow-sm hover:shadow"
                    >
                        <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-white group-hover:bg-slate-800 flex items-center justify-center text-slate-900 group-hover:text-white shadow-sm mb-2.5 transition-colors">
                            <FaPlus className="text-base" />
                        </div>
                        <span className="text-sm sm:text-base font-bold text-gray-900 group-hover:text-white leading-tight">Add Book</span>
                        <span className="text-sm text-gray-500 group-hover:text-gray-300 mt-0.5">Create listing</span>
                    </Link>

                    <Link
                        href="/admin/orders"
                        className="flex flex-col items-center justify-center p-3 sm:p-5 rounded-2xl bg-gray-50/80 hover:bg-slate-900 hover:text-white group border border-gray-100 transition-all text-center shadow-sm hover:shadow"
                    >
                        <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-white group-hover:bg-slate-800 flex items-center justify-center text-slate-900 group-hover:text-white shadow-sm mb-2.5 transition-colors">
                            <FaBoxOpen className="text-base" />
                        </div>
                        <span className="text-sm sm:text-base font-bold text-gray-900 group-hover:text-white leading-tight">Orders</span>
                        <span className="text-sm text-gray-500 group-hover:text-gray-300 mt-0.5">Manage & Dispatch</span>
                    </Link>

                    <Link
                        href="/admin/products"
                        className="flex flex-col items-center justify-center p-3 sm:p-5 rounded-2xl bg-gray-50/80 hover:bg-slate-900 hover:text-white group border border-gray-100 transition-all text-center shadow-sm hover:shadow"
                    >
                        <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-white group-hover:bg-slate-800 flex items-center justify-center text-slate-900 group-hover:text-white shadow-sm mb-2.5 transition-colors">
                            <FaBookOpen className="text-base" />
                        </div>
                        <span className="text-sm sm:text-base font-bold text-gray-900 group-hover:text-white leading-tight">Book Catalog</span>
                        <span className="text-sm text-gray-500 group-hover:text-gray-300 mt-0.5">{stats.totalProducts} Books</span>
                    </Link>

                    <Link
                        href="/admin/order-stats"
                        className="flex flex-col items-center justify-center p-3 sm:p-5 rounded-2xl bg-gray-50/80 hover:bg-slate-900 hover:text-white group border border-gray-100 transition-all text-center shadow-sm hover:shadow"
                    >
                        <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-white group-hover:bg-slate-800 flex items-center justify-center text-slate-900 group-hover:text-white shadow-sm mb-2.5 transition-colors">
                            <FaChartLine className="text-base" />
                        </div>
                        <span className="text-sm sm:text-base font-bold text-gray-900 group-hover:text-white leading-tight">Sales Reports</span>
                        <span className="text-sm text-gray-500 group-hover:text-gray-300 mt-0.5">Revenue & Trends</span>
                    </Link>

                    <Link
                        href="/admin/categories"
                        className="flex flex-col items-center justify-center p-3 sm:p-5 rounded-2xl bg-gray-50/80 hover:bg-slate-900 hover:text-white group border border-gray-100 transition-all text-center shadow-sm hover:shadow"
                    >
                        <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-white group-hover:bg-slate-800 flex items-center justify-center text-slate-900 group-hover:text-white shadow-sm mb-2.5 transition-colors">
                            <FaTags className="text-base" />
                        </div>
                        <span className="text-sm sm:text-base font-bold text-gray-900 group-hover:text-white leading-tight">Categories</span>
                        <span className="text-sm text-gray-500 group-hover:text-gray-300 mt-0.5">Genres & Tags</span>
                    </Link>
                </div>
            </div>

            {/* ── 2-Column Section: Recent Orders (Left) & Inventory Health (Right) ─ */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                
                {/* Recent Orders Table (2 Cols) */}
                <div className="lg:col-span-2 bg-white rounded-2xl p-6 border border-gray-100 shadow-sm flex flex-col justify-between">
                    <div>
                        <div className="flex items-center justify-between mb-4">
                            <div>
                                <h2 className="text-base font-bold text-gray-900">Recent Customer Orders</h2>
                                <p className="text-sm text-gray-500">Last 5 purchases made in the store</p>
                            </div>
                            <Link 
                                href="/admin/orders" 
                                className="text-sm font-semibold text-slate-900 hover:text-blue-600 flex items-center gap-1 transition-colors"
                            >
                                View All Orders <FaArrowRight className="text-xs" />
                            </Link>
                        </div>

                        {stats.recentOrders && stats.recentOrders.length > 0 ? (
                            <div className="overflow-x-auto">
                                <table className="w-full text-left">
                                    <thead>
                                        <tr className="border-b border-gray-100 text-xs font-bold text-gray-400 uppercase tracking-wider">
                                            <th className="pb-3">Order</th>
                                            <th className="pb-3">Customer</th>
                                            <th className="pb-3">Total</th>
                                            <th className="pb-3">Status</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-50 text-sm">
                                        {stats.recentOrders.map((order) => {
                                            const formattedNum = order.order_number || `ORD-${10000 + order.id}`;
                                            const customerName = order.shipping_full_name || order.customer_name || "Customer";

                                            return (
                                                <tr key={order.id} className="hover:bg-gray-50/60 transition-colors">
                                                    <td className="py-3 font-mono font-semibold text-gray-900">
                                                        {formattedNum}
                                                    </td>
                                                    <td className="py-3">
                                                        <p className="font-semibold text-gray-800">{customerName}</p>
                                                        <p className="text-xs text-gray-400">{new Date(order.created_at).toLocaleDateString()}</p>
                                                    </td>
                                                    <td className="py-3 font-bold text-gray-900">
                                                        ₹{Number(order.total || 0).toFixed(2)}
                                                    </td>
                                                    <td className="py-3">
                                                        {getStatusBadge(order.status)}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        ) : (
                            <div className="text-center py-10 text-gray-400 text-sm">
                                No customer orders recorded yet.
                            </div>
                        )}
                    </div>

                    <div className="pt-3 border-t border-gray-50 mt-3 text-center">
                        <Link 
                            href="/admin/orders" 
                            className="text-sm font-semibold text-gray-500 hover:text-black transition-colors"
                        >
                            Manage order statuses and fulfillments ➔
                        </Link>
                    </div>
                </div>

                {/* Inventory & Stock Health (1 Col) */}
                <div className="bg-white rounded-2xl p-6 border border-gray-100 shadow-sm flex flex-col justify-between">
                    <div>
                        <div className="flex items-center justify-between mb-4">
                            <div>
                                <h2 className="text-base font-bold text-gray-900">Catalog & Stock Health</h2>
                                <p className="text-sm text-gray-500">Inventory status overview</p>
                            </div>
                        </div>

                        {/* Stock Stats Snapshot */}
                        <div className="grid grid-cols-2 gap-3.5 mb-5">
                            <div className="bg-gray-50 rounded-xl p-3.5 border border-gray-100">
                                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Active Books</p>
                                <p className="text-2xl font-bold text-gray-900 mt-1">{stats.totalProducts}</p>
                                <span className="text-xs text-emerald-600 font-semibold mt-0.5 inline-block">In Catalog</span>
                            </div>
                            <div className={`rounded-xl p-3.5 border ${stats.outOfStock > 0 ? 'bg-rose-50 border-rose-100' : 'bg-gray-50 border-gray-100'}`}>
                                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Out of Stock</p>
                                <p className={`text-2xl font-bold mt-1 ${stats.outOfStock > 0 ? 'text-rose-600' : 'text-gray-900'}`}>{stats.outOfStock}</p>
                                <span className={`text-xs font-semibold mt-0.5 inline-block ${stats.outOfStock > 0 ? 'text-rose-600' : 'text-gray-400'}`}>
                                    {stats.outOfStock > 0 ? 'Action Needed' : 'Healthy'}
                                </span>
                            </div>
                        </div>

                        {/* Out of Stock Watchlist */}
                        {stats.outOfStockProducts && stats.outOfStockProducts.length > 0 ? (
                            <div className="space-y-2.5">
                                <p className="text-sm font-semibold text-gray-500 uppercase tracking-wider flex items-center gap-1.5">
                                    <FaExclamationTriangle className="text-amber-500 text-sm" />
                                    Items Needing Restock:
                                </p>
                                {stats.outOfStockProducts.map((p) => (
                                    <div key={p.id} className="flex items-center justify-between p-2.5 rounded-xl bg-rose-50/60 border border-rose-100 text-sm">
                                        <div className="truncate max-w-[170px]">
                                            <p className="font-semibold text-gray-900 truncate text-sm">{p.title}</p>
                                            <p className="text-xs text-gray-500">{p.category__name || 'General'}</p>
                                        </div>
                                        <Link 
                                            href="/admin/products" 
                                            className="px-2.5 py-1 bg-white hover:bg-rose-600 hover:text-white text-rose-600 border border-rose-200 rounded-lg text-sm font-semibold transition-colors shadow-sm"
                                        >
                                            Restock
                                        </Link>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="bg-emerald-50/60 border border-emerald-100 rounded-xl p-4 text-center">
                                <FaCheckCircle className="text-emerald-500 text-xl mx-auto mb-1.5" />
                                <p className="text-sm font-bold text-emerald-900">All books are in stock</p>
                                <p className="text-xs text-emerald-600 mt-0.5">No immediate restocking required.</p>
                            </div>
                        )}
                    </div>

                    <div className="pt-3 border-t border-gray-50 mt-3 text-center">
                        <Link 
                            href="/admin/products" 
                            className="text-sm font-semibold text-gray-500 hover:text-black transition-colors"
                        >
                            View & edit all products ➔
                        </Link>
                    </div>
                </div>

            </div>

        </div>
    );
}
