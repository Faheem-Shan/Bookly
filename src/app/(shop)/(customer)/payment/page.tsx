"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import Script from "next/script";
import toast from "react-hot-toast";
import {
  FaArrowLeft,
  FaCheck,
  FaPen,
  FaShieldHalved,
  FaTruckFast,
} from "react-icons/fa6";
import { useCart } from "@/context/CartContext";
import { errorData, errorMessage } from "@/services/api";
import { placeCodOrder } from "@/services/order.service";
import { createPayment, verifyPayment } from "@/services/payment.service";
import type { ShippingAddress } from "@/types";

// Razorpay checkout (window.Razorpay) is about 1.5 MB, so it loads only on this page, not site-wide.
// Rendered in both states below so the download starts while the checkout is being restored.
const RAZORPAY_SCRIPT = <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="afterInteractive" />;

// The address chosen on the address page (saved there in sessionStorage)
interface CheckoutAddress {
  name?: string;
  phone?: string;
  street?: string;
  locality?: string;
  landmark?: string;
  city?: string;
  state?: string;
  pincode?: string;
  addressType?: string;
}

interface RazorpaySuccess {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

interface RazorpayFailure {
  error: { description?: string };
}

interface RazorpayOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  handler: (response: RazorpaySuccess) => void;
  modal: { ondismiss: () => void };
  prefill: { name: string; contact: string };
  theme: { color: string };
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => {
      open: () => void;
      on: (event: string, cb: (response: RazorpayFailure) => void) => void;
    };
  }
}

export default function PaymentPage() {
  const { cart, getCartTotal, fetchCart, loadingCart, cartLoaded } = useCart();
  const router = useRouter();
  const completingOrder = useRef(false);

  const [address, setAddress] = useState<CheckoutAddress | null>(null);
  // true once sessionStorage has been read (only possible after mount)
  const [addressLoaded, setAddressLoaded] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState("cod");
  const [loading, setLoading] = useState(false);

  const price = getCartTotal();
  const shippingFee = price > 0 ? (price >= 499 ? 0 : 40) : 0;
  const totalAmount = price + shippingFee;

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setAddress(JSON.parse(sessionStorage.getItem("bookly-checkout-address") || "null") as CheckoutAddress | null);
    } catch (error) {
      console.error("Unable to restore checkout address.", error);
      setAddress(null);
    }
    setAddressLoaded(true);
  }, []);

  useEffect(() => {
    if (!completingOrder.current && cartLoaded && !loadingCart && (!cart?.items || cart.items.length === 0)) {
      toast.error("Your cart is empty");
      router.push("/cart");
    }
    if (addressLoaded && cartLoaded && !loadingCart && !address) {
      toast.error("Please provide a shipping address first");
      router.push("/address");
    }
  }, [cart, address, addressLoaded, cartLoaded, loadingCart, router]);

  if (!cartLoaded || loadingCart || !cart || !address) {
    return (
      <section className="flex min-h-screen items-center justify-center bg-slate-50/70">
        {RAZORPAY_SCRIPT}
        <div className="text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-blue-600 border-t-transparent" />
          <p className="mt-4 text-sm font-medium text-slate-500">Restoring your checkout...</p>
        </div>
      </section>
    );
  }

  const handlePayment = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);

    const shippingAddress: ShippingAddress = {
      full_name: address.name || "",
      phone: address.phone || "",
      address_line1: address.street || "",
      address_line2: [address.locality, address.landmark].filter(Boolean).join(", "),
      city: address.city || "",
      state: address.state || "",
      pincode: address.pincode || "",
    };

    if (paymentMethod === "cod") {
      try {
        await placeCodOrder(shippingAddress);
        toast.success("Order placed successfully with Cash on Delivery!");
        completingOrder.current = true;
        await fetchCart();
        sessionStorage.removeItem("bookly-checkout-address");
        router.replace("/my-orders");
      } catch (err) {
        const data = errorData(err);
        toast.error((typeof data?.detail === "string" && data.detail) || errorMessage(err, "Order placement failed"));
      } finally {
        setLoading(false);
      }
      return;
    }

    try {
      const data = await createPayment(shippingAddress);

      const options: RazorpayOptions = {
        key: data.key,
        amount: data.amount,
        currency: data.currency || "INR",
        name: "BookStore",
        description: "Book Purchase Payment",
        order_id: data.razorpay_order_id,
        handler: async function (response) {
          try {
            setLoading(true);
            await verifyPayment({
              db_order_id: data.db_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_signature: response.razorpay_signature,
            });
            toast.success("Payment verified! Order placed successfully.");
            completingOrder.current = true;
            await fetchCart();
            sessionStorage.removeItem("bookly-checkout-address");
            router.replace("/my-orders");
          } catch (err) {
            const body = errorData(err);
            toast.error(
              (typeof body?.error === "string" && body.error) ||
                (typeof body?.detail === "string" && body.detail) ||
                "Payment verification failed!",
            );
          } finally {
            setLoading(false);
          }
        },
        modal: {
          ondismiss: function () {
            setLoading(false);
            toast.error("Payment cancelled");
          }
        },
        prefill: {
          name: address.name || "",
          contact: address.phone || "",
        },
        theme: {
          color: "#16a34a",
        },
      };

      if (!window.Razorpay) {
        toast.error("Razorpay SDK failed to load. Please check your internet connection.");
        setLoading(false);
        return;
      }

      const rzp = new window.Razorpay(options);
      rzp.on("payment.failed", function (response) {
        toast.error(response.error.description || "Payment failed!");
        setLoading(false);
      });
      rzp.open();
    } catch (err) {
      const data = errorData(err);
      toast.error((typeof data?.detail === "string" && data.detail) || errorMessage(err, "Failed to initialize payment"));
      setLoading(false);
    }
  };

  return (
    <section className="min-h-screen bg-slate-50/70 py-8 sm:py-10">
      {RAZORPAY_SCRIPT}
      <div className="max-padd-container">
        <div className="mb-8">
          <div className="mb-4 flex items-center justify-center gap-2 text-[11px] font-semibold sm:gap-4 sm:text-xs">
            <span className="flex items-center gap-1.5 text-emerald-700"><span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-white"><FaCheck className="text-[9px]" /></span>Shopping Cart</span>
            <span className="text-slate-300">→</span>
            <span className="flex items-center gap-1.5 text-emerald-700"><span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-white"><FaCheck className="text-[9px]" /></span>Delivery Address</span>
            <span className="text-slate-300">→</span>
            <span className="flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 font-bold text-blue-700"><span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-600 text-[10px] text-white">3</span>Payment</span>
          </div>
          <div className="border-b border-slate-200 pb-4">
            <h2 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">Confirm &amp; Pay</h2>
            <p className="mt-1 text-sm text-slate-500">Review your delivery details and securely place your order.</p>
          </div>
        </div>
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="space-y-5">
            <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2"><FaTruckFast className="text-blue-600" /><h3 className="text-lg font-extrabold text-slate-900">Shipping address</h3></div>
                <button type="button" onClick={() => router.push("/address")} className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 hover:text-blue-800"><FaPen /> Change</button>
              </div>
              <div className="rounded-2xl border border-blue-100 bg-blue-50/50 p-4">
                <div className="mb-1 flex items-center gap-2"><span className="rounded-full bg-blue-600 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white">{address.addressType || "Delivery"}</span><span className="text-sm font-bold text-slate-900">{address.name}</span></div>
                {address.phone && <p className="text-xs text-slate-600">📞 {address.phone}</p>}
                <p className="mt-1 text-sm leading-6 text-slate-700">{address.street}, {address.locality ? `${address.locality}, ` : ""}{address.landmark ? `${address.landmark}, ` : ""}{address.city}, {address.state} - {address.pincode}</p>
              </div>
            </div>
            <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
              <h3 className="mb-4 text-lg font-extrabold text-slate-900">Order summary <span className="text-sm font-semibold text-slate-500">({cart.items?.reduce((acc, i) => acc + i.quantity, 0) || 0} items)</span></h3>
              <ul className="max-h-60 space-y-3 overflow-y-auto">
                {cart.items?.map((item) => (
                  <li key={item.id} className="flex justify-between gap-4 text-sm">
                    <span className="text-slate-700">{item.product_title} <span className="text-slate-400">×{item.quantity}</span></span>
                    <span className="shrink-0 font-semibold text-slate-900">₹{((parseFloat(item.product_offer_price ?? "") || parseFloat(item.product_price)) * item.quantity).toFixed(2)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div className="lg:sticky lg:top-24">
          <form onSubmit={handlePayment} className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
            <h3 className="mb-5 text-lg font-extrabold text-slate-900">Payment method</h3>
            <div className="space-y-3">
              <label className={`flex cursor-pointer gap-3 rounded-2xl border p-4 transition ${paymentMethod === 'cod' ? 'border-blue-500 bg-blue-50/50 ring-2 ring-blue-100' : 'border-slate-200 hover:border-blue-300 hover:bg-slate-50'}`}>
                <input
                  type="radio"
                  name="method"
                  checked={paymentMethod === "cod"}
                  onChange={() => setPaymentMethod("cod")}
                  className="mt-1 h-4 w-4 accent-blue-600"
                />
                <div><span className="block font-bold text-slate-900">Cash on Delivery</span><span className="mt-1 block text-xs text-slate-500">Pay cash when your books arrive.</span>
                </div>
              </label>
              <label className={`flex cursor-pointer gap-3 rounded-2xl border p-4 transition ${paymentMethod === 'razorpay' ? 'border-blue-500 bg-blue-50/50 ring-2 ring-blue-100' : 'border-slate-200 hover:border-blue-300 hover:bg-slate-50'}`}>
                <input
                  type="radio"
                  name="method"
                  checked={paymentMethod === "razorpay"}
                  onChange={() => setPaymentMethod("razorpay")}
                  className="mt-1 h-4 w-4 accent-blue-600"
                />
                <div><span className="block font-bold text-slate-900">Online payment</span><span className="mt-1 block text-xs text-slate-500">UPI, cards, net banking, and wallets via Razorpay.</span>
                </div>
              </label>
            </div>
            <div className="my-5 space-y-3 border-t border-slate-200 pt-5 text-sm">
              <div className="flex justify-between text-slate-600"><span>Items subtotal</span><span className="font-semibold text-slate-900">₹{price.toFixed(2)}</span></div>
              <div className="flex justify-between text-slate-600"><span>Shipping fee</span><span className="font-semibold text-slate-900">₹{shippingFee.toFixed(2)}</span></div>
              <div className="flex items-end justify-between border-t border-slate-200 pt-3"><span className="font-extrabold text-slate-900">Total amount</span><span className="text-2xl font-black text-blue-600">₹{totalAmount.toFixed(2)}</span></div>
            </div>
            <div className="mb-5 flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2.5 text-xs font-semibold text-emerald-800"><FaShieldHalved /> Secure checkout with protected payment processing</div>
            <button
              type="submit"
              disabled={loading}
              className={`w-full rounded-xl bg-blue-600 py-4 text-sm font-bold text-white shadow-md transition-all hover:bg-blue-700 active:scale-[0.98] ${loading ? 'cursor-not-allowed opacity-70' : ''}`}
            >
              {loading ? "Processing..." : paymentMethod === "cod" ? `Place COD Order (₹${totalAmount.toFixed(2)})` : `Pay Now (₹${totalAmount.toFixed(2)})`}
            </button>
          </form>
          <button type="button" onClick={() => router.push("/address")} className="mt-4 inline-flex items-center gap-2 text-xs font-bold text-slate-500 hover:text-blue-600"><FaArrowLeft /> Back to address</button>
          </div>
        </div>
      </div>
    </section>
  );
}
