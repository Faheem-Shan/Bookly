"use client";

import { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { FaSearch } from 'react-icons/fa';
import { getBooks, getCategories, getLanguages } from "@/services/book.service";
import Item from '@/components/books/Item';
import type { Book } from "@/types";

// /shop?search=... (from the navbar search) starts the shop with that search.
// useSearchParams needs a Suspense boundary; a new search remounts the list with the new term.
export default function ShopPage() {
  return (
    <Suspense fallback={null}>
      <ShopFromUrl />
    </Suspense>
  );
}

function ShopFromUrl() {
  const search = useSearchParams().get('search') ?? '';
  return <ShopContent key={search} initialSearch={search} />;
}

function ShopContent({ initialSearch }: { initialSearch: string }) {
  const [books, setBooks] = useState<Book[]>([]);
  const [categories, setCategories] = useState<string[]>(['All']);
  const [loading, setLoading] = useState(true);
  const [totalCount, setTotalCount] = useState(0);

  // Search and Filters State
  const [searchQuery, setSearchQuery] = useState(initialSearch);
  const [searchTerm, setSearchTerm] = useState(initialSearch);
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [languageFilter, setLanguageFilter] = useState('All');
  const [languages, setLanguages] = useState<string[]>([]);
  const [sortOption, setSortOption] = useState('newest');
  const [currentPage, setCurrentPage] = useState(1);
  const booksPerPage = 8;

  // 1. UPDATED: Debounce logic to prevent unnecessary API calls
  useEffect(() => {
    const handler = setTimeout(() => {
      // Reset paging in the same (batched) render as the search change.
      // This effect only runs when the query text changed.
      setSearchTerm(searchQuery);
      setCurrentPage(1);
    }, 500);

    return () => clearTimeout(handler);
  }, [searchQuery]);

  // 2. Fetch categories and languages for the filter bar
  useEffect(() => {
    const fetchCategories = async () => {
      try {
        const data = await getCategories();
        const names = data.map(cat => cat.name);
        setCategories(['All', ...names]);
        setLanguages(await getLanguages());
      } catch (err) {
        console.error("Failed to fetch categories", err);
      }
    };
    fetchCategories();
  }, []);

  // 3. Fetch the current page of products
  useEffect(() => {
    // Ignore responses from superseded requests so a slow, stale response can
    // never overwrite the results of the latest filter/page selection.
    let isCurrent = true;
    const fetchProducts = async () => {
      try {
        setLoading(true);
        const data = await getBooks({
          search: searchTerm,
          category: categoryFilter === 'All' ? '' : categoryFilter,
          language: languageFilter === 'All' ? '' : languageFilter,
          sort: sortOption,
          page: currentPage,
        });

        // Paginated response: { count, results, next, previous }
        if (!isCurrent) return;
        setBooks(data.results || []);
        setTotalCount(data.count || 0);
      } catch (err) {
        if (!isCurrent) return;
        console.error("Failed to fetch products", err);
        setBooks([]); // Clear books on error
      } finally {
        if (isCurrent) setLoading(false);
      }
    };

    fetchProducts();
    return () => {
      isCurrent = false;
    };
  }, [searchTerm, categoryFilter, languageFilter, sortOption, currentPage]);

  // Filter changes reset to page 1 in the SAME state update. The previous
  // separate "reset page" effect fired a request for the old page first
  // (often an out-of-range 404 that blanked the grid) and then a second one.
  const changeCategory = (category: string) => {
    setCategoryFilter(category);
    setCurrentPage(1);
  };

  const changeLanguage = (language: string) => {
    setLanguageFilter(language);
    setCurrentPage(1);
  };

  const changeSort = (sort: string) => {
    setSortOption(sort);
    setCurrentPage(1);
  };

  const totalPages = Math.ceil(totalCount / booksPerPage);

  const handleClearFilters = () => {
    setSearchQuery('');
    setSearchTerm('');
    setCategoryFilter('All');
    setLanguageFilter('All');
    setSortOption('newest');
    setCurrentPage(1);
  };

  return (
    <div className="min-h-screen bg-slate-50/60 py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-8">
        
        {/* HEADING */}
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">Shop Books</h1>

        {/* FILTER BAR: search, category and sort in one row (stacked on phones) */}
        <div className="bg-white p-3 sm:p-4 rounded-2xl border border-slate-100 shadow-sm flex flex-col md:flex-row gap-3 md:items-center">
          <div className="relative flex-1">
            <FaSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs" />
            <input
              type="text"
              placeholder="Search by book title or author..."
              aria-label="Search books"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2.5 bg-slate-50 border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 rounded-xl text-sm text-slate-800 outline-none transition"
            />
          </div>

          <div className="grid grid-cols-2 md:flex gap-3">
            <label className="flex items-center gap-2 px-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus-within:border-blue-500">
              <span className="text-slate-500 shrink-0">Category</span>
              <select
                value={categories.find((c) => c.toLowerCase() === categoryFilter.toLowerCase()) ?? "All"}
                onChange={(e) => changeCategory(e.target.value)}
                className="w-full md:w-36 py-2.5 bg-transparent font-semibold text-slate-800 outline-none"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-2 px-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus-within:border-blue-500">
              <span className="text-slate-500 shrink-0">Language</span>
              <select
                value={languageFilter}
                onChange={(e) => changeLanguage(e.target.value)}
                className="w-full md:w-32 py-2.5 bg-transparent font-semibold text-slate-800 outline-none"
              >
                <option value="All">All</option>
                {languages.map((lang) => (
                  <option key={lang} value={lang}>{lang}</option>
                ))}
              </select>
            </label>

            <label className="col-span-2 md:col-span-1 flex items-center gap-2 px-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus-within:border-blue-500">
              <span className="text-slate-500 shrink-0">Sort by</span>
              <select
                value={sortOption}
                onChange={(e) => changeSort(e.target.value)}
                className="w-full md:w-40 py-2.5 bg-transparent font-semibold text-slate-800 outline-none"
              >
                <option value="newest">Newest</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
              </select>
            </label>
          </div>

          {(searchQuery || categoryFilter !== 'All' || languageFilter !== 'All' || sortOption !== 'newest') && (
            <button
              onClick={handleClearFilters}
              className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold transition shrink-0"
            >
              Reset
            </button>
          )}
        </div>

        {/* Loading and Results Grid */}
        {loading && currentPage === 1 ? (
          <div className="py-24 text-center text-slate-400 text-xs font-medium">
            Loading books...
          </div>
        ) : (
          <>
            {books.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                {books.map((book) => (
                  <Item key={book.id} book={book} />
                ))}
              </div>
            ) : (
              <div className="text-center py-20 bg-white rounded-2xl border border-dashed border-slate-200">
                <p className="text-slate-500 text-xs font-semibold">No books found matching your filter criteria.</p>
                <button
                  onClick={handleClearFilters}
                  className="mt-3 text-xs text-blue-600 font-bold hover:underline"
                >
                  Clear search filters
                </button>
              </div>
            )}
          </>
        )}

        {/* Pagination Buttons */}
        {totalPages > 1 && (
          <div className="flex justify-center gap-2 pt-6">
            {Array.from({ length: totalPages }, (_, i) => (
              <button
                key={i + 1}
                onClick={() => setCurrentPage(i + 1)}
                className={`w-9 h-9 rounded-xl text-xs font-bold transition-all shadow-sm ${
                  currentPage === i + 1
                    ? 'bg-slate-900 text-white shadow-slate-900/10'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                {i + 1}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
