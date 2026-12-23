// import React from 'react'

// const Footer = () => {
//   return (
//     <div>Footer</div>
//   )
// }

// export default Footer

// import React from 'react';
// import { Link } from 'react-router-dom';

// const Footer = () => {
//   return (
//     <footer className="bg-gray-800 text-white py-6">
//       <div className="max-padd-container text-center">
//         <p>&copy; 2025 Bookly. All rights reserved.</p>
//         <div className="mt-2 space-x-4">
//           <Link to="/contact" className="hover:underline">Contact</Link>
//           <Link to="/privacy" className="hover:underline">Privacy Policy</Link>
//         </div>
//       </div>
//     </footer>
//   );
// };

// export default Footer;
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { 
  FaFacebookF, 
  FaTwitter, 
  FaInstagram, 
  FaLinkedinIn, 
  FaEnvelope, 
  FaPhoneAlt, 
  FaPaperPlane 
} from 'react-icons/fa';
import toast from 'react-hot-toast';

const Footer = () => {
  const [email, setEmail] = useState('');

  const handleSubscribe = (e) => {
    e.preventDefault();
    if (!email || !email.includes('@')) {
      return toast.error('Please enter a valid email address.');
    }
    toast.success('Thank you for subscribing to Bookly updates!');
    setEmail('');
  };

  return (
    <footer className="bg-slate-900 text-slate-300 pt-14 pb-8 border-t border-slate-800">
      <div className="max-padd-container">
        {/* Top 4-Column Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 pb-12 border-b border-slate-800/80">
          
          {/* COL 1: Brand & Tagline */}
          <div className="space-y-4">
            <Link to="/" className="inline-flex items-center gap-2 text-xl font-bold text-white tracking-tight">
              <span className="w-8 h-8 rounded-xl bg-blue-600 flex items-center justify-center text-white text-sm font-black shadow-md shadow-blue-500/20">
                B
              </span>
              <span>Bookly<span className="text-blue-500">.</span></span>
            </Link>
            <p className="text-xs text-slate-400 leading-relaxed max-w-sm">
              Your ultimate online bookstore for carefully curated literature, timeless classics, popular comics, and regional bestsellers.
            </p>
            {/* Social Icons */}
            <div className="flex items-center gap-3 pt-2">
              {[
                { icon: FaFacebookF, href: "#" },
                { icon: FaTwitter, href: "#" },
                { icon: FaInstagram, href: "#" },
                { icon: FaLinkedinIn, href: "#" },
              ].map((item, idx) => (
                <a
                  key={idx}
                  href={item.href}
                  className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-blue-600 text-slate-400 hover:text-white flex items-center justify-center transition-all duration-300"
                >
                  <item.icon className="text-xs" />
                </a>
              ))}
            </div>
          </div>

          {/* COL 2: Quick Links */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">
              Quick Links
            </h3>
            <ul className="space-y-2 text-xs font-medium text-slate-400">
              <li>
                <Link to="/" className="hover:text-blue-400 transition">Home</Link>
              </li>
              <li>
                <Link to="/shop" className="hover:text-blue-400 transition">Browse Shop</Link>
              </li>
              <li>
                <Link to="/wishlist" className="hover:text-blue-400 transition">My Wishlist</Link>
              </li>
              <li>
                <Link to="/my-orders" className="hover:text-blue-400 transition">Track Orders</Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-blue-400 transition">Contact Us</Link>
              </li>
            </ul>
          </div>

          {/* COL 3: Categories */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">
              Genres & Languages
            </h3>
            <ul className="space-y-2 text-xs font-medium text-slate-400">
              <li>
                <Link to="/shop/english" className="hover:text-blue-400 transition">English Books</Link>
              </li>
              <li>
                <Link to="/shop/malayalam" className="hover:text-blue-400 transition">Malayalam Literature</Link>
              </li>
              <li>
                <Link to="/shop/comic" className="hover:text-blue-400 transition">Comics & Novels</Link>
              </li>
              <li>
                <Link to="/shop/hindi" className="hover:text-blue-400 transition">Hindi Classics</Link>
              </li>
            </ul>
          </div>

          {/* COL 4: Newsletter & Contact */}
          <div className="space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">
              Newsletter Signup
            </h3>
            <p className="text-xs text-slate-400">
              Subscribe to receive weekly book recommendations and exclusive discounts.
            </p>
            <form onSubmit={handleSubscribe} className="flex gap-2">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your email"
                className="w-full px-3.5 py-2 bg-slate-800 border border-slate-700/80 rounded-xl text-xs text-white placeholder-slate-500 outline-none focus:border-blue-500 transition"
              />
              <button
                type="submit"
                className="px-3.5 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold shrink-0 shadow-sm transition flex items-center justify-center"
              >
                <FaPaperPlane />
              </button>
            </form>
            <div className="pt-2 space-y-1.5 text-xs text-slate-400">
              <p className="flex items-center gap-2">
                <FaEnvelope className="text-blue-500 text-xs" />
                <span>bookly@gmail.com</span>
              </p>
              <p className="flex items-center gap-2">
                <FaPhoneAlt className="text-blue-500 text-xs" />
                <span>+91 98765 43210</span>
              </p>
            </div>
          </div>

        </div>

        {/* Bottom copyright bar */}
        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-[11px] font-medium text-slate-500">
          <p>© {new Date().getFullYear()} Bookly Inc. All rights reserved.</p>
          <div className="flex items-center gap-6">
            <Link to="/contact" className="hover:text-slate-300 transition">Privacy Policy</Link>
            <Link to="/contact" className="hover:text-slate-300 transition">Terms of Service</Link>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;