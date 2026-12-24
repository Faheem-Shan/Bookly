import { API_BASE_URL } from "@/services/api";

// Origin of the backend, derived from the API base URL so media URLs work outside localhost.
export const BACKEND_ORIGIN = API_BASE_URL.replace(/\/api\/?$/, "").replace(/\/+$/, "");

/**
 * Turn a media path returned by the API ("/media/products/x.jpg", "media/..", or an absolute
 * URL) into a URL the browser can load. Returns null when there is no image so callers can
 * render their own placeholder.
 */
export const getMediaUrl = (path: string | null | undefined): string | null => {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  return `${BACKEND_ORIGIN}${path.startsWith("/") ? "" : "/"}${path}`;
};
