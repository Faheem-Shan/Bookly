// // import React, { useContext } from 'react';
// // import { CartContext } from '../context/CartContext';

// // const CartTotal = () => {
// //   const { cartTotal } = useContext(CartContext);

// //   return (
// //     <div className="bg-white p-4 rounded-lg shadow-md mt-4">
// //       <h3 className="text-lg font-semibold mb-2">Cart Total</h3>
// //       <p className="text-gray-800 font-medium">Total: ₹{cartTotal().toFixed(2)}</p>
// //     </div>
// //   );
// // };

// // export default CartTotal;
import React from "react";

const CartTotal = ({ price, shipping, total, itemCount = 0 }) => {
  return (
    <div className="space-y-3.5 text-sm">
      <div className="flex justify-between text-slate-600">
        <span>Items Subtotal ({itemCount} {itemCount === 1 ? 'item' : 'items'})</span>
        <span className="font-semibold text-slate-900">₹{price.toFixed(2)}</span>
      </div>

      <div className="flex justify-between text-slate-600">
        <span>Standard Shipping</span>
        {shipping === 0 ? (
          <span className="text-emerald-600 font-bold uppercase text-[11px] bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
            FREE
          </span>
        ) : (
          <span className="font-semibold text-slate-900">₹{shipping.toFixed(2)}</span>
        )}
      </div>

      {/* Tax row hidden — book prices are GST-inclusive (Amazon/Flipkart style) */}
      {/* <div className="flex justify-between text-slate-600">
        <span>Estimated Tax (2%)</span>
        <span className="font-semibold text-slate-900">₹{(price * 0.02).toFixed(2)}</span>
      </div> */}

      <div className="border-t border-slate-200 pt-3 flex justify-between items-baseline">
        <div>
          <span className="text-base font-extrabold text-slate-900 block">Total Amount</span>
          <span className="text-[11px] text-slate-400 font-normal">Incl. GST & shipping</span>
        </div>
        <span className="text-2xl font-black text-blue-600">₹{total.toFixed(2)}</span>
      </div>
    </div>
  );
};

export default CartTotal;
