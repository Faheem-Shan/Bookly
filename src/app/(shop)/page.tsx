"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { FaArrowRight, FaMoneyBillWave, FaShieldAlt, FaTruck } from "react-icons/fa";
import { getBooks } from "@/services/book.service";
import Item from "@/components/books/Item";
import Hero from "@/components/books/Hero";
import Categories from "@/components/books/Categories";
import type { Book } from "@/types";

export default function HomePage() {
  const [books, setBooks] = useState<Book[]>([]);
  const [popularBooks, setPopularBooks] = useState<Book[]>([]);
  const [popularLoading, setPopularLoading] = useState(true);

  useEffect(() => {
    window.scrollTo(0, 0);

    const fetchFeatured = async () => {
      try {
        // Newest books that are in stock: sold-out covers make the home page look broken
        const data = await getBooks({ in_stock: "true" });
        setBooks(data.results || []);
      } catch (err) {
        console.error("Failed to load featured books", err);
        setBooks([]);
      }
    };

    // Popular books come from their own query, not from the 8 newest books above
    const fetchPopular = async () => {
      try {
        const data = await getBooks({ popular: "true" });
        setPopularBooks(data.results || []);
      } catch (err) {
        console.error("Failed to load popular books", err);
        setPopularBooks([]);
      } finally {
        setPopularLoading(false);
      }
    };

    fetchFeatured();
    fetchPopular();
  }, []);

  return (
    <section className="bg-slate-50/40 min-h-screen">
      <Hero books={popularBooks} loading={popularLoading} />

      {/* What every order gets (the ₹499 rule mirrors backend/app/services/order_service.py) */}
      <div className="max-padd-container mt-6">
        <ul className="grid grid-cols-3 gap-2 sm:gap-3">
          {[
            { icon: FaTruck, title: "Free delivery", text: "On orders of ₹499 or more" },
            { icon: FaMoneyBillWave, title: "Cash on Delivery", text: "Pay when your books arrive" },
            { icon: FaShieldAlt, title: "Secure payments", text: "UPI, cards and netbanking via Razorpay" },
          ].map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex flex-col items-center gap-1.5 rounded-2xl border border-slate-100 bg-white px-2 py-2.5 text-center shadow-sm sm:flex-row sm:gap-3 sm:px-4 sm:py-3 sm:text-left">
              <span className="flex h-8 w-8 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                <Icon className="text-base" />
              </span>
              <span>
                <span className="block text-xs sm:text-sm font-bold text-slate-900">{title}</span>
                <span className="hidden sm:block text-xs text-slate-500">{text}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="max-padd-container py-10">
        <Categories />

        {/* Featured Section Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 mt-12 gap-3">
          <div>
            <span className="text-[11px] font-bold tracking-widest text-blue-600 uppercase">
              Curated Selection
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1">
              Featured Books
            </h2>
          </div>
          <Link
            href="/shop"
            className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 hover:text-blue-600 transition group"
          >
            <span>Explore All Books</span>
            <FaArrowRight className="text-xs transition-transform group-hover:translate-x-1" />
          </Link>
        </div>

        {/* Product Cards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
          {books.length > 0 ? (
            books.slice(0, 4).map((book) => (
              <Item key={book.id} book={book} fromHero />
            ))
          ) : (
            <div className="col-span-full py-12 text-center bg-white rounded-2xl border border-dashed border-slate-200 text-slate-400 text-sm font-medium">
              No featured books available at the moment.
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
