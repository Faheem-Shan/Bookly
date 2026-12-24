import api from "./api";
import type { Cart, MessageResponse, Wishlist } from "@/types";

export const getCart = async () => (await api.get<Cart>("cart/")).data;

// isSet = true replaces the quantity instead of adding to it
export const addToCart = async (productId: number, quantity: number, isSet = false) =>
  (await api.post<MessageResponse>("cart/add/", { product_id: productId, quantity, ...(isSet && { is_set: true }) })).data;

export const removeFromCart = async (productId: number) =>
  (await api.post<MessageResponse>("cart/remove/", { product_id: productId })).data;

export const getWishlist = async () => (await api.get<Wishlist>("wishlist/")).data;

export const addToWishlist = async (productId: number) =>
  (await api.post<MessageResponse>("wishlist/add/", { product_id: productId })).data;

export const removeFromWishlist = async (productId: number) =>
  (await api.post<MessageResponse>("wishlist/remove/", { product_id: productId })).data;
