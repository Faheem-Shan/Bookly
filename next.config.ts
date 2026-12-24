import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";
const apiOrigin = new URL(process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:8000/api/").origin;
const razorpay = "https://*.razorpay.com"; // checkout script, its assets, API and iframe

// Content-Security-Policy: the browser only loads scripts, styles, images and connections from the
// sources listed here, so an injected <script src="https://evil..."> is blocked. Without nonces
// (pages stay static), so inline scripts that Next.js itself writes are allowed ('unsafe-inline').
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} ${razorpay}`,
  `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com ${razorpay}`,
  `font-src 'self' data: https://fonts.gstatic.com ${razorpay}`,
  `img-src 'self' data: blob: ${apiOrigin} https://cdn.dribbble.com ${razorpay}`,
  "media-src 'self'",
  `connect-src 'self' ${apiOrigin} ${razorpay}${isDev ? " ws: wss:" : ""}`,
  `frame-src ${razorpay}`,
  "object-src 'none'",
  "base-uri 'self'",
  `form-action 'self' ${razorpay}`,
  "frame-ancestors 'none'",
  // Only when the API is served over HTTPS; on http://localhost it would break API calls
  ...(apiOrigin.startsWith("https://") ? ["upgrade-insecure-requests"] : []),
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false, // don't advertise the framework
  // Don't let `next dev` write an AGENTS.md (AI-assistant notes) into the project
  agentRules: false,
  experimental: { agentUpgrade: false },
  // Hide the round "N" Next.js dev-tools button (it only exists in `next dev`, never for visitors)
  devIndicators: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: contentSecurityPolicy },
          // Other sites may not show our pages in a frame (clickjacking on login/checkout)
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // The shop never uses these; payment stays allowed for Razorpay checkout
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
