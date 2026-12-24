"use client";

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { categories as fallbackTiles } from '@/assets/data';
import { FaArrowRight } from 'react-icons/fa';
import { getCategories } from '@/services/book.service';
import { getMediaUrl } from '@/utils/media';

interface Tile {
  name: string;
  image: string;
  bookCount?: number;
}

// Until the API answers (or if it fails), show the four built-in tiles
const STATIC_TILES: Tile[] = fallbackTiles.map((c) => ({ name: c.title, image: c.image }));
const fallbackImage = (name: string) =>
  STATIC_TILES.find((t) => t.name.toLowerCase() === name.toLowerCase())?.image ?? STATIC_TILES[0].image;

const categoryStyles = [
  {
    bg: 'from-blue-50 to-indigo-50/70',
    border: 'border-blue-100',
    text: 'text-blue-950',
    accent: 'text-blue-600',
  },
  {
    bg: 'from-amber-50 to-yellow-50/70',
    border: 'border-amber-100',
    text: 'text-amber-950',
    accent: 'text-amber-600',
  },
  {
    bg: 'from-rose-50 to-pink-50/70',
    border: 'border-rose-100',
    text: 'text-rose-950',
    accent: 'text-rose-600',
  },
  {
    bg: 'from-emerald-50 to-teal-50/70',
    border: 'border-emerald-100',
    text: 'text-emerald-950',
    accent: 'text-emerald-600',
  },
];

const Categories = () => {
  const [tiles, setTiles] = useState<Tile[]>(STATIC_TILES);

  // Real categories that have books in stock, with the cover of their newest book
  useEffect(() => {
    getCategories()
      .then((list) => {
        const withBooks = list
          .filter((c) => (c.book_count ?? 0) > 0)
          .map((c) => ({ name: c.name, image: getMediaUrl(c.cover) || fallbackImage(c.name), bookCount: c.book_count }));
        if (withBooks.length) setTiles(withBooks);
      })
      .catch(() => { /* keep the built-in tiles */ });
  }, []);

  return (
    <section id="categories" className="py-4 sm:py-6 scroll-mt-24">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 gap-3">
        <div>
          <span className="text-[11px] font-bold tracking-widest text-blue-600 uppercase">
            Categories
          </span>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1">
            Explore by Genre
          </h2>
        </div>
        <Link
          href="/shop"
          className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 hover:text-blue-600 transition group"
        >
          <span>View All Categories</span>
          <FaArrowRight className="text-xs transition-transform group-hover:translate-x-1" />
        </Link>
      </div>

      {/* 2 columns on phones; on large screens as many as fit, so 4 or 5 tiles share one row */}
      <div className="grid grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-4 sm:gap-6">
        {tiles.map((cat, index) => {
          const style = categoryStyles[index % categoryStyles.length];
          return (
            <Link
              key={cat.name}
              href={`/shop/${encodeURIComponent(cat.name.toLowerCase())}`}
              className={`group relative flex flex-col sm:flex-row items-start sm:items-center gap-3 sm:gap-5 lg:gap-4 p-4 sm:p-6 lg:p-5 rounded-2xl bg-gradient-to-br ${style.bg} border ${style.border} shadow-sm hover:shadow-lg hover:-translate-y-1 transition-all duration-300 overflow-hidden`}
            >
              {/* Image thumbnail */}
              <div className="w-full h-32 sm:w-24 sm:h-28 lg:w-20 lg:h-24 shrink-0 rounded-xl overflow-hidden bg-white shadow-sm ring-1 ring-black/5">
                <img
                  src={cat.image}
                  alt={cat.name}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
              </div>

              {/* Text content */}
              <div className="flex-1 min-w-0 w-full">
                <h3 className={`font-bold text-base sm:text-lg lg:text-base ${style.text} truncate`}>
                  {cat.name}
                </h3>
                <p className="text-xs font-medium text-slate-500 mt-0.5">
                  {cat.bookCount ? `${cat.bookCount} ${cat.bookCount === 1 ? "book" : "books"}` : "Browse Books"}
                </p>

                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-bold ${style.accent} mt-3 group-hover:underline`}
                >
                  <span>Explore</span>
                  <FaArrowRight className="text-[10px] transition-transform group-hover:translate-x-1" />
                </span>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
};

export default Categories;
