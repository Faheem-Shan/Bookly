import api from "./api";
import type { AdminOrder, Book, Category, DashboardStats, OrderStatus, User } from "@/types";

export const getDashboard = async () => (await api.get<DashboardStats>("admin/dashboard/")).data;

export const getUsers = async () => (await api.get<User[]>("admin/users/")).data;

export const toggleUserBlock = async (userId: number) =>
  (await api.patch<{ message: string; is_blocked: boolean }>(`admin/users/${userId}/toggle-block/`)).data;

export const getAdminCategories = async () => (await api.get<Category[]>("admin/categories/")).data;

export const createCategory = async (name: string) => (await api.post<Category>("admin/categories/", { name })).data;

export const renameCategory = async (id: number, name: string) =>
  (await api.patch<Category>(`admin/categories/${id}/`, { name })).data;

export const deleteCategory = (id: number) => api.delete(`admin/categories/${id}/`);

export const getAdminOrders = async () => (await api.get<AdminOrder[]>("admin/orders/")).data;

export const updateOrderStatus = (orderId: number, status: OrderStatus) =>
  api.patch(`admin/orders/${orderId}/update-status/`, { status });

// Full refund of the captured Razorpay payment; returns the updated order
export const refundOrder = async (orderId: number) =>
  (await api.post<AdminOrder>(`admin/orders/${orderId}/refund/`)).data;

export const getAdminProducts = async () => (await api.get<Book[]>("admin/products/")).data;

export const getAdminProduct = async (id: number | string) => (await api.get<Book>(`admin/products/${id}/`)).data;

// Product forms are multipart because they can carry a cover image
export const createProduct = async (form: FormData) =>
  (await api.post<Book>("admin/products/", form, { headers: { "Content-Type": "multipart/form-data" } })).data;

export const replaceProduct = async (id: number | string, form: FormData) =>
  (await api.put<Book>(`admin/products/${id}/`, form, { headers: { "Content-Type": "multipart/form-data" } })).data;

export const setProductStock = (id: number, stock: number) => api.patch(`admin/products/${id}/`, { stock });

export const deleteProduct = (id: number) => api.delete(`admin/products/${id}/`);
