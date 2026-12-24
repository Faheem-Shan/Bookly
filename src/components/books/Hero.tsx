"use client";

import { useEffect, useState } from 'react';
import bg from "@/assets/images/bg.jpg";
import bgHero from "@/assets/images/bg-hero.png";
import Item from './Item';
import type { Book } from "@/types";

import { Swiper, SwiperSlide } from 'swiper/react';
import { Autoplay, Pagination } from 'swiper/modules';

const heroVideos = ["/videos/book1.mp4", "/videos/book2.mp4", "/videos/book3.mp4"];

// `books` are the popular books from the API; `loading` is true until they have arrived
const Hero = ({ books = [], loading = false }: { books?: Book[]; loading?: boolean }) => {
    const [videoIndex, setVideoIndex] = useState(0);

    // Auto-switch video clip every 7 seconds
    useEffect(() => {
        const interval = setInterval(() => {
            setVideoIndex((prev) => (prev + 1) % heroVideos.length);
        }, 7000);
        return () => clearInterval(interval);
    }, []);

    // First 6 popular books
    const popularBooks = Array.isArray(books) && books.length > 0
        ? books.filter((item) => item.popular === true).slice(0, 6)
        : [];

    return (
        <section className='max-padd-container flex flex-col lg:flex-row gap-6 pt-6 pb-2 lg:pt-8 lg:pb-4 min-h-[440px] lg:min-h-[480px] mt-4 sm:mt-6'>
            
            {/* LEFT SIDE: Hero Video Showcase (100% Clean Video) */}
            <div
              className="relative lg:w-[70%] w-full rounded-3xl overflow-hidden shadow-md border border-slate-200/60 min-h-[420px] lg:min-h-[450px] flex items-center"
              style={{ backgroundImage: `url(${bg.src})`, backgroundSize: 'cover', backgroundPosition: 'center' }}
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
              style={{ backgroundImage: `url(${bgHero.src})` }}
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
                            {loading ? "Loading popular books..." : "No popular books yet."}
                        </div>
                    )}
                </div>
            </div>
        </section>
    );
};

export default Hero;
