"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { getBooksByCategory } from "@/services/book.service";
import Item from "@/components/books/Item";
import Title from "@/components/common/Title";
import type { Book } from "@/types";

export default function CategoryShopPage() {
  const { category } = useParams<{ category: string }>(); // Get the category name from the URL
  const [books, setBooks] = useState<Book[]>([]);
  const [loading, setLoading] = useState(true);

  // 1. Fetch the books of this category
  useEffect(() => {
    const fetchProducts = async () => {
      try {
        setLoading(true);
        const data = await getBooksByCategory(category);
        setBooks(data);
      } catch (err) {
        console.error("Error fetching products:", err);
        setBooks([]); // Fallback to empty array on error
      } finally {
        setLoading(false);
      }
    };

    fetchProducts();
    window.scrollTo(0, 0);
  }, [category]);

  const displayBooks = books;

  if (loading) {
    return (
      <div className="flexCenter py-40">
        <p className="text-gray-500 animate-pulse">Loading books...</p>
      </div>
    );
  }

  return (
    <section className="max-padd-container py-12 bg-gray-50">
      {/* Title component showing the current category */}
      <Title title1={category} />

      {/* Responsive grid */}
      {displayBooks.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6 mt-10">
          {displayBooks.map((book) => (
            <Item key={book.id} book={book} />
          ))}
        </div>
      ) : (
        <div className="text-center py-20 bg-white rounded-xl shadow-sm mt-10">
          <p className="text-gray-500">
            No books found in the &quot;{category}&quot; category.
          </p>
        </div>
      )}
    </section>
  );
}
