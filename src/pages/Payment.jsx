// import React, { useState, useContext, useEffect } from 'react';
// import { useLocation, useNavigate,useOutletContext } from 'react-router-dom';
// import { CartContext } from '../context/CartContext';
// import toast from 'react-hot-toast'; // Using toast for cleaner feedback

// const Payment = () => {
//     const { cart, cartTotal, placeOrder } = useContext(CartContext);
//     const location = useLocation();
//     const navigate = useNavigate();
//     const address = location.state?.address || {}; // Get address from previous step
//     const { userName } = useOutletContext();

//     // State for payment selection
//     const [paymentMethod, setPaymentMethod] = useState('cod');
//     const [cardDetails, setCardDetails] = useState({ number: '', expiry: '', cvv: '', cardholder: '' });

//     // --- Order Calculations (Perfect as they were) ---
//     const price = cartTotal();
//     const shippingFee = 10.00;
//     // const tax = price * 0.02;
//     const totalAmount = price + shippingFee ;

//     // --- Effects & Handlers ---
//     useEffect(() => {
//         if (cart.length === 0) {
//             navigate('/cart');
//             toast.error("Your cart is empty. Please add items.");
//         }
//         if (!address.name) {
//             // If address is missing, redirect back to address form
//             navigate('/address', { replace: true });
//             toast.error("Please confirm your shipping address.");
//         }
//     }, [cart, navigate, address.name]);

//     const handleCardChange = (e) => {
//         setCardDetails({ ...cardDetails, [e.target.name]: e.target.value });
//     };

//     const handlePayment = (e) => {
//         e.preventDefault();

//         // 1. Basic Validation
//         if (paymentMethod === 'card' && (!cardDetails.number || !cardDetails.expiry || !cardDetails.cvv || !cardDetails.cardholder)) {
//             toast.error('Please fill all card details.');
//             return;
//         }

//         // 2. Place Order (using the robust function from CartContext)
//         // For simplicity, we pass empty strings for UPI/Card in placeOrder. 
//         // NOTE: The previous code was passing cardDetails.number for Card, which is fine for logging.
//         placeOrder(address, paymentMethod, paymentMethod === 'card' ? cardDetails.number : 'N/A');

//         // 3. Feedback and Navigation
//         toast.success(`Order placed successfully, ${userName}!`);
//         navigate('/my-orders');
//     };


//     return (
//         <section className="max-padd-container py-12 bg-gray-50 min-h-screen">
//             <h2 className="text-2xl font-bold mb-8 text-center">Confirm & Pay, {userName}</h2>

//             <div className="flex flex-col lg:flex-row gap-8 max-w-5xl mx-auto">

//                 {/* -------------------- 1. Order Summary (Left Column) -------------------- */}
//                 <div className="lg:w-1/2 space-y-6">
//                     <div className="bg-white p-6 rounded-lg shadow-md border border-gray-200">
//                         <h3 className="text-xl font-semibold mb-4">Shipping To</h3>
//                         <p className="font-medium">{address.name}</p>
//                         <p className="text-gray-600">{address.street}, {address.city}, {address.pincode}</p>
//                         <a href="/address" className="text-sm text-blue-600 hover:underline mt-2 inline-block">Change Address</a>
//                     </div>

//                     <div className="bg-white p-6 rounded-lg shadow-md border border-gray-200">
//                         <h3 className="text-xl font-semibold mb-4">Your Order ({cart.length} items)</h3>
//                         <ul className="space-y-2 text-sm max-h-48 overflow-y-auto">
//                             {cart.map((item) => (
//                                 <li key={item.id} className="flex justify-between">
//                                     <span className="text-gray-700">{item.name} x {item.quantity}</span>
//                                     <span className="font-medium">₹{(item.offerPrice * item.quantity).toFixed(2)}</span>
//                                 </li>
//                             ))}
//                         </ul>

//                         <div className="mt-4 pt-4 border-t border-gray-200 space-y-1">
//                             <p className="flex justify-between"><span>Subtotal:</span> <span>₹{price.toFixed(2)}</span></p>
//                             <p className="flex justify-between"><span>Shipping Fee:</span> <span>₹{shippingFee.toFixed(2)}</span></p>
//                             {/* <p className="flex justify-between"><span>Tax (2%):</span> <span>₹{tax.toFixed(2)}</span></p> */}
//                             <p className="flex justify-between text-lg font-bold"><span>Total Amount:</span> <span className="text-green-600">₹{totalAmount.toFixed(2)}</span></p>
//                         </div>
//                     </div>
//                 </div>

//                 {/* -------------------- 2. Payment Form (Right Column) -------------------- */}
//                 <div className="lg:w-1/2">
//                     <form onSubmit={handlePayment} className="bg-white p-6 rounded-lg shadow-md space-y-4 border border-gray-200">
//                         <h3 className="text-xl font-semibold mb-4">Select Payment Method</h3>

//                         {/* Method Selection (Radio Buttons for simplicity) */}
//                         <div className="space-y-3">
//                             <div
//                                 className={`p-3 rounded-md border cursor-pointer ${paymentMethod === 'cod' ? 'border-blue-500 bg-blue-50' : 'border-gray-300'}`}
//                                 onClick={() => setPaymentMethod('cod')}
//                             >
//                                 <label className="flex items-center space-x-2 font-medium">
//                                     <input
//                                         type="radio"
//                                         name="payment"
//                                         value="cod"
//                                         checked={paymentMethod === 'cod'}
//                                         onChange={() => setPaymentMethod('cod')}
//                                         className="text-blue-600"
//                                     />
//                                     <span>Cash on Delivery (COD)</span>
//                                 </label>
//                                 <p className="text-xs text-gray-500 mt-1 pl-5">Pay with cash when your order is delivered.</p>
//                             </div>

//                             <div
//                                 className={`p-3 rounded-md border cursor-pointer ${paymentMethod === 'card' ? 'border-blue-500 bg-blue-50' : 'border-gray-300'}`}
//                                 onClick={() => setPaymentMethod('card')}
//                             >
//                                 <label className="flex items-center space-x-2 font-medium">
//                                     <input
//                                         type="radio"
//                                         name="payment"
//                                         value="card"
//                                         checked={paymentMethod === 'card'}
//                                         onChange={() => setPaymentMethod('card')}
//                                         className="text-blue-600"
//                                     />
//                                     <span>Credit/Debit Card</span>
//                                 </label>
//                             </div>
//                         </div>

//                         {/* Card Details Conditional Inputs */}
//                         {paymentMethod === 'card' && (
//                             <div className="space-y-4 pt-2">
//                                 <input
//                                     type="text"
//                                     name="number"
//                                     onChange={handleCardChange}
//                                     className="block w-full p-2 border rounded-md shadow-sm"
//                                     placeholder="Card Number (4242 4242 4242 4242)"
//                                     required
//                                 />
//                                 <input
//                                     type="text"
//                                     name="cardholder"
//                                     onChange={handleCardChange}
//                                     className="block w-full p-2 border rounded-md shadow-sm"
//                                     placeholder="Cardholder Name"
//                                     required
//                                 />
//                                 <div className="flex gap-4">
//                                     <input
//                                         type="text"
//                                         name="expiry"
//                                         onChange={handleCardChange}
//                                         className="block w-1/2 p-2 border rounded-md shadow-sm"
//                                         placeholder="MM/YY"
//                                         required
//                                     />
//                                     <input
//                                         type="text"
//                                         name="cvv"
//                                         onChange={handleCardChange}
//                                         className="block w-1/2 p-2 border rounded-md shadow-sm"
//                                         placeholder="CVV"
//                                         required
//                                     />
//                                 </div>
//                             </div>
//                         )}

//                         <button
//                             type="submit"
//                             className="w-full bg-green-600 text-white py-3 rounded-md font-semibold hover:bg-green-700 transition mt-4"
//                         >
//                             Pay ₹{totalAmount.toFixed(2)}
//                         </button>
//                     </form>
//                 </div>
//             </div>
//         </section>
//     );
// };

// export default Payment;
// import React, { useState, useContext, useEffect } from "react";
// import { useLocation, useNavigate } from "react-router-dom";
// import { CartContext } from "../context/CartContext";
// import toast from "react-hot-toast";

// const Payment = () => {
//   const { cart, cartTotal, placeOrder } = useContext(CartContext);
//   const location = useLocation();
//   const navigate = useNavigate();

//   const address = location.state?.address;

//   const [paymentMethod, setPaymentMethod] = useState("cod");
//   const [cardDetails, setCardDetails] = useState({
//     number: "",
//     expiry: "",
//     cvv: "",
//     cardholder: "",
//   });

//   if (!cart) return null;

//   const price = cartTotal();
//   const shippingFee = 10;
//   const totalAmount = price + shippingFee;

//   useEffect(() => {
//     if (cart.length === 0) {
//       toast.error("Your cart is empty");
//       navigate("/cart");
//     }

//     if (!address) {
//       toast.error("Please confirm your address");
//       navigate("/address");
//     }
//   }, [cart, address, navigate]);

//   const handleCardChange = (e) =>
//     setCardDetails({ ...cardDetails, [e.target.name]: e.target.value });

//   const handlePayment = async (e) => {
//     e.preventDefault();

//     if (
//       paymentMethod === "card" &&
//       Object.values(cardDetails).some((v) => !v)
//     ) {
//       toast.error("Please fill all card details");
//       return;
//     }

//     try {
//       await placeOrder();
//       toast.success("Order placed successfully");
//       navigate("/my-orders");
//     } catch {
//       toast.error("Payment failed");
//     }
//   };

//   return (
//     <section className="max-padd-container py-12 bg-gray-50 min-h-screen">
//       <h2 className="text-2xl font-bold mb-8 text-center">Confirm & Pay</h2>

//       <div className="flex flex-col lg:flex-row gap-8 max-w-5xl mx-auto">
//         {/* ORDER SUMMARY */}
//         <div className="lg:w-1/2 space-y-6">
//           <div className="bg-white p-6 rounded-lg shadow">
//             <h3 className="text-lg font-semibold mb-2">Shipping Address</h3>
//             <p>{address.name}</p>
//             <p>{address.street}, {address.city}, {address.pincode}</p>
//           </div>

//           <div className="bg-white p-6 rounded-lg shadow">
//             <h3 className="text-lg font-semibold mb-4">
//               Order ({cart.length} items)
//             </h3>

//             <ul className="space-y-2">
//               {cart.map((item) => (
//                 <li key={item.id} className="flex justify-between">
//                   <span>
//                     {item.product.title} × {item.quantity}
//                   </span>
//                   <span>
//                     ₹
//                     {(item.product.offer_price ??
//                       item.product.price) * item.quantity}
//                   </span>
//                 </li>
//               ))}
//             </ul>

//             <div className="mt-4 border-t pt-4 space-y-1">
//               <p className="flex justify-between">
//                 <span>Subtotal</span>
//                 <span>₹{price}</span>
//               </p>
//               <p className="flex justify-between">
//                 <span>Shipping</span>
//                 <span>₹{shippingFee}</span>
//               </p>
//               <p className="flex justify-between font-bold text-lg">
//                 <span>Total</span>
//                 <span className="text-green-600">₹{totalAmount}</span>
//               </p>
//             </div>
//           </div>
//         </div>

//         {/* PAYMENT */}
//         <div className="lg:w-1/2">
//           <form onSubmit={handlePayment} className="bg-white p-6 rounded-lg shadow space-y-4">
//             <h3 className="text-lg font-semibold">Payment Method</h3>

//             <label className="flex gap-2 items-center">
//               <input
//                 type="radio"
//                 checked={paymentMethod === "cod"}
//                 onChange={() => setPaymentMethod("cod")}
//               />
//               Cash on Delivery
//             </label>

//             <label className="flex gap-2 items-center">
//               <input
//                 type="radio"
//                 checked={paymentMethod === "card"}
//                 onChange={() => setPaymentMethod("card")}
//               />
//               Card
//             </label>

//             {paymentMethod === "card" && (
//               <>
//                 <input name="number" onChange={handleCardChange} placeholder="Card Number" className="w-full border p-2 rounded" />
//                 <input name="cardholder" onChange={handleCardChange} placeholder="Card Holder" className="w-full border p-2 rounded" />
//                 <div className="flex gap-2">
//                   <input name="expiry" onChange={handleCardChange} placeholder="MM/YY" className="w-1/2 border p-2 rounded" />
//                   <input name="cvv" onChange={handleCardChange} placeholder="CVV" className="w-1/2 border p-2 rounded" />
//                 </div>
//               </>
//             )}

//             <button className="w-full bg-green-600 text-white py-3 rounded font-semibold">
//               Pay ₹{totalAmount}
//             </button>
//           </form>
//         </div>
//       </div>
//     </section>
//   );
// };

// export default Payment;

import React, { useState, useContext, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { CartContext } from "../context/CartContext";
import api from "../api/axios";
import toast from "react-hot-toast";
import {
  FaArrowLeft,
  FaCheck,
  FaPen,
  FaShieldHalved,
  FaTruckFast,
} from "react-icons/fa6";

const Payment = () => {
  const { cart, getCartTotal, fetchCart, loadingCart, cartLoaded } = useContext(CartContext);
  const location = useLocation();
  const navigate = useNavigate();
  const completingOrder = useRef(false);

  const [address, setAddress] = useState(() => {
    if (location.state?.address) return location.state.address;

    try {
      return JSON.parse(sessionStorage.getItem("bookly-checkout-address") || "null");
    } catch (error) {
      console.error("Unable to restore checkout address.", error);
      return null;
    }
  });

  const [paymentMethod, setPaymentMethod] = useState("cod");
  const [loading, setLoading] = useState(false);

  const price = getCartTotal();
  const shippingFee = price > 0 ? (price >= 499 ? 0 : 40) : 0;
  const totalAmount = price + shippingFee;

  useEffect(() => {
    if (!completingOrder.current && cartLoaded && !loadingCart && (!cart?.items || cart.items.length === 0)) {
      toast.error("Your cart is empty");
      navigate("/cart");
    }

    if (cartLoaded && !loadingCart && !address) {
      toast.error("Please provide a shipping address first");
      navigate("/address");
    }
  }, [cart, address, cartLoaded, loadingCart, navigate]);

  useEffect(() => {
    if (location.state?.address) {
      setAddress(location.state.address);
      sessionStorage.setItem("bookly-checkout-address", JSON.stringify(location.state.address));
    }
  }, [location.state]);

  if (!cartLoaded || loadingCart || !cart || !address) {
    return (
      <section className="flex min-h-screen items-center justify-center bg-slate-50/70">
        <div className="text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-blue-600 border-t-transparent" />
          <p className="mt-4 text-sm font-medium text-slate-500">Restoring your checkout...</p>
        </div>
      </section>
    );
  }

  const handlePayment = async (e) => {
    e.preventDefault();
    if (loading) return;

    setLoading(true);

    const addressPayload = {
      shipping_address: {
        full_name: address.name || "",
        phone: address.phone || "",
        address_line1: address.street || "",
        address_line2: [address.locality, address.landmark].filter(Boolean).join(", "),
        city: address.city || "",
        state: address.state || "",
        pincode: address.pincode || "",
      },
    };

    if (paymentMethod === "cod") {
      try {
        await api.post("orders/place-cod/", addressPayload);
        toast.success("Order placed successfully with Cash on Delivery!");
        completingOrder.current = true;
        await fetchCart();
        sessionStorage.removeItem("bookly-checkout-address");
        navigate("/my-orders", { replace: true });
      } catch (err) {
        toast.error(err.response?.data?.detail || err.response?.data?.error || "Order placement failed");
      } finally {
        setLoading(false);
      }
      return;
    }

    // Razorpay Flow
    try {
      const res = await api.post("orders/create-payment/", addressPayload);
      const data = res.data;

      const options = {
        key: data.key,
        amount: data.amount,
        currency: data.currency || "INR",
        name: "BookStore",
        description: "Book Purchase Payment",
        order_id: data.razorpay_order_id,

        handler: async function (response) {
          try {
            setLoading(true);
            await api.post("orders/verify-payment/", {
              db_order_id: data.db_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_signature: response.razorpay_signature,
            });

            toast.success("Payment verified! Order placed successfully.");
            completingOrder.current = true;
            await fetchCart();
            sessionStorage.removeItem("bookly-checkout-address");
            navigate("/my-orders", { replace: true });
          } catch (err) {
            toast.error(err.response?.data?.error || err.response?.data?.detail || "Payment verification failed!");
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
      toast.error(err.response?.data?.detail || err.response?.data?.error || "Failed to initialize payment");
      setLoading(false);
    }
  };

  return (
    <section className="min-h-screen bg-slate-50/70 py-8 sm:py-10">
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
                <button type="button" onClick={() => navigate("/address")} className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 hover:text-blue-800"><FaPen /> Change</button>
              </div>
              <div className="rounded-2xl border border-blue-100 bg-blue-50/50 p-4">
                <div className="mb-1 flex items-center gap-2"><span className="rounded-full bg-blue-600 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white">{address.addressType || "Delivery"}</span><span className="text-sm font-bold text-slate-900">{address.name}</span></div>
                {address.phone && <p className="text-xs text-slate-600">📞 {address.phone}</p>}
                <p className="mt-1 text-sm leading-6 text-slate-700">{address.street}, {address.locality ? `${address.locality}, ` : ""}{address.landmark ? `${address.landmark}, ` : ""}{address.city}, {address.state} - {address.pincode}</p>
              </div>
            </div>

            <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
              <h3 className="mb-4 text-lg font-extrabold text-slate-900">Order summary <span className="text-sm font-semibold text-slate-500">({cart.items?.length || 0} items)</span></h3>
              <ul className="max-h-60 space-y-3 overflow-y-auto">
                {cart.items?.map((item) => (
                  <li key={item.id} className="flex justify-between gap-4 text-sm">
                    <span className="text-slate-700">{item.product_title} <span className="text-slate-400">×{item.quantity}</span></span>
                    <span className="shrink-0 font-semibold text-slate-900">₹{((parseFloat(item.product_offer_price) || parseFloat(item.product_price)) * item.quantity).toFixed(2)}</span>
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
          <button type="button" onClick={() => navigate("/address")} className="mt-4 inline-flex items-center gap-2 text-xs font-bold text-slate-500 hover:text-blue-600"><FaArrowLeft /> Back to address</button>
          </div>
        </div>
      </div>
    </section>
  );
};

export default Payment;