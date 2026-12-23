// import React, {useContext,useEffect,useState } from 'react'
// import bg from "../assets/images/bg.jpg"
// import bgHero from "../assets/images/bg-hero.png"
// import { FaArrowRight} from 'react-icons/fa6'
// import {Link} from "react-router-dom"
// import Item from './Item'
// //import Swiper React components
// import {Swiper,SwiperSlide} from'swiper/react';
// //import swiper styles
// import 'swiper/css';
// //import required modules
// import {Autoplay} from 'swiper/modules';
// import {CartContext} from '../context/CartContext';





// const Hero =()=> {
//     const [popularBooks, setPopularBooks] = useState([])
//     const{books} = useContext(CartContext);

//     //Getting popular books
//     // useEffect(()=> {
//     // const data =books.filter((item)=>item.popular)
//     // setpopularBooks(data.slice(0,6))
//     // },[books])

//     // useEffect(()=>{
//     //     console.log(popularBooks)
//     // })

//     useEffect(() => {
//         if (books && books.length > 0) { // Add a check to ensure books array exists and is not empty
//             const data = books.filter((item) => item.popular);
//             setPopularBooks(data.slice(0, 6)); // Get the first 6 popular books
//         } else {
//             setPopularBooks([]); // Clear popular books if no books are available
//         }
//     }, [books]); // Rerun when 'books' data changes


//     return (
//        <section className='max-padd-container flex gap-6 h-[634px] mt-16'>
//         <div className="flex-[5] bg-cover bg-center bg-no-repeat rounded-2xl" style={{backgroundImage: `url(${bg})`}} >
//             {/* LEFT SIDE */}
//             <div className='max-padd-container flex flex-col h-full justify-center pt-8'>
//                 <h3 className='bold-24 text-secondary font-thin'>Explore Books You'll Love</h3>
//                 <h1 className='h1 max-w-[699px] !font-[800] leading-none'>Find Your Next Book</h1>
//                 <h2 className='capitalize h2 tracking-wider'>Up to 40% Off This Week</h2>
//                 <p className='max-w-xl pt-5 text-gray-700'>Discover the joy of reading with our carefully curated collection of books. Whether you're searching for the latest bestsellers, timeless classics, or hidden gems, we've got something for every reader. Enjoy fast delivery, secure checkout and unbeatable prices your next great read is just a click away!</p>
//                 {/* BUTTON */}
//                 <div className='flex mt-4'>
//                     <Link to={'/shop'} className='bg-white text-xs font-medium pl-6 rounded-full flexCenter gap-x-6 group'>Check our latest Stock
//                     <FaArrowRight className='bg-secondary text-white rounded-full h-11 w-11 p-3 m-[3px] border border-white group-hover:bg-primary group-hover:text-black transition-all duration-500' />
//                     </Link>
//                 </div>
//             </div>
//         </div>
//         {/* RIGHT SIDE :Popular books swiper*/}
//         <div className='hidden lg:block flex-[2] bg-primary rounded-2xl bg-center  bg-cover bg-no-repeat flex justify-center items-center'  style={{backgroundImage: `url(${bgHero})`}}>
//             {/* <div className="max-w-sm "> */}
//             <div className="w-full flex justify-center py-7"> 
//                 {/* CONTAINER */}
//                 <div className="w-full">
//                     {popularBooks.length > 0 ? (
//                      <Swiper
//                     autoplay={{
//                         delay:4000,
//                         disableOnInteraction:false,
//                     }}
//                     breakpoints={{
//                         355: {
//                             slidesPerView:1,
//                             spaceBetween:10,
//                         },
//                     }}
//                     modules={[Autoplay]} className='min-h-[399px] max-w-64'
//                     >
//                         {
//                             popularBooks.map((book)=>(
//                                 <SwiperSlide key={book.id}>
//                                     <Item book={book} fromHero={true}/>
//                                 </SwiperSlide>
//                             ))
//                         }
//                 </Swiper>
//                     ):(
//                          // Renders a loading message if no popular books are loaded yet
//                             <div className="flex justify-center items-center h-[399px] text-white">
//                                 {!books || books.length === 0 ? "Loading popular books..." : "No popular books available."}
//                             </div>
//                     )
//             }
//                 </div>
//             </div>
//         </div>
//        </section>
//     )
// }
// export default Hero

// import React, { useContext, useEffect, useState } from 'react';
// import bg from "../assets/images/bg.jpg";
// import bgHero from "../assets/images/bg-hero.png";
// import { FaArrowRight } from 'react-icons/fa6';
// import { Link } from "react-router-dom";
// import Item from './Item'; // Assuming Item.jsx is in the same directory
// import { Swiper, SwiperSlide } from 'swiper/react';
// import 'swiper/css';
// import { Autoplay } from 'swiper/modules';
// import { CartContext } from '../context/CartContext';

// const Hero = () => {
//     const [popularBooks, setPopularBooks] = useState([]);
//     const { books } = useContext(CartContext);

//     // Filter books to find the first 6 marked as popular
//     useEffect(() => {
//         if (books && books.length > 0) {
//             const data = books.filter((item) => item.popular);
//             setPopularBooks(data.slice(0, 6));
//         } else {
//             setPopularBooks([]);
//         }
//     }, [books]);

//     return (
//         <section className='max-padd-container flex gap-6 h-[634px] mt-16'>
//             <div className="flex-[5] bg-cover bg-center bg-no-repeat rounded-2xl" style={{ backgroundImage: `url(${bg})` }} >
//                 {/* LEFT SIDE: Hero Content */}
//                 <div className='max-padd-container flex flex-col h-full justify-center pt-8'>
//                     <h3 className='bold-24 text-secondary font-thin'>Explore Books You'll Love</h3>
//                     <h1 className='h1 max-w-[699px] !font-[800] leading-none'>Find Your Next Book</h1>
//                     <h2 className='capitalize h2 tracking-wider'>Up to 40% Off This Week</h2>
//                     <p className='max-w-xl pt-5 text-gray-700'>Discover the joy of reading with our carefully curated collection of books. Whether you're searching for the latest bestsellers, timeless classics, or hidden gems, we've got something for every reader. Enjoy fast delivery, secure checkout and unbeatable prices—your next great read is just a click away!</p>
                    
//                     {/* BUTTON */}
//                     <div className='flex mt-4'>
//                         <Link to={'/shop'} className='bg-white text-xs font-medium pl-6 rounded-full flexCenter gap-x-6 group'>
//                             Check our latest Stock
//                             <FaArrowRight className='bg-secondary text-white rounded-full h-11 w-11 p-3 m-[3px] border border-white group-hover:bg-primary group-hover:text-black transition-all duration-500' />
//                         </Link>
//                     </div>
//                 </div>
//             </div>
            
//             {/* RIGHT SIDE: Popular books swiper */}
//             <div className='hidden lg:block flex-[2] bg-primary rounded-2xl bg-center bg-cover bg-no-repeat flex justify-center items-center' style={{ backgroundImage: `url(${bgHero})` }}>
//                 <div className="w-full flex justify-center py-7">
//                     {/* CONTAINER */}
//                     <div className="w-full">
//                         {popularBooks.length > 0 ? (
//                            <Swiper
//                                 autoplay={{
//                                     delay: 4000,
//                                     disableOnInteraction: false,
//                                 }}
//                                 breakpoints={{
//                                     // Use a single breakpoint for the Hero slider
//                                     355: {
//                                         slidesPerView: 1,
//                                         spaceBetween: 0, // Ensure no extra space is added between slides
//                                     },
//                                 }}
//                                 modules={[Autoplay]} 
//                                 // FIX: Use w-full instead of max-w-64 to let the flex container manage width
//                                 className='min-h-[399px] w-full' 
//                             >
//                                 {
//                                     popularBooks.map((book) => (
//                                         <SwiperSlide key={book.id}>
//                                             {/* Pass fromHero={true} to apply specific styling */}
//                                             <Item book={book} fromHero={true} />
//                                         </SwiperSlide>
//                                     ))
//                                 }
//                             </Swiper>
//                         ) : (
//                             // Renders a loading message if no popular books are loaded yet
//                             <div className="flex justify-center items-center h-[399px] text-white">
//                                 {!books || books.length === 0 ? "Loading popular books..." : "No popular books available."}
//                             </div>
//                         )}
//                     </div>
//                 </div>
//             </div>
//         </section>
//     )
// }

// export default Hero;

// import React, { useContext, useEffect, useState } from 'react';
// import bg from "../assets/images/bg.jpg";
// import bgHero from "../assets/images/bg-hero.png";
// import { FaArrowRight } from 'react-icons/fa6';
// import { Link } from "react-router-dom";
// import Item from './Item'; // Assuming Item.jsx is in the same directory
// import { Swiper, SwiperSlide } from 'swiper/react';
// import 'swiper/css';
// import { Autoplay } from 'swiper/modules';
// import { CartContext } from '../context/CartContext';

// const Hero = () => {
//     const [popularBooks, setPopularBooks] = useState([]);
//     const { books } = useContext(CartContext);

//     // Filter books to find the first 6 marked as popular
//     useEffect(() => {
//         if (books && books.length > 0) {
//             const data = books.filter((item) => item.popular);
//             setPopularBooks(data.slice(0, 6));
//         } else {
//             setPopularBooks([]);
//         }
//     }, [books]);

//     return (
//         <section className='max-padd-container flex flex-col lg:flex-row gap-6 py-8 lg:py-16 min-h-[600px] lg:min-h-[700px] mt-16'>
            
//             {/* LEFT SIDE: Hero Content */}
            
//             <div className="lg:w-7/12 w-full bg-cover bg-center bg-no-repeat rounded-2xl" style={{ backgroundImage: `url(${bg})` }} >
//                 <div className='max-padd-container flex flex-col h-full justify-center pt-8'>
//                     <h3 className='bold-24 text-secondary font-thin'>Explore Books You'll Love</h3>
//                     <h1 className='h1 max-w-[699px] !font-[800] leading-none'>Find Your Next Book</h1>
//                     <h2 className='capitalize h2 tracking-wider'>Up to 40% Off This Week</h2>
//                     <p className='max-w-xl pt-5 text-gray-700'>Discover the joy of reading with our carefully curated collection of books. Whether you're searching for the latest bestsellers, timeless classics, or hidden gems, we've got something for every reader. Enjoy fast delivery, secure checkout and unbeatable prices—your next great read is just a click away!</p>
                    
//                     {/* BUTTON */}
//                     <div className='flex mt-4'>
//                         <Link to={'/shop'} className='bg-white text-xs font-medium pl-6 rounded-full flexCenter gap-x-6 group'>
//                             Check our latest Stock
//                             <FaArrowRight className='bg-secondary text-white rounded-full h-11 w-11 p-3 m-[3px] border border-white group-hover:bg-primary group-hover:text-black transition-all duration-500' />
//                         </Link>
//                     </div>
//                 </div>
//             </div>
            
//             {/* RIGHT SIDE: Popular books swiper */}
           
//             <div className='hidden lg:block lg:w-4/12 w-full bg-primary rounded-2xl bg-center bg-cover bg-no-repeat flex justify-center items-center' style={{ backgroundImage: `url(${bgHero})` }}>
//                 <div className="w-full flex justify-center px-20 py-30">
                    
//                     {/* CONTAINER */}
                  
//                     <div className="w-full">
//                         {popularBooks.length > 0 ? (
//                            <Swiper
//                                 autoplay={{
//                                     delay: 4000,
//                                     disableOnInteraction: false,
//                                 }}
//                                 breakpoints={{
//                                     355: {
//                                         slidesPerView: 1,
//                                         spaceBetween: 0,
//                                     },
//                                 }}
//                                 modules={[Autoplay]} 
                                
//                                 className='h-[400px] w-full' 
//                             >
//                                 {
//                                     popularBooks.map((book) => (
//                                         <SwiperSlide key={book.id}>
//                                             <Item book={book} fromHero={true} />
//                                         </SwiperSlide>
//                                     ))
//                                 }
//                             </Swiper>
//                         ) : (
//                             <div className="flex justify-center items-center h-[400px] text-white">
//                                 {!books || books.length === 0 ? "Loading popular books..." : "No popular books available."}
//                             </div>
//                         )}
//                     </div>
//                 </div>
//             </div>
//         </section>
//     )
// }

// export default Hero;

import React, { useEffect, useState } from 'react'; 
import bg from "../assets/images/bg.jpg";
import bgHero from "../assets/images/bg-hero.png";
import bookVideo1 from "../assets/videos/book1.mp4";
import bookVideo2 from "../assets/videos/book2.mp4";
import bookVideo3 from "../assets/videos/book3.mp4";
import { FaArrowRight } from 'react-icons/fa6';
import { Link } from "react-router-dom";
import Item from './Item';

import { Swiper, SwiperSlide } from 'swiper/react';
import 'swiper/css';
import 'swiper/css/pagination';
import { Autoplay, Pagination } from 'swiper/modules';

const heroVideos = [bookVideo1, bookVideo2, bookVideo3];

const Hero = ({ books = [] }) => {
    const [popularBooks, setPopularBooks] = useState([]);
    const [videoIndex, setVideoIndex] = useState(0);

    // Auto-switch video clip every 7 seconds
    useEffect(() => {
        const interval = setInterval(() => {
            setVideoIndex((prev) => (prev + 1) % heroVideos.length);
        }, 7000);
        return () => clearInterval(interval);
    }, []);

    useEffect(() => {
        if (Array.isArray(books) && books.length > 0) {
            const data = books.filter((item) => item.popular === true);
            setPopularBooks(data.slice(0, 6));
        } else {
            setPopularBooks([]);
        }
    }, [books]);

    return (
        <section className='max-padd-container flex flex-col lg:flex-row gap-6 pt-6 pb-2 lg:pt-8 lg:pb-4 min-h-[440px] lg:min-h-[480px] mt-4 sm:mt-6'>
            
            {/* LEFT SIDE: Hero Video Showcase (100% Clean Video) */}
            <div
              className="relative lg:w-[70%] w-full rounded-3xl overflow-hidden shadow-md border border-slate-200/60 min-h-[420px] lg:min-h-[450px] flex items-center"
              style={{ backgroundImage: `url(${bg})`, backgroundSize: 'cover', backgroundPosition: 'center' }}
            >
                {/* Background Videos - Stacked with opacity crossfade for zero-lag smooth transitions */}
                {heroVideos.map((vidSrc, idx) => (
                  <video
                    key={idx}
                    autoPlay
                    loop
                    muted
                    playsInline
                    preload="auto"
                    className={`absolute inset-0 w-full h-full object-cover scale-[1.28] transition-opacity duration-1000 origin-center ${
                      videoIndex === idx ? "opacity-100 z-10" : "opacity-0 z-0 pointer-events-none"
                    }`}
                  >
                    <source src={vidSrc} type="video/mp4" />
                  </video>
                ))}

                {/* Minimal Floating Video Switcher Dots */}
                <div className="absolute bottom-4 left-4 z-20 flex items-center gap-1.5 bg-slate-950/60 backdrop-blur-md px-3.5 py-2 rounded-full border border-white/20 shadow-xl">
                  {heroVideos.map((_, idx) => (
                    <button
                      key={idx}
                      onClick={() => setVideoIndex(idx)}
                      title={`Switch to video ${idx + 1}`}
                      className={`h-2 rounded-full transition-all duration-300 ${
                        videoIndex === idx ? "w-5 bg-blue-400" : "w-2 bg-white/40 hover:bg-white/70"
                      }`}
                    />
                  ))}
                </div>
            </div>
            
            {/* RIGHT SIDE: Popular books swiper */}
            <div
              className='hidden lg:block lg:w-[30%] bg-slate-100/80 rounded-3xl bg-cover bg-center border border-slate-200/60 p-4 flex flex-col justify-center'
              style={{ backgroundImage: `url(${bgHero})` }}
            >
                <div className="w-full max-w-xs mx-auto">
                    <div className="flex items-center justify-between mb-3 px-1">
                      <span className="text-[10px] font-extrabold tracking-widest text-slate-700 uppercase bg-white/90 backdrop-blur-sm px-2.5 py-1 rounded-full border border-slate-200 shadow-sm">
                        Popular Choice
                      </span>
                    </div>

                    {popularBooks.length > 0 ? (
                        <Swiper
                            autoplay={{ delay: 4000, disableOnInteraction: false }}
                            pagination={{ clickable: true }}
                            modules={[Autoplay, Pagination]}
                            slidesPerView={1}
                            className='w-full pb-8 hero-swiper'
                        >
                            {popularBooks.map((book) => (
                                <SwiperSlide key={book.id}>
                                    <Item book={book} fromHero />
                                </SwiperSlide>
                            ))}
                        </Swiper>
                    ) : (
                        <div className="flex justify-center items-center h-[360px] text-slate-400 text-xs font-medium bg-white/60 rounded-2xl border border-dashed border-slate-200">
                            Loading popular books...
                        </div>
                    )}
                </div>
            </div>
        </section>
    );
};

export default Hero;
