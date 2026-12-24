import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";

export const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:8000/api/";

const api = axios.create({ baseURL: API_BASE_URL });

// Attach the current access token to every request.
api.interceptors.request.use((config) => {
  const token = typeof window !== "undefined" ? localStorage.getItem("access_token") : null;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Fired when the session cannot be recovered (refresh token missing, expired, revoked or the
// user was blocked). AuthContext listens and clears its state.
export const AUTH_LOGOUT_EVENT = "auth:logout";

const clearSession = () => {
  localStorage.removeItem("access_token");
  localStorage.removeItem("refresh_token");
  localStorage.removeItem("user");
  window.dispatchEvent(new Event(AUTH_LOGOUT_EVENT));
};

type RetryConfig = InternalAxiosRequestConfig & { _retry?: boolean };
type QueuedRequest = { resolve: (token: string) => void; reject: (error: unknown) => void };

// On a 401, refresh the access token once and replay the request. Requests that fail while a
// refresh is running wait for it instead of starting their own.
let isRefreshing = false;
let failedQueue: QueuedRequest[] = [];

const processQueue = (error: unknown, token: string | null) => {
  failedQueue.forEach((request) => (error || !token ? request.reject(error) : request.resolve(token)));
  failedQueue = [];
};

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as RetryConfig | undefined;
    if (error.response?.status !== 401 || !originalRequest || originalRequest._retry) {
      return Promise.reject(error);
    }

    // Avoid an endless loop when the refresh call itself is rejected
    if (originalRequest.url?.includes("auth/token/refresh/")) {
      return Promise.reject(error);
    }

    const refreshToken = localStorage.getItem("refresh_token");
    if (!refreshToken) {
      if (localStorage.getItem("access_token") || localStorage.getItem("user")) {
        clearSession();
      }
      return Promise.reject(error);
    }

    if (isRefreshing) {
      return new Promise<string>((resolve, reject) => {
        failedQueue.push({ resolve, reject });
      }).then((token) => {
        originalRequest.headers.Authorization = `Bearer ${token}`;
        return api(originalRequest);
      });
    }

    originalRequest._retry = true;
    isRefreshing = true;

    try {
      const response = await api.post<{ access: string; refresh?: string }>("auth/token/refresh/", {
        refresh: refreshToken,
      });
      const newAccessToken = response.data.access;
      localStorage.setItem("access_token", newAccessToken);
      // The backend rotates refresh tokens and blacklists the old one, so the new one must be
      // stored or the next refresh fails and the user is logged out.
      if (response.data.refresh) {
        localStorage.setItem("refresh_token", response.data.refresh);
      }
      originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
      processQueue(null, newAccessToken);
      return api(originalRequest);
    } catch (refreshError) {
      processQueue(refreshError, null);
      clearSession();
      return Promise.reject(refreshError);
    } finally {
      isRefreshing = false;
    }
  },
);

// The message to show for a failed request: the backend's {"error": ...} or {"message": ...}
// text when present, otherwise the given fallback.
export const errorMessage = (error: unknown, fallback: string): string => {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { error?: unknown; message?: unknown } | undefined;
    if (typeof data?.error === "string") return data.error;
    if (typeof data?.message === "string") return data.message;
  }
  return fallback;
};

// The JSON body of a failed request (for field errors such as {"email": ["..."]}).
export const errorData = (error: unknown): Record<string, unknown> | undefined =>
  axios.isAxiosError(error) ? (error.response?.data as Record<string, unknown> | undefined) : undefined;

export default api;
