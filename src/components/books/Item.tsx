"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { TbShoppingBagPlus } from "react-icons/tb";
import { FaRegHeart } from "react-icons/fa";
import { HiOutlinePencilAlt } from "react-icons/hi";
import toast from "react-hot-toast";

import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";
import { createBookSlug } from "@/utils/slug";
import { getMediaUrl } from "@/utils/media";
import type { Book } from "@/types";

interface ItemProps {
  book: Book;
  // Passed by the home page and hero slider; the card looks the same either way
  fromHero?: boolean;
}

const Item = ({ book }: ItemProps) => {
  const { user } = useAuth();
  const { addToCart, addToWishlist } = useCart();
  const router = useRouter();

  const isOutOfStock = !book.stock || book.stock <= 0;
  const isAdmin = user?.role === "admin";

  const handleAddToCart = () => {
    if (isAdmin) {
      toast("Admin accounts cannot buy products.", { icon: "ℹ️" });
      return;
    }
    if (isOutOfStock) return;
    if (!user) {
      toast.error("Please login first");
      router.push("/login");
      return;
    }
    addToCart(book.id, 1);
  };

  const handleWishlist = () => {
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

  const detailPath = createBookSlug(book);

  const hasOffer = book.offer_price && Number(book.offer_price) < Number(book.price);
  const discountPct = hasOffer
    ? Math.round(((Number(book.price) - Number(book.offer_price)) / Number(book.price)) * 100)
    : 0;

  return (
    <div
      className={`group relative overflow-hidden p-4 bg-white rounded-2xl h-full flex flex-col transition-all duration-300 border border-slate-100/90 shadow-sm ${
        isOutOfStock
          ? "opacity-85 grayscale-[15%]"
          : "hover:shadow-xl hover:-translate-y-1 hover:border-blue-100"
      }`}
    >
      {/* IMAGE CONTAINER */}
      <Link href={detailPath} className="relative block overflow-hidden rounded-xl bg-slate-50/70 p-3 mb-3">
        {/* Discount Badge */}
        {discountPct > 0 && !isOutOfStock && (
          <span className="absolute top-2.5 left-2.5 z-10 bg-indigo-600 text-white text-[10px] font-extrabold px-2 py-0.5 rounded-full shadow-md">
            -{discountPct}% OFF
          </span>
        )}

        <img
          src={
            getMediaUrl(book.image) || "https://via.placeholder.com/300x400?text=No+Cover"
          }
          onError={(e) => {
            const img = e.currentTarget;
            img.onerror = null;
            img.src = "https://via.placeholder.com/300x400?text=No+Cover";
          }}
          alt={book.title}
          className={`w-full h-56 sm:h-60 object-contain rounded-lg transition-transform duration-300 ${
            isOutOfStock ? "blur-[1px]" : "group-hover:scale-105"
          }`}
        />

        {isOutOfStock && (
          <div className="keep-light absolute inset-0 flex items-center justify-center bg-slate-900/40 rounded-xl backdrop-blur-[1px]">
            <span className="bg-rose-600 text-white px-3 py-1 rounded-md font-bold uppercase text-[10px] tracking-widest shadow-lg">
              Out of Stock
            </span>
          </div>
        )}
      </Link>

      {/* INFO */}
      <div className="flex flex-col flex-grow">
        <div className="flex justify-between items-start gap-2">
          <Link href={detailPath} className="flex-1 min-w-0">
            <h3 className="font-bold text-sm leading-5 min-h-10 text-slate-900 line-clamp-2 group-hover:text-blue-600 transition-colors" title={book.title}>
              {book.title}
            </h3>
            {book.author && (
              <p className="text-[11px] text-slate-400 font-medium truncate mt-0.5">
                by {book.author}
              </p>
            )}
          </Link>

          <div className="text-right shrink-0">
            {hasOffer && (
              <p className="line-through text-[11px] text-slate-400 font-medium">
                ₹{Number(book.price)}
              </p>
            )}
            <p className="font-extrabold text-sm text-blue-600">
              ₹{Number(book.offer_price ?? book.price)}
            </p>
          </div>
        </div>

        <p className="text-[11px] text-slate-500 line-clamp-2 mt-2 flex-grow leading-relaxed">
          {book.description}
        </p>

        {/* BOTTOM ACTIONS: Tailored for Admin vs Customer */}
        <div className="flex justify-between items-center mt-4 pt-3 border-t border-slate-100">
          <span
            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
              book.stock > 0
                ? "bg-emerald-50 text-emerald-700 border border-emerald-100"
                : "bg-slate-100 text-slate-500"
            }`}
          >
            {book.stock > 0 ? `${book.stock} in stock` : "Unavailable"}
          </span>

          {isAdmin ? (
            /* ADMIN VIEW: Direct Edit Shortcut */
            <Link
              href={`/admin/products`}
              className="inline-flex items-center gap-1 text-xs font-bold text-slate-700 hover:text-blue-600 bg-slate-100 hover:bg-slate-200 px-2.5 py-1 rounded-lg transition"
              title="Manage this book in Admin Catalog"
            >
              <HiOutlinePencilAlt className="text-sm" />
              <span>Edit</span>
            </Link>
          ) : (
            /* CUSTOMER VIEW: Wishlist & Add to Cart */
            <div className="flex gap-2 items-center">
              <button
                onClick={handleWishlist}
                className="w-8 h-8 flex items-center justify-center rounded-xl bg-slate-50 hover:bg-rose-50 text-slate-400 hover:text-rose-500 transition-colors border border-slate-100"
                aria-label="Add to Wishlist"
                title="Add to Wishlist"
              >
                <FaRegHeart size={14} />
              </button>
              <button
                onClick={handleAddToCart}
                disabled={isOutOfStock}
                className={`w-8 h-8 flex items-center justify-center rounded-xl transition-all shadow-sm ${
                  isOutOfStock
                    ? "text-slate-300 cursor-not-allowed bg-slate-100"
                    : "bg-blue-600 hover:bg-blue-700 text-white hover:scale-105 active:scale-95"
                }`}
                aria-label="Add to Cart"
                title="Add to Cart"
              >
                <TbShoppingBagPlus size={16} />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Item;