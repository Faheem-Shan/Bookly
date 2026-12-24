"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import toast from "react-hot-toast";
import { useAuth } from "./AuthContext";
import { errorMessage } from "@/services/api";
import * as cartService from "@/services/cart.service";
import type { Book, Cart } from "@/types";

interface CartContextValue {
  cart: Cart;
  wishlist: Book[];
  loadingCart: boolean;
  // true once the cart for the current session is known (empty when logged out)
  cartLoaded: boolean;
  addToCart: (productId: number, quantity?: number) => Promise<boolean>;
  removeFromCart: (productId: number) => Promise<void>;
  updateQuantity: (productId: number, quantity: number) => Promise<void>;
  addToWishlist: (productId: number) => Promise<void>;
  removeFromWishlist: (productId: number) => Promise<void>;
  fetchCart: () => Promise<Cart>;
  getCartTotal: () => number;
}

const EMPTY_CART: Cart = { items: [], total_price: 0 };

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const { user, ready } = useAuth();
  const [cart, setCart] = useState<Cart>(EMPTY_CART);
  const [wishlist, setWishlist] = useState<Book[]>([]);
  const [loadingCart, setLoadingCart] = useState(true);
  const [cartLoaded, setCartLoaded] = useState(false);

  const fetchCart = useCallback(async (): Promise<Cart> => {
    if (!user) {
      setCart(EMPTY_CART);
      setCartLoaded(true);
      return EMPTY_CART;
    }
    try {
      setLoadingCart(true);
      setCartLoaded(false);
      const nextCart = (await cartService.getCart()) || EMPTY_CART;
      setCart(nextCart);
      return nextCart;
    } catch (err) {
      console.error("Fetch Cart Error:", err);
      setCart(EMPTY_CART);
      return EMPTY_CART;
    } finally {
      setLoadingCart(false);
      setCartLoaded(true);
    }
  }, [user]);

  const fetchWishlist = useCallback(async () => {
    if (!user) {
      setWishlist([]);
      return;
    }
    try {
      const data = await cartService.getWishlist();
      setWishlist(data.products || []);
    } catch {
      setWishlist([]);
    }
  }, [user]);

  useEffect(() => {
    if (!ready) return;
    if (user) {
      // Loading the signed-in user's cart and wishlist from the API
      // eslint-disable-next-line react-hooks/set-state-in-effect
      fetchCart();
      fetchWishlist();
    } else {
      setLoadingCart(false);
      setCartLoaded(true);
      setCart(EMPTY_CART);
      setWishlist([]);
    }
  }, [ready, user, fetchCart, fetchWishlist]);

  // Display only: the server computes the real order total at checkout
  const getCartTotal = () =>
    cart.items.reduce((total, item) => {
      const offer = Number(item.product_offer_price);
      const activePrice = item.product_offer_price && offer > 0 ? offer : Number(item.product_price);
      return total + activePrice * item.quantity;
    }, 0);

  const addToCart = async (productId: number, quantity = 1) => {
    if (!user) {
      toast.error("Please login to add items to cart");
      return false;
    }
    try {
      await cartService.addToCart(productId, quantity);
      await fetchCart();
      toast.success("Added to cart");
      return true;
    } catch (err) {
      // Shows the backend reason, e.g. "Only 3 units are available."
      toast.error(errorMessage(err, "Failed to add to cart"));
      return false;
    }
  };

  const removeFromCart = async (productId: number) => {
    try {
      await cartService.removeFromCart(productId);
      fetchCart();
      toast.success("Removed from cart");
    } catch {
      toast.error("Failed to remove item");
    }
  };

  const updateQuantity = async (productId: number, quantity: number) => {
    if (!user) return;
    try {
      await cartService.addToCart(productId, Math.max(0, quantity), true);
      fetchCart();
    } catch (err) {
      toast.error(errorMessage(err, "Failed to update quantity"));
    }
  };

  const addToWishlist = async (productId: number) => {
    if (!user) return;
    try {
      await cartService.addToWishlist(productId);
      fetchWishlist();
      toast.success("Added to wishlist");
    } catch (err) {
      toast.error(errorMessage(err, "Error updating wishlist"));
    }
  };

  const removeFromWishlist = async (productId: number) => {
    if (!user) return;
    try {
      await cartService.removeFromWishlist(productId);
      fetchWishlist();
    } catch {
      toast.error("Error removing from wishlist");
    }
  };

  return (
    <CartContext.Provider
      value={{
        cart,
        wishlist,
        loadingCart,
        cartLoaded,
        addToCart,
        removeFromCart,
        updateQuantity,
        addToWishlist,
        removeFromWishlist,
        fetchCart,
        getCartTotal,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart(): CartContextValue {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart must be used inside CartProvider");
  return context;
}
