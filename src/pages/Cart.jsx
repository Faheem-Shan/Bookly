import React, { useContext, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import { CartContext } from "../context/CartContext";
import { AuthContext } from "../context/AuthContext";
import CartTotal from "../components/CartTotal";
import { createBookSlug } from "../utils/slug";
import { getMediaUrl } from "../utils/media";
import {
  FaTrashCan,
  FaPlus,
  FaMinus,
  FaArrowRight,
  FaArrowLeft,
  FaShieldHalved,
  FaTruckFast,
  FaBagShopping
} from "react-icons/fa6";


const Cart = () => {
  const { cart, removeFromCart, updateQuantity, getCartTotal } = useContext(CartContext);
  const { user } = useContext(AuthContext);
  const navigate = useNavigate();


  useEffect(() => {
    if (!user) navigate("/login");
  }, [user, navigate]);

  if (!cart || !cart.items) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh]">
        <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
        <p className="mt-4 text-slate-500 font-medium text-sm">Loading your cart...</p>
      </div>
    );
  }

  const items = cart.items;
  const rawSubtotal = getCartTotal();
  const subtotal = rawSubtotal;
  const shippingFee = items.length > 0 ? (subtotal >= 499 ? 0 : 40) : 0;
  // const tax = subtotal * 0.02; // Tax hidden — book prices are GST-inclusive (Amazon/Flipkart style)
  const totalAmount = subtotal + shippingFee;

  // Calculate total savings from product discounts
  const totalProductSavings = items.reduce((sum, item) => {
    const isOfferActive = item.product_offer_price && Number(item.product_offer_price) > 0;
    if (isOfferActive) {
      const diff = Number(item.product_price) - Number(item.product_offer_price);
      return sum + diff * item.quantity;
    }
    return sum;
  }, 0);

  return (
    <div className="bg-slate-50/70 min-h-screen py-8 sm:py-10">
      <div className="max-padd-container">

        {/* CHECKOUT STEPPER HEADER */}
        <div className="mb-8">
          <div className="flex items-center justify-center gap-2 sm:gap-4 text-xs font-semibold text-slate-500 mb-4">
            <span className="flex items-center gap-1.5 text-blue-600 font-bold bg-blue-50 px-3 py-1 rounded-full border border-blue-200">
              <span className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center text-[10px]">1</span>
              Shopping Cart
            </span>
            <span className="text-slate-300">→</span>
            <span className="flex items-center gap-1.5 text-slate-400">
              <span className="w-5 h-5 rounded-full bg-slate-200 text-slate-600 flex items-center justify-center text-[10px]">2</span>
              Delivery Address
            </span>
            <span className="text-slate-300">→</span>
            <span className="flex items-center gap-1.5 text-slate-400">
              <span className="w-5 h-5 rounded-full bg-slate-200 text-slate-600 flex items-center justify-center text-[10px]">3</span>
              Payment
            </span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
                <span>Your Shopping Cart</span>
                <span className="text-xs bg-slate-900 text-white px-2.5 py-0.5 rounded-full font-bold">
                  {items.length} {items.length === 1 ? 'Item' : 'Items'}
                </span>
              </h1>
              <p className="text-xs text-slate-500 mt-1">
                Welcome back, <span className="font-semibold text-slate-800">{user?.username}</span>! Complete your purchase below.
              </p>
            </div>

            <Link
              to="/shop"
              className="inline-flex items-center gap-2 text-xs font-bold text-blue-600 hover:text-blue-700 hover:underline"
            >
              <FaArrowLeft className="text-[10px]" />
              Continue Shopping
            </Link>
          </div>
        </div>

        {/* MAIN CONTENT GRID */}
        {items.length === 0 ? (
          <div className="bg-white rounded-3xl border border-slate-200/80 p-12 text-center shadow-sm max-w-lg mx-auto my-12">
            <div className="w-20 h-20 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center mx-auto mb-4 text-3xl shadow-inner">
              <FaBagShopping />
            </div>
            <h3 className="text-xl font-bold text-slate-900 mb-2">Your Cart is Empty</h3>
            <p className="text-slate-500 text-sm mb-6 max-w-sm mx-auto">
              Looks like you haven't added any books to your cart yet. Explore our wide selection of bestsellers!
            </p>
            <Link
              to="/shop"
              className="inline-flex items-center gap-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs px-6 py-3 rounded-full transition-all shadow-md"
            >
              <span>Explore Bestselling Books</span>
              <FaArrowRight className="text-xs" />
            </Link>
          </div>
        ) : (
          <div className="flex flex-col lg:flex-row gap-8 items-start">

            {/* LEFT COLUMN: CART ITEMS */}
            <div className="lg:w-7/12 w-full space-y-4">

              {/* Savings Announcement Pill */}
              {totalProductSavings > 0 && (
                <div className="bg-emerald-50 border border-emerald-200/80 text-emerald-800 px-4 py-3 rounded-2xl flex items-center justify-between text-xs font-semibold shadow-xs">
                  <span className="flex items-center gap-2">
                    <span className="text-base">🎉</span> You are saving <strong className="font-bold">₹{totalProductSavings.toFixed(2)}</strong> on this order!
                  </span>
                  <span className="text-[10px] bg-emerald-200/60 text-emerald-900 px-2 py-0.5 rounded-full font-bold">
                    Best Deal Applied
                  </span>
                </div>
              )}

              {/* Items Card List */}
              <div className="space-y-3.5">
                {items.map((item) => {
                  const isOfferActive = item.product_offer_price && Number(item.product_offer_price) > 0;
                  const displayPrice = isOfferActive ? item.product_offer_price : item.product_price;
                  const itemTotal = Number(displayPrice) * item.quantity;
                  const productSlug = createBookSlug({ id: item.product, title: item.product_title });

                  return (
                    <div
                      key={item.id}
                      className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-xs hover:border-slate-300 transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 group"
                    >
                      <div className="flex items-center gap-4 flex-1">
                        <Link to={productSlug} className="shrink-0">
                          <img
                            src={getMediaUrl(item.product_image) || "https://via.placeholder.com/300x400?text=No+Cover"}
                            alt={item.product_title}
                            className="w-16 h-22 sm:w-20 sm:h-28 object-cover rounded-xl border border-slate-200 shadow-sm group-hover:scale-105 transition-transform duration-300"
                          />
                        </Link>

                        <div className="space-y-1">
                          <Link
                            to={productSlug}
                            className="font-bold text-slate-900 text-sm sm:text-base hover:text-blue-600 line-clamp-2 transition-colors"
                          >
                            {item.product_title}
                          </Link>

                          <div className="flex items-center gap-2">
                            <span className="text-base font-extrabold text-blue-600">
                              ₹{Number(displayPrice).toFixed(2)}
                            </span>
                            {isOfferActive && (
                              <span className="line-through text-xs text-slate-400 font-medium">
                                ₹{Number(item.product_price).toFixed(2)}
                              </span>
                            )}
                          </div>

                          <div className="pt-1 flex items-center gap-2 text-[11px] text-slate-500 font-medium">
                            <span className="inline-flex items-center gap-1 text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200/60 font-semibold">
                              In Stock • Fast Delivery
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Right Action Controls: Stepper & Remove */}
                      <div className="flex sm:flex-col items-center sm:items-end justify-between w-full sm:w-auto pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 gap-3 shrink-0">
                        {/* Quantity Stepper */}
                        <div className="flex items-center bg-slate-100/80 border border-slate-200 rounded-xl overflow-hidden p-0.5">
                          <button
                            onClick={() => updateQuantity(item.product, item.quantity - 1)}
                            className="w-7 h-7 flex items-center justify-center text-slate-700 hover:bg-white hover:text-slate-900 rounded-lg transition-all"
                            title="Decrease quantity"
                          >
                            <FaMinus className="text-[10px]" />
                          </button>

                          <span className="w-8 text-center text-xs font-bold text-slate-900">
                            {item.quantity}
                          </span>

                          <button
                            onClick={() => updateQuantity(item.product, item.quantity + 1)}
                            className="w-7 h-7 flex items-center justify-center text-slate-700 hover:bg-white hover:text-slate-900 rounded-lg transition-all"
                            title="Increase quantity"
                          >
                            <FaPlus className="text-[10px]" />
                          </button>
                        </div>

                        {/* Item Total & Delete Icon */}
                        <div className="flex items-center gap-3">
                          <span className="text-xs font-extrabold text-slate-900">
                            ₹{itemTotal.toFixed(2)}
                          </span>

                          <button
                            onClick={() => removeFromCart(item.product)}
                            className="w-7 h-7 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg flex items-center justify-center transition-all"
                            title="Remove item"
                          >
                            <FaTrashCan className="text-xs" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Bottom Nav Helper */}
              <div className="pt-2 flex justify-between items-center text-xs">
                <Link
                  to="/shop"
                  className="font-bold text-blue-600 hover:underline flex items-center gap-1.5"
                >
                  <FaArrowLeft className="text-[10px]" />
                  <span>Add more books from Shop</span>
                </Link>

                <span className="text-slate-400">
                  Subtotal items: <strong className="text-slate-700">{items.reduce((acc, i) => acc + i.quantity, 0)}</strong>
                </span>
              </div>
            </div>

            {/* RIGHT COLUMN: STICKY ORDER SUMMARY */}
            <div className="lg:w-5/12 w-full sticky top-24 space-y-4">

              <div className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-sm space-y-5">
                <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                  <h3 className="text-lg font-extrabold text-slate-900">Order Summary</h3>
                  <span className="text-xs font-bold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-full">
                    {items.length} {items.length === 1 ? 'Item' : 'Items'}
                  </span>
                </div>

                {/* Shipping Free Progress Bar */}
                {subtotal < 499 && items.length > 0 ? (
                  <div className="bg-amber-50 border border-amber-200/80 rounded-2xl p-3.5 text-xs text-amber-900 space-y-1.5">
                    <div className="flex justify-between font-semibold">
                      <span>Add ₹{(499 - subtotal).toFixed(2)} more for FREE Delivery! 🚚</span>
                    </div>
                    <div className="w-full bg-amber-200/60 rounded-full h-1.5 overflow-hidden">
                      <div
                        className="bg-amber-500 h-1.5 rounded-full transition-all duration-500"
                        style={{ width: `${Math.min(100, (subtotal / 499) * 100)}%` }}
                      ></div>
                    </div>
                  </div>
                ) : (
                  <div className="bg-emerald-50 border border-emerald-200/80 text-emerald-800 px-3.5 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-2">
                    <FaTruckFast className="text-emerald-600 text-sm shrink-0" />
                    <span>You've unlocked FREE Standard Delivery!</span>
                  </div>
                )}

                {/* Cart Total Breakdown */}
                <CartTotal
                  price={subtotal}
                  shipping={shippingFee}
                  total={totalAmount}
                  itemCount={items.reduce((acc, i) => acc + i.quantity, 0)}
                />

                {/* Coupon UI removed: the 10% "BOOK10" discount existed only in the
                    browser and was never applied by the backend, so customers were
                    shown a lower total than they were charged. Re-add once coupons
                    are validated server-side (see audit recommendation OPT-03). */}

                {/* Checkout CTA Button */}
                <button
                  onClick={() => navigate("/address")}
                  disabled={items.length === 0}
                  className="w-full bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-sm py-3.5 rounded-2xl flex items-center justify-center gap-3 shadow-lg hover:shadow-xl transition-all group disabled:bg-slate-300 disabled:shadow-none"
                >
                  <span>Proceed to Checkout</span>
                  <FaArrowRight className="text-xs transition-transform group-hover:translate-x-1" />
                </button>

                {/* Trust Badges */}
                <div className="pt-2 border-t border-slate-100 grid grid-cols-2 gap-2 text-[11px] text-slate-500 font-medium">
                  <div className="flex items-center gap-1.5">
                    <FaShieldHalved className="text-emerald-500 text-xs shrink-0" />
                    <span>256-Bit SSL Secure</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <FaTruckFast className="text-blue-500 text-xs shrink-0" />
                    <span>7-Day Easy Returns</span>
                  </div>
                </div>

              </div>

            </div>

          </div>
        )}

      </div>
    </div>
  );
};

export default Cart;