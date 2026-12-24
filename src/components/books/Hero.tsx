"use client";

import Link from "next/link";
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
    // Clips that have been given their file. Only the first loads with the page; the rest
    // follow one at a time, so a first visit downloads about 1 MB of video instead of 5 MB.
    const [loadedVideos, setLoadedVideos] = useState<number[]>([0]);

    const loadVideo = (idx: number) => setLoadedVideos((prev) => (prev.includes(idx) ? prev : [...prev, idx]));

    const showVideo = (idx: number) => {
        loadVideo(idx);
        setVideoIndex(idx);
    };

    // Auto-switch video clip every 7 seconds
    useEffect(() => {
        const interval = setInterval(() => {
            setVideoIndex((prev) => (prev + 1) % heroVideos.length);
        }, 7000);
        return () => clearInterval(interval);
    }, []);

    // Start loading the next clip 3 seconds into the current one, well before the switch
    useEffect(() => {
        const next = (videoIndex + 1) % heroVideos.length;
        const timer = setTimeout(() => loadVideo(next), 3000);
        return () => clearTimeout(timer);
    }, [videoIndex]);

    // First 6 popular books
    const popularBooks = Array.isArray(books) && books.length > 0
        ? books.filter((item) => item.popular === true).slice(0, 6)
        : [];

    return (
        <section className='max-padd-container flex flex-col lg:flex-row gap-6 pt-6 pb-2 lg:pt-8 lg:pb-4 sm:min-h-[440px] lg:min-h-[480px] mt-4 sm:mt-6'>
            
            {/* LEFT SIDE: Hero Video Showcase (100% Clean Video) */}
            <div
              className="relative lg:w-[70%] w-full rounded-3xl overflow-hidden shadow-md border border-slate-200/60 min-h-[320px] sm:min-h-[420px] lg:min-h-[450px] flex items-center"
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
                    src={loadedVideos.includes(idx) ? vidSrc : undefined}
                    className={`absolute inset-0 w-full h-full object-cover scale-[1.28] transition-opacity duration-1000 origin-center ${
                      videoIndex === idx ? "opacity-100 z-10" : "opacity-0 z-0 pointer-events-none"
                    }`}
                  />
                ))}

                {/* Headline and first step for a new visitor, over a dark fade so it stays readable */}
                <div className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-slate-950/80 via-slate-950/40 to-transparent px-5 pb-14 pt-16 sm:px-10 sm:pb-16 sm:pt-24">
                  <h1 className="max-w-xl text-2xl font-bold leading-tight text-white sm:text-4xl">
                    Find your next favourite book
                  </h1>
                  <p className="mt-2 max-w-md text-sm text-white/80 sm:text-base">
                    Classics, regional favourites and comics, delivered to your door.
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2 sm:mt-5 sm:gap-3">
                    <Link href="/shop" className="rounded-full bg-blue-600 px-6 py-2.5 text-sm font-bold text-white shadow-lg transition hover:bg-blue-700">
                      Shop now
                    </Link>
                    <a href="#categories" className="rounded-full bg-white/15 px-6 py-2.5 text-sm font-bold text-white ring-1 ring-white/40 backdrop-blur-sm transition hover:bg-white/25">
                      Browse categories
                    </a>
                  </div>
                </div>

                {/* Minimal Floating Video Switcher Dots */}
                <div className="absolute bottom-4 left-4 z-20 flex items-center gap-1.5 bg-slate-950/60 backdrop-blur-md px-3.5 py-2 rounded-full border border-white/20 shadow-xl">
                  {heroVideos.map((_, idx) => (
                    <button
                      key={idx}
                      onClick={() => showVideo(idx)}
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
