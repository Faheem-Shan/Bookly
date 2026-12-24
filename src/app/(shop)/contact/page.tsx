"use client";

import { useState } from 'react';
import toast from 'react-hot-toast';
import { 
  FaEnvelope, 
  FaPhoneAlt, 
  FaMapMarkerAlt, 
  FaClock, 
  FaPaperPlane, 
  FaChevronDown, 
  FaChevronUp
} from 'react-icons/fa';

export default function ContactPage() {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    subject: 'Order Tracking & Inquiry',
    message: '',
  });

  const [submitting, setSubmitting] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(null);

  const faqs = [
    {
      question: "How long does delivery take for book orders?",
      answer: "Standard delivery takes 2-4 business days across India. Express shipping is also available for metro cities."
    },
    {
      question: "Can I track my order status online?",
      answer: "Yes! Once logged in, visit your Profile > My Orders page to check real-time tracking updates."
    },
    {
      question: "What payment methods do you accept?",
      answer: "We support UPI (GPay, PhonePe, Paytm), Credit/Debit Cards, Net Banking, and Cash on Delivery (COD)."
    },
    {
      question: "What is your return or replacement policy?",
      answer: "If a book arrives damaged or misprinted, contact support within 7 days for a hassle-free free replacement."
    }
  ];

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!formData.name.trim() || !formData.email.trim() || !formData.message.trim()) {
      toast.error('Please fill out all required fields.');
      return;
    }

    setSubmitting(true);

    setTimeout(() => {
      setSubmitting(false);
      toast.success('Thank you! Your message has been sent to Bookly Support.');
      setFormData({
        name: '',
        email: '',
        subject: 'Order Tracking & Inquiry',
        message: '',
      });
    }, 800);
  };

  const toggleFaq = (index: number) => {
    setOpenFaq(openFaq === index ? null : index);
  };

  return (
    <div className="min-h-screen bg-slate-50/60 py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-12">
        
        {/* HEADER SECTION */}
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <span className="text-[11px] font-extrabold tracking-widest text-blue-600 uppercase">
            Get In Touch
          </span>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
            We&apos;d Love to Hear From You
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 font-medium leading-relaxed pt-1">
            Have a question about a book, an existing order, or need a personal reading recommendation? Our support team is here for you.
          </p>
        </div>

        {/* MAIN 2-COLUMN SECTION */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          
          {/* LEFT 5 COLS: Contact Info Cards */}
          <div className="lg:col-span-5 space-y-4">
            
            {/* Location Card */}
            <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                <FaMapMarkerAlt className="text-base" />
              </div>
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Head Office
                </h3>
                <p className="text-sm font-bold text-slate-900 mt-0.5">
                  Bookly Books Pvt. Ltd.
                </p>
                <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                  MG Road, Kochi, Kerala 682016, India
                </p>
              </div>
            </div>

            {/* Email Card */}
            <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                <FaEnvelope className="text-base" />
              </div>
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Email Support
                </h3>
                <a
                  href="mailto:support@bookly.com"
                  className="text-sm font-bold text-slate-900 hover:text-blue-600 transition block mt-0.5"
                >
                  support@bookly.com
                </a>
                <p className="text-xs text-slate-500 mt-0.5">
                  We reply within 24 business hours.
                </p>
              </div>
            </div>

            {/* Phone Card */}
            <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <FaPhoneAlt className="text-base" />
              </div>
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Call or WhatsApp
                </h3>
                <a
                  href="tel:+919876543210"
                  className="text-sm font-bold text-slate-900 hover:text-emerald-600 transition block mt-0.5"
                >
                  +91 98765 43210
                </a>
                <p className="text-xs text-slate-500 mt-0.5">
                  Direct helpline & order assistance.
                </p>
              </div>
            </div>

            {/* Business Hours Card */}
            <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                <FaClock className="text-base" />
              </div>
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Support Hours
                </h3>
                <p className="text-sm font-bold text-slate-900 mt-0.5">
                  Monday – Saturday
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  9:00 AM – 7:00 PM IST
                </p>
              </div>
            </div>

          </div>

          {/* RIGHT 7 COLS: Contact Form Card */}
          <div className="lg:col-span-7 bg-white p-6 sm:p-8 rounded-3xl border border-slate-100 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900 mb-1">
              Send Us a Message
            </h2>
            <p className="text-xs text-slate-500 mb-6">
              Fill in the form below and our team will get back to you shortly.
            </p>

            <form onSubmit={handleSubmit} className="space-y-4">
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Full Name */}
                <div className="space-y-1.5">
                  <label htmlFor="name" className="text-xs font-semibold text-slate-700">
                    Your Name *
                  </label>
                  <input
                    type="text"
                    name="name"
                    id="name"
                    value={formData.name}
                    onChange={handleChange}
                    placeholder="e.g. Rahul Sharma"
                    className="w-full px-3.5 py-2.5 border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 rounded-xl text-xs font-semibold text-slate-800 outline-none transition"
                    required
                  />
                </div>

                {/* Email Address */}
                <div className="space-y-1.5">
                  <label htmlFor="email" className="text-xs font-semibold text-slate-700">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    name="email"
                    id="email"
                    value={formData.email}
                    onChange={handleChange}
                    placeholder="you@example.com"
                    className="w-full px-3.5 py-2.5 border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 rounded-xl text-xs font-semibold text-slate-800 outline-none transition"
                    required
                  />
                </div>
              </div>

              {/* Subject Dropdown */}
              <div className="space-y-1.5">
                <label htmlFor="subject" className="text-xs font-semibold text-slate-700">
                  Subject / Topic
                </label>
                <select
                  name="subject"
                  id="subject"
                  value={formData.subject}
                  onChange={handleChange}
                  className="w-full px-3.5 py-2.5 border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 rounded-xl text-xs font-semibold text-slate-800 outline-none transition bg-white"
                >
                  <option value="Order Tracking & Inquiry">📦 Order Tracking & Inquiry</option>
                  <option value="Book Request / Recommendation">📚 Book Request / Recommendation</option>
                  <option value="Payment or Refund Issue">💳 Payment or Refund Issue</option>
                  <option value="Feedback / Other">💬 Feedback / General Question</option>
                </select>
              </div>

              {/* Message Textarea */}
              <div className="space-y-1.5">
                <label htmlFor="message" className="text-xs font-semibold text-slate-700">
                  Your Message *
                </label>
                <textarea
                  name="message"
                  id="message"
                  rows={4}
                  value={formData.message}
                  onChange={handleChange}
                  placeholder="How can we help you today?"
                  className="w-full px-3.5 py-2.5 border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 rounded-xl text-xs font-semibold text-slate-800 outline-none transition resize-none"
                  required
                ></textarea>
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 text-white font-bold text-xs rounded-xl shadow-md transition flex items-center justify-center gap-2"
              >
                {submitting ? (
                  <span>Sending Message...</span>
                ) : (
                  <>
                    <FaPaperPlane className="text-xs" />
                    <span>Send Message</span>
                  </>
                )}
              </button>
            </form>
          </div>

        </div>

        {/* FREQUENTLY ASKED QUESTIONS SECTION */}
        <div className="pt-8 border-t border-slate-200/70 max-w-3xl mx-auto space-y-6">
          <div className="text-center space-y-1">
            <span className="text-[11px] font-bold tracking-widest text-blue-600 uppercase">
              FAQ
            </span>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
              Frequently Asked Questions
            </h2>
          </div>

          <div className="space-y-3">
            {faqs.map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={idx}
                  className="bg-white rounded-2xl border border-slate-100 overflow-hidden shadow-sm transition"
                >
                  <button
                    onClick={() => toggleFaq(idx)}
                    className="w-full px-5 py-4 text-left flex justify-between items-center text-xs font-bold text-slate-900 hover:text-blue-600 transition"
                  >
                    <span>{faq.question}</span>
                    {isOpen ? (
                      <FaChevronUp className="text-blue-600 text-xs shrink-0 ml-2" />
                    ) : (
                      <FaChevronDown className="text-slate-400 text-xs shrink-0 ml-2" />
                    )}
                  </button>

                  {isOpen && (
                    <div className="px-5 pb-4 text-xs text-slate-500 leading-relaxed border-t border-slate-50 pt-3 bg-slate-50/40">
                      {faq.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

      </div>
    </div>
  );
}
