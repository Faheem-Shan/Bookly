// Origin of the Django backend, derived from the same env var the API client
// uses, so media URLs work outside localhost (previously hardcoded to
// http://127.0.0.1:8000 in several components).
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000/api/";

export const BACKEND_ORIGIN = API_BASE_URL.replace(/\/api\/?$/, "").replace(/\/+$/, "");

/**
 * Turn a media path returned by the API ("/media/products/x.jpg", "media/..",
 * or an absolute URL) into a URL the browser can load. Returns null when there
 * is no image so callers can render their own placeholder.
 */
export const getMediaUrl = (path) => {
  if (!path || typeof path !== "string") return null;
  if (/^https?:\/\//i.test(path)) return path;
  return `${BACKEND_ORIGIN}${path.startsWith("/") ? "" : "/"}${path}`;
};
