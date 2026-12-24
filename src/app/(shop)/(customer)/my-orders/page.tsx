"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { getMyOrders } from "@/services/order.service";
import { getMediaUrl } from "@/utils/media";
import type { Order } from "@/types";

const getTrackingStep = (status: string) => {
  const s = (status || "").toUpperCase();
  if (s === "CANCELLED") return -1;
  if (s === "DELIVERED") return 4;
  if (s === "OUT FOR DELIVERY") return 3;
  if (s === "SHIPPED") return 2;
  if (s === "PROCESSING") return 1;
  return 0; // PENDING or PAID
};

const TRACKING_STEPS = [
  { label: "Order Placed", desc: "Order details received & verified" },
  { label: "Processing", desc: "Packed & awaiting courier pickup" },
  { label: "Shipped", desc: "On the way to nearest delivery hub" },
  { label: "Out for Delivery", desc: "Courier partner is delivering today" },
  { label: "Delivered", desc: "Package delivered to your address" },
];

export default function MyOrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [trackingOrder, setTrackingOrder] = useState<Order | null>(null);
  const { user } = useAuth();

  useEffect(() => {
    const fetchOrders = async () => {
      try {
        setLoading(true);
        const data = await getMyOrders();
        setOrders(data.reverse());
      } catch (err) {
        console.error("Failed to fetch orders", err);
      } finally {
        setLoading(false);
      }
    };
    fetchOrders();
  }, []);

  return (
    <section className="py-12 bg-gray-50 min-h-screen px-4">
      <div className="max-w-5xl mx-auto">
        <h2 className="text-2xl font-bold mb-1 text-center text-gray-800">
          My Orders{user?.username ? `, ${user.username}` : ""}
        </h2>
        <p className="text-center text-gray-400 text-xs mb-10 uppercase tracking-widest">
          Review the history and track all your book orders
        </p>
        {loading ? (
          <div className="text-center py-20 bg-white rounded-xl border border-gray-100 shadow-sm">
            <p className="text-gray-400">Loading orders...</p>
          </div>
        ) : orders.length === 0 ? (
          <div className="text-center py-20 bg-white rounded-xl border border-gray-100 shadow-sm">
            <p className="text-gray-500 font-medium mb-2">No orders found.</p>
            <Link href="/shop" className="text-green-600 font-semibold hover:underline text-sm">Start Shopping</Link>
          </div>
        ) : (
          <div className="space-y-6">
            {orders.map((order) => {
              const isOnline = order.payment_method
                ? order.payment_method === "ONLINE"
                : Boolean(order.razorpay_order_id);
              const paymentMethod = isOnline ? "Razorpay (Online)" : "Cash on Delivery (COD)";
              const isPaid = Boolean(order.razorpay_payment_id) || order.status === "PAID";
              const formattedOrderNum = order.order_number || `ORD-${10000 + order.id}`;
              return (
                <div key={order.id} className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden hover:shadow-md transition-shadow">
                  {/* Order Header / Shipping details */}
                  <div className="px-6 py-4 bg-gray-50/70 border-b border-gray-100 flex flex-wrap justify-between items-center gap-2 text-xs text-gray-600">
                    <div>
                      <span className="font-mono font-bold text-gray-900 bg-gray-100 px-2.5 py-1 rounded text-[13px] border border-gray-200">
                        {formattedOrderNum}
                      </span>
                      <span className="mx-2">•</span>
                      <span>Placed on: <strong className="text-gray-800">{new Date(order.created_at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}</strong></span>
                    </div>
                    {order.shipping_full_name && (
                      <div className="text-right">
                        <span>Ship to: <strong className="text-gray-800">{order.shipping_full_name}</strong> ({order.shipping_city || order.shipping_pincode})</span>
                      </div>
                    )}
                  </div>
                  {/* Items list */}
                  <div className="p-6">
                    <div className="flex flex-row overflow-x-auto pb-2 gap-8 scrollbar-hide">
                      {order.items?.map((item, index) => {
                        const imgUrl = getMediaUrl(item.product_image);
                        return (
                          <div key={index} className="flex-shrink-0 w-64 flex items-center gap-4 border-r border-gray-100 last:border-r-0 pr-4">
                            <div className="w-12 h-16 bg-gray-100 rounded flex-shrink-0 overflow-hidden shadow-sm flex items-center justify-center border">
                              {imgUrl ? (
                                <img
                                  src={imgUrl}
                                  alt={item.product_title}
                                  className="w-full h-full object-cover"
                                  onError={(e) => {
                                    const img = e.currentTarget;
                                    img.onerror = null;
                                    (img.parentNode as HTMLElement).innerHTML = '📚';
                                  }}
                                />
                              ) : (
                                <span className="text-xl">📚</span>
                              )}
                            </div>
                            <div className="flex flex-col">
                              <h4 className="font-bold text-gray-800 text-sm leading-tight mb-1 truncate max-w-[170px]" title={item.product_title}>
                                {item.product_title}
                              </h4>
                              <p className="text-xs text-gray-500 font-medium">
                                Price: <span className="text-gray-900 font-bold">₹{item.price}</span>
                              </p>
                              <p className="text-xs text-gray-500 font-medium">
                                Quantity: <span className="text-gray-900 font-bold">{item.quantity}</span>
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  <hr className="border-gray-100 mx-6" />
                  {/* Footer status & totals */}
                  <div className="px-6 py-4 bg-gray-50/30 flex flex-wrap justify-between items-center gap-4">
                    <div className="space-y-1 text-xs">
                      <p className="text-gray-600">
                        Payment: <span className={`font-bold ${order.refunded_at ? 'text-emerald-700' : isPaid ? 'text-green-600' : 'text-amber-600'}`}>{order.refunded_at ? 'REFUNDED' : isPaid ? 'PAID' : 'Pending (COD)'}</span>
                        <span className="mx-2 text-gray-300">|</span>
                        Method: <span className="font-semibold text-gray-700">{paymentMethod}</span>
                      </p>
                      {order.refunded_at && (
                        <p className="font-semibold text-emerald-700">
                          Refunded on {new Date(order.refunded_at).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })} · usually reaches your account in 5-7 working days
                        </p>
                      )}
                      <p className="text-gray-800 font-medium">
                        Total Amount: <span className="text-lg font-bold text-gray-900 ml-1">₹{order.total_price}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-x-3">
                      <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-tight ${
                        order.status === 'DELIVERED' || order.status === 'SHIPPED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : order.status === 'CANCELLED'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-indigo-100 text-indigo-800'
                      }`}>
                        {order.status || 'PENDING'}
                      </span>
                      {/* Track Order Button */}
                      <button
                        onClick={() => setTrackingOrder(order)}
                        className="px-4 py-1.5 bg-slate-900 text-white hover:bg-slate-800 text-xs font-bold rounded-lg transition-all shadow-sm flex items-center gap-1.5 active:scale-95"
                      >
                        <span>🚚</span> Track Order
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      {/* ── Order Tracking Modal ────────────────────────────────────────── */}
      {trackingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[rgb(0_0_0/0.6)] backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-gray-100 relative max-h-[90vh] overflow-y-auto">
            {/* Close Button */}
            <button
              onClick={() => setTrackingOrder(null)}
              className="absolute top-4 right-4 text-gray-400 hover:text-gray-700 w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center font-bold text-sm transition-colors"
            >
              ✕
            </button>
            {/* Header */}
            <div className="mb-6">
              <span className="text-[11px] font-bold tracking-widest text-indigo-600 uppercase bg-indigo-50 px-2.5 py-1 rounded">Live Order Tracking</span>
              <h3 className="text-xl font-extrabold text-gray-900 mt-2">
                {trackingOrder.order_number || `ORD-${10000 + trackingOrder.id}`}
              </h3>
              <p className="text-xs text-gray-500 mt-0.5">
                Placed on {new Date(trackingOrder.created_at).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
              </p>
            </div>
            {/* If Cancelled */}
            {(trackingOrder.status || "").toUpperCase() === "CANCELLED" ? (
              <div className="p-4 bg-red-50 border border-red-200 rounded-xl mb-6 text-center">
                <p className="text-red-700 font-bold text-sm">❌ Order Cancelled</p>
                <p className="text-xs text-red-600 mt-1">This order was cancelled. Please contact support if you have questions.</p>
              </div>
            ) : (
              /* Vertical Stepper Timeline */
              <div className="space-y-6 mb-6 pl-2">
                {TRACKING_STEPS.map((step, idx) => {
                  const currentStep = getTrackingStep(trackingOrder.status);
                  const isCompleted = idx <= currentStep;
                  const isCurrent = idx === currentStep;
                  return (
                    <div key={idx} className="relative flex items-start gap-4">
                      {/* Connector Line */}
                      {idx < TRACKING_STEPS.length - 1 && (
                        <div
                          className={`absolute left-3.5 top-8 w-0.5 h-10 ${
                            idx < currentStep ? "bg-emerald-500" : "bg-gray-200"
                          }`}
                        />
                      )}
                      {/* Step Circle Indicator */}
                      <div
                        className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs flex-shrink-0 z-10 transition-all ${
                          isCompleted
                            ? "bg-emerald-500 text-white ring-4 ring-emerald-100"
                            : "bg-gray-200 text-gray-500"
                        }`}
                      >
                        {isCompleted ? "✓" : idx + 1}
                      </div>
                      {/* Step Text */}
                      <div className="flex-1">
                        <div className="flex items-center justify-between">
                          <h4 className={`text-sm font-bold ${isCurrent ? "text-indigo-600" : isCompleted ? "text-gray-900" : "text-gray-400"}`}>
                            {step.label}
                          </h4>
                          {isCurrent && (
                            <span className="text-[10px] font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full animate-pulse">
                              In Progress
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-gray-500 mt-0.5">{step.desc}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            {/* Delivery Address Snapshot */}
            {trackingOrder.shipping_full_name && (
              <div className="bg-gray-50 rounded-xl p-4 border border-gray-100 text-xs space-y-1">
                <p className="font-bold text-gray-700 uppercase tracking-wider text-[10px]">Delivery Destination</p>
                <p className="font-bold text-gray-900">{trackingOrder.shipping_full_name}</p>
                <p className="text-gray-600">{trackingOrder.shipping_address_line1} {trackingOrder.shipping_address_line2}</p>
                <p className="text-gray-600">{trackingOrder.shipping_city}, {trackingOrder.shipping_state} - {trackingOrder.shipping_pincode}</p>
                {trackingOrder.shipping_phone && <p className="text-gray-500 mt-1">📞 {trackingOrder.shipping_phone}</p>}
              </div>
            )}
            {/* Done Button */}
            <button
              onClick={() => setTrackingOrder(null)}
              className="mt-5 w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-bold text-xs transition shadow"
            >
              Close Tracker
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
