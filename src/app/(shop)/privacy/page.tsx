import Link from "next/link";

export const metadata = { title: "Privacy Policy - Bookly" };

// Plain summary of what the shop actually does with data; review with a legal adviser before launch
export default function PrivacyPage() {
  return (
    <section className="max-padd-container max-w-3xl py-12 space-y-6 text-slate-700">
      <h1 className="text-3xl font-bold text-slate-900">Privacy Policy</h1>
      <p>This page explains what information Bookly keeps and why.</p>

      <h2 className="text-xl font-bold text-slate-900">What we collect</h2>
      <ul className="list-disc pl-6 space-y-1">
        <li>Your account details: username, email address and, if you add it, your name.</li>
        <li>The delivery address and phone number you enter at checkout, saved with each order.</li>
        <li>Your orders, cart and wishlist.</li>
      </ul>

      <h2 className="text-xl font-bold text-slate-900">Payments</h2>
      <p>
        Online payments are handled by Razorpay. Your card, UPI or bank details go directly to Razorpay and are
        never stored by Bookly; we only keep the payment reference needed to confirm or refund an order.
      </p>

      <h2 className="text-xl font-bold text-slate-900">How we use it</h2>
      <ul className="list-disc pl-6 space-y-1">
        <li>To deliver your orders and keep your order history.</li>
        <li>To send account emails (verification, password reset) and order updates.</li>
        <li>We do not sell your information.</li>
      </ul>

      <h2 className="text-xl font-bold text-slate-900">Your choices</h2>
      <p>
        You can update your name and email in your profile at any time. For anything else, including removing your
        account, please <Link href="/contact" className="text-blue-600 hover:underline">contact us</Link>.
      </p>
    </section>
  );
}
