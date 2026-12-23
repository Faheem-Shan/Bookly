import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000/api/",
});

// Request Interceptor: Attach current access token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("access_token");
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Fired when the session cannot be recovered (refresh token missing, expired,
// revoked or the user was blocked). AuthContext listens and clears its state,
// otherwise the UI kept showing a logged-in user with no valid tokens.
export const AUTH_LOGOUT_EVENT = "auth:logout";

const clearSession = () => {
  localStorage.removeItem("access_token");
  localStorage.removeItem("refresh_token");
  localStorage.removeItem("user");
  window.dispatchEvent(new Event(AUTH_LOGOUT_EVENT));
};

// Response Interceptor: Seamless Auto-Refresh on 401 (Unauthorized)
let isRefreshing = false;
let failedQueue = [];

const processQueue = (error, token = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    // Check if error is 401 and request hasn't been retried yet
    if (error.response?.status === 401 && !originalRequest._retry) {
      const refreshToken = localStorage.getItem("refresh_token");

      // Avoid infinite loop if refresh endpoint itself returns 401
      if (originalRequest.url.includes("auth/token/refresh/")) {
        return Promise.reject(error);
      }

      if (!refreshToken) {
        // No refresh token available - logout (only if we thought we were logged in)
        if (localStorage.getItem("access_token") || localStorage.getItem("user")) {
          clearSession();
        }
        return Promise.reject(error);
      }

      if (isRefreshing) {
        // Queue parallel requests while refresh is underway
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((token) => {
            originalRequest.headers.Authorization = `Bearer ${token}`;
            return api(originalRequest);
          })
          .catch((err) => Promise.reject(err));
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const response = await api.post("auth/token/refresh/", {
          refresh: refreshToken,
        });

        const newAccessToken = response.data.access;
        localStorage.setItem("access_token", newAccessToken);
        // ROTATE_REFRESH_TOKENS + BLACKLIST_AFTER_ROTATION are enabled on the
        // backend: the old refresh token is now blacklisted, so the new one MUST
        // be stored or the next refresh fails and the user is logged out.
        if (response.data.refresh) {
          localStorage.setItem("refresh_token", response.data.refresh);
        }
        api.defaults.headers.common["Authorization"] = `Bearer ${newAccessToken}`;
        originalRequest.headers["Authorization"] = `Bearer ${newAccessToken}`;

        processQueue(null, newAccessToken);
        return api(originalRequest);
      } catch (refreshError) {
        processQueue(refreshError, null);
        // Refresh token expired or revoked - logout
        clearSession();
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

export default api;
