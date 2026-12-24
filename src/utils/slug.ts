// Book page URL: /product/<title-slug>-<id>. The page reads the id from the end.
export const createBookSlug = (book: { id?: number; title?: string } | null | undefined): string => {
  if (!book || !book.id) return "#";
  const cleanTitle = (book.title || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `/product/${cleanTitle ? `${cleanTitle}-` : ""}${book.id}`;
};
