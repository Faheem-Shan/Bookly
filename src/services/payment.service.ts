import api from "./api";
import type { MessageResponse, PaymentStarted, PaymentVerification, ShippingAddress } from "@/types";

// Creates the Razorpay order on the server; the amount is computed there, never sent from here.
export const createPayment = async (shippingAddress: ShippingAddress) =>
  (await api.post<PaymentStarted>("orders/create-payment/", { shipping_address: shippingAddress })).data;

export const verifyPayment = async (data: PaymentVerification) =>
  (await api.post<MessageResponse & { order_id: number }>("orders/verify-payment/", data)).data;
