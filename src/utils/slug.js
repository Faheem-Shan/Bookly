export const createBookSlug = (book) => {
  if (!book || !book.id) return '#';
  const cleanTitle = (book.title || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `/product/${cleanTitle ? `${cleanTitle}-` : ''}${book.id}`;
};
