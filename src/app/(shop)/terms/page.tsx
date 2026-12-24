import Link from "next/link";

export const metadata = { title: "Terms of Service - Bookly" };

// Plain summary of how ordering works on the shop; review with a legal adviser before launch
export default function TermsPage() {
  return (
    <section className="max-padd-container max-w-3xl py-12 space-y-6 text-slate-700">
      <h1 className="text-3xl font-bold text-slate-900">Terms of Service</h1>
      <p>By creating an account or placing an order on Bookly, you agree to these terms.</p>

      <h2 className="text-xl font-bold text-slate-900">Orders and prices</h2>
      <ul className="list-disc pl-6 space-y-1">
        <li>Prices are in Indian Rupees (₹). The total, including any delivery charge, is shown before you pay.</li>
        <li>An order is confirmed when it is placed with Cash on Delivery, or when an online payment succeeds.</li>
        <li>Books are subject to availability; if a book cannot be supplied, we cancel that order.</li>
      </ul>

      <h2 className="text-xl font-bold text-slate-900">Payment and refunds</h2>
      <ul className="list-disc pl-6 space-y-1">
        <li>You can pay with Cash on Delivery or online through Razorpay.</li>
        <li>
          If a paid online order is cancelled or cannot be fulfilled, the full amount is refunded to the original
          payment method. It usually reaches your account within 5-7 working days, depending on your bank.
        </li>
      </ul>

      <h2 className="text-xl font-bold text-slate-900">Your account</h2>
      <p>Keep your password private. Accounts used for misuse or fraud may be blocked.</p>

      <h2 className="text-xl font-bold text-slate-900">Questions</h2>
      <p>
        For any question about an order, please <Link href="/contact" className="text-blue-600 hover:underline">contact us</Link>.
      </p>
    </section>
  );
}
