// import React, { useContext, useEffect } from 'react';
// import { CartContext } from '../context/CartContext';
// import Item from '../components/Item';
// import Hero from '../components/Hero';
// import Categories from '../components/Categories';
// import Title from '../components/Title';

// const Home = () => {
//   const { books } = useContext(CartContext);

//   useEffect(() => {
//     window.scrollTo(0, 0);
//   }, []);

//   return (
//     <section className="bg-gray-70">
//       <Hero />
//       <div className="max-padd-container py-12">
//         <Categories />
//         <Title title1="Featured Books"  titleStyles="mb-6" />
//        <div className=" bg-white p-6 rounded-xl shadow-md border border-gray-100 mt-4"
//             >
//                 {/* This is the original grid containing the four book cards */}
//                 <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
//                     {books.slice(0, 4).map((book) => (
//                         <Item key={book.id} book={book} fromHero />
//                     ))}
//                 </div>
//             </div>
//       </div>
//     </section>
//   );
// };

// export default Home;

// import React, { useEffect, useState } from "react";
// import api from "../api/axios";
// import Item from "../components/Item";
// import Hero from "../components/Hero";
// import Categories from "../components/Categories";
// import Title from "../components/Title";

// const Home = () => {
//   const [books, setBooks] = useState([]);

//   useEffect(() => {
//     window.scrollTo(0, 0);

//     const fetchFeatured = async () => {
//       try {
//         const res = await api.get("products/");
//         setBooks(res.data || []);
//       } catch (err) {
//         console.error("Failed to load featured books", err);
//         setBooks([]);
//       }
//     };

//     fetchFeatured();
//   }, []);

//   return (
//     <section className="bg-gray-70">
//       <Hero books={books}/>

//       <div className="max-padd-container py-12">
//         <Categories />
//         <Title title1="Featured Books" titleStyles="mb-6" />

//         <div className="bg-white p-6 rounded-xl shadow-md border border-gray-100 mt-4">
//           <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
//             {books.slice(0, 4).map((book) => (
//               <Item key={book.id} book={book} fromHero />
//             ))}
//           </div>
//         </div>
//       </div>
//     </section>
//   );
// };

// export default Home;

import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FaArrowRight } from "react-icons/fa";
import api from "../api/axios";
import Item from "../components/Item";
import Hero from "../components/Hero";
import Categories from "../components/Categories";

const Home = () => {
  const [books, setBooks] = useState([]);

  useEffect(() => {
    window.scrollTo(0, 0);

    const fetchFeatured = async () => {
      try {
        const res = await api.get("products/");
        setBooks(res.data.results || []);
      } catch (err) {
        console.error("Failed to load featured books", err);
        setBooks([]);
      }
    };

    fetchFeatured();
  }, []);

  return (
    <section className="bg-slate-50/40 min-h-screen">
      <Hero books={books} />

      <div className="max-padd-container py-10">
        <Categories />

        {/* Featured Section Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 mt-12 gap-3">
          <div>
            <span className="text-[11px] font-bold tracking-widest text-blue-600 uppercase">
              Curated Selection
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1">
              Featured Books
            </h2>
          </div>
          <Link
            to="/shop"
            className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 hover:text-blue-600 transition group"
          >
            <span>Explore All Books</span>
            <FaArrowRight className="text-xs transition-transform group-hover:translate-x-1" />
          </Link>
        </div>

        {/* Product Cards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
          {books.length > 0 ? (
            books.slice(0, 4).map((book) => (
              <Item key={book.id} book={book} fromHero />
            ))
          ) : (
            <div className="col-span-full py-12 text-center bg-white rounded-2xl border border-dashed border-slate-200 text-slate-400 text-sm font-medium">
              No featured books available at the moment.
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

export default Home;