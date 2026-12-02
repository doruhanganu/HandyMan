// Small text helpers shared by the server and the browser.

const DIACRITICS = /[̀-ͯ]/g;

/** Lowercase, strip accents, collapse spaces. Used for search keys. */
export function foldText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(DIACRITICS, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** URL-safe slug: "Brightline Electric & Co." -> "brightline-electric-co". */
export function slugify(value) {
  return foldText(value)
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

/** Returns slug, or slug-2, slug-3 ... when taken. */
export function uniqueSlug(base, taken) {
  const root = slugify(base) || 'item';
  if (!taken.has(root)) return root;
  for (let i = 2; ; i++) {
    const candidate = `${root}-${i}`;
    if (!taken.has(candidate)) return candidate;
  }
}
