// import React, { useState, useContext, useEffect } from 'react';
// import { useParams, useNavigate } from 'react-router-dom';
// import { CartContext } from '../context/CartContext';
// import { AiFillStar } from 'react-icons/ai';
// import { IoCart } from 'react-icons/io5';
// import { AuthContext } from '../context/AuthContext'; 
// import toast from 'react-hot-toast'; // Good for user feedback

// const ProductDetails = () => {
//   const { id, category } = useParams();
//   const navigate = useNavigate();

//   const { books, addToCart } = useContext(CartContext);
//   const { user } = useContext(AuthContext); 

//   const [book, setBook] = useState(null);
//   const [quantity, setQuantity] = useState(1);

//   // --- 1. Fetch, Map, and Validate Book Data ---
//   useEffect(() => {
//     // 1. Find the book by matching ID and Category (case-insensitive)
//     const foundBookData = books.find(
//       (b) => b.id === id && b.category.toLowerCase() === category.toLowerCase()
//     );

//     if (foundBookData) {
//       // 2. Map the data.jsx keys (title, author) to the component's keys (name, writer)
//       const mappedBook = {
//         ...foundBookData,
//         name: foundBookData.title,
//         writer: foundBookData.author,
//       };
//       setBook(mappedBook);
//     } else {
//       setBook(null);
//     }

//     window.scrollTo(0, 0);
//   }, [id, category, books]);

//   // --- 2. Handlers ---
//   const handleAddToCart = () => {
//     if (!book || !book.instock) return;
//     addToCart({ ...book, quantity });
//     toast.success(`${book.name} (x${quantity}) added to cart!`);
//   };

//   // const handleBuyNow = () => {
//   //   // Add to cart first, then immediately go to checkout
//   //   handleAddToCart();
//   //   navigate('/cart');
//   // };

//     const handleBuyNow = () => {
//     if (!user) {
//       navigate("/login");
//       return;  
//     }

//     addToCart({ ...book, quantity });
//     navigate("/cart");
//   };


//   // --- 3. Loading/Error State ---
//   if (!book) {
//     if (books.length > 0) {
//       return <div className="max-padd-container py-12 text-center text-red-500">Book not found. Please check the URL.</div>;
//     }
//     return <div className="max-padd-container py-12 text-center text-gray-600">Loading book data...</div>;
//   }

//   // --- 4. Simple Placeholder Data for Reviews/Author ---
//   const reviews = [
//     { user: 'Reader A', comment: 'A masterpiece! Couldn\'t put it down.' },
//     { user: 'Bookworm B', comment: 'Great plot and characters. Highly recommended.' },
//   ];

//   const authorDetails = {
//     name: book.writer || 'Unknown Author',
//     bio: 'An acclaimed author known for blending narrative depth with emotional storytelling.',
//   };

//   const isAvailable = book.instock;

//   return (
//     <section className="max-padd-container py-12 bg-gray-50">

//       {/* The main 4-column grid layout for desktop */}
//       <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">

//         {/* -------------------- Column 1: Image & Title -------------------- */}
//         <div className="lg:col-span-1">
//           <img
//             src={book.image}
//             alt={book.name}
//             className="w-full h-auto object-contain rounded-lg shadow-xl border border-gray-200"
//           />
//           <div className="mt-4 text-center">
//             <h2 className="text-xl font-bold">{book.name}</h2>
//             <p className="text-gray-700">by {book.writer || 'N/A'}</p>
//           </div>
//         </div>

//         {/* -------------------- Column 2: Details & Reviews -------------------- */}
//         <div className="lg:col-span-2 space-y-6">

//           {/* Author Metadata Box */}
//           <div className="bg-white p-4 rounded-lg shadow-md border-l-4 border-blue-500">
//             <h3 className="text-lg font-semibold mb-2">About the Author</h3>
//             <p className="text-gray-700">Name: <span className="font-medium">{authorDetails.name}</span></p>
//             <p className="text-gray-700">Pub. Date: <span className="font-medium">{book.date}</span></p>
//             <p className="text-sm text-gray-500 mt-2 line-clamp-2">{authorDetails.bio}</p>
//           </div>

//           {/* Book Description */}
//           <div>
//             <h3 className="text-2xl font-bold mb-3">Book Summary</h3>
//             <p className="text-gray-700 leading-relaxed">{book.description}</p>
//           </div>

//           {/* Simple Reviews Section */}
//           <div>
//             <h3 className="text-xl font-bold mb-3">Customer Reviews</h3>
//             <div className="flex items-center mb-2">
//               {/* Static 4.0 Star Rating */}
//               {Array(5).fill(0).map((_, i) => (
//                 <AiFillStar key={i} className={i < 4 ? "text-yellow-400" : "text-gray-300"} />
//               ))}
//               <span className="ml-2 text-gray-600 font-medium">4.0 out of 5 (2 reviews)</span>
//             </div>
//             <div className="space-y-3">
//               {reviews.map((review, index) => (
//                 <div key={index} className="border-t pt-2">
//                   <p className="font-semibold text-sm">{review.user}</p>
//                   <p className="text-sm text-gray-600 italic">"{review.comment}"</p>
//                 </div>
//               ))}
//             </div>
//           </div>
//         </div>

//         {/* -------------------- Column 3: The Sticky Buy Box -------------------- */}
//         <div className="lg:col-span-1">
//           <div className="bg-white p-5 rounded-lg shadow-xl border border-gray-300 space-y-4 sticky top-4">
//             <p className="text-3xl font-bold text-red-600">
//               <span className='text-xl'>₹</span>{book.offerPrice.toFixed(2)}
//               {/* Show discounted price if different from regular price */}
//               {book.price && book.offerPrice !== book.price && (
//                 <span className="text-sm text-gray-500 line-through ml-2">₹{book.price.toFixed(2)}</span>
//               )}
//             </p>
//             {/* Stock Status Indicator */}
//             <p className={`text-sm font-semibold ${isAvailable ? 'text-green-600' : 'text-red-600'}`}>
//               {isAvailable ? 'In Stock. Ready to Ship.' : 'Out of Stock.'}
//             </p>

//             {/* Quantity Selector */}
//             <div className="flex items-center gap-3">
//               <label className="text-base font-medium">Quantity:</label>
//               <input
//                 type="number"
//                 min="1"
//                 value={quantity}
//                 onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value) || 1))}
//                 className="w-16 p-1 text-center border rounded-md"
//                 disabled={!isAvailable}
//               />
//             </div>

//             {/* Add to Cart Button */}
//             <button
//               onClick={handleAddToCart}
//               className="w-full flex items-center justify-center bg-blue-500 text-white py-2 rounded-full font-semibold hover:bg-blue-600 transition shadow-md"
//               disabled={!isAvailable}
//             >
//               <IoCart className="mr-2 text-xl" /> Add to Cart
//             </button>

//             {/* Buy Now Button */}
//             <button
//               onClick={handleBuyNow}
//               className="w-full bg-orange-500 text-white py-2 rounded-full font-semibold hover:bg-orange-600 transition shadow-md"
//               disabled={!isAvailable}
//             >
//               Buy Now
//             </button>

//             <p className="text-xs text-gray-500 text-center pt-2">
//               Fast Delivery by Bookly.
//             </p>
//           </div>
//         </div>
//       </div>
//     </section>
//   );
// };

// export default ProductDetails;

import React, { useEffect, useState, useContext } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import api from "../api/axios";
import { IoCart } from "react-icons/io5";
import { AiFillStar } from "react-icons/ai";
import { FaUserCircle, FaShieldAlt, FaTruck, FaArrowLeft, FaHeart } from "react-icons/fa";
import toast from "react-hot-toast";
import { AuthContext } from "../context/AuthContext";
import { CartContext } from "../context/CartContext";
import { getMediaUrl } from "../utils/media";

const ProductDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  const { user } = useContext(AuthContext);
  const { addToCart, addToWishlist } = useContext(CartContext);

  const [book, setBook] = useState(null);
  const [loading, setLoading] = useState(true);
  const [quantity, setQuantity] = useState(1);


  // Parse numeric ID from URL slug (e.g., "godan-10" -> "10", or "10" -> "10")
  const numericId = id ? (id.includes("-") ? id.split("-").pop() : id) : id;

  // ---------------- FETCH PRODUCT ----------------
  useEffect(() => {
    const fetchProduct = async () => {
      try {
        setLoading(true);
        const res = await api.get(`products/${numericId}/`);
        setBook(res.data);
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

  const isAdmin = user && (user.role === "admin" || user.is_staff || user.is_superuser);

  const handleAddToCart = () => {
    if (isAdmin) {
      toast("Admin accounts cannot buy products.", { icon: "ℹ️" });
      return;
    }
    if (!user) {
      toast.error("Please login first");
      navigate("/login");
      return;
    }
    addToCart(book.id, quantity);
  };

  const handleBuyNow = async () => {
    if (isAdmin) {
      toast("Admin accounts cannot buy products.", { icon: "ℹ️" });
      return;
    }
    if (!user) {
      toast.error("Please login first");
      navigate("/login");
      return;
    }
    const added = await addToCart(book.id, quantity);
    if (added) navigate("/cart");
  };

  const handleWishlist = () => {
    if (isAdmin) {
      toast("Wishlist is disabled for Admin accounts.", { icon: "ℹ️" });
      return;
    }
    if (!user) {
      toast.error("Please login first");
      navigate("/login");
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
          onClick={() => navigate('/shop')}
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
            onClick={() => navigate('/shop')}
            className="inline-flex items-center gap-2 text-xs font-bold text-slate-500 hover:text-blue-600 transition"
          >
            <FaArrowLeft className="text-[10px]" />
            <span>Back to Shop</span>
          </button>
        </div>

        {/* Responsive Grid Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">

          {/* ---------------- COLUMN 1 (4 cols): BOOK COVER DISPLAY ---------------- */}
          <div className="lg:col-span-4 bg-white p-6 sm:p-8 rounded-3xl border border-slate-100 shadow-sm flex flex-col items-center">
            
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
              <span className="px-3 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-blue-50 text-blue-700 border border-blue-100">
                {book.category_name || book.category || "Literature"}
              </span>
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
          <div className="lg:col-span-5 space-y-6">
            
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
                  <p className="text-xs text-slate-600 italic pt-1">"A captivating read! The pacing and character development kept me engaged throughout."</p>
                </div>

                <div className="p-3.5 bg-slate-50/70 rounded-2xl border border-slate-100 space-y-1">
                  <div className="flex items-center gap-2">
                    <FaUserCircle className="text-slate-400 text-sm" />
                    <span className="text-xs font-bold text-slate-800">Vikram K.</span>
                    <span className="text-[10px] text-emerald-600 font-bold bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100">Verified Reader</span>
                  </div>
                  <p className="text-xs text-slate-600 italic pt-1">"Excellent paper quality and fast shipping from Bookly. Highly recommended!"</p>
                </div>
              </div>
            </div>

          </div>

          {/* ---------------- COLUMN 3 (3 cols): STICKY PURCHASE BOX ---------------- */}
          <div className="lg:col-span-3">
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
                    onClick={() => navigate("/admin/products")}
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
                          ? "bg-amber-600 hover:bg-amber-700 text-white active:scale-95"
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