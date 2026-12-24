"use client";

import { useEffect, useState, useMemo } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Cell } from 'recharts';
import toast from 'react-hot-toast';
import { HiOutlineDownload, HiOutlineCalendar } from 'react-icons/hi';
import { getAdminOrders } from '@/services/admin.service';
import type { AdminOrder } from '@/types';

const STANDARD_STATUSES = ['PENDING', 'PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'FAILED'];
// Same rule as the backend dashboard: cancelled/failed orders are not revenue.
const NON_REVENUE_STATUSES = ['CANCELLED', 'FAILED'];

export default function AdminOrderStatsPage() {
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [dateFilter, setDateFilter] = useState('ALL'); // ALL, TODAY, 7DAYS, MONTH, YEAR

  const fetchOrders = async () => {
    try {
      setLoading(true);
      setOrders(await getAdminOrders());
    } catch {
      toast.error('Failed to load order statistics');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchOrders();
  }, []);

  // Filter orders by chosen date range
  const filteredOrders = useMemo(() => {
    if (dateFilter === 'ALL') return orders;

    const now = new Date();
    return orders.filter(order => {
      const orderDate = new Date(order.created_at);
      if (isNaN(orderDate.getTime())) return true;

      if (dateFilter === 'TODAY') {
        return orderDate.toDateString() === now.toDateString();
      }
      if (dateFilter === '7DAYS') {
        const diffDays = (now.getTime() - orderDate.getTime()) / (1000 * 60 * 60 * 24);
        return diffDays <= 7;
      }
      if (dateFilter === 'MONTH') {
        return orderDate.getMonth() === now.getMonth() && orderDate.getFullYear() === now.getFullYear();
      }
      if (dateFilter === 'YEAR') {
        return orderDate.getFullYear() === now.getFullYear();
      }
      return true;
    });
  }, [orders, dateFilter]);

  // CSV Export Handler
  const exportToCSV = () => {
    if (filteredOrders.length === 0) {
      toast.error("No orders to export for the selected filter.");
      return;
    }

    const headers = ["Order ID", "Customer", "Date", "Payment Method", "Status", "Items Snapshot", "Total Amount (INR)"];
    
    const rows = filteredOrders.map(order => {
      const orderNum = order.order_number || `ORD-${10000 + order.id}`;
      const customer = order.shipping_full_name || order.customer_name || "Customer";
      const date = new Date(order.created_at).toLocaleDateString();
      const payment = order.razorpay_payment_id ? "Online (Razorpay)" : "Cash on Delivery (COD)";
      const status = order.status || "PENDING";
      const items = (order.items || []).map(i => `${i.quantity}x ${i.product_title || i.book_title || 'Book'}`).join(' | ');
      const total = Number(order.total || 0).toFixed(2);

      return [
        `"${orderNum}"`,
        `"${customer}"`,
        `"${date}"`,
        `"${payment}"`,
        `"${status}"`,
        `"${items.replace(/"/g, '""')}"`,
        total
      ];
    });

    const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `Bookstore_Sales_Report_${dateFilter}_${new Date().toISOString().slice(0,10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("Sales report downloaded successfully!");
  };

  // Standard status chart map
  const statusCounts: Record<string, number> = {};
  const statusRevenues: Record<string, number> = {};
  STANDARD_STATUSES.forEach(s => {
    statusCounts[s] = 0;
    statusRevenues[s] = 0;
  });

  let onlineCount = 0;
  let onlineRevenue = 0;
  let codCount = 0;
  let codRevenue = 0;

  filteredOrders.forEach(order => {
    const rawStatus = (order.status || 'PENDING').toUpperCase();
    const statusKey = STANDARD_STATUSES.includes(rawStatus) ? rawStatus : 'PENDING';
    const amount = parseFloat(String(order.total || 0)) || 0;

    statusCounts[statusKey] = (statusCounts[statusKey] || 0) + 1;
    statusRevenues[statusKey] = (statusRevenues[statusKey] || 0) + amount;

    if (NON_REVENUE_STATUSES.includes(statusKey)) return;

    if (order.razorpay_payment_id) {
      onlineCount += 1;
      onlineRevenue += amount;
    } else {
      codCount += 1;
      codRevenue += amount;
    }
  });

  const chartData = STANDARD_STATUSES.map(status => ({
    status: status.charAt(0) + status.slice(1).toLowerCase(),
    rawStatus: status,
    count: statusCounts[status] || 0,
    revenue: statusRevenues[status] || 0,
  }));

  // Calculate metrics
  const totalOrders = filteredOrders.length;
  const deliveredCount = statusCounts['DELIVERED'] || 0;
  const pendingCount = (statusCounts['PENDING'] || 0) + (statusCounts['PAID'] || 0) + (statusCounts['PROCESSING'] || 0) + (statusCounts['SHIPPED'] || 0);

  const totalRevenue = filteredOrders.reduce((sum, order) => {
    if (NON_REVENUE_STATUSES.includes((order.status || '').toUpperCase())) return sum;
    const amount = parseFloat(String(order.total || 0));
    return sum + (isNaN(amount) ? 0 : amount);
  }, 0);

  const averageOrderValue = totalOrders > 0 ? (totalRevenue / totalOrders).toFixed(2) : '0.00';

  // Calculate Top Selling Books from item snapshots
  const bookSalesMap: Record<string, number> = {};
  filteredOrders.forEach(order => {
    order.items?.forEach(item => {
      const rawTitle = item.book_title || item.product_title;
      const title = (rawTitle && rawTitle.trim()) ? rawTitle.trim() : "Book";
      const qty = parseInt(String(item.quantity), 10) || 1;
      bookSalesMap[title] = (bookSalesMap[title] || 0) + qty;
    });
  });

  const topSellingBooks = Object.entries(bookSalesMap)
    .map(([title, quantity]) => ({ title, quantity }))
    .sort((a, b) => b.quantity - a.quantity)
    .slice(0, 5);

  const statusColors: Record<string, string> = {
    Pending: '#F59E0B',
    Paid: '#14B8A6',
    Processing: '#8B5CF6',
    Shipped: '#3B82F6',
    Delivered: '#10B981',
    Cancelled: '#EF4444',
    Failed: '#9F1239',
  };

  if (loading) return <div className="text-center py-20 text-gray-500 font-medium text-base">Generating analytics dashboard...</div>;

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-12">
      
      {/* Header with Date Filter and Export Button */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2.5">
            <span>📊</span> Order Reports & Financial Analytics
          </h1>
          <p className="text-sm md:text-base text-gray-500 mt-0.5">Real-time revenue metrics, order status breakdown, and top performing titles.</p>
        </div>

        {/* Action Controls: Date Range & CSV Download */}
        <div className="flex items-center gap-3 flex-wrap">
          {/* Date Filter Dropdown */}
          <div className="flex items-center gap-2 bg-gray-50 border border-gray-200 px-3 py-1.5 rounded-xl text-sm font-semibold text-gray-700">
            <HiOutlineCalendar className="text-gray-500 text-base" />
            <select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="bg-transparent outline-none cursor-pointer font-bold text-gray-900"
            >
              <option value="ALL">All Time</option>
              <option value="TODAY">Today</option>
              <option value="7DAYS">Last 7 Days</option>
              <option value="MONTH">This Month</option>
              <option value="YEAR">This Year</option>
            </select>
          </div>

          {/* Export CSV Button */}
          <button
            onClick={exportToCSV}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-black text-white text-sm font-bold rounded-xl shadow-sm transition active:scale-95"
          >
            <HiOutlineDownload className="text-base" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* KPI Financial Cards (Clean Medium Sizes) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="bg-emerald-600 text-white p-5 rounded-2xl shadow-sm">
          <p className="text-sm uppercase tracking-wider font-semibold text-emerald-100">Total Revenue</p>
          <h2 className="text-2xl font-bold mt-1">₹{totalRevenue.toFixed(2)}</h2>
          <p className="text-sm text-emerald-100/90 mt-0.5">Gross sales ({dateFilter})</p>
        </div>

        <div className="bg-white border border-gray-100 p-5 rounded-2xl shadow-sm">
          <p className="text-sm uppercase tracking-wider font-semibold text-gray-400">Total Orders</p>
          <h2 className="text-2xl font-bold text-gray-900 mt-1">{totalOrders}</h2>
          <p className="text-sm text-gray-500 mt-0.5">{deliveredCount} delivered successfully</p>
        </div>

        <div className="bg-white border border-gray-100 p-5 rounded-2xl shadow-sm">
          <p className="text-sm uppercase tracking-wider font-semibold text-gray-400">Avg. Order Value (AOV)</p>
          <h2 className="text-2xl font-bold text-gray-900 mt-1">₹{averageOrderValue}</h2>
          <p className="text-sm text-gray-500 mt-0.5">Average spent per order</p>
        </div>

        <div className="bg-white border border-gray-100 p-5 rounded-2xl shadow-sm">
          <p className="text-sm uppercase tracking-wider font-semibold text-gray-400">Active Shipments</p>
          <h2 className="text-2xl font-bold text-purple-600 mt-1">{pendingCount}</h2>
          <p className="text-sm text-gray-500 mt-0.5">Orders in progress / pending</p>
        </div>
      </div>

      {/* Main Charts & Top Sellers Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Chart Section (2 cols) */}
        <div className="lg:col-span-2 bg-white p-6 rounded-2xl shadow-sm border border-gray-100 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-bold text-gray-900">Order Status Distribution</h2>
                <p className="text-sm text-gray-400">Breakdown of orders across all fulfillment stages</p>
              </div>
            </div>

            <div className="h-[280px] w-full pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-gray-100)" />
                  <XAxis 
                    dataKey="status" 
                    axisLine={false} 
                    tickLine={false} 
                    tick={{fill: 'var(--color-gray-600)', fontSize: 12, fontWeight: 500}} 
                  />
                  <YAxis 
                    allowDecimals={false} 
                    axisLine={false} 
                    tickLine={false} 
                    tick={{fill: 'var(--color-gray-600)', fontSize: 12}} 
                  />
                  <Tooltip 
                    cursor={{fill: 'var(--color-gray-50)'}}
                    contentStyle={{borderRadius: '12px', border: '1px solid var(--color-gray-200)', backgroundColor: 'var(--color-white)', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.05)', fontSize: '12px'}}
                  />
                  <Bar dataKey="count" name="Orders" radius={[6, 6, 0, 0]} barSize={36}>
                    {chartData.map((entry, index) => (
                      <Cell 
                        key={`cell-${index}`} 
                        fill={statusColors[entry.status] || '#6366F1'} 
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Quick Legend Bar */}
          <div className="pt-4 border-t border-gray-50 flex items-center justify-center gap-4 flex-wrap text-sm text-gray-500">
            {chartData.map(item => (
              <span key={item.status} className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: statusColors[item.status] }} />
                <span>{item.status}: <strong className="text-gray-800">{item.count}</strong></span>
              </span>
            ))}
          </div>
        </div>

        {/* Top Selling Books Card (1 col) */}
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 flex flex-col justify-between">
          <div>
            <div className="mb-4">
              <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
                <span>🔥</span> Top Selling Books
              </h2>
              <p className="text-sm text-gray-400">Most popular titles by units sold</p>
            </div>

            {topSellingBooks.length === 0 ? (
              <p className="text-sm text-gray-400 py-12 text-center">No book sales recorded for this period.</p>
            ) : (
              <div className="space-y-3">
                {topSellingBooks.map((book, idx) => (
                  <div key={idx} className="flex items-center justify-between p-3 bg-gray-50/80 rounded-xl border border-gray-50">
                    <div className="flex items-center gap-3 overflow-hidden">
                      <span className="w-5 h-5 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center flex-shrink-0">
                        {idx + 1}
                      </span>
                      <span className="text-sm font-semibold text-gray-800 truncate max-w-[140px]" title={book.title}>
                        {book.title}
                      </span>
                    </div>
                    <span className="text-sm font-semibold bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full flex-shrink-0">
                      {book.quantity} sold
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-gray-50 mt-4 text-center">
            <span className="text-xs text-gray-400">Calculated automatically from real customer orders</span>
          </div>
        </div>

      </div>

      {/* ── Bottom Section: Payment Channels & Fulfillment Summary Table ─ */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Payment Channels Breakdown (1 Col) */}
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
          <h3 className="text-base font-bold text-gray-900 mb-1">Payment Methods Breakdown</h3>
          <p className="text-sm text-gray-400 mb-4">Revenue distribution by channel</p>

          <div className="space-y-3">
            <div className="p-3.5 rounded-xl bg-blue-50/50 border border-blue-100 flex items-center justify-between">
              <div>
                <p className="text-sm font-bold text-blue-900">Online (Razorpay)</p>
                <p className="text-xs text-blue-600">{onlineCount} orders</p>
              </div>
              <p className="text-base font-bold text-blue-950">₹{onlineRevenue.toFixed(2)}</p>
            </div>

            <div className="p-3.5 rounded-xl bg-amber-50/50 border border-amber-100 flex items-center justify-between">
              <div>
                <p className="text-sm font-bold text-amber-900">Cash on Delivery (COD)</p>
                <p className="text-xs text-amber-600">{codCount} orders</p>
              </div>
              <p className="text-base font-bold text-amber-950">₹{codRevenue.toFixed(2)}</p>
            </div>
          </div>
        </div>

        {/* Detailed Status Breakdown Table (2 Cols) */}
        <div className="lg:col-span-2 bg-white p-4 sm:p-6 rounded-2xl shadow-sm border border-gray-100">
          <h3 className="text-base font-bold text-gray-900 mb-1">Fulfillment Status Summary</h3>
          <p className="text-sm text-gray-400 mb-4">Detailed order volume and revenue contribution per status</p>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-gray-100 text-xs font-bold text-gray-400 uppercase tracking-wider">
                  <th className="pb-2.5">Status</th>
                  <th className="pb-2.5">Orders</th>
                  <th className="pb-2.5">Share</th>
                  <th className="pb-2.5 text-right">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {chartData.map(item => {
                  const percentage = totalOrders > 0 ? Math.round((item.count / totalOrders) * 100) : 0;

                  return (
                    <tr key={item.status} className="hover:bg-gray-50/50 transition-colors">
                      <td className="py-2.5 font-semibold text-gray-800 flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: statusColors[item.status] }} />
                        {item.status}
                      </td>
                      <td className="py-2.5 font-bold text-gray-900">
                        {item.count}
                      </td>
                      <td className="py-2.5">
                        <div className="flex items-center gap-2">
                          <div className="hidden sm:block w-24 bg-gray-100 rounded-full h-1.5 overflow-hidden">
                            <div 
                              className="h-full rounded-full transition-all duration-300"
                              style={{ 
                                width: `${percentage}%`,
                                backgroundColor: statusColors[item.status] || '#6366F1'
                              }}
                            />
                          </div>
                          <span className="text-xs text-gray-500 font-medium">{percentage}%</span>
                        </div>
                      </td>
                      <td className="py-2.5 text-right font-bold text-gray-900">
                        ₹{item.revenue.toFixed(2)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

      </div>

    </div>
  );
}
