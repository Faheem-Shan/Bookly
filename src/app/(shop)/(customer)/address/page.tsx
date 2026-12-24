"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import {
  FaArrowLeft,
  FaArrowRight,
  FaCheck,
  FaPen,
  FaPlus,
  FaShieldHalved,
  FaTrash,
  FaTruckFast,
} from "react-icons/fa6";
import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";

interface AddressFields {
  name: string;
  phone: string;
  street: string;
  locality: string;
  landmark: string;
  city: string;
  state: string;
  pincode: string;
  addressType: string;
}

// Saved in localStorage per user; the payment page reads the chosen one from sessionStorage
interface SavedAddress extends AddressFields {
  id: string;
}

type DeliveryStatus = "idle" | "available" | "invalid";

const EMPTY_ADDRESS: AddressFields = {
  name: "",
  phone: "",
  street: "",
  locality: "",
  landmark: "",
  city: "",
  state: "",
  pincode: "",
  addressType: "Home",
};

export default function AddressPage() {
  const { user } = useAuth();
  const { cart, getCartTotal } = useCart();
  const router = useRouter();
  const storageKey = user ? `bookly-addresses-${user.id}` : null;

  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [address, setAddress] = useState<AddressFields & { id?: string }>(EMPTY_ADDRESS);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deliveryStatus, setDeliveryStatus] = useState<DeliveryStatus>("idle");

  useEffect(() => {
    if (!user) {
      router.push("/login");
      return;
    }
    if (!storageKey) return;

    try {
      const stored: unknown = JSON.parse(localStorage.getItem(storageKey) || "[]");
      if (Array.isArray(stored)) {
        // Saved addresses live in localStorage, which is only readable after mount
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setSavedAddresses(stored as SavedAddress[]);
        setSelectedId((stored as SavedAddress[])[0]?.id || null);
      }
    } catch (error) {
      console.error("Unable to load saved addresses.", error);
      toast.error("Saved addresses could not be loaded.");
    }
  }, [user, router, storageKey]);

  const items = cart?.items || [];
  const itemSubtotal = Number(getCartTotal?.() || 0);
  const shippingFee = itemSubtotal >= 499 ? 0 : 40;
  const totalAmount = itemSubtotal + shippingFee;
  const selectedAddress = savedAddresses.find((item) => item.id === selectedId);
  const persistAddresses = (nextAddresses: SavedAddress[]) => {
    setSavedAddresses(nextAddresses);
    if (!storageKey) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(nextAddresses));
    } catch (error) {
      console.error("Unable to save address.", error);
      toast.error("The address could not be saved.");
    }
  };
  const openNewAddress = () => {
    if (savedAddresses.length >= 3) {
      toast.error("You can save up to 3 addresses.");
      return;
    }
    setAddress({ ...EMPTY_ADDRESS });
    setEditingId(null);
    setDeliveryStatus("idle");
    setIsFormOpen(true);
  };
  const openEditAddress = (savedAddress: SavedAddress) => {
    setAddress({ ...savedAddress });
    setEditingId(savedAddress.id);
    setDeliveryStatus(/^\d{6}$/.test(savedAddress.pincode) ? "available" : "idle");
    setIsFormOpen(true);
  };
  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = event.target;
    const nextValue = name === "pincode" ? value.replace(/\D/g, "").slice(0, 6) : value;
    setAddress((current) => ({ ...current, [name]: nextValue }));
    if (name === "pincode") setDeliveryStatus("idle");
  };
  const checkDelivery = () => {
    if (!/^\d{6}$/.test(address.pincode)) {
      setDeliveryStatus("invalid");
      return;
    }
    setDeliveryStatus("available");
  };
  const validateAddress = () => {
    if (
      !address.name ||
      !address.phone ||
      !address.street ||
      !address.locality ||
      !address.city ||
      !address.state ||
      !address.pincode
    ) {
      toast.error("Please complete all required address fields.");
      return false;
    }
    if (!/^[6-9]\d{9}$/.test(address.phone.replace(/\D/g, ""))) {
      toast.error("Please enter a valid 10-digit Indian phone number.");
      return false;
    }
    if (!/^\d{6}$/.test(address.pincode)) {
      setDeliveryStatus("invalid");
      toast.error("Please enter a valid 6-digit PIN code.");
      return false;
    }
    return true;
  };
  const saveAddress = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!validateAddress()) return;
    const savedAddress: SavedAddress = { ...address, id: editingId || crypto.randomUUID() };
    const nextAddresses = editingId
      ? savedAddresses.map((item) => (item.id === editingId ? savedAddress : item))
      : [...savedAddresses, savedAddress];
    persistAddresses(nextAddresses);
    setSelectedId(savedAddress.id);
    setIsFormOpen(false);
    setEditingId(null);
    sessionStorage.setItem("bookly-checkout-address", JSON.stringify(savedAddress));
    toast.success(editingId ? "Address updated." : "Address saved.");
  };
  const deleteAddress = (id: string) => {
    if (!window.confirm("Delete this saved address?")) return;
    const nextAddresses = savedAddresses.filter((item) => item.id !== id);
    persistAddresses(nextAddresses);
    if (selectedId === id) setSelectedId(nextAddresses[0]?.id || null);
    if (editingId === id) {
      setEditingId(null);
      setIsFormOpen(false);
    }
    toast.success("Address deleted.");
  };
  const continueToPayment = () => {
    if (!selectedAddress) {
      toast.error("Please select a delivery address.");
      return;
    }
    if (!/^\d{6}$/.test(selectedAddress.pincode)) {
      toast.error("Please edit this address and enter a valid PIN code.");
      return;
    }
    sessionStorage.setItem("bookly-checkout-address", JSON.stringify(selectedAddress));
    router.push("/payment");
  };
  const inputStyle =
    "mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-100";
  const labelStyle = "block text-xs font-bold uppercase tracking-wide text-slate-600";
  return (
    <section className="min-h-screen bg-slate-50/70 py-8 sm:py-10">
      <div className="max-padd-container">
        <div className="mb-8">
          <div className="mb-4 flex items-center justify-center gap-2 text-[11px] font-semibold sm:gap-4 sm:text-xs">
            <span className="flex items-center gap-1.5 text-emerald-700"><span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-white"><FaCheck className="text-[9px]" /></span>Shopping Cart</span>
            <span className="text-slate-300">→</span>
            <span className="flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 font-bold text-blue-700"><span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-600 text-[10px] text-white">2</span>Delivery Address</span>
            <span className="text-slate-300">→</span>
            <span className="flex items-center gap-1.5 text-slate-400"><span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-200 text-[10px] text-slate-600">3</span>Payment</span>
          </div>
          <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">Delivery Address</h1>
              <p className="mt-1 text-sm text-slate-500">Hi <span className="font-semibold text-slate-800">{user?.username}</span>, where should we deliver your books?</p>
            </div>
            {!isFormOpen && savedAddresses.length < 3 && (
              <button type="button" onClick={openNewAddress} className="inline-flex items-center justify-center gap-2 rounded-full bg-blue-600 px-5 py-3 text-sm font-bold text-white shadow-md transition hover:bg-blue-700">
                <FaPlus className="text-xs" /> Add new address
              </button>
            )}
          </div>
        </div>
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div>
            {!isFormOpen && savedAddresses.length > 0 && (
              <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-7">
                <div className="mb-5 flex items-center justify-between">
                  <div><h2 className="text-lg font-extrabold text-slate-900">Saved addresses</h2><p className="mt-1 text-xs text-slate-500">Choose where you want this order delivered.</p></div>
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600">{savedAddresses.length}/3 saved</span>
                </div>
                <div className="space-y-3">
                  {savedAddresses.map((saved) => {
                    const isSelected = saved.id === selectedId;
                    return (
                      <div key={saved.id} className={`rounded-2xl border p-4 transition ${isSelected ? "border-blue-500 bg-blue-50/50 ring-2 ring-blue-100" : "border-slate-200 bg-white hover:border-blue-300"}`}>
                        <button type="button" onClick={() => setSelectedId(saved.id)} className="flex w-full items-start gap-3 text-left">
                          <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${isSelected ? "border-blue-600 bg-blue-600 text-white" : "border-slate-300"}`}>{isSelected && <FaCheck className="text-[9px]" />}</span>
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-2"><strong className="text-sm text-slate-900">{saved.addressType}</strong>{isSelected && <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-bold text-white">Selected for delivery</span>}</span>
                            <span className="mt-2 block text-sm font-semibold text-slate-800">{saved.name} <span className="font-normal text-slate-500">· {saved.phone}</span></span>
                            <span className="mt-1 block text-sm leading-6 text-slate-600">{saved.street}, {saved.locality}{saved.landmark ? `, ${saved.landmark}` : ""}, {saved.city}, {saved.state} - {saved.pincode}</span>
                          </span>
                        </button>
                        <div className="mt-3 flex gap-4 border-t border-slate-200/70 pt-3 pl-8">
                          <button type="button" onClick={() => openEditAddress(saved)} className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 hover:text-blue-800"><FaPen /> Edit</button>
                          <button type="button" onClick={() => deleteAddress(saved.id)} className="inline-flex items-center gap-1.5 text-xs font-bold text-red-600 hover:text-red-800"><FaTrash /> Delete</button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            {!isFormOpen && savedAddresses.length === 0 && (
              <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center shadow-sm">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-blue-50 text-xl text-blue-600"><FaTruckFast /></div>
                <h2 className="text-lg font-extrabold text-slate-900">No saved addresses yet</h2>
                <p className="mx-auto mt-2 max-w-sm text-sm text-slate-500">Add your delivery address once and choose it quickly on your next order.</p>
                <button type="button" onClick={openNewAddress} className="mt-5 inline-flex items-center gap-2 rounded-full bg-blue-600 px-5 py-3 text-sm font-bold text-white shadow-md hover:bg-blue-700"><FaPlus className="text-xs" /> Add your first address</button>
              </div>
            )}
            {isFormOpen && (
              <form onSubmit={saveAddress} className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-7">
                <div className="mb-6 flex items-center justify-between gap-3">
                  <div><h2 className="text-lg font-extrabold text-slate-900">{editingId ? "Edit address" : "Add a new address"}</h2><p className="mt-1 text-xs text-slate-500">Fields marked with * are required.</p></div>
                  <div className="flex gap-1 rounded-full bg-slate-100 p-1 text-[11px] font-bold text-slate-600">{["Home", "Work", "Other"].map((type) => <button key={type} type="button" onClick={() => setAddress((current) => ({ ...current, addressType: type }))} className={`rounded-full px-3 py-1.5 transition ${address.addressType === type ? "bg-white text-blue-600 shadow-sm" : "hover:text-blue-600"}`}>{type}</button>)}</div>
                </div>
                <div className="space-y-6">
                  <div><h3 className="mb-3 text-sm font-extrabold text-slate-900">Contact information</h3><div className="grid gap-4 sm:grid-cols-2"><div><label className={labelStyle} htmlFor="name">Full name *</label><input id="name" name="name" value={address.name} onChange={handleChange} placeholder="Your full name" className={inputStyle} required /></div><div><label className={labelStyle} htmlFor="phone">Phone number *</label><input id="phone" name="phone" value={address.phone} onChange={handleChange} placeholder="10-digit mobile number" inputMode="numeric" className={inputStyle} required /></div></div></div>
                  <div><h3 className="mb-3 text-sm font-extrabold text-slate-900">Address details</h3><div className="space-y-4"><div><label className={labelStyle} htmlFor="street">House / street address *</label><input id="street" name="street" value={address.street} onChange={handleChange} placeholder="House number, building and street" className={inputStyle} required /></div><div className="grid gap-4 sm:grid-cols-2"><div><label className={labelStyle} htmlFor="locality">Area / locality *</label><input id="locality" name="locality" value={address.locality} onChange={handleChange} placeholder="Area or neighbourhood" className={inputStyle} required /></div><div><label className={labelStyle} htmlFor="landmark">Landmark <span className="font-normal normal-case">(optional)</span></label><input id="landmark" name="landmark" value={address.landmark} onChange={handleChange} placeholder="Nearby landmark" className={inputStyle} /></div></div></div></div>
                  <div><h3 className="mb-3 text-sm font-extrabold text-slate-900">Location</h3><div className="grid gap-4 sm:grid-cols-3"><div><label className={labelStyle} htmlFor="pincode">PIN code *</label><input id="pincode" name="pincode" value={address.pincode} onChange={handleChange} placeholder="6-digit PIN" inputMode="numeric" maxLength={6} className={inputStyle} required /></div><div><label className={labelStyle} htmlFor="city">City *</label><input id="city" name="city" value={address.city} onChange={handleChange} placeholder="City" className={inputStyle} required /></div><div><label className={labelStyle} htmlFor="state">State *</label><input id="state" name="state" value={address.state} onChange={handleChange} placeholder="State" className={inputStyle} required /></div></div><button type="button" onClick={checkDelivery} className="mt-3 text-xs font-bold text-blue-600 hover:text-blue-800">Check delivery availability</button>{deliveryStatus === "available" && <div className="mt-3 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs text-emerald-800"><FaCheck className="mt-0.5 shrink-0 text-emerald-600" /><span><strong>Delivery available.</strong> Standard delivery takes 3–5 business days.</span></div>}{deliveryStatus === "invalid" && <p className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-semibold text-red-700">Enter a valid 6-digit PIN code to check delivery.</p>}</div>
                </div>
                <div className="mt-7 flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end"><button type="button" onClick={() => setIsFormOpen(false)} className="rounded-full px-5 py-3 text-sm font-bold text-slate-600 hover:bg-slate-100">Cancel</button><button type="submit" className="inline-flex items-center justify-center gap-2 rounded-full bg-blue-600 px-6 py-3 text-sm font-bold text-white shadow-md hover:bg-blue-700">{editingId ? "Update address" : "Save address"} <FaCheck className="text-xs" /></button></div>
              </form>
            )}
            {!isFormOpen && savedAddresses.length > 0 && (
              <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
                <button type="button" onClick={() => router.push("/cart")} className="inline-flex items-center justify-center gap-2 rounded-full px-5 py-3 text-sm font-bold text-slate-600 hover:bg-slate-100"><FaArrowLeft className="text-xs" /> Back to cart</button>
                <button type="button" onClick={continueToPayment} className="inline-flex items-center justify-center gap-2 rounded-full bg-blue-600 px-6 py-3 text-sm font-bold text-white shadow-md hover:bg-blue-700">Deliver here and continue <FaArrowRight className="text-xs" /></button>
              </div>
            )}
          </div>
          <aside className="space-y-4 lg:sticky lg:top-24">
            <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm"><h2 className="mb-5 text-lg font-extrabold text-slate-900">Delivery summary</h2><div className="space-y-3 text-sm"><div className="flex justify-between text-slate-600"><span>Items ({items.length})</span><span className="font-semibold text-slate-900">₹{itemSubtotal.toFixed(2)}</span></div><div className="flex justify-between text-slate-600"><span>Standard shipping</span><span className={shippingFee === 0 ? "font-bold text-emerald-600" : "font-semibold text-slate-900"}>{shippingFee === 0 ? "FREE" : `₹${shippingFee.toFixed(2)}`}</span></div><div className="flex items-end justify-between border-t border-slate-200 pt-3"><span className="font-extrabold text-slate-900">Total amount</span><span className="text-2xl font-black text-blue-600">₹{totalAmount.toFixed(2)}</span></div></div>{shippingFee > 0 && <p className="mt-4 rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">Add ₹{Math.max(0, 499 - itemSubtotal).toFixed(2)} more to unlock free delivery.</p>}</div>
            <div className="rounded-2xl border border-blue-100 bg-blue-50/70 p-4 text-xs text-slate-600"><div className="mb-2 flex items-center gap-2 font-bold text-slate-900"><FaTruckFast className="text-blue-600" /> Delivery information</div><p>Choose a saved address or add a new one before payment.</p><div className="mt-3 flex items-center gap-2 text-emerald-700"><FaShieldHalved /> Secure checkout and easy returns</div></div>
          </aside>
        </div>
      </div>
    </section>
  );
}
