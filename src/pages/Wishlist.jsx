import React, { useContext } from "react";
import { Link } from "react-router-dom";
import { CartContext } from "../context/CartContext";
import { AuthContext } from "../context/AuthContext";
import { TbShoppingBagPlus } from "react-icons/tb";
import { HiOutlineTrash, HiOutlineHeart } from "react-icons/hi";

import { createBookSlug } from "../utils/slug";
import { getMediaUrl } from "../utils/media";


const Wishlist = () => {
  const { wishlist, removeFromWishlist, addToCart } = useContext(CartContext);
  const { user } = useContext(AuthContext);

  // Guard: not logged in
  if (!user) {
    return (
      <div className="min-h-[70vh] bg-slate-50/60 flex items-center justify-center px-4">
        <div className="text-center bg-white p-8 rounded-3xl border border-slate-100 shadow-sm max-w-sm w-full space-y-3">
          <div className="text-4xl">🔒</div>
          <h2 className="text-lg font-bold text-slate-900">Login Required</h2>
          <p className="text-slate-500 text-xs">Please login to view your saved wishlist items.</p>
          <Link
            to="/login"
            className="inline-block w-full bg-slate-900 text-white py-2.5 rounded-xl font-bold text-xs hover:bg-slate-800 transition shadow-sm"
          >
            Login Now
          </Link>
        </div>
      </div>
    );
  }

  const handleMoveToCart = async (item) => {
    // Only drop it from the wishlist if it actually made it into the cart
    const added = await addToCart(item.id, 1);
    if (added) await removeFromWishlist(item.id);
  };

  const getImageUrl = getMediaUrl;

  return (
    <div className="min-h-[75vh] bg-slate-50/60 py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto space-y-6">

        {/* Page Header */}
        <div className="text-center space-y-1">
          <span className="text-[11px] font-extrabold tracking-widest text-rose-600 uppercase">
            Saved Literature
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
            My Wishlist{user?.username ? `, ${user.username}` : ""}
          </h1>
          <p className="text-slate-400 text-xs font-medium">
            {wishlist.length === 0
              ? "Your wishlist is empty"
              : `${wishlist.length} book${wishlist.length > 1 ? "s" : ""} saved for later`}
          </p>
        </div>

        {/* Empty State */}
        {wishlist.length === 0 ? (
          <div className="bg-white rounded-3xl shadow-sm border border-slate-100 py-16 text-center px-6 space-y-3 max-w-md mx-auto">
            <div className="text-5xl">📚</div>
            <h3 className="text-base font-bold text-slate-900">No Saved Books Yet</h3>
            <p className="text-slate-500 text-xs">
              Explore our bookstore catalog and tap the heart icon on any book to save it here.
            </p>
            <div className="pt-2">
              <Link
                to="/shop"
                className="inline-block bg-slate-900 hover:bg-slate-800 text-white px-6 py-2.5 rounded-xl font-bold text-xs transition active:scale-95 shadow-sm"
              >
                Explore Shop Catalog
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {wishlist.map((item) => {
              const displayPrice =
                item.offer_price && Number(item.offer_price) > 0
                  ? Number(item.offer_price)
                  : Number(item.price);
              const hasDiscount =
                item.offer_price && Number(item.offer_price) > 0 && Number(item.price) > Number(item.offer_price);
              const imgUrl = getImageUrl(item.image);
              const isOutOfStock = !item.stock || item.stock <= 0;
              const productSlug = createBookSlug(item);

              return (
                <div
                  key={item.id}
                  className="bg-white rounded-2xl border border-slate-100 shadow-sm hover:shadow-md transition-all overflow-hidden flex items-stretch"
                >
                  {/* Book Cover */}
                  <Link
                    to={productSlug}
                    className="flex-shrink-0 w-24 sm:w-32 bg-slate-50 flex items-center justify-center relative p-2"
                  >
                    {imgUrl ? (
                      <img
                        src={imgUrl}
                        alt={item.title}
                        className="w-full h-full object-contain rounded-lg"
                        onError={(e) => {
                          e.target.onerror = null;
                          e.target.style.display = "none";
                          if (e.target.nextSibling) e.target.nextSibling.style.display = "flex";
                        }}
                      />
                    ) : null}
                    <div
                      className="w-full h-full flex items-center justify-center text-3xl"
                      style={{ display: imgUrl ? "none" : "flex" }}
                    >
                      📖
                    </div>
                    {isOutOfStock && (
                      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center rounded-lg">
                        <span className="bg-rose-600 text-white text-[9px] font-bold px-2 py-0.5 rounded-md uppercase tracking-widest">
                          Out of Stock
                        </span>
                      </div>
                    )}
                  </Link>

                  {/* Book Info */}
                  <div className="flex-1 p-4 flex flex-col justify-between min-w-0">
                    <div>
                      <Link to={productSlug}>
                        <h3 className="font-bold text-slate-900 text-sm sm:text-base hover:text-blue-600 transition-colors line-clamp-2 leading-snug">
                          {item.title}
                        </h3>
                      </Link>
                      {item.author && (
                        <p className="text-xs text-slate-400 mt-0.5 italic">by {item.author}</p>
                      )}
                      {item.category_name && (
                        <span className="inline-block mt-1.5 text-[10px] font-extrabold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-100 uppercase tracking-wider">
                          {item.category_name}
                        </span>
                      )}
                    </div>

                    {/* Price + Stock */}
                    <div className="mt-3 flex items-end justify-between gap-2 flex-wrap">
                      <div className="flex items-baseline gap-2">
                        <span className="text-lg font-extrabold text-blue-600">
                          ₹{displayPrice.toFixed(2)}
                        </span>
                        {hasDiscount && (
                          <span className="text-xs text-slate-400 line-through">
                            ₹{Number(item.price).toFixed(2)}
                          </span>
                        )}
                        {hasDiscount && (
                          <span className="text-[10px] font-extrabold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full border border-indigo-100">
                            {Math.round(((Number(item.price) - Number(item.offer_price)) / Number(item.price)) * 100)}% OFF
                          </span>
                        )}
                      </div>

                      <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                        isOutOfStock
                          ? "text-rose-700 bg-rose-50 border border-rose-100"
                          : "text-emerald-700 bg-emerald-50 border border-emerald-100"
                      }`}>
                        {isOutOfStock ? "Out of Stock" : `${item.stock} in stock`}
                      </span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-col gap-2 p-3 justify-center items-center border-l border-slate-100 bg-slate-50/40 min-w-[100px]">
                    {/* Move to Cart */}
                    <button
                      disabled={isOutOfStock}
                      onClick={() => handleMoveToCart(item)}
                      title="Move to Cart"
                      className={`w-full flex flex-col items-center gap-1 py-2 px-2 rounded-xl text-[10px] font-bold transition-all shadow-sm ${
                        isOutOfStock
                          ? "text-slate-300 bg-slate-100 cursor-not-allowed"
                          : "text-blue-600 bg-white hover:bg-blue-600 hover:text-white border border-blue-100 active:scale-95"
                      }`}
                    >
                      <TbShoppingBagPlus size={18} />
                      <span>Move to Cart</span>
                    </button>

                    {/* Remove */}
                    <button
                      onClick={() => removeFromWishlist(item.id)}
                      title="Remove from Wishlist"
                      className="w-full flex flex-col items-center gap-1 py-2 px-2 rounded-xl text-[10px] font-bold text-rose-600 bg-white hover:bg-rose-600 hover:text-white border border-rose-100 active:scale-95 transition-all"
                    >
                      <HiOutlineTrash size={18} />
                      <span>Remove</span>
                    </button>
                  </div>
                </div>
              );
            })}

            {/* Bottom CTA */}
            <div className="text-center pt-6">
              <Link
                to="/shop"
                className="inline-flex items-center gap-2 bg-slate-900 hover:bg-slate-800 text-white px-5 py-2.5 rounded-xl font-bold text-xs shadow-sm transition active:scale-95"
              >
                <span>← Continue Shopping</span>
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Wishlist;
