// Home page category tiles (static). Images are served from public/images.
export interface HomeCategory {
  title: string;
  image: string;
}

export const categories: HomeCategory[] = [
  { title: "English", image: "/images/book_1.png" },
  { title: "Malayalam", image: "/images/book_5.png" },
  { title: "Comic", image: "/images/book_9.png" },
  { title: "Hindi", image: "/images/book_12.jpg" },
];
