// import React, { useContext } from 'react'
// import { ShopContext } from '../context/ShopContext'
// import Title from '../components/Title'
// import { categories } from '../assets/data'

// const Categories = () => {

//   const { navigate } = useContext(ShopContext)
//   const colors = ["bg-[#aedae6]", "bg-[#fff6c9]", "bg-[#fddbdb]"]

//   return (
//     <section>
//       <Title title1={"Category"} title2={"List"} titleStyle={"pb-6"} paraStyles={"hidden"} />
//       {/* CONTAINER */}
//       <div>
//         {categories.map((cat, index) => (
//           <div key={index} onClick={() => navigate(`/shop/${cat.title.toLowercase()}`)}
//             className=''></div> ))}
//       </div>
//     </section>
//   )
// }

// export default Categories


import React from 'react';
import { Link } from 'react-router-dom';
import { categories } from '../assets/data';
import { FaArrowRight } from 'react-icons/fa';

const categoryStyles = [
  {
    bg: 'from-blue-50 to-indigo-50/70',
    border: 'border-blue-100',
    text: 'text-blue-950',
    accent: 'text-blue-600',
  },
  {
    bg: 'from-amber-50 to-yellow-50/70',
    border: 'border-amber-100',
    text: 'text-amber-950',
    accent: 'text-amber-600',
  },
  {
    bg: 'from-rose-50 to-pink-50/70',
    border: 'border-rose-100',
    text: 'text-rose-950',
    accent: 'text-rose-600',
  },
  {
    bg: 'from-emerald-50 to-teal-50/70',
    border: 'border-emerald-100',
    text: 'text-emerald-950',
    accent: 'text-emerald-600',
  },
];

const Categories = () => {
  return (
    <section className="py-4 sm:py-6">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 gap-3">
        <div>
          <span className="text-[11px] font-bold tracking-widest text-blue-600 uppercase">
            Categories
          </span>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1">
            Explore by Genre
          </h2>
        </div>
        <Link
          to="/shop"
          className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 hover:text-blue-600 transition group"
        >
          <span>View All Categories</span>
          <FaArrowRight className="text-xs transition-transform group-hover:translate-x-1" />
        </Link>
      </div>

      {/* Grid: 4 columns on large screens */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        {categories.map((cat, index) => {
          const style = categoryStyles[index % categoryStyles.length];
          return (
            <Link
              key={index}
              to={`/shop/${cat.title.toLowerCase()}`}
              className={`group relative flex items-center gap-4 sm:gap-5 p-5 sm:p-6 rounded-2xl bg-gradient-to-br ${style.bg} border ${style.border} shadow-sm hover:shadow-lg hover:-translate-y-1 transition-all duration-300 overflow-hidden`}
            >
              {/* Image thumbnail */}
              <div className="w-20 h-24 sm:w-24 sm:h-28 shrink-0 rounded-xl overflow-hidden bg-white shadow-sm ring-1 ring-black/5">
                <img
                  src={cat.image}
                  alt={cat.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
              </div>

              {/* Text content */}
              <div className="flex-1 min-w-0">
                <h3 className={`font-bold text-base sm:text-lg ${style.text} truncate`}>
                  {cat.title}
                </h3>
                <p className="text-xs font-medium text-slate-500 mt-0.5">
                  Browse Books
                </p>

                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-bold ${style.accent} mt-3 group-hover:underline`}
                >
                  <span>Explore</span>
                  <FaArrowRight className="text-[10px] transition-transform group-hover:translate-x-1" />
                </span>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
};

export default Categories;