// Shapes of the FastAPI responses (backend/app/schemas/). Money fields are strings with two
// decimals ("350.00"), except the admin order total and dashboard numbers, which are numbers.

export type Role = "user" | "admin";

export interface User {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  role: Role;
  is_blocked: boolean;
  two_factor_enabled?: boolean;
  date_joined: string;
}

export interface LoginResponse {
  success: boolean;
  access: string;
  refresh: string;
  user: User;
}

// Admin with two-factor login: the password step returns a short-lived ticket instead of tokens
export interface TwoFactorChallenge {
  success: boolean;
  two_factor_required: true;
  ticket: string;
}

export interface TwoFactorSetup {
  secret: string;
  otpauth_url: string;
  qr_svg: string;
}

export interface TwoFactorStatus {
  enabled: boolean;
  recovery_codes_left: number;
}

export interface Category {
  id: number;
  name: string;
  // Public category list only (not the admin list): in-stock books and a cover for the home tiles
  book_count?: number;
  cover?: string | null;
}

export interface Book {
  id: number;
  title: string;
  author: string;
  description: string;
  language: string;
  price: string;
  offer_price: string | null;
  stock: number;
  is_in_stock: boolean;
  popular: boolean;
  image: string | null;
  category: number;
  category_name: string;
  created_at: string;
}

export interface Page<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface CartItem {
  id: number;
  product: number;
  product_title: string;
  product_price: string;
  product_image: string | null;
  product_offer_price: string | null;
  quantity: number;
}

export interface Cart {
  id?: number;
  items: CartItem[];
  total_price?: number | string;
}

export interface Wishlist {
  id: number;
  products: Book[];
}

export type OrderStatus = "PENDING" | "PAID" | "PROCESSING" | "SHIPPED" | "DELIVERED" | "CANCELLED" | "FAILED";

export interface ShippingAddress {
  full_name: string;
  phone: string;
  address_line1: string;
  address_line2?: string;
  city: string;
  state: string;
  pincode: string;
}

export interface OrderItem {
  id: number;
  product: number | null;
  product_title: string;
  book_title: string;
  quantity: number;
  price: string;
  product_image: string | null;
}

export interface Order {
  id: number;
  order_number: string;
  status: OrderStatus;
  total_price: string;
  created_at: string;
  razorpay_order_id: string | null;
  razorpay_payment_id: string | null;
  refunded_at: string | null;
  payment_method: "ONLINE" | "COD";
  shipping_full_name: string;
  shipping_phone: string;
  shipping_address_line1: string;
  shipping_address_line2: string;
  shipping_city: string;
  shipping_state: string;
  shipping_pincode: string;
  items: OrderItem[];
}

export interface PaymentStarted {
  razorpay_order_id: string;
  amount: number;
  currency: string;
  key: string;
  db_order_id: number;
}

export interface PaymentVerification {
  db_order_id: number;
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

export interface AdminOrderItem {
  product_title: string;
  book_title: string;
  quantity: number;
  price: string;
  product_image: string | null;
}

export interface AdminOrder {
  id: number;
  order_number: string;
  customer_name: string;
  status: OrderStatus;
  total: number;
  created_at: string;
  razorpay_payment_id: string | null;
  razorpay_refund_id: string | null;
  refunded_at: string | null;
  // Decided by the server: captured payment on a FAILED or CANCELLED order, not refunded yet
  refundable: boolean;
  items: AdminOrderItem[];
  payment_method: string;
  shipping_full_name: string;
  shipping_phone: string;
  shipping_address_line1: string;
  shipping_address_line2: string;
  shipping_city: string;
  shipping_state: string;
  shipping_pincode: string;
}

export interface OutOfStockProduct {
  id: number;
  title: string;
  price: number;
  category__name: string;
}

export interface DashboardStats {
  totalProducts: number;
  totalUsers: number;
  totalOrders: number;
  deliveredOrders: number;
  pendingOrders: number;
  outOfStock: number;
  paidOrders: number;
  refundsDue: number;
  totalRevenue: number;
  recentOrders: AdminOrder[];
  outOfStockProducts: OutOfStockProduct[];
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface MessageResponse {
  message: string;
}
