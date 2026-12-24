"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { getBook } from "@/services/book.service";
import { IoCart } from "react-icons/io5";
import { AiFillStar } from "react-icons/ai";
import { FaUserCircle, FaShieldAlt, FaTruck, FaArrowLeft, FaHeart } from "react-icons/fa";
import toast from "react-hot-toast";
import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";
import { getMediaUrl } from "@/utils/media";
import type { Book } from "@/types";

const ProductDetails = () => {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();

  const { user } = useAuth();
  const { addToCart, addToWishlist } = useCart();

  const [book, setBook] = useState<Book | null>(null);
  const [loading, setLoading] = useState(true);
  const [quantity, setQuantity] = useState(1);


  // Parse numeric ID from URL slug (e.g., "godan-10" -> "10", or "10" -> "10")
  const numericId = id.includes("-") ? (id.split("-").pop() ?? id) : id;

  // ---------------- FETCH PRODUCT ----------------
  useEffect(() => {
    const fetchProduct = async () => {
      try {
        setLoading(true);
        const data = await getBook(numericId);
        setBook(data);
      } catch (err) {
        console.error("Failed to load product", err);
        setBook(null);
      } finally {
        setLoading(false);
      }
    };

    fetchProduct();
    window.scrollTo(0, 0);
  }, [numericId]);

  const isAdmin = user?.role === "admin";

  const handleAddToCart = () => {
    if (!book) return;
    if (isAdmin) {
      toast("Admin accounts cannot buy products.", { icon: "ℹ️" });
      return;
    }
    if (!user) {
      toast.error("Please login first");
      router.push("/login");
      return;
    }
    addToCart(book.id, quantity);
  };

  const handleBuyNow = async () => {
    if (!book) return;
    if (isAdmin) {
      toast("Admin accounts cannot buy products.", { icon: "ℹ️" });
      return;
    }
    if (!user) {
      toast.error("Please login first");
      router.push("/login");
      return;
    }
    const added = await addToCart(book.id, quantity);
    if (added) router.push("/cart");
  };

  const handleWishlist = () => {
    if (!book) return;
    if (isAdmin) {
      toast("Wishlist is disabled for Admin accounts.", { icon: "ℹ️" });
      return;
    }
    if (!user) {
      toast.error("Please login first");
      router.push("/login");
      return;
    }
    addToWishlist(book.id);
  };

  // ---------------- STATES ----------------
  if (loading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 text-slate-400 text-xs font-medium">
        <div className="w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
        <p>Loading book details...</p>
      </div>
    );
  }

  if (!book) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 text-center py-20">
        <p className="text-slate-800 text-lg font-bold">Book Not Found</p>
        <p className="text-slate-500 text-xs">The requested book page does not exist or has been removed.</p>
        <button
          onClick={() => router.push('/shop')}
          className="mt-2 px-5 py-2.5 bg-slate-900 text-white text-xs font-bold rounded-xl shadow-sm hover:bg-slate-800 transition"
        >
          Back to Shop Catalog
        </button>
      </div>
    );
  }

  const price = book.offer_price ?? book.price;
  const hasOffer = book.offer_price && Number(book.offer_price) < Number(book.price);
  const discountPct = hasOffer
    ? Math.round(((Number(book.price) - Number(book.offer_price)) / Number(book.price)) * 100)
    : 0;

  const isAvailable = typeof book.stock === 'number' ? book.stock > 0 : book.stock === true;

  // ---------------- UI ----------------
  return (
    <div className="min-h-screen bg-slate-50/60 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-6">

        {/* Back Link */}
        <div>
          <button
            onClick={() => router.push('/shop')}
            className="inline-flex items-center gap-2 text-xs font-bold text-slate-500 hover:text-blue-600 transition"
          >
            <FaArrowLeft className="text-[10px]" />
            <span>Back to Shop</span>
          </button>
        </div>

        {/* Responsive Grid Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">

          {/* ---------------- COLUMN 1 (4 cols): BOOK COVER DISPLAY ---------------- */}
          <div className="order-1 lg:col-span-4 bg-white p-6 sm:p-8 rounded-3xl border border-slate-100 shadow-sm flex flex-col items-center">
            
            {/* 3D Book Cover Frame */}
            <div className="relative w-full max-w-[240px] sm:max-w-[280px] aspect-[2/3] rounded-2xl overflow-hidden shadow-2xl shadow-slate-400/30 ring-1 ring-black/5 bg-slate-100 flex items-center justify-center">
              {discountPct > 0 && (
                <span className="absolute top-3 left-3 z-10 bg-indigo-600 text-white text-[11px] font-extrabold px-2.5 py-1 rounded-full shadow-md">
                  -{discountPct}% OFF
                </span>
              )}
              <img
                src={getMediaUrl(book.image) || "https://via.placeholder.com/300x400?text=No+Cover"}
                alt={book.title}
                className="w-full h-full object-contain p-2 transition-transform duration-300 hover:scale-105"
              />
            </div>

            {/* Quick Metadata under cover */}
            <div className="mt-6 text-center space-y-1">
              <div className="flex flex-wrap justify-center gap-2">
                <span className="px-3 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-blue-50 text-blue-700 border border-blue-100">
                  {book.category_name || book.category || "Literature"}
                </span>
                {book.language && (
                  <span className="px-3 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-slate-100 text-slate-700 border border-slate-200">
                    {book.language}
                  </span>
                )}
              </div>
              <h1 className="text-xl font-bold text-slate-900 pt-2">{book.title}</h1>
              {book.author && (
                <p className="text-xs text-slate-500 font-medium">by <span className="text-slate-800 font-semibold">{book.author}</span></p>
              )}
            </div>

            {/* Wishlist Shortcut */}
            {!isAdmin && (
              <button
                onClick={handleWishlist}
                className="mt-5 w-full py-2.5 px-4 rounded-xl border border-slate-200 text-slate-600 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 text-xs font-semibold transition flex items-center justify-center gap-2"
              >
                <FaHeart className="text-xs text-rose-500" />
                <span>Save to Wishlist</span>
              </button>
            )}
          </div>

          {/* ---------------- COLUMN 2 (5 cols): SUMMARY & REVIEWS ---------------- */}
          <div className="order-3 lg:order-2 lg:col-span-5 space-y-6">
            
            {/* Summary Card */}
            <div className="bg-white p-6 sm:p-8 rounded-3xl border border-slate-100 shadow-sm space-y-3">
              <h2 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3">
                Book Summary
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed text-justify pt-1">
                {book.description || "No description available for this book title."}
              </p>
            </div>

            {/* Customer Reviews Card */}
            <div className="bg-white p-6 sm:p-8 rounded-3xl border border-slate-100 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-base font-bold text-slate-900">
                  Reader Reviews
                </h3>
                <div className="flex items-center gap-1.5">
                  <div className="flex text-amber-400 text-xs">
                    {[...Array(5)].map((_, i) => (
                      <AiFillStar key={i} className={i < 4 ? "text-amber-400" : "text-slate-200"} />
                    ))}
                  </div>
                  <span className="text-xs font-bold text-slate-700">4.5 / 5</span>
                </div>
              </div>

              {/* Review Items */}
              <div className="space-y-3">
                <div className="p-3.5 bg-slate-50/70 rounded-2xl border border-slate-100 space-y-1">
                  <div className="flex items-center gap-2">
                    <FaUserCircle className="text-slate-400 text-sm" />
                    <span className="text-xs font-bold text-slate-800">Ananya Nair</span>
                    <span className="text-[10px] text-emerald-600 font-bold bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100">Verified Reader</span>
                  </div>
                  <p className="text-xs text-slate-600 italic pt-1">&quot;A captivating read! The pacing and character development kept me engaged throughout.&quot;</p>
                </div>

                <div className="p-3.5 bg-slate-50/70 rounded-2xl border border-slate-100 space-y-1">
                  <div className="flex items-center gap-2">
                    <FaUserCircle className="text-slate-400 text-sm" />
                    <span className="text-xs font-bold text-slate-800">Vikram K.</span>
                    <span className="text-[10px] text-emerald-600 font-bold bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100">Verified Reader</span>
                  </div>
                  <p className="text-xs text-slate-600 italic pt-1">&quot;Excellent paper quality and fast shipping from Bookly. Highly recommended!&quot;</p>
                </div>
              </div>
            </div>

          </div>

          {/* ---------------- COLUMN 3 (3 cols): STICKY PURCHASE BOX ---------------- */}
          {/* On phones the price box comes right after the cover and title (BS-024) */}
          <div className="order-2 lg:order-3 lg:col-span-3">
            <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm space-y-5 sticky top-24">
              
              {/* PRICE DISPLAY */}
              <div className="space-y-1">
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                  Special Offer Price
                </p>
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl sm:text-3xl font-extrabold text-slate-900">
                    ₹{Number(price).toFixed(2)}
                  </span>
                  {hasOffer && (
                    <span className="text-xs text-slate-400 line-through font-medium">
                      ₹{Number(book.price).toFixed(2)}
                    </span>
                  )}
                </div>
              </div>

              {/* STOCK STATUS BADGE */}
              <div className="pt-1">
                <span
                  className={`text-xs font-bold px-3 py-1 rounded-full inline-flex items-center gap-1.5 ${
                    isAvailable
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-100"
                      : "bg-rose-50 text-rose-700 border border-rose-100"
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${isAvailable ? "bg-emerald-500 animate-pulse" : "bg-rose-500"}`}></span>
                  <span>
                    {typeof book.stock === 'number'
                      ? (book.stock > 0 ? `In Stock (${book.stock} left)` : "Out of Stock")
                      : (isAvailable ? "In Stock Ready to Ship" : "Currently Unavailable")}
                  </span>
                </span>
              </div>

              {/* ADMIN MODE BANNER VS CUSTOMER ACTIONS */}
              {isAdmin ? (
                <div className="space-y-3 pt-3 border-t border-slate-100">
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-2xl text-xs text-slate-700">
                    <p className="font-bold text-slate-900">⚡ Store Manager View</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">Purchasing is disabled for admin accounts. Manage inventory in the Admin Dashboard.</p>
                  </div>

                  <button
                    onClick={() => router.push("/admin/products")}
                    className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl shadow-sm transition flex items-center justify-center gap-2"
                  >
                    <span>Manage in Admin Catalog ➔</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-4 pt-3 border-t border-slate-100">
                  
                  {/* QUANTITY COUNTER */}
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-700">Quantity</label>
                    <div className="flex items-center border border-slate-200 rounded-xl overflow-hidden bg-slate-50">
                      <button
                        onClick={() => setQuantity(Math.max(1, quantity - 1))}
                        disabled={!isAvailable || quantity <= 1}
                        className="px-3 py-1 text-slate-600 hover:bg-slate-200 text-xs font-bold transition disabled:opacity-40"
                      >
                        -
                      </button>
                      <span className="px-3 py-1 text-xs font-extrabold text-slate-900 bg-white">
                        {quantity}
                      </span>
                      <button
                        onClick={() => setQuantity(quantity + 1)}
                        disabled={!isAvailable}
                        className="px-3 py-1 text-slate-600 hover:bg-slate-200 text-xs font-bold transition disabled:opacity-40"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  {/* ACTION BUTTONS */}
                  <div className="space-y-2.5 pt-1">
                    <button
                      disabled={!isAvailable}
                      onClick={handleAddToCart}
                      className={`w-full py-3 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all shadow-sm ${
                        isAvailable
                          ? "bg-slate-900 hover:bg-slate-800 text-white active:scale-95"
                          : "bg-slate-200 text-slate-400 cursor-not-allowed"
                      }`}
                    >
                      <IoCart className="text-sm" />
                      <span>Add to Cart</span>
                    </button>

                    <button
                      disabled={!isAvailable}
                      onClick={handleBuyNow}
                      className={`w-full py-3 rounded-xl font-bold text-xs transition-all shadow-sm ${
                        isAvailable
                          ? "bg-blue-600 hover:bg-blue-700 text-white active:scale-95"
                          : "bg-slate-100 text-slate-400 cursor-not-allowed"
                      }`}
                    >
                      Buy Now
                    </button>
                  </div>

                  {/* Trust Badges */}
                  <div className="pt-2 space-y-1.5 text-[10px] text-slate-400 font-medium">
                    <p className="flex items-center gap-1.5">
                      <FaShieldAlt className="text-emerald-500 text-xs" />
                      <span>100% Secure Checkout Guaranteed</span>
                    </p>
                    <p className="flex items-center gap-1.5">
                      <FaTruck className="text-blue-500 text-xs" />
                      <span>Fast Delivery across India</span>
                    </p>
                  </div>

                </div>
              )}

            </div>
          </div>

        </div>

      </div>
    </div>
  );
};

export default ProductDetails;