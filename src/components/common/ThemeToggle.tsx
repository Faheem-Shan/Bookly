"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";

// Light / dark switch. The choice is saved in localStorage; with no choice saved, the
// device setting is used. The script in app/layout.tsx applies it before the page paints.
// The icon follows the class on <html>, so every toggle on the page stays in step.
function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}
const isDark = () => document.documentElement.classList.contains("dark");

// labelClassName: also show the words "Dark theme" / "Light theme" (the admin sidebar uses it)
export default function ThemeToggle({ className = "", labelClassName }: { className?: string; labelClassName?: string }) {
  const dark = useSyncExternalStore(subscribe, isDark, () => false);

  const toggle = () => {
    const next = !dark;
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("theme", next ? "dark" : "light");
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
      title={dark ? "Light theme" : "Dark theme"}
      className={`p-1 text-gray-700 hover:text-blue-600 transition ${className}`}
    >
      {dark ? <Sun size={21} strokeWidth={1.8} className="shrink-0" /> : <Moon size={21} strokeWidth={1.8} className="shrink-0" />}
      {labelClassName && <span className={labelClassName}>{dark ? "Light theme" : "Dark theme"}</span>}
    </button>
  );
}
