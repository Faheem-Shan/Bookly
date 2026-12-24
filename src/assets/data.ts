// Home page category tiles (static). Images are small WebP files in public/images/categories.
export interface HomeCategory {
  title: string;
  image: string;
}

export const categories: HomeCategory[] = [
  { title: "English", image: "/images/categories/book_1.webp" },
  { title: "Malayalam", image: "/images/categories/book_5.webp" },
  { title: "Comic", image: "/images/categories/book_9.webp" },
  { title: "Hindi", image: "/images/categories/book_12.webp" },
];
