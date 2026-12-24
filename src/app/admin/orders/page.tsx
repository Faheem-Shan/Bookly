"use client";

import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { HiOutlineChevronDown, HiOutlineDownload, HiOutlineSearch } from 'react-icons/hi';
import { errorMessage } from '@/services/api';
import { getAdminOrders, refundOrder, updateOrderStatus } from '@/services/admin.service';
import type { AdminOrder, OrderStatus } from '@/types';
import { FiPhone } from 'react-icons/fi';

interface StatusDropdownProps {
    orderId: number;
    orderNumber: string;
    initialStatus: string;
    onStatusUpdateSuccess: (orderId: number, newStatus: OrderStatus) => void;
}

// Values must match the backend's Order.STATUS_CHOICES keys (upper case).
// The old mixed-case values never matched `order.status`, so the dropdown
// showed "PENDING" for processing/shipped/delivered orders.
const ORDER_STATUSES: OrderStatus[] = ['PENDING', 'PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'FAILED'];
const STATUS_LABELS: Record<OrderStatus, string> = {
    PENDING: 'Pending',
    PAID: 'Paid',
    PROCESSING: 'Processing',
    SHIPPED: 'Shipped',
    DELIVERED: 'Delivered',
    CANCELLED: 'Cancelled',
    FAILED: 'Failed',
};

// --- StatusDropdown Component ---
const StatusDropdown = ({ orderId, orderNumber, initialStatus, onStatusUpdateSuccess }: StatusDropdownProps) => {
    const [status, setStatus] = useState<string>((initialStatus || 'PENDING').toUpperCase());
    const formattedNum = orderNumber || `ORD-${10000 + orderId}`;

    const getStatusColor = (currentStatus: string) => {
        switch (currentStatus) {
            case 'DELIVERED': return 'bg-emerald-100 text-emerald-800 border-emerald-200';
            case 'SHIPPED': return 'bg-blue-100 text-blue-800 border-blue-200';
            case 'PROCESSING': return 'bg-purple-100 text-purple-800 border-purple-200';
            case 'PAID': return 'bg-teal-100 text-teal-800 border-teal-200';
            case 'CANCELLED':
            case 'FAILED': return 'bg-rose-100 text-rose-800 border-rose-200';
            default: return 'bg-amber-100 text-amber-800 border-amber-200';
        }
    };

    const handleStatusChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
        const newStatus = e.target.value as OrderStatus;
        const previousStatus = status;

        setStatus(newStatus);

        try {
            await updateOrderStatus(orderId, newStatus);
            toast.success(`Order ${formattedNum} marked as ${STATUS_LABELS[newStatus] || newStatus}`);
            onStatusUpdateSuccess(orderId, newStatus);
        } catch (error) {
            setStatus(previousStatus);
            const msg = errorMessage(error, 'Failed to update order status');
            toast.error(msg);
        }
    };

    return (
        <div className="relative">
            <select
                value={status}
                onChange={handleStatusChange}
                className={`appearance-none block w-full py-1.5 px-3 pr-8 text-sm font-bold rounded-lg border focus:ring-2 focus:ring-black transition-colors cursor-pointer ${getStatusColor(status)}`}
            >
                {ORDER_STATUSES.map(s => (
                    <option key={s} value={s} className="bg-white text-black font-semibold">{STATUS_LABELS[s]}</option>
                ))}
            </select>
            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-gray-700">
                <HiOutlineChevronDown className="h-4 w-4" />
            </div>
        </div>
    );
};

export default function AdminOrdersPage() {
    const [orders, setOrders] = useState<AdminOrder[]>([]);
    const [loading, setLoading] = useState(true);
    const [selectedStatusFilter, setSelectedStatusFilter] = useState("All");
    const [searchTerm, setSearchTerm] = useState("");
    const [selectedOrderModal, setSelectedOrderModal] = useState<AdminOrder | null>(null);
    const [refundingId, setRefundingId] = useState<number | null>(null);

    const fetchOrders = async () => {
        setLoading(true);
        try {
            const data: AdminOrder[] = await getAdminOrders();
            data.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
            setOrders(data);
        } catch {
            toast.error("Failed to load customer orders");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        fetchOrders();
    }, []);

    const handleLocalStatusUpdate = (orderId: number, newStatus: OrderStatus) => {
        setOrders(prevOrders =>
            prevOrders.map(order =>
                order.id === orderId ? { ...order, status: newStatus } : order
            )
        );
        if (selectedOrderModal && selectedOrderModal.id === orderId) {
            setSelectedOrderModal(prev => (prev ? { ...prev, status: newStatus } : prev));
        }
        // A status change (e.g. cancelling a paid order) can make an order refundable; the
        // server decides, so reload the list quietly to pick up its new `refundable` flag.
        getAdminOrders()
            .then((data: AdminOrder[]) => {
                data.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
                setOrders(data);
                setSelectedOrderModal(prev => (prev ? data.find(o => o.id === prev.id) ?? prev : prev));
            })
            .catch(() => { /* the list keeps the local update */ });
    };

    const handleRefund = async (order: AdminOrder) => {
        const amount = Number(order.total || 0).toFixed(2);
        if (!window.confirm(`Refund ₹${amount} for ${order.order_number} to the customer through Razorpay? This cannot be undone.`)) return;
        setRefundingId(order.id);
        try {
            const updated = await refundOrder(order.id);
            setOrders(prev => prev.map(o => (o.id === updated.id ? { ...o, ...updated } : o)));
            setSelectedOrderModal(prev => (prev && prev.id === updated.id ? { ...prev, ...updated } : prev));
            toast.success(`Refund of ₹${amount} issued for ${order.order_number}`);
        } catch (err) {
            toast.error(errorMessage(err, "Refund failed. Please try again."));
        } finally {
            setRefundingId(null);
        }
    };

    const formatDate = (dateString: string) => {
        if (!dateString) return "Recently";
        return new Date(dateString).toLocaleDateString('en-IN', {
            year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
        });
    };

    const filteredOrders = orders.filter(order => {
        const matchesStatus = selectedStatusFilter === "All" || (order.status || "PENDING").toLowerCase() === selectedStatusFilter.toLowerCase();
        const matchesSearch = 
            order.id.toString().includes(searchTerm) ||
            (order.order_number || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
            (order.customer_name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
            (order.shipping_full_name || '').toLowerCase().includes(searchTerm.toLowerCase());
        return matchesStatus && matchesSearch;
    });

    const exportOrdersCSV = () => {
        if (filteredOrders.length === 0) {
            toast.error("No orders to export.");
            return;
        }

        const headers = ["Order ID", "Customer", "Date", "Payment Channel", "Status", "Items", "Amount (INR)"];
        const rows = filteredOrders.map(order => {
            const orderNum = order.order_number || `ORD-${10000 + order.id}`;
            const customer = order.shipping_full_name || order.customer_name || "Customer";
            const date = new Date(order.created_at).toLocaleDateString();
            const payment = order.payment_method || (order.razorpay_payment_id ? "Razorpay (Paid)" : "Cash on Delivery");
            const status = order.status || "PENDING";
            const items = (order.items || []).map(i => `${i.quantity}x ${i.book_title}`).join(' | ');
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
        link.setAttribute('download', `Bookstore_Orders_${new Date().toISOString().slice(0,10)}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        toast.success("Orders CSV exported successfully!");
    };

    if (loading) return <div className="text-center py-20 text-gray-500 text-base animate-pulse">Loading orders...</div>;

    return (
        <div className="max-w-[96rem] mx-auto space-y-6">
            
            {/* Header with Search and Export */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white p-4 sm:p-6 rounded-2xl border border-gray-100 shadow-sm">
                <div>
                    <h2 className="text-2xl font-bold text-gray-900">Customer Orders</h2>
                    <p className="text-sm md:text-base text-gray-500 mt-0.5">Review, process, and update customer shipments ({orders.length} total)</p>
                </div>

                <div className="flex items-center gap-3 w-full md:w-auto flex-wrap">
                    <div className="relative flex-1 min-w-0 md:w-72">
                        <HiOutlineSearch className="absolute left-3.5 top-3 text-gray-400 text-base" />
                        <input 
                            type="text" 
                            placeholder="Search order ID or customer..." 
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full pl-10 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900 text-sm font-semibold"
                        />
                    </div>

                    <button
                        onClick={exportOrdersCSV}
                        className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-black text-white text-sm font-bold rounded-xl shadow-sm transition active:scale-95 flex-shrink-0"
                    >
                        <HiOutlineDownload className="text-base" />
                        <span>Export CSV</span>
                    </button>
                </div>
            </div>

            {/* Status Filter Tabs */}
            <div className="flex flex-wrap gap-2 pb-1">
                {['All', ...ORDER_STATUSES].map(status => (
                    <button
                        key={status}
                        onClick={() => setSelectedStatusFilter(status)}
                        className={`px-3.5 py-1.5 rounded-full text-sm font-bold transition-all ${
                            selectedStatusFilter === status 
                                ? 'bg-slate-900 text-white shadow' 
                                : 'bg-white text-gray-600 hover:bg-gray-100 border border-gray-100'
                        }`}
                    >
                        {status === 'All' ? 'All' : STATUS_LABELS[status as OrderStatus]} {status === 'All' ? `(${orders.length})` : `(${orders.filter(o => (o.status || 'PENDING').toLowerCase() === status.toLowerCase()).length})`}
                    </button>
                ))}
            </div>

            {/* Orders Table */}
            <div className="overflow-x-auto bg-white rounded-2xl shadow-sm border border-gray-100">
                <table className="min-w-full divide-y divide-gray-100">
                    <thead className="bg-gray-50/70">
                        <tr>
                            <th className="px-3 md:px-6 py-3.5 text-left text-sm font-bold text-gray-500 uppercase tracking-wider">Order</th>
                            <th className="hidden md:table-cell px-3 md:px-6 py-3.5 text-left text-sm font-bold text-gray-500 uppercase tracking-wider">Customer & Destination</th>
                            <th className="hidden lg:table-cell px-3 md:px-6 py-3.5 text-left text-sm font-bold text-gray-500 uppercase tracking-wider">Items Snapshot</th>
                            <th className="hidden md:table-cell px-3 md:px-6 py-3.5 text-left text-sm font-bold text-gray-500 uppercase tracking-wider">Total</th>
                            <th className="px-3 md:px-6 py-3.5 text-left text-sm font-bold text-gray-500 uppercase tracking-wider">Status</th>
                            <th className="hidden md:table-cell px-3 md:px-6 py-3.5 text-center text-sm font-bold text-gray-500 uppercase tracking-wider">Action</th>
                        </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-50">
                        {filteredOrders.map((order) => {
                            const customerName = order.shipping_full_name || order.customer_name || "Customer";
                            const isPaid = Boolean(order.razorpay_payment_id);

                            return (
                                <tr key={order.id} className="hover:bg-gray-50/60 transition-colors">
                                    <td className="px-3 md:px-6 py-4 whitespace-nowrap">
                                        <p className="text-sm font-mono font-medium text-gray-900">{order.order_number || `ORD-${10000 + order.id}`}</p>
                                        <p className="text-xs text-gray-400 mt-0.5">{formatDate(order.created_at)}</p>
                                        {/* Phones: customer, total and details here instead of in their own columns */}
                                        <div className="md:hidden mt-1.5 space-y-1.5">
                                            <p className="text-sm font-semibold text-gray-900">{customerName} · ₹{Number(order.total || 0).toFixed(2)}</p>
                                            <button
                                                onClick={() => setSelectedOrderModal(order)}
                                                className="px-3 py-1 rounded-lg bg-gray-100 text-gray-800 font-bold text-sm"
                                            >
                                                View Details
                                            </button>
                                        </div>
                                    </td>
                                    
                                    <td className="hidden md:table-cell px-3 md:px-6 py-4 text-sm">
                                        <p className="font-bold text-gray-900">{customerName}</p>
                                        <p className="text-gray-500 truncate max-w-[180px]">
                                            {[order.shipping_city, order.shipping_pincode && `(${order.shipping_pincode})`].filter(Boolean).join(' ')}
                                        </p>
                                        <span className={`inline-block text-xs font-semibold px-2 py-0.5 rounded mt-1 ${
                                            isPaid ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'
                                        }`}>
                                            {order.payment_method || (isPaid ? 'Razorpay (Paid)' : 'Cash on Delivery')}
                                        </span>
                                        {order.refunded_at ? (
                                            <span className="ml-1 inline-block text-xs font-semibold px-2 py-0.5 rounded mt-1 bg-emerald-50 text-emerald-800">Refunded</span>
                                        ) : order.refundable && (
                                            <span className="ml-1 inline-block text-xs font-semibold px-2 py-0.5 rounded mt-1 bg-rose-50 text-rose-700">Refund due</span>
                                        )}
                                    </td>

                                    <td className="hidden lg:table-cell px-3 md:px-6 py-4 text-sm">
                                        <div className="max-h-16 overflow-y-auto space-y-1">
                                            {order.items?.map((item, idx) => (
                                                <p key={idx} className="text-gray-700 truncate max-w-[200px]">
                                                    <span className="font-bold text-black">{item.quantity}x</span> {item.book_title}
                                                </p>
                                            ))}
                                        </div>
                                    </td>

                                    <td className="hidden md:table-cell px-3 md:px-6 py-4 whitespace-nowrap text-base font-semibold text-gray-900">
                                        ₹{Number(order.total || 0).toFixed(2)}
                                    </td>

                                    <td className="px-3 md:px-6 py-4">
                                        <StatusDropdown
                                            orderId={order.id}
                                            orderNumber={order.order_number || `ORD-${10000 + order.id}`}
                                            initialStatus={order.status || 'PENDING'}
                                            onStatusUpdateSuccess={handleLocalStatusUpdate}
                                        />
                                    </td>

                                    <td className="hidden md:table-cell px-3 md:px-6 py-4 whitespace-nowrap text-center">
                                        <button 
                                            onClick={() => setSelectedOrderModal(order)}
                                            className="px-3 py-1.5 rounded-lg bg-gray-100 hover:bg-slate-900 hover:text-white text-gray-800 font-bold text-sm transition-all shadow-sm"
                                        >
                                            View Details
                                        </button>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>

            {filteredOrders.length === 0 && (
                <div className="bg-white rounded-2xl p-12 text-center text-gray-400 text-sm border border-gray-100 shadow-sm">
                    No customer orders found matching current filter.
                </div>
            )}

            {/* ── Order Details Modal ────────────────────────────────────────── */}
            {selectedOrderModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[rgb(0_0_0/0.6)] backdrop-blur-sm animate-fadeIn">
                    <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-gray-100 relative max-h-[90vh] overflow-y-auto">
                        <button
                            onClick={() => setSelectedOrderModal(null)}
                            className="absolute top-4 right-4 text-gray-400 hover:text-gray-700 w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center font-bold text-base"
                        >
                            ✕
                        </button>

                        <div className="mb-6">
                            <span className="text-xs font-bold uppercase tracking-widest text-indigo-600 bg-indigo-50 px-2.5 py-1 rounded">Order Details</span>
                            <h3 className="text-xl font-semibold text-gray-900 mt-2">
                                {selectedOrderModal.order_number || `ORD-${10000 + selectedOrderModal.id}`}
                            </h3>
                            <p className="text-sm text-gray-500 mt-0.5">Placed on {formatDate(selectedOrderModal.created_at)}</p>
                        </div>

                        {/* Customer & Shipping Summary */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6 text-sm">
                            <div className="bg-gray-50 rounded-xl p-4 border border-gray-100">
                                <p className="font-bold text-gray-500 uppercase tracking-wider text-xs mb-1">Customer & Payment</p>
                                <p className="font-medium text-gray-900 text-base">{selectedOrderModal.shipping_full_name || selectedOrderModal.customer_name}</p>
                                <p className="text-gray-600 mt-1">Payment: <strong>{selectedOrderModal.payment_method || (selectedOrderModal.razorpay_payment_id ? 'Razorpay' : 'COD')}</strong></p>
                                {selectedOrderModal.razorpay_payment_id && (
                                    <p className="font-mono text-xs text-gray-400 mt-0.5">Payment ID: {selectedOrderModal.razorpay_payment_id}</p>
                                )}
                                {selectedOrderModal.refunded_at ? (
                                    <p className="mt-2 inline-block rounded-md bg-emerald-50 px-2 py-1 text-xs font-bold text-emerald-700">
                                        Refunded {formatDate(selectedOrderModal.refunded_at)}
                                        {selectedOrderModal.razorpay_refund_id && <span className="font-mono font-normal"> · {selectedOrderModal.razorpay_refund_id}</span>}
                                    </p>
                                ) : selectedOrderModal.refundable && (
                                    <button
                                        type="button"
                                        onClick={() => handleRefund(selectedOrderModal)}
                                        disabled={refundingId === selectedOrderModal.id}
                                        className="mt-2 block rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
                                    >
                                        {refundingId === selectedOrderModal.id ? 'Refunding...' : `Refund ₹${Number(selectedOrderModal.total || 0).toFixed(2)}`}
                                    </button>
                                )}
                            </div>

                            <div className="bg-gray-50 rounded-xl p-4 border border-gray-100">
                                <p className="font-bold text-gray-500 uppercase tracking-wider text-xs mb-1">Shipping Address</p>
                                {/* Only the parts that were saved; older orders may have no address */}
                                {(() => {
                                    const o = selectedOrderModal;
                                    const street = [o.shipping_address_line1, o.shipping_address_line2].filter(Boolean).join(', ');
                                    const place = [o.shipping_city, o.shipping_state].filter(Boolean).join(', ');
                                    const cityLine = [place, o.shipping_pincode].filter(Boolean).join(' - ');
                                    if (!street && !cityLine && !o.shipping_phone) {
                                        return <p className="text-gray-500 italic">No shipping address was saved for this order.</p>;
                                    }
                                    return (
                                        <>
                                            {street && <p className="text-gray-700">{street}</p>}
                                            {cityLine && <p className="text-gray-700">{cityLine}</p>}
                                            {o.shipping_phone && <p className="text-gray-500 mt-1 flex items-center gap-1.5"><FiPhone className="h-3.5 w-3.5" /> {o.shipping_phone}</p>}
                                        </>
                                    );
                                })()}
                            </div>
                        </div>

                        {/* Order Items Table */}
                        <div className="border border-gray-100 rounded-xl overflow-hidden mb-6">
                            <table className="w-full text-sm text-left">
                                <thead className="bg-gray-50 text-xs font-bold text-gray-500 uppercase">
                                    <tr>
                                        <th className="p-3">Item</th>
                                        <th className="p-3 text-center">Qty</th>
                                        <th className="p-3 text-right">Price</th>
                                        <th className="p-3 text-right">Total</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-50">
                                    {selectedOrderModal.items?.map((item, idx) => (
                                        <tr key={idx}>
                                            <td className="p-3 font-semibold text-gray-900">{item.book_title}</td>
                                            <td className="p-3 text-center font-bold text-gray-700">{item.quantity}</td>
                                            <td className="p-3 text-right text-gray-600">₹{item.price}</td>
                                            <td className="p-3 text-right font-bold text-gray-900">₹{(Number(item.price) * item.quantity).toFixed(2)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        {/* Grand Total */}
                        <div className="flex justify-between items-center bg-gray-50 p-4 rounded-xl text-base font-bold text-gray-900 mb-6">
                            <span>Grand Total:</span>
                            <span className="text-lg font-bold">₹{Number(selectedOrderModal.total || 0).toFixed(2)}</span>
                        </div>

                        <button
                            onClick={() => setSelectedOrderModal(null)}
                            className="w-full py-2.5 bg-slate-900 hover:bg-black text-white rounded-xl text-sm font-bold transition shadow"
                        >
                            Close Details
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
