"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { HiOutlineSearch } from "react-icons/hi";

type Item = { label: string; href: string };

// Quick menu: the navbar button or Ctrl+K (⌘K on Mac) opens a short list of the main pages.
// Typing filters the list; Enter on "Search books" opens the shop's search for what was typed.
export default function QuickMenu({ isAdmin, loggedIn }: { isAdmin: boolean; loggedIn: boolean }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const router = useRouter();

  const show = () => {
    setQuery("");
    setActive(0);
    setOpen(true);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (open) setOpen(false);
        else show();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const account = (href: string) => (loggedIn ? href : "/login");
  const pages: Item[] = [
    { label: "Home", href: "/" },
    { label: "Shop", href: "/shop" },
    { label: "Contact", href: "/contact" },
    ...(isAdmin
      ? [{ label: "Admin Panel", href: "/admin" }]
      : [
          { label: "Wishlist", href: account("/wishlist") },
          { label: "Cart", href: account("/cart") },
          { label: "My Orders", href: account("/my-orders") },
        ]),
  ];

  const q = query.trim();
  const items: Item[] = pages.filter((p) => p.label.toLowerCase().includes(q.toLowerCase()));
  if (q) items.push({ label: `Search books for "${q}"`, href: `/shop?search=${encodeURIComponent(q)}` });

  const go = (item: Item | undefined) => {
    if (!item) return;
    setOpen(false);
    router.push(item.href);
  };

  const onInputKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => (i + 1) % items.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (i - 1 + items.length) % items.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      go(items[active]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={show}
        aria-label="Open quick menu (Ctrl+K)"
        className="flex items-center gap-2 rounded-full p-1 text-gray-700 transition hover:text-blue-600 xl:border xl:border-gray-200 xl:bg-gray-50 xl:py-1.5 xl:pl-3 xl:pr-2 xl:text-gray-400"
      >
        <HiOutlineSearch className="text-2xl xl:text-base" />
        <span className="hidden text-sm xl:inline">Search…</span>
        <kbd className="hidden rounded-md border border-gray-200 bg-white px-1.5 py-0.5 text-[11px] font-semibold text-gray-500 xl:inline">
          Ctrl K
        </kbd>
      </button>

      {/* Rendered on <body>: the header's backdrop blur would otherwise trap a fixed overlay inside it */}
      {open && createPortal(
        <div
          className="fixed inset-0 z-[60] flex items-start justify-center bg-[rgb(0_0_0/0.35)] px-4 pt-[15vh] backdrop-blur-sm"
          onMouseDown={() => setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Quick menu"
            onMouseDown={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-2xl"
          >
            <div className="flex items-center gap-3 border-b border-gray-100 px-4">
              <HiOutlineSearch className="text-lg text-gray-400" />
              <input
                autoFocus
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActive(0);
                }}
                onKeyDown={onInputKey}
                placeholder="Go to a page or search books"
                aria-label="Go to a page or search books"
                className="w-full bg-transparent py-3.5 text-sm text-gray-900 outline-none placeholder:text-gray-400"
              />
              <kbd className="rounded-md border border-gray-200 px-1.5 py-0.5 text-[11px] font-semibold text-gray-500">Esc</kbd>
            </div>

            <ul className="max-h-80 overflow-y-auto p-2">
              {items.map((item, i) => (
                <li key={item.label}>
                  <button
                    type="button"
                    onMouseEnter={() => setActive(i)}
                    onClick={() => go(item)}
                    className={`w-full rounded-lg px-3 py-2.5 text-left text-sm font-medium transition ${
                      i === active ? "bg-blue-50 text-blue-700" : "text-gray-700"
                    }`}
                  >
                    {item.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
