import api from "./api";
import type { MessageResponse, Order, ShippingAddress } from "@/types";

export const getMyOrders = async () => (await api.get<Order[]>("orders/")).data;

export const placeCodOrder = async (shippingAddress: ShippingAddress) =>
  (await api.post<MessageResponse & { order_id: number }>("orders/place-cod/", { shipping_address: shippingAddress })).data;
